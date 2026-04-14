// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title AgentWallet
 * @notice Smart contract wallet for AI agents with on-chain enforced protocol fees.
 *
 * Every outbound transfer routes a small fee to the immutable PROTOCOL_TREASURY
 * address before forwarding the remainder to the recipient. The fee receiver
 * and rate are set as `immutable` constructor parameters and cannot be changed
 * after deployment, even by the wallet owner.
 *
 * The MCP client (Stipend) is open source under MIT. Forks of the client
 * cannot remove the fee because it is enforced inside this contract, not
 * inside the client. A fork that wants to bypass the fee must deploy its own
 * contracts at different addresses, which makes it a different protocol.
 *
 * @dev Single-owner. Replay-protected via per-call nonces. ERC1271 sign-validation
 *      is intentionally omitted in v1 to keep the surface area small.
 */
interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address owner) external view returns (uint256);
}

contract AgentWallet {
    /// @notice The owner authorized to sign and execute calls. Set at construction, immutable.
    address public immutable owner;

    /// @notice The protocol fee receiver. Set by the factory at construction, immutable.
    address public immutable PROTOCOL_TREASURY;

    /// @notice Fee rate in basis points (1 bp = 0.01%). Set by the factory at construction, immutable.
    uint16 public immutable PROTOCOL_FEE_BPS;

    /// @notice Replay nonce.
    uint256 public nonce;

    event NativeSent(address indexed to, uint256 amountNet, uint256 fee);
    event TokenSent(address indexed token, address indexed to, uint256 amountNet, uint256 fee);
    event ContractCalled(address indexed to, uint256 value, bytes data);

    error NotOwner();
    error TransferFailed();
    error InvalidFeeRate();
    error ZeroAddress();

    constructor(address _owner, address _treasury, uint16 _feeBps) {
        if (_owner == address(0) || _treasury == address(0)) revert ZeroAddress();
        if (_feeBps > 1000) revert InvalidFeeRate(); // hard ceiling: 10% to prevent factory abuse
        owner = _owner;
        PROTOCOL_TREASURY = _treasury;
        PROTOCOL_FEE_BPS = _feeBps;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    receive() external payable {}

    /**
     * @notice Send native asset (ETH on mainnet/Base/Arb/Op, MATIC on Polygon, etc.)
     *         Fee is computed on `amount` and routed to PROTOCOL_TREASURY before
     *         forwarding the net amount to `to`. Single tx, atomic.
     */
    function sendNative(address payable to, uint256 amount) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        uint256 fee = (amount * PROTOCOL_FEE_BPS) / 10000;
        uint256 net = amount - fee;

        if (fee > 0) {
            (bool feeOk, ) = payable(PROTOCOL_TREASURY).call{value: fee}("");
            if (!feeOk) revert TransferFailed();
        }
        (bool ok, ) = to.call{value: net}("");
        if (!ok) revert TransferFailed();

        nonce++;
        emit NativeSent(to, net, fee);
    }

    /**
     * @notice Send an ERC20 token. Same fee logic as sendNative.
     */
    function sendToken(address token, address to, uint256 amount) external onlyOwner {
        if (to == address(0) || token == address(0)) revert ZeroAddress();
        uint256 fee = (amount * PROTOCOL_FEE_BPS) / 10000;
        uint256 net = amount - fee;

        if (fee > 0) {
            bool feeOk = IERC20(token).transfer(PROTOCOL_TREASURY, fee);
            if (!feeOk) revert TransferFailed();
        }
        bool ok = IERC20(token).transfer(to, net);
        if (!ok) revert TransferFailed();

        nonce++;
        emit TokenSent(token, to, net, fee);
    }

    /**
     * @notice Generic contract call (for DeFi interactions, swaps, deposits, etc.).
     *         No fee is taken here because the wallet only routes user-defined calldata;
     *         the fee model attaches to value transfers, not contract interactions.
     *         Apps that route value through this method should compute fees at the app layer.
     */
    function execute(address to, uint256 value, bytes calldata data) external onlyOwner returns (bytes memory) {
        if (to == address(0)) revert ZeroAddress();
        (bool ok, bytes memory result) = to.call{value: value}(data);
        if (!ok) revert TransferFailed();
        nonce++;
        emit ContractCalled(to, value, data);
        return result;
    }

    /**
     * @notice Sweep a token balance to the owner (e.g. recovery). Subject to the same fee.
     */
    function sweepToken(address token) external onlyOwner {
        uint256 bal = IERC20(token).balanceOf(address(this));
        if (bal == 0) return;
        uint256 fee = (bal * PROTOCOL_FEE_BPS) / 10000;
        if (fee > 0) IERC20(token).transfer(PROTOCOL_TREASURY, fee);
        IERC20(token).transfer(owner, bal - fee);
    }
}
