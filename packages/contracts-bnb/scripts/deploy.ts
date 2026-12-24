import { ethers } from "hardhat";

const OFFICIAL_BSC_TESTNET_CUSDC = "0xbD875FBC6048461f703691793049Da082CeF9e78";

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  const treasury = process.env.TIDEPAY_TREASURY_ADDRESS || deployer.address;
  const feeBps = Number(process.env.TIDEPAY_PROTOCOL_FEE_BPS || "50");

  console.log(`Deploying TidePayConfidential on chainId=${network.chainId} from ${deployer.address}`);

  let tokenAddress = process.env.TIDEPAY_CUSDC_ADDRESS;
  if (!tokenAddress) {
    if (network.chainId === 97n && process.env.USE_OFFICIAL_ZAMA_CUSDC === "true") {
      tokenAddress = OFFICIAL_BSC_TESTNET_CUSDC;
      console.log(`Using official Zama BSC Testnet cUSDCMock: ${tokenAddress}`);
    } else {
      const Token = await ethers.getContractFactory("ConfidentialUSDC");
      const token = await Token.deploy();
      await token.waitForDeployment();
      tokenAddress = await token.getAddress();
      console.log(`ConfidentialUSDC deployed at: ${tokenAddress}`);
    }
  }

  const TidePay = await ethers.getContractFactory("TidePayConfidential");
  const tidePay = await TidePay.deploy(treasury, feeBps);
  await tidePay.waitForDeployment();
  const tidePayAddress = await tidePay.getAddress();

  console.log(`TidePayConfidential deployed at: ${tidePayAddress}`);
  console.log(`Treasury: ${treasury} | Protocol Fee: ${feeBps} bps`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
