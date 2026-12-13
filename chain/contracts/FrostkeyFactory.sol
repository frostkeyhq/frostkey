// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {FrostkeyVault, IMLDSA65Verifier, ISLHDSA128sVerifier} from "./FrostkeyVault.sol";

/// @title FrostkeyFactory: creates Frostkey vaults on Robinhood Chain.
/// @notice One transaction stores the ML-DSA-65 key data (two data contracts at addresses derived from their contents)
///         and deploys the vault as an EIP-1167 clone of one immutable implementation. No admin, no upgrade, no fees.
///         The vault address is fixed by its keys and salt, so it can be computed (and funded) before it exists, and
///         nobody can create a vault at that address with different keys.
contract FrostkeyFactory {
    address public immutable implementation;
    IMLDSA65Verifier public immutable mldsa;
    ISLHDSA128sVerifier public immutable slhdsa;

    event VaultCreated(address indexed vault, bytes32 indexed pkHash, bytes32 recoveryKey, address dataA, address dataB);
    event KeyDataStored(address indexed data, uint256 length);

    constructor(IMLDSA65Verifier mldsa_, ISLHDSA128sVerifier slhdsa_) {
        mldsa = mldsa_;
        slhdsa = slhdsa_;
        implementation = address(new FrostkeyVault(mldsa_, slhdsa_));
    }

    /// @notice Store bytes as contract code (a STOP byte, then the data). Same data, same address; storing twice is free.
    function storeData(bytes calldata data) public returns (address a) {
        bytes memory init = _dataInit(data);
        a = _create2Address(keccak256(data), keccak256(init));
        if (a.code.length != 0) return a;
        bytes32 salt = keccak256(data);
        assembly ("memory-safe") {
            a := create2(0, add(init, 32), mload(init), salt)
        }
        require(a != address(0), "store");
        emit KeyDataStored(a, data.length);
    }

    function dataAddress(bytes calldata data) public view returns (address) {
        return _create2Address(keccak256(data), keccak256(_dataInit(data)));
    }

    /// @notice Store the key data (A and B from sdk/mldsa65.mjs) and create the vault, in one transaction.
    ///         Returns the existing vault if it was already created.
    function createWithKey(bytes calldata a, bytes calldata b, bytes32 pkHash, bytes32 recoveryKey, bytes32 salt) external returns (address vault) {
        address dA = storeData(a);
        address dB = storeData(b);
        bytes32 s = _salt(dA, dB, pkHash, recoveryKey, salt);
        vault = _create2Address(s, keccak256(_initCode()));
        if (vault.code.length != 0) return vault;
        bytes memory code = _initCode();
        assembly ("memory-safe") {
            vault := create2(0, add(code, 32), mload(code), s)
        }
        require(vault != address(0), "create2");
        FrostkeyVault(payable(vault)).initialize(dA, dB, pkHash, recoveryKey);
        emit VaultCreated(vault, pkHash, recoveryKey, dA, dB);
    }

    /// @notice The vault address for these keys. dataA/dataB = dataAddress(a), dataAddress(b).
    function predict(address dataA, address dataB, bytes32 pkHash, bytes32 recoveryKey, bytes32 salt) external view returns (address) {
        return _create2Address(_salt(dataA, dataB, pkHash, recoveryKey, salt), keccak256(_initCode()));
    }

    function _salt(address dA, address dB, bytes32 pkHash, bytes32 recoveryKey, bytes32 salt) private pure returns (bytes32) {
        return keccak256(abi.encode(dA, dB, pkHash, recoveryKey, salt));
    }

    function _dataInit(bytes calldata data) private pure returns (bytes memory) {
        return abi.encodePacked(hex"61", uint16(data.length + 1), hex"80600a3d393df300", data);
    }

    function _initCode() private view returns (bytes memory) {
        return abi.encodePacked(hex"3d602d80600a3d3981f3363d3d373d3d3d363d73", implementation, hex"5af43d82803e903d91602b57fd5bf3");
    }

    function _create2Address(bytes32 s, bytes32 initHash) private view returns (address) {
        return address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), address(this), s, initHash)))));
    }
}
