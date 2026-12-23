// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Minimal Zama FHEVM coprocessor types & ERC-7984 confidential token interface
///         aligned with Zama Protocol on BNB Smart Chain Testnet (Chain ID 97).
///         Canonical BSC Testnet addresses (zama-ai/protocol-registry):
///         - BNB_ACL_HOST:            0x9Adac873Ae2f737AF011f0778305Cff0B220ac36
///         - BNB_FHEVM_EXECUTOR:      0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08
///         - BNB_KMS_VERIFIER:        0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB
///         - BNB_INPUT_VERIFIER:      0xDd378841F0125656b97818d9d371e1027Df4c424
///         - BNB_HCU_LIMIT:           0x7bDfa66E82659de3e47C6bc69E97B82f7142441E
///         - cUSDCMock (ERC-7984):    0xbD875FBC6048461f703691793049Da082CeF9e78
///         - USDCMock (ERC-20):       0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC
type euint64 is bytes32;
type ebool is bytes32;

interface IFHEExecutor {
    function verifyCiphertext(
        bytes32 inputHandle,
        address userAddress,
        bytes calldata inputProof,
        uint8 inputType
    ) external returns (bytes32);

    function fheAdd(bytes32 lhs, bytes32 rhs, bytes1 scalarByte) external returns (bytes32);
    function fheSub(bytes32 lhs, bytes32 rhs, bytes1 scalarByte) external returns (bytes32);
    function fheLe(bytes32 lhs, bytes32 rhs, bytes1 scalarByte) external returns (bytes32);
    function fheIfThenElse(bytes32 control, bytes32 ifTrue, bytes32 ifFalse) external returns (bytes32);
    function trivialEncrypt(uint256 ct, uint8 toType) external returns (bytes32);
}

interface IACLHost {
    function allow(bytes32 handle, address account) external;
    function allowTransient(bytes32 handle, address account) external;
    function isAllowed(bytes32 handle, address account) external view returns (bool);
}

interface IERC7984ConfidentialToken {
    function confidentialTransfer(address to, euint64 encryptedAmount) external returns (euint64 transferred);
    function confidentialBalanceOf(address account) external view returns (euint64);
}

/// @title ZamaVeilTreasury
/// @notice Confidential Onchain Finance Escrow & Homomorphic Budget Vault on BSC Testnet (Chain ID 97).
///         Key FHE privacy primitives:
///         1) Encrypted budget cap & milestone amounts stored exclusively as `euint64` ciphertext handles
///         2) Branch-free homomorphic clamping (`fheLe` + `fheIfThenElse`) so observers cannot infer
///            whether an invoice exceeded budget or was settled for zero
///         3) Strict `BNB_ACL_HOST` selective disclosure granting decryption rights ONLY to
///            (treasurer, recipient, optional compliance auditor) — never to the public
///         4) Native ERC-7984 `cUSDCMock` (`0xbD875FBC...`) confidential settlement
contract ZamaVeilTreasury {
    address public constant BNB_ACL_HOST = 0x9Adac873Ae2f737AF011f0778305Cff0B220ac36;
    address public constant BNB_FHEVM_EXECUTOR = 0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08;
    address public constant BNB_KMS_VERIFIER = 0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB;
    address public constant BNB_INPUT_VERIFIER = 0xDd378841F0125656b97818d9d371e1027Df4c424;
    address public constant BNB_HCU_LIMIT = 0x7bDfa66E82659de3e47C6bc69E97B82f7142441E;
    address public constant CUSDC_MOCK = 0xbD875FBC6048461f703691793049Da082CeF9e78;

    uint8 private constant EUINT64_TYPE = 5;

    address public immutable treasurer;
    address public immutable auditor;
    address public immutable confidentialToken;

    euint64 private encryptedRemainingBudget;
    uint256 public nextMilestoneId;

    struct ConfidentialMilestone {
        address recipient;
        bytes32 invoiceHash;
        euint64 encryptedRequestedAmount;
        euint64 encryptedSettledAmount;
        bool settled;
    }

    mapping(uint256 => ConfidentialMilestone) public milestones;

    event ConfidentialBudgetFunded(address indexed treasurer, bytes32 budgetHandle);
    event ConfidentialMilestoneCreated(
        uint256 indexed milestoneId,
        address indexed recipient,
        bytes32 indexed invoiceHash,
        bytes32 encryptedAmountHandle
    );
    event ConfidentialMilestoneSettled(
        uint256 indexed milestoneId,
        address indexed recipient,
        bytes32 settledHandle
    );

    error NotTreasurer(address caller);
    error AlreadySettled(uint256 milestoneId);
    error InvalidRecipient();

    modifier onlyTreasurer() {
        if (msg.sender != treasurer) revert NotTreasurer(msg.sender);
        _;
    }

    constructor(address auditor_, address confidentialToken_) {
        treasurer = msg.sender;
        auditor = auditor_;
        confidentialToken = confidentialToken_ == address(0) ? CUSDC_MOCK : confidentialToken_;
        bytes32 zeroHandle = IFHEExecutor(BNB_FHEVM_EXECUTOR).trivialEncrypt(0, EUINT64_TYPE);
        encryptedRemainingBudget = euint64.wrap(zeroHandle);
        IACLHost(BNB_ACL_HOST).allow(zeroHandle, address(this));
        IACLHost(BNB_ACL_HOST).allow(zeroHandle, msg.sender);
    }

    /// @notice Top up the encrypted remaining treasury budget using an encrypted input proof.
    function fundConfidentialBudget(
        bytes32 encryptedDeltaHandle,
        bytes calldata inputProof
    ) external onlyTreasurer {
        bytes32 verifiedDelta = IFHEExecutor(BNB_FHEVM_EXECUTOR).verifyCiphertext(
            encryptedDeltaHandle,
            msg.sender,
            inputProof,
            EUINT64_TYPE
        );
        bytes32 updated = IFHEExecutor(BNB_FHEVM_EXECUTOR).fheAdd(
            euint64.unwrap(encryptedRemainingBudget),
            verifiedDelta,
            0x00
        );
        encryptedRemainingBudget = euint64.wrap(updated);

        IACLHost(BNB_ACL_HOST).allow(updated, address(this));
        IACLHost(BNB_ACL_HOST).allow(updated, treasurer);
        if (auditor != address(0)) {
            IACLHost(BNB_ACL_HOST).allow(updated, auditor);
        }
        emit ConfidentialBudgetFunded(msg.sender, updated);
    }

    /// @notice Create an encrypted contractor milestone without revealing the payout amount on-chain.
    function createConfidentialMilestone(
        address recipient,
        bytes32 invoiceHash,
        bytes32 encryptedAmountHandle,
        bytes calldata inputProof
    ) external onlyTreasurer returns (uint256 milestoneId) {
        if (recipient == address(0)) revert InvalidRecipient();

        bytes32 verifiedAmount = IFHEExecutor(BNB_FHEVM_EXECUTOR).verifyCiphertext(
            encryptedAmountHandle,
            msg.sender,
            inputProof,
            EUINT64_TYPE
        );

        milestoneId = ++nextMilestoneId;
        milestones[milestoneId] = ConfidentialMilestone({
            recipient: recipient,
            invoiceHash: invoiceHash,
            encryptedRequestedAmount: euint64.wrap(verifiedAmount),
            encryptedSettledAmount: euint64.wrap(bytes32(0)),
            settled: false
        });

        IACLHost(BNB_ACL_HOST).allow(verifiedAmount, address(this));
        IACLHost(BNB_ACL_HOST).allow(verifiedAmount, treasurer);
        IACLHost(BNB_ACL_HOST).allow(verifiedAmount, recipient);
        if (auditor != address(0)) {
            IACLHost(BNB_ACL_HOST).allow(verifiedAmount, auditor);
        }

        emit ConfidentialMilestoneCreated(milestoneId, recipient, invoiceHash, verifiedAmount);
    }

    /// @notice Settle a milestone using branch-free FHE clamping (`fheLe` + `fheIfThenElse`):
    ///         if `requested <= remainingBudget`, pays `requested` in ERC-7984 `cUSDCMock`;
    ///         otherwise pays encrypted `0` — leaking ZERO information about budget exhaustion!
    function settleMilestoneConfidential(uint256 milestoneId) external onlyTreasurer {
        ConfidentialMilestone storage m = milestones[milestoneId];
        if (m.recipient == address(0)) revert InvalidRecipient();
        if (m.settled) revert AlreadySettled(milestoneId);

        bytes32 req = euint64.unwrap(m.encryptedRequestedAmount);
        bytes32 rem = euint64.unwrap(encryptedRemainingBudget);
        bytes32 zero = IFHEExecutor(BNB_FHEVM_EXECUTOR).trivialEncrypt(0, EUINT64_TYPE);

        bytes32 withinBudget = IFHEExecutor(BNB_FHEVM_EXECUTOR).fheLe(req, rem, 0x00);
        bytes32 payoutHandle = IFHEExecutor(BNB_FHEVM_EXECUTOR).fheIfThenElse(withinBudget, req, zero);
        bytes32 nextRemaining = IFHEExecutor(BNB_FHEVM_EXECUTOR).fheSub(rem, payoutHandle, 0x00);

        encryptedRemainingBudget = euint64.wrap(nextRemaining);
        m.encryptedSettledAmount = euint64.wrap(payoutHandle);
        m.settled = true;

        IACLHost(BNB_ACL_HOST).allow(nextRemaining, address(this));
        IACLHost(BNB_ACL_HOST).allow(nextRemaining, treasurer);
        IACLHost(BNB_ACL_HOST).allow(payoutHandle, address(this));
        IACLHost(BNB_ACL_HOST).allow(payoutHandle, treasurer);
        IACLHost(BNB_ACL_HOST).allow(payoutHandle, m.recipient);
        IACLHost(BNB_ACL_HOST).allowTransient(payoutHandle, confidentialToken);
        if (auditor != address(0)) {
            IACLHost(BNB_ACL_HOST).allow(nextRemaining, auditor);
            IACLHost(BNB_ACL_HOST).allow(payoutHandle, auditor);
        }

        IERC7984ConfidentialToken(confidentialToken).confidentialTransfer(
            m.recipient,
            euint64.wrap(payoutHandle)
        );

        emit ConfidentialMilestoneSettled(milestoneId, m.recipient, payoutHandle);
    }

    /// @notice Returns the opaque ciphertext handle for the remaining budget (readable ONLY via ACL + KMS).
    function getEncryptedRemainingBudget() external view returns (euint64) {
        return encryptedRemainingBudget;
    }
}
