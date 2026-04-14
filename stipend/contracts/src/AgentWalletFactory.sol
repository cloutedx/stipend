// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AgentWallet} from "./AgentWallet.sol";

/**
 * @title AgentWalletFactory
 * @notice Deterministic CREATE2 factory for AgentWallet. The factory hardcodes
 *         the protocol treasury and fee BPS, so every wallet it deploys is
 *         bound to the same fee terms. Forks of the client cannot bypass this:
 *         to change the treasury or fee, a fork must deploy its own factory,
 *         which produces a different contract at a different address — a
 *         different protocol entirely.
 *
 *         This factory is the canonical deployment for the Stipend protocol.
 */
contract AgentWalletFactory {
    address public immutable PROTOCOL_TREASURY;
    uint16 public immutable PROTOCOL_FEE_BPS;

    event WalletCreated(address indexed owner, address indexed wallet, bytes32 salt);

    error AlreadyDeployed();

    constructor(address _treasury, uint16 _feeBps) {
        require(_treasury != address(0), "zero treasury");
        require(_feeBps <= 1000, "fee too high");
        PROTOCOL_TREASURY = _treasury;
        PROTOCOL_FEE_BPS = _feeBps;
    }

    /**
     * @notice Deploy a new AgentWallet at a deterministic address.
     * @param owner The EOA or contract that will control the wallet.
     * @param salt  A unique salt per-owner (typically keccak256 of an agent label).
     */
    function createWallet(address owner, bytes32 salt) external returns (address wallet) {
        bytes32 finalSalt = keccak256(abi.encodePacked(owner, salt));
        bytes memory bytecode = abi.encodePacked(
            type(AgentWallet).creationCode,
            abi.encode(owner, PROTOCOL_TREASURY, PROTOCOL_FEE_BPS)
        );

        assembly {
            wallet := create2(0, add(bytecode, 0x20), mload(bytecode), finalSalt)
        }
        if (wallet == address(0)) revert AlreadyDeployed();

        emit WalletCreated(owner, wallet, salt);
    }

    /**
     * @notice Predict the address of an AgentWallet before deployment.
     */
    function predictAddress(address owner, bytes32 salt) external view returns (address) {
        bytes32 finalSalt = keccak256(abi.encodePacked(owner, salt));
        bytes memory bytecode = abi.encodePacked(
            type(AgentWallet).creationCode,
            abi.encode(owner, PROTOCOL_TREASURY, PROTOCOL_FEE_BPS)
        );
        bytes32 hash = keccak256(
            abi.encodePacked(bytes1(0xff), address(this), finalSalt, keccak256(bytecode))
        );
        return address(uint160(uint256(hash)));
    }
}
