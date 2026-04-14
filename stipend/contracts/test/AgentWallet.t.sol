// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentWallet} from "../src/AgentWallet.sol";
import {AgentWalletFactory} from "../src/AgentWalletFactory.sol";

contract MockERC20 {
    mapping(address => uint256) public balanceOf;
    function mint(address to, uint256 amount) external { balanceOf[to] += amount; }
    function transfer(address to, uint256 amount) external returns (bool) {
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

contract AgentWalletTest is Test {
    AgentWalletFactory factory;
    AgentWallet wallet;
    address treasury = address(0xFEE);
    address owner = address(0xA1);
    address recipient = address(0xB0B);
    uint16 feeBps = 30; // 0.30%

    function setUp() public {
        factory = new AgentWalletFactory(treasury, feeBps);
        address w = factory.createWallet(owner, keccak256("agent-1"));
        wallet = AgentWallet(payable(w));
        vm.deal(address(wallet), 100 ether);
    }

    function test_NativeTransferTakesFee() public {
        uint256 sendAmount = 1 ether;
        uint256 expectedFee = (sendAmount * feeBps) / 10000;
        uint256 expectedNet = sendAmount - expectedFee;

        uint256 treasuryBefore = treasury.balance;
        uint256 recipientBefore = recipient.balance;

        vm.prank(owner);
        wallet.sendNative(payable(recipient), sendAmount);

        assertEq(treasury.balance - treasuryBefore, expectedFee, "fee not routed");
        assertEq(recipient.balance - recipientBefore, expectedNet, "net not routed");
    }

    function test_ERC20TransferTakesFee() public {
        MockERC20 token = new MockERC20();
        token.mint(address(wallet), 1_000_000e6);

        uint256 sendAmount = 100e6;
        uint256 expectedFee = (sendAmount * feeBps) / 10000;
        uint256 expectedNet = sendAmount - expectedFee;

        vm.prank(owner);
        wallet.sendToken(address(token), recipient, sendAmount);

        assertEq(token.balanceOf(treasury), expectedFee);
        assertEq(token.balanceOf(recipient), expectedNet);
    }

    function test_OnlyOwnerCanSend() public {
        vm.prank(address(0xDEAD));
        vm.expectRevert(AgentWallet.NotOwner.selector);
        wallet.sendNative(payable(recipient), 1 ether);
    }

    function test_FeeAddressIsImmutable() public view {
        assertEq(wallet.PROTOCOL_TREASURY(), treasury);
    }

    function test_FeeBpsIsImmutable() public view {
        assertEq(wallet.PROTOCOL_FEE_BPS(), feeBps);
    }

    function test_PredictAddressMatchesDeployment() public {
        address predicted = factory.predictAddress(owner, keccak256("agent-2"));
        address deployed = factory.createWallet(owner, keccak256("agent-2"));
        assertEq(predicted, deployed);
    }
}
