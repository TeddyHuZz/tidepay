// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ZamaBscTestnetConfig} from "./ZamaBscTestnetConfig.sol";

contract TidePayConfidential is ZamaBscTestnetConfig {
    uint16 public constant MAX_PROTOCOL_FEE_BPS = 500;
    uint16 public constant BPS_DENOMINATOR = 10_000;
    uint64 public constant MIN_INTERVAL_SECONDS = 60;

    struct MerchantPlan {
        string planId;
        string name;
        address merchant;
        address token;
        uint64 amount;
        uint64 intervalSeconds;
        uint64 crankBounty;
        uint16 protocolFeeBps;
        bool active;
        uint64 createdAt;
    }

    struct SubscriptionRecord {
        address subscriber;
        uint64 nextEpochTimestamp;
        uint64 lastEpochTimestamp;
        uint64 cycleCount;
        bool active;
        euint64 encTotalPaid;
    }

    address public immutable treasury;
    uint16 public immutable defaultProtocolFeeBps;

    mapping(bytes32 planKey => MerchantPlan) private _plans;
    mapping(bytes32 planKey => mapping(address subscriber => SubscriptionRecord)) private _subscriptions;
    mapping(bytes32 planKey => address[]) private _planSubscribers;
    mapping(bytes32 planKey => mapping(address subscriber => bool)) private _knownSubscriber;
    mapping(address merchant => string[]) private _merchantPlanIds;
    string[] private _allPlanIds;

    mapping(address merchant => mapping(address token => euint64)) private _encMerchantRevenue;
    mapping(bytes32 planKey => euint64) private _encPlanRevenue;

    event PlanCreated(
        string planId,
        address indexed merchant,
        address indexed token,
        uint64 amount,
        uint64 intervalSeconds,
        uint64 crankBounty
    );
    event PlanStatusUpdated(string planId, bool active);
    event Subscribed(string planId, address indexed subscriber, uint64 nextEpochTimestamp);
    event EpochProcessed(
        string planId,
        address indexed subscriber,
        address indexed keeper,
        uint64 cycleCount,
        uint64 nextEpochTimestamp
    );
    event SubscriptionCancelled(string planId, address indexed subscriber);

    error InvalidTreasury();
    error InvalidPlanId();
    error PlanAlreadyExists(string planId);
    error PlanNotFound(string planId);
    error PlanInactive(string planId);
    error InvalidToken();
    error InvalidAmount();
    error InvalidInterval(uint64 intervalSeconds);
    error InvalidFeeBps(uint16 feeBps);
    error InvalidCrankBounty(uint64 crankBounty, uint64 amount);
    error UnauthorizedMerchant(address caller);
    error AlreadySubscribed(string planId, address subscriber);
    error SubscriptionNotFound(string planId, address subscriber);
    error SubscriptionInactive(string planId, address subscriber);
    error EpochNotDue(uint64 nextEpochTimestamp, uint64 currentTimestamp);
    error OperatorNotApproved(address subscriber, address token);

    constructor(address treasury_, uint16 defaultProtocolFeeBps_) {
        if (treasury_ == address(0)) revert InvalidTreasury();
        if (defaultProtocolFeeBps_ > MAX_PROTOCOL_FEE_BPS) revert InvalidFeeBps(defaultProtocolFeeBps_);
        treasury = treasury_;
        defaultProtocolFeeBps = defaultProtocolFeeBps_;
    }

    function createPlan(
        string calldata planId,
        string calldata name,
        address token,
        uint64 amount,
        uint64 intervalSeconds,
        uint64 crankBounty
    ) external {
        if (bytes(planId).length == 0 || bytes(planId).length > 64) revert InvalidPlanId();
        if (token == address(0)) revert InvalidToken();
        if (amount == 0) revert InvalidAmount();
        if (intervalSeconds < MIN_INTERVAL_SECONDS) revert InvalidInterval(intervalSeconds);

        uint64 protocolFee = uint64((uint256(amount) * defaultProtocolFeeBps) / BPS_DENOMINATOR);
        if (uint256(crankBounty) + uint256(protocolFee) >= uint256(amount)) {
            revert InvalidCrankBounty(crankBounty, amount);
        }

        bytes32 planKey = _planKey(planId);
        if (_plans[planKey].merchant != address(0)) revert PlanAlreadyExists(planId);

        _plans[planKey] = MerchantPlan({
            planId: planId,
            name: name,
            merchant: msg.sender,
            token: token,
            amount: amount,
            intervalSeconds: intervalSeconds,
            crankBounty: crankBounty,
            protocolFeeBps: defaultProtocolFeeBps,
            active: true,
            createdAt: uint64(block.timestamp)
        });

        _allPlanIds.push(planId);
        _merchantPlanIds[msg.sender].push(planId);

        emit PlanCreated(planId, msg.sender, token, amount, intervalSeconds, crankBounty);
    }

    function setPlanActive(string calldata planId, bool active) external {
        bytes32 planKey = _planKey(planId);
        MerchantPlan storage plan = _plans[planKey];
        if (plan.merchant == address(0)) revert PlanNotFound(planId);
        if (plan.merchant != msg.sender) revert UnauthorizedMerchant(msg.sender);

        plan.active = active;
        emit PlanStatusUpdated(planId, active);
    }

    function subscribe(string calldata planId) external {
        bytes32 planKey = _planKey(planId);
        MerchantPlan storage plan = _plans[planKey];
        if (plan.merchant == address(0)) revert PlanNotFound(planId);
        if (!plan.active) revert PlanInactive(planId);

        SubscriptionRecord storage sub = _subscriptions[planKey][msg.sender];
        if (sub.active) revert AlreadySubscribed(planId, msg.sender);

        if (!IERC7984(plan.token).isOperator(msg.sender, address(this))) {
            revert OperatorNotApproved(msg.sender, plan.token);
        }

        uint64 nowTs = uint64(block.timestamp);
        uint64 nextEpoch = nowTs + plan.intervalSeconds;

        sub.subscriber = msg.sender;
        sub.lastEpochTimestamp = nowTs;
        sub.nextEpochTimestamp = nextEpoch;
        sub.cycleCount = 1;
        sub.active = true;

        if (!_knownSubscriber[planKey][msg.sender]) {
            _knownSubscriber[planKey][msg.sender] = true;
            _planSubscribers[planKey].push(msg.sender);
        }

        _pullConfidentialSplit(planKey, plan, sub, msg.sender, address(0));

        emit Subscribed(planId, msg.sender, nextEpoch);
    }

    function processEpoch(string calldata planId, address subscriber) external {
        bytes32 planKey = _planKey(planId);
        MerchantPlan storage plan = _plans[planKey];
        if (plan.merchant == address(0)) revert PlanNotFound(planId);
        if (!plan.active) revert PlanInactive(planId);

        SubscriptionRecord storage sub = _subscriptions[planKey][subscriber];
        if (sub.subscriber == address(0)) revert SubscriptionNotFound(planId, subscriber);
        if (!sub.active) revert SubscriptionInactive(planId, subscriber);

        uint64 nowTs = uint64(block.timestamp);
        if (nowTs < sub.nextEpochTimestamp) revert EpochNotDue(sub.nextEpochTimestamp, nowTs);

        if (!IERC7984(plan.token).isOperator(subscriber, address(this))) {
            revert OperatorNotApproved(subscriber, plan.token);
        }

        sub.lastEpochTimestamp = nowTs;
        sub.nextEpochTimestamp = sub.nextEpochTimestamp + plan.intervalSeconds;
        sub.cycleCount += 1;

        uint64 updatedCycleCount = sub.cycleCount;
        uint64 updatedNextEpoch = sub.nextEpochTimestamp;

        _pullConfidentialSplit(planKey, plan, sub, subscriber, msg.sender);

        emit EpochProcessed(planId, subscriber, msg.sender, updatedCycleCount, updatedNextEpoch);
    }

    function cancelSubscription(string calldata planId) external {
        bytes32 planKey = _planKey(planId);
        SubscriptionRecord storage sub = _subscriptions[planKey][msg.sender];
        if (sub.subscriber == address(0)) revert SubscriptionNotFound(planId, msg.sender);
        if (!sub.active) revert SubscriptionInactive(planId, msg.sender);

        sub.active = false;
        emit SubscriptionCancelled(planId, msg.sender);
    }

    function getPlan(string calldata planId) external view returns (MerchantPlan memory) {
        return _plans[_planKey(planId)];
    }

    function getSubscription(string calldata planId, address subscriber) external view returns (SubscriptionRecord memory) {
        return _subscriptions[_planKey(planId)][subscriber];
    }

    function getAllPlanIds() external view returns (string[] memory) {
        return _allPlanIds;
    }

    function getMerchantPlanIds(address merchant) external view returns (string[] memory) {
        return _merchantPlanIds[merchant];
    }

    function getPlanSubscribers(string calldata planId) external view returns (address[] memory) {
        return _planSubscribers[_planKey(planId)];
    }

    function getEncryptedMerchantRevenue(address merchant, address token) external view returns (euint64) {
        return _encMerchantRevenue[merchant][token];
    }

    function getEncryptedPlanRevenue(string calldata planId) external view returns (euint64) {
        return _encPlanRevenue[_planKey(planId)];
    }

    function _pullConfidentialSplit(
        bytes32 planKey,
        MerchantPlan storage plan,
        SubscriptionRecord storage sub,
        address subscriber,
        address keeper
    ) internal {
        uint64 protocolFee = uint64((uint256(plan.amount) * plan.protocolFeeBps) / BPS_DENOMINATOR);
        uint64 keeperBounty = keeper == address(0) ? 0 : plan.crankBounty;
        uint64 merchantShare = plan.amount - protocolFee - keeperBounty;

        IERC7984 token = IERC7984(plan.token);

        euint64 encMerchantReq = FHE.asEuint64(merchantShare);
        FHE.allowThis(encMerchantReq);
        FHE.allowTransient(encMerchantReq, plan.token);
        euint64 actualMerchant = token.confidentialTransferFrom(subscriber, plan.merchant, encMerchantReq);

        euint64 totalPulled = actualMerchant;

        if (protocolFee > 0) {
            euint64 encFeeReq = FHE.asEuint64(protocolFee);
            FHE.allowThis(encFeeReq);
            FHE.allowTransient(encFeeReq, plan.token);
            euint64 actualFee = token.confidentialTransferFrom(subscriber, treasury, encFeeReq);
            totalPulled = FHE.add(totalPulled, actualFee);
        }

        if (keeperBounty > 0) {
            euint64 encBountyReq = FHE.asEuint64(keeperBounty);
            FHE.allowThis(encBountyReq);
            FHE.allowTransient(encBountyReq, plan.token);
            euint64 actualBounty = token.confidentialTransferFrom(subscriber, keeper, encBountyReq);
            totalPulled = FHE.add(totalPulled, actualBounty);
        }

        euint64 nextMerchantRev = FHE.add(_encMerchantRevenue[plan.merchant][plan.token], actualMerchant);
        _encMerchantRevenue[plan.merchant][plan.token] = nextMerchantRev;
        FHE.allowThis(nextMerchantRev);
        FHE.allow(nextMerchantRev, plan.merchant);

        euint64 nextPlanRev = FHE.add(_encPlanRevenue[planKey], actualMerchant);
        _encPlanRevenue[planKey] = nextPlanRev;
        FHE.allowThis(nextPlanRev);
        FHE.allow(nextPlanRev, plan.merchant);

        euint64 nextSubPaid = FHE.add(sub.encTotalPaid, totalPulled);
        sub.encTotalPaid = nextSubPaid;
        FHE.allowThis(nextSubPaid);
        FHE.allow(nextSubPaid, subscriber);
        FHE.allow(nextSubPaid, plan.merchant);
    }

    function _planKey(string memory planId) private pure returns (bytes32) {
        return keccak256(bytes(planId));
    }
}
