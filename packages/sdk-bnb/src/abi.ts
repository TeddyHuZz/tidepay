export const BSC_TESTNET_CHAIN_ID = 97;
export const BSC_TESTNET_RPC_URL = "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
export const BSC_TESTNET_EXPLORER_URL = "https://testnet.bscscan.com";

export const ZAMA_BSC_TESTNET_ADDRESSES = {
  acl: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
  coprocessor: "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08",
  kmsVerifier: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
  inputVerifier: "0xDd378841F0125656b97818d9d371e1027Df4c424",
  decryptionGateway: "0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478",
  officialCusdcMock: "0xbD875FBC6048461f703691793049Da082CeF9e78",
  officialUsdcMock: "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
} as const;

export const TIDEPAY_CONFIDENTIAL_ABI = [
  "function treasury() view returns (address)",
  "function defaultProtocolFeeBps() view returns (uint16)",
  "function createPlan(string planId, string name, address token, uint64 amount, uint64 intervalSeconds, uint64 crankBounty) external",
  "function setPlanActive(string planId, bool active) external",
  "function subscribe(string planId) external",
  "function processEpoch(string planId, address subscriber) external",
  "function cancelSubscription(string planId) external",
  "function getPlan(string planId) view returns (tuple(string planId, string name, address merchant, address token, uint64 amount, uint64 intervalSeconds, uint64 crankBounty, uint16 protocolFeeBps, bool active, uint64 createdAt))",
  "function getSubscription(string planId, address subscriber) view returns (tuple(address subscriber, uint64 nextEpochTimestamp, uint64 lastEpochTimestamp, uint64 cycleCount, bool active, bytes32 encTotalPaid))",
  "function getAllPlanIds() view returns (string[])",
  "function getMerchantPlanIds(address merchant) view returns (string[])",
  "function getPlanSubscribers(string planId) view returns (address[])",
  "function getEncryptedMerchantRevenue(address merchant, address token) view returns (bytes32)",
  "function getEncryptedPlanRevenue(string planId) view returns (bytes32)",
  "event PlanCreated(string planId, address indexed merchant, address indexed token, uint64 amount, uint64 intervalSeconds, uint64 crankBounty)",
  "event Subscribed(string planId, address indexed subscriber, uint64 nextEpochTimestamp)",
  "event EpochProcessed(string planId, address indexed subscriber, address indexed keeper, uint64 cycleCount, uint64 nextEpochTimestamp)",
  "event SubscriptionCancelled(string planId, address indexed subscriber)",
] as const;

export const CONFIDENTIAL_USDC_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
  "function isOperator(address holder, address spender) view returns (bool)",
  "function setOperator(address operator, uint48 until) external",
  "function mintTestnet(address to, uint64 amount) external returns (bytes32)",
] as const;
