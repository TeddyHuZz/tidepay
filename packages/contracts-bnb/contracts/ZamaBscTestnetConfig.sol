// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE} from "@fhevm/solidity/lib/FHE.sol";
import {CoprocessorConfig} from "@fhevm/solidity/lib/Impl.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

abstract contract ZamaBscTestnetConfig {
    uint256 private constant BSC_TESTNET_CHAIN_ID = 97;
    uint256 private constant ZAMA_TESTNET_PROTOCOL_ID = 10001;

    constructor() {
        if (block.chainid == BSC_TESTNET_CHAIN_ID) {
            FHE.setCoprocessor(
                CoprocessorConfig({
                    ACLAddress: 0x9Adac873Ae2f737AF011f0778305Cff0B220ac36,
                    CoprocessorAddress: 0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08,
                    KMSVerifierAddress: 0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB
                })
            );
        } else {
            FHE.setCoprocessor(ZamaConfig.getEthereumCoprocessorConfig());
        }
    }

    function confidentialProtocolId() public view returns (uint256) {
        if (block.chainid == BSC_TESTNET_CHAIN_ID) {
            return ZAMA_TESTNET_PROTOCOL_ID;
        }
        return ZamaConfig.getConfidentialProtocolId();
    }
}
