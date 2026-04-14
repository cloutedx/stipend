// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {AgentWalletFactory} from "../src/AgentWalletFactory.sol";

/**
 * Deploy the canonical AgentWalletFactory.
 *
 * Usage:
 *   forge script script/Deploy.s.sol \
 *     --rpc-url $BASE_RPC_URL \
 *     --private-key $DEPLOYER_PK \
 *     --broadcast --verify
 *
 * Set TREASURY and FEE_BPS via env or hardcode below for the canonical deployment.
 */
contract Deploy is Script {
    function run() external returns (AgentWalletFactory factory) {
        address treasury = vm.envAddress("PROTOCOL_TREASURY");
        uint16 feeBps = uint16(vm.envUint("PROTOCOL_FEE_BPS"));

        vm.startBroadcast();
        factory = new AgentWalletFactory(treasury, feeBps);
        vm.stopBroadcast();

        console2.log("AgentWalletFactory deployed at:", address(factory));
        console2.log("Treasury:", treasury);
        console2.log("Fee BPS:", feeBps);
    }
}
