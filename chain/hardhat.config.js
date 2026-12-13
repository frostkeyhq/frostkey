require("@nomicfoundation/hardhat-chai-matchers");
const accounts = process.env.DEPLOYER_KEY ? [process.env.DEPLOYER_KEY] : [];
module.exports = {
  solidity: { version: "0.8.24", settings: { optimizer: { enabled: true, runs: 10000 }, evmVersion: "shanghai" } },
  networks: {
    hardhat: process.env.FORK === "1"
      ? { chainId: 4663, forking: { url: process.env.RPC || "https://rpc.mainnet.chain.robinhood.com" }, blockGasLimit: 1_000_000_000 }
      : { blockGasLimit: 1_000_000_000 },
    local: { url: "http://127.0.0.1:8546", chainId: 4663 },
    robinhood: { url: process.env.RPC || "https://rpc.mainnet.chain.robinhood.com", chainId: 4663, accounts },
  },
};
