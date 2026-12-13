// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// Minimal ERC-20 for tests only (6 decimals, like USDG).
contract TestToken {
    event Transfer(address indexed from, address indexed to, uint256 value);
    mapping(address => uint256) public balanceOf;
    string public constant symbol = "tUSDG";
    uint8 public constant decimals = 6;
    function mint(address to, uint256 a) external { balanceOf[to] += a; emit Transfer(address(0), to, a); }
    function transfer(address to, uint256 a) external returns (bool) {
        balanceOf[msg.sender] -= a;
        balanceOf[to] += a;
        emit Transfer(msg.sender, to, a);
        return true;
    }
}
