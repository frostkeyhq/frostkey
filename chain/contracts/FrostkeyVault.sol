// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface IMLDSA65Verifier {
    function verify(bytes calldata m, bytes calldata ctx, bytes calldata sig, address dataA, address dataB) external view returns (bool);
}

interface ISLHDSA128sVerifier {
    function verify(bytes calldata m, bytes calldata ctx, bytes calldata sig, bytes32 pk) external view returns (bool);
}

/// @title FrostkeyVault: a smart account that moves funds only with an ML-DSA-65 (FIPS 204) signature.
/// @notice There is no owner address, no admin and no upgrade. The vault holds ETH, ERC-20, ERC-721 and ERC-1155.
///         Anyone may submit a transaction (a relayer or any wallet paying gas); only a valid post-quantum signature
///         makes it run.
///         - Primary key: ML-DSA-65. Its public-key data lives in two data contracts (dataA, dataB) checked by the
///           shared MLDSA65Verifier; pkHash = keccak256(public key).
///         - Recovery key: SLH-DSA-SHA2-128s (FIPS 205), 32-byte public key. It can replace the primary key at once,
///           for the day lattice signatures are no longer trusted.
/// @dev The signed digests are exactly the ones lib/engine/keys.ts produces:
///      intent   keccak256(abi.encode(keccak256("FROSTKEY_V1_TX"), chainId, vault, nonce, policyVersion, to, value, keccak256(data)))
///               signed with ML-DSA-65 under context "FROSTKEY_V1_TX"
///      rotation keccak256(abi.encode(keccak256("FROSTKEY_V1_ROTATE"), vault, commitment, policyVersion))
///               signed with SLH-DSA (empty context), commitment = keccak256(abi.encode(pkHash, dataA, dataB))
///      Every key change bumps policyVersion, which voids every signature made before it.
contract FrostkeyVault {
    bytes public constant TX_CONTEXT = "FROSTKEY_V1_TX";
    bytes32 public constant TX_TYPEHASH = keccak256("FROSTKEY_V1_TX");
    bytes32 public constant ROTATE_TYPEHASH = keccak256("FROSTKEY_V1_ROTATE");

    IMLDSA65Verifier public immutable mldsa;
    ISLHDSA128sVerifier public immutable slhdsa;

    address public dataA;
    address public dataB;
    bytes32 public pkHash;
    bytes32 public recoveryKey;
    uint256 public nonce;
    uint256 public policyVersion;

    bool private _initialized;
    uint256 private _entered;

    event Initialized(bytes32 pkHash, bytes32 recoveryKey);
    event Executed(uint256 indexed nonce, address indexed to, uint256 value, bytes32 digest);
    event PrimaryKeyChanged(bytes32 pkHash, address dataA, address dataB, uint256 policyVersion, bool byRecovery);
    event RecoveryKeyChanged(bytes32 recoveryKey, uint256 policyVersion);
    event Received(address indexed from, uint256 value);

    error AlreadyInitialized();
    error BadSignature();
    error OnlySelf();
    error Reentrancy();
    error CallFailed(bytes reason);

    modifier onlySelf() {
        if (msg.sender != address(this)) revert OnlySelf();
        _;
    }

    modifier nonReentrant() {
        if (_entered == 1) revert Reentrancy();
        _entered = 1;
        _;
        _entered = 0;
    }

    constructor(IMLDSA65Verifier mldsa_, ISLHDSA128sVerifier slhdsa_) {
        mldsa = mldsa_;
        slhdsa = slhdsa_;
        _initialized = true; // the implementation itself can never be initialized; only its clones can
    }

    /// @notice Called once by the factory in the same transaction that creates the clone.
    function initialize(address dataA_, address dataB_, bytes32 pkHash_, bytes32 recoveryKey_) external {
        if (_initialized) revert AlreadyInitialized();
        _initialized = true;
        (dataA, dataB, pkHash, recoveryKey) = (dataA_, dataB_, pkHash_, recoveryKey_);
        policyVersion = 1;
        emit Initialized(pkHash_, recoveryKey_);
    }

    // ------------------------------------------------------------------ primary key

    /// @notice The digest the primary key signs for the next transaction.
    function intentDigest(address to, uint256 value, bytes calldata data) public view returns (bytes32) {
        return keccak256(abi.encode(TX_TYPEHASH, block.chainid, address(this), nonce, policyVersion, to, value, keccak256(data)));
    }

    /// @notice Run one call signed by the primary key. Anyone can submit it; the signature binds chain, vault, nonce,
    ///         policy version, target, value and calldata, so it runs once and exactly as signed.
    function execute(address to, uint256 value, bytes calldata data, bytes calldata sig) external nonReentrant returns (bytes memory) {
        bytes32 digest = intentDigest(to, value, data);
        if (!mldsa.verify(abi.encodePacked(digest), TX_CONTEXT, sig, dataA, dataB)) revert BadSignature();
        uint256 n = nonce++;
        (bool ok, bytes memory ret) = to.call{value: value}(data);
        if (!ok) revert CallFailed(ret);
        emit Executed(n, to, value, digest);
        return ret;
    }

    /// @notice Replace the primary key. Only through execute(), i.e. signed by the current primary key.
    function setPrimaryKey(address dataA_, address dataB_, bytes32 pkHash_) external onlySelf {
        _setPrimary(dataA_, dataB_, pkHash_, false);
    }

    /// @notice Replace the recovery key. Only through execute().
    function setRecoveryKey(bytes32 recoveryKey_) external onlySelf {
        recoveryKey = recoveryKey_;
        emit RecoveryKeyChanged(recoveryKey_, ++policyVersion);
    }

    // ------------------------------------------------------------------ recovery key

    /// @notice What the recovery key signs to move the vault to a new primary key.
    function rotationDigest(address dataA_, address dataB_, bytes32 pkHash_) public view returns (bytes32) {
        bytes32 commitment = keccak256(abi.encode(pkHash_, dataA_, dataB_));
        return keccak256(abi.encode(ROTATE_TYPEHASH, address(this), commitment, policyVersion));
    }

    /// @notice Replace the primary key with an SLH-DSA signature from the recovery key. Takes effect at once and voids
    ///         every pending primary-key signature (policyVersion goes up).
    function rotateWithRecovery(address dataA_, address dataB_, bytes32 pkHash_, bytes calldata sig) external nonReentrant {
        bytes32 digest = rotationDigest(dataA_, dataB_, pkHash_);
        if (!slhdsa.verify(abi.encodePacked(digest), "", sig, recoveryKey)) revert BadSignature();
        _setPrimary(dataA_, dataB_, pkHash_, true);
    }

    function _setPrimary(address dataA_, address dataB_, bytes32 pkHash_, bool byRecovery) private {
        (dataA, dataB, pkHash) = (dataA_, dataB_, pkHash_);
        emit PrimaryKeyChanged(pkHash_, dataA_, dataB_, ++policyVersion, byRecovery);
    }

    // ------------------------------------------------------------------ receiving

    receive() external payable {
        emit Received(msg.sender, msg.value);
    }

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }

    function onERC1155Received(address, address, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC1155Received.selector;
    }

    function onERC1155BatchReceived(address, address, uint256[] calldata, uint256[] calldata, bytes calldata) external pure returns (bytes4) {
        return this.onERC1155BatchReceived.selector;
    }

    function supportsInterface(bytes4 id) external pure returns (bool) {
        return id == 0x01ffc9a7 || id == 0x150b7a02 || id == 0x4e2312e0; // ERC-165, ERC-721 receiver, ERC-1155 receiver
    }
}
