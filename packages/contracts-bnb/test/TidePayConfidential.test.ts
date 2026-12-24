import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { FhevmType } from "@fhevm/hardhat-plugin";

describe("TidePayConfidential (Zama FHE + ERC-7984)", () => {
  const PLAN_ID = "pro-monthly-60s";
  const PLAN_AMOUNT = 10_000_000n;
  const INTERVAL = 60n;
  const CRANK_BOUNTY = 50_000n;
  const FEE_BPS = 50;

  async function deployFixture() {
    const [treasury, merchant, subscriber, keeper, outsider] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("ConfidentialUSDC");
    const token = await Token.deploy();
    await token.waitForDeployment();

    const TidePay = await ethers.getContractFactory("TidePayConfidential");
    const tidePay = await TidePay.deploy(treasury.address, FEE_BPS);
    await tidePay.waitForDeployment();

    return { token, tidePay, treasury, merchant, subscriber, keeper, outsider };
  }

  it("creates a plan, pulls encrypted epoch 0, settles epoch 2 via keeper, enforces ACL, and cancels cleanly", async () => {
    const { token, tidePay, treasury, merchant, subscriber, keeper, outsider } = await deployFixture();
    const tidePayAddr = await tidePay.getAddress();
    const tokenAddr = await token.getAddress();

    await tidePay
      .connect(merchant)
      .createPlan(PLAN_ID, "Pro Plan", tokenAddr, PLAN_AMOUNT, INTERVAL, CRANK_BOUNTY);

    const plan = await tidePay.getPlan(PLAN_ID);
    expect(plan.merchant).to.equal(merchant.address);
    expect(plan.amount).to.equal(PLAN_AMOUNT);
    expect(plan.active).to.equal(true);

    await token.connect(subscriber).mintTestnet(subscriber.address, 50_000_000n);

    const operatorUntil = BigInt(await time.latest()) + 86_400n;
    await token.connect(subscriber).setOperator(tidePayAddr, operatorUntil);

    await tidePay.connect(subscriber).subscribe(PLAN_ID);

    const subAfterEpoch0 = await tidePay.getSubscription(PLAN_ID, subscriber.address);
    expect(subAfterEpoch0.active).to.equal(true);
    expect(subAfterEpoch0.cycleCount).to.equal(1n);

    const expectedFee = (PLAN_AMOUNT * BigInt(FEE_BPS)) / 10_000n;
    const expectedEpoch0Merchant = PLAN_AMOUNT - expectedFee;

    const merchantBalEpoch0 = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await token.confidentialBalanceOf(merchant.address),
      tokenAddr,
      merchant,
    );
    expect(merchantBalEpoch0).to.equal(expectedEpoch0Merchant);

    await expect(
      tidePay.connect(keeper).processEpoch(PLAN_ID, subscriber.address),
    ).to.be.revertedWithCustomError(tidePay, "EpochNotDue");

    await time.increase(INTERVAL);
    await tidePay.connect(keeper).processEpoch(PLAN_ID, subscriber.address);

    const subAfterEpoch1 = await tidePay.getSubscription(PLAN_ID, subscriber.address);
    expect(subAfterEpoch1.cycleCount).to.equal(2n);

    const expectedEpoch1Merchant = PLAN_AMOUNT - expectedFee - CRANK_BOUNTY;
    const expectedTotalMerchant = expectedEpoch0Merchant + expectedEpoch1Merchant;

    const decryptedMerchantRev = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await tidePay.getEncryptedMerchantRevenue(merchant.address, tokenAddr),
      tidePayAddr,
      merchant,
    );
    expect(decryptedMerchantRev).to.equal(expectedTotalMerchant);

    const decryptedKeeperBal = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await token.confidentialBalanceOf(keeper.address),
      tokenAddr,
      keeper,
    );
    expect(decryptedKeeperBal).to.equal(CRANK_BOUNTY);

    const decryptedTreasuryBal = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await token.confidentialBalanceOf(treasury.address),
      tokenAddr,
      treasury,
    );
    expect(decryptedTreasuryBal).to.equal(expectedFee * 2n);

    const decryptedSubPaid = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      subAfterEpoch1.encTotalPaid,
      tidePayAddr,
      subscriber,
    );
    expect(decryptedSubPaid).to.equal(PLAN_AMOUNT * 2n);

    let outsiderFailed = false;
    try {
      await fhevm.userDecryptEuint(
        FhevmType.euint64,
        await tidePay.getEncryptedMerchantRevenue(merchant.address, tokenAddr),
        tidePayAddr,
        outsider,
      );
    } catch {
      outsiderFailed = true;
    }
    expect(outsiderFailed).to.equal(true);

    await tidePay.connect(subscriber).cancelSubscription(PLAN_ID);
    const subCancelled = await tidePay.getSubscription(PLAN_ID, subscriber.address);
    expect(subCancelled.active).to.equal(false);

    await time.increase(INTERVAL);
    await expect(
      tidePay.connect(keeper).processEpoch(PLAN_ID, subscriber.address),
    ).to.be.revertedWithCustomError(tidePay, "SubscriptionInactive");
  });

  it("handles insufficient subscriber balance branchlessly without reverting or leaking balance", async () => {
    const { token, tidePay, merchant, subscriber, keeper } = await deployFixture();
    const tidePayAddr = await tidePay.getAddress();
    const tokenAddr = await token.getAddress();

    await tidePay
      .connect(merchant)
      .createPlan("tight-plan", "Tight Plan", tokenAddr, PLAN_AMOUNT, INTERVAL, CRANK_BOUNTY);

    await token.connect(subscriber).mintTestnet(subscriber.address, PLAN_AMOUNT);
    const operatorUntil = BigInt(await time.latest()) + 86_400n;
    await token.connect(subscriber).setOperator(tidePayAddr, operatorUntil);

    await tidePay.connect(subscriber).subscribe("tight-plan");

    await time.increase(INTERVAL);
    await tidePay.connect(keeper).processEpoch("tight-plan", subscriber.address);

    const expectedFee = (PLAN_AMOUNT * BigInt(FEE_BPS)) / 10_000n;
    const decryptedMerchantRev = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await tidePay.getEncryptedMerchantRevenue(merchant.address, tokenAddr),
      tidePayAddr,
      merchant,
    );
    expect(PLAN_AMOUNT - expectedFee).to.equal(decryptedMerchantRev);

    const sub = await tidePay.getSubscription("tight-plan", subscriber.address);
    // cycleCount counts billing attempts; whether a pull succeeded stays encrypted.
    expect(sub.cycleCount).to.equal(2n);
    const paid = await fhevm.userDecryptEuint(FhevmType.euint64, sub.encTotalPaid, tidePayAddr, subscriber);
    expect(paid).to.equal(PLAN_AMOUNT);
  });

  it("limits decryption of a subscriber's total paid to subscriber and merchant, and allows resubscribe after cancel", async () => {
    const { token, tidePay, merchant, subscriber, outsider } = await deployFixture();
    const tidePayAddr = await tidePay.getAddress();
    const tokenAddr = await token.getAddress();

    await tidePay.connect(merchant).createPlan("acl-plan", "ACL", tokenAddr, PLAN_AMOUNT, INTERVAL, CRANK_BOUNTY);
    await token.connect(subscriber).mintTestnet(subscriber.address, 50_000_000n);
    await token.connect(subscriber).setOperator(tidePayAddr, BigInt(await time.latest()) + 86_400n);
    await tidePay.connect(subscriber).subscribe("acl-plan");

    const sub = await tidePay.getSubscription("acl-plan", subscriber.address);
    const asMerchant = await fhevm.userDecryptEuint(FhevmType.euint64, sub.encTotalPaid, tidePayAddr, merchant);
    expect(asMerchant).to.equal(PLAN_AMOUNT);
    let outsiderFailed = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint64, sub.encTotalPaid, tidePayAddr, outsider);
    } catch {
      outsiderFailed = true;
    }
    expect(outsiderFailed).to.equal(true);

    await tidePay.connect(subscriber).cancelSubscription("acl-plan");
    await tidePay.connect(subscriber).subscribe("acl-plan");
    expect((await tidePay.getSubscription("acl-plan", subscriber.address)).active).to.equal(true);
  });

  it("rejects invalid plan parameters and unapproved operators", async () => {
    const { token, tidePay, merchant, subscriber } = await deployFixture();
    const tokenAddr = await token.getAddress();

    await expect(
      tidePay.connect(merchant).createPlan("too-fast", "Fast", tokenAddr, PLAN_AMOUNT, 30n, 0n),
    ).to.be.revertedWithCustomError(tidePay, "InvalidInterval");

    await tidePay
      .connect(merchant)
      .createPlan("valid-plan", "Valid", tokenAddr, PLAN_AMOUNT, INTERVAL, CRANK_BOUNTY);

    await expect(
      tidePay.connect(subscriber).subscribe("valid-plan"),
    ).to.be.revertedWithCustomError(tidePay, "OperatorNotApproved");
  });
});
