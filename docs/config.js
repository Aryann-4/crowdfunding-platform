/*
 * FundChain runtime configuration.
 *
 * The UI can run in two modes:
 *   1. Simulation mode (default when no wallet/contract is active) — the original
 *      browser-only demo with simulated ETH/USDC balances in localStorage.
 *   2. On-chain mode — a real EIP-1193 wallet signs transactions against the
 *      CrowdfundingPlatform contract on the connected network.
 *
 * To deploy a contract, see README ("Interactive Demo dApp"). After deploying,
 * either paste the contract address in the wallet dialog, set contractAddress
 * for the network below, or point the page at a deployment without editing
 * this file:
 *
 *   https://.../?contract=0xYourContractAddress
 *
 * Resolution order after a wallet connects: ?contract= query parameter, then
 * the address saved from the wallet dialog for that chain ID, then the
 * contractAddress configured below for that chain.
 *
 * Local Anvil note: the default Foundry deployment from account #0 (nonce 0)
 * lands at 0x5FbDB2315678afecb367f032d93F642f64180aa3 on chain 31337, which is
 * the preconfigured local contract.
 */
window.FUNDCHAIN_CONFIG = {
  defaultChainId: 31337,
  chains: {
    31337: {
      name: "Anvil Localhost",
      shortName: "Localhost",
      rpcUrls: ["http://127.0.0.1:8545"],
      explorerUrl: "",
      nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
      contractAddress: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      // Optional ERC-20 suggestions shown in the launch form.
      tokens: [],
    },
    11155111: {
      name: "Sepolia",
      shortName: "Sepolia",
      rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
      explorerUrl: "https://sepolia.etherscan.io",
      nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
      // Deployed on Ethereum Sepolia on 2026-12-22.
      contractAddress: "0x88e679d42190f06f184754051d709d0f2832c36D",
      tokens: [
        // { symbol: "USDC", address: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238", decimals: 6 },
      ],
    },
    84532: {
      name: "Base Sepolia",
      shortName: "Base Sepolia",
      rpcUrls: ["https://sepolia.base.org"],
      explorerUrl: "https://sepolia.basescan.org",
      nativeCurrency: { name: "Base Sepolia Ether", symbol: "ETH", decimals: 18 },
      // Paste your Base Sepolia deployment address here (or use the wallet dialog).
      // No contract is deployed at a default address on this chain.
      contractAddress: "",
      tokens: [
        // Circle test USDC on Base Sepolia (verified symbol "USDC", 6 decimals).
        // { symbol: "USDC", address: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", decimals: 6 },
      ],
    },
  },
};
