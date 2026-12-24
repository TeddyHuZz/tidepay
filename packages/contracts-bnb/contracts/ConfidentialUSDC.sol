// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ZamaBscTestnetConfig} from "./ZamaBscTestnetConfig.sol";

contract ConfidentialUSDC is ZamaBscTestnetConfig, ERC7984 {
    uint64 public constant MAX_FAUCET_MINT = 10_000_000_000;

    error FaucetAmountTooLarge(uint64 requested, uint64 maxAllowed);

    constructor() ERC7984("Confidential USDC", "cUSDC", "") {}

    function mintTestnet(address to, uint64 amount) external returns (euint64) {
        if (amount == 0 || amount > MAX_FAUCET_MINT) {
            revert FaucetAmountTooLarge(amount, MAX_FAUCET_MINT);
        }
        return _mint(to, FHE.asEuint64(amount));
    }
}
