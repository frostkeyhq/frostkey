// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;
/// Test only: a target that tries to call back into the vault while a signed call is running.
contract Reenter {
    bytes public payload;
    bool public reverted;
    function arm(bytes calldata p) external { payload = p; }
    receive() external payable {
        (bool ok, ) = msg.sender.call(payload);
        reverted = !ok;
    }
}
