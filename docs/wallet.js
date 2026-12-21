/*
 * FundChain wallet connection helpers.
 *
 * Discovers injected EIP-1193 wallets (MetaMask, Coinbase Wallet, Brave, Rabby,
 * etc.) using EIP-6963 announcements and falls back to window.ethereum. All
 * signing happens in the user's wallet; the dApp never sees a private key.
 */
(function () {
  "use strict";

  const announced = new Map();
  const subscriptions = new WeakMap();
  let onChange = function () {};

  function remember(detail) {
    if (!detail || !detail.provider || !detail.info) return;
    const info = detail.info;
    const key = info.uuid || info.rdns || info.name || "wallet";
    if (announced.has(key) && announced.get(key).provider === detail.provider) return;
    announced.set(key, { info, provider: detail.provider });
    try {
      onChange();
    } catch (error) {
      /* Listener errors must not break wallet discovery. */
    }
  }

  window.addEventListener("eip6963:announceProvider", (event) => remember(event.detail));
  window.dispatchEvent(new Event("eip6963:requestProvider"));

  function listProviders() {
    const list = [];
    for (const entry of announced.values()) {
      const info = entry.info || {};
      list.push({
        id: info.uuid || info.rdns || info.name || "wallet",
        name: info.name || "Browser wallet",
        rdns: info.rdns || "",
        icon: info.icon || "",
        provider: entry.provider,
      });
    }
    const injected = typeof window !== "undefined" ? window.ethereum : undefined;
    if (injected && typeof injected.request === "function") {
      if (!list.some((item) => item.provider === injected)) {
        list.push({
          id: "injected",
          name: injected.isMetaMask ? "MetaMask" : "Browser wallet",
          rdns: "injected",
          icon: "",
          provider: injected,
        });
      }
    }
    // Some legacy wallets inject an array of providers.
    if (injected && Array.isArray(injected.providers)) {
      for (const candidate of injected.providers) {
        if (!candidate || typeof candidate.request !== "function") continue;
        if (list.some((item) => item.provider === candidate)) continue;
        list.push({
          id: "injected-provider",
          name: candidate.isMetaMask ? "MetaMask" : "Browser wallet",
          rdns: "injected",
          icon: "",
          provider: candidate,
        });
      }
    }
    return list;
  }

  function setOnChange(handler) {
    onChange = typeof handler === "function" ? handler : function () {};
  }

  async function requestAccounts(provider) {
    if (!provider || typeof provider.request !== "function") throw new Error("This wallet does not support EIP-1193 requests.");
    const accounts = await provider.request({ method: "eth_requestAccounts" });
    if (!Array.isArray(accounts) || !accounts[0]) throw new Error("The wallet did not return an account.");
    return accounts[0];
  }

  async function connect(provider) {
    const address = await requestAccounts(provider);
    const chainIdHex = await provider.request({ method: "eth_chainId" });
    const chainId = Number.parseInt(chainIdHex, 16);
    if (!Number.isFinite(chainId)) throw new Error("The wallet returned an invalid chain ID.");
    return { address, chainId };
  }

  function subscribe(provider, handlers) {
    if (!provider || typeof provider.on !== "function") return;
    if (subscriptions.has(provider)) {
      subscriptions.get(provider).handlers = handlers || {};
      return;
    }
    const state = { handlers: handlers || {} };
    subscriptions.set(provider, state);
    provider.on("accountsChanged", (accounts) => {
      if (state.handlers.onAccountsChanged) state.handlers.onAccountsChanged(Array.isArray(accounts) ? accounts : []);
    });
    provider.on("chainChanged", (chainIdHex) => {
      if (state.handlers.onChainChanged) state.handlers.onChainChanged(chainIdHex);
    });
    provider.on("disconnect", (error) => {
      if (state.handlers.onDisconnect) state.handlers.onDisconnect(error);
    });
  }

  async function switchChain(provider, chainId, chainConfig) {
    if (!provider || typeof provider.request !== "function") throw new Error("No wallet provider is available.");
    if (!chainConfig) throw new Error("This network is not configured in docs/config.js.");
    const hexChainId = "0x" + Number(chainId).toString(16);
    try {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexChainId }] });
    } catch (error) {
      const code = error && error.code;
      const message = String((error && error.message) || "");
      const unknownChain = code === 4902 || (code === -32603 && /unrecognized|unknown|not found|add/i.test(message));
      if (!unknownChain) throw error;
      const params = {
        chainId: hexChainId,
        chainName: chainConfig.name,
        nativeCurrency: chainConfig.nativeCurrency,
        rpcUrls: chainConfig.rpcUrls,
      };
      if (chainConfig.explorerUrl) params.blockExplorerUrls = [chainConfig.explorerUrl];
      await provider.request({ method: "wallet_addEthereumChain", params: [params] });
    }
  }

  async function revoke(provider) {
    if (!provider || typeof provider.request !== "function") return;
    try {
      await provider.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
    } catch (error) {
      /* Not every wallet supports wallet_revokePermissions; local disconnect still applies. */
    }
  }

  window.FundChainWallet = {
    listProviders,
    setOnChange,
    connect,
    subscribe,
    switchChain,
    revoke,
  };
})();
