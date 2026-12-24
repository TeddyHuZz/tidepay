import * as path from "path";
import * as dotenv from "dotenv";
import { startBnbCrankFromEnv } from "./worker";

dotenv.config({ path: path.resolve(import.meta.dirname, "../../../.env.local") });
dotenv.config();

const handle = startBnbCrankFromEnv();
if (!handle) {
  console.error("[BNB-CRANK] Missing BNB_CRANK_PRIVATE_KEY or TIDEPAY_BNB_CONTRACT_ADDRESS");
  process.exit(1);
}

process.on("SIGINT", () => {
  handle.stop();
  process.exit(0);
});
process.on("SIGTERM", () => {
  handle.stop();
  process.exit(0);
});
