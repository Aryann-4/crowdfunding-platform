/*
 * FundChain low-level chain helpers.
 *
 * A dependency-free ABI coder for the static signatures used by the dApp plus
 * small JSON-RPC wrappers around an EIP-1193 provider. No external library or
 * CDN is required, so the site works offline and stays GitHub Pages friendly.
 */
(function () {
  "use strict";

  const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
  const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

  const SELECTORS = {
    launch: "0xa288040d",
    cancel: "0x40e58ee5",
    pledge: "0xfde327be",
    unpledge: "0x711853ab",
    claim: "0x379607f5",
    refund: "0x278ecde1",
    getCampaign: "0x5598f8cc",
    campaignCount: "0x7274e30d",
    pledgedAmount: "0xaa4fb63a",
    platformFeeBps: "0x22dcd13e",
    feeRecipient: "0x46904840",
    owner: "0x8da5cb5b",
    balanceOf: "0x70a08231",
    allowance: "0xdd62ed3e",
    approve: "0x095ea7b3",
    decimals: "0x313ce567",
    symbol: "0x95d89b41",
    transfer: "0xa9059cbb",
    transferFrom: "0x23b872dd",
  };

  const CUSTOM_ERRORS = {
    "0x6ff36e16": "Campaign not found on this contract.",
    "0x93687c0b": "Only the campaign creator can do that.",
    "0xd910cbdf": "The campaign has already started; it can no longer be canceled.",
    "0x1438aa93": "This campaign was already canceled.",
    "0x433528b6": "This campaign is not active. Pledging is only open between its start time and deadline.",
    "0x9cb6acb6": "This action is only available after the campaign deadline.",
    "0x78c754c9": "The funding goal has not been reached.",
    "0x8cb8251e": "The goal was reached, so refunds are not available. The creator claims the funds instead.",
    "0x646cf558": "The creator has already claimed this campaign's funds.",
    "0x2c5211c6": "Invalid amount. Enter a positive amount within the allowed limits.",
    "0xb290253c": "The start time is in the past.",
    "0x38af65f7": "The end time must be after the start time.",
    "0x76166401": "A campaign can run for at most 90 days.",
    "0xc1ab6dc1": "The token address is not a deployed contract.",
    "0x8bff87cf": "Platform fee cannot exceed 5%.",
    "0x768dc598": "Fee recipient cannot be the zero address.",
    "0x90b8ec18": "The ETH transfer failed — the recipient may not accept ETH.",
    "0x161a0f06": "Direct ETH transfers are not accepted. Use the pledge function.",
  };

  function isAddress(value) {
    return typeof value === "string" && ADDRESS_RE.test(value);
  }

  function sameAddress(a, b) {
    return typeof a === "string" && typeof b === "string" && a.toLowerCase() === b.toLowerCase();
  }

  function strip0x(hex) {
    return String(hex || "").replace(/^0x/i, "");
  }

  function encUint(value) {
    let n;
    try {
      n = BigInt(value);
    } catch (error) {
      throw new Error("Invalid integer value.");
    }
    if (n < 0n) throw new Error("Negative integers cannot be ABI-encoded.");
    return n.toString(16).padStart(64, "0");
  }

  function encAddress(address) {
    if (!isAddress(address)) throw new Error("Invalid address.");
    return address.slice(2).toLowerCase().padStart(64, "0");
  }

  function encodeCall(selector, args) {
    return selector + (args || []).map((arg) => encUint(arg)).join("");
  }

  function calldataFor(selector, args, addressArgIndexes) {
    const addressIndexes = new Set(addressArgIndexes || []);
    return selector + (args || []).map((arg, index) => (addressIndexes.has(index) ? encAddress(arg) : encUint(arg))).join("");
  }

  function encodeLaunch(token, goal, startAt, endAt) {
    return calldataFor(SELECTORS.launch, [token, goal, startAt, endAt], [0]);
  }
  function encodeCancel(id) {
    return encodeCall(SELECTORS.cancel, [id]);
  }
  function encodePledge(id, amount) {
    return encodeCall(SELECTORS.pledge, [id, amount]);
  }
  function encodeUnpledge(id, amount) {
    return encodeCall(SELECTORS.unpledge, [id, amount]);
  }
  function encodeClaim(id) {
    return encodeCall(SELECTORS.claim, [id]);
  }
  function encodeRefund(id) {
    return encodeCall(SELECTORS.refund, [id]);
  }
  function encodeBalanceOf(address) {
    return calldataFor(SELECTORS.balanceOf, [address], [0]);
  }
  function encodeAllowance(owner, spender) {
    return calldataFor(SELECTORS.allowance, [owner, spender], [0, 1]);
  }
  function encodeApprove(spender, amount) {
    return calldataFor(SELECTORS.approve, [spender, amount], [0]);
  }
  function encodeTransfer(to, amount) {
    return calldataFor(SELECTORS.transfer, [to, amount], [0]);
  }
  function encodePledgedAmount(id, account) {
    return calldataFor(SELECTORS.pledgedAmount, [id, account], [1]);
  }
  function encodeGetCampaign(id) {
    return encodeCall(SELECTORS.getCampaign, [id]);
  }

  function wordAt(hex, index) {
    const clean = strip0x(hex);
    const start = index * 64;
    const word = clean.slice(start, start + 64);
    if (word.length !== 64) throw new Error("Invalid ABI return data.");
    return word;
  }

  function decodeUint(hex, index) {
    return BigInt("0x" + wordAt(hex, index || 0));
  }

  function decodeAddress(hex, index) {
    return "0x" + wordAt(hex, index || 0).slice(24);
  }

  function decodeBool(hex, index) {
    return decodeUint(hex, index) !== 0n;
  }

  function decodeString(hex) {
    const clean = strip0x(hex);
    if (!clean) throw new Error("Empty return data.");
    const offset = Number(BigInt("0x" + clean.slice(0, 64)));
    if (!Number.isFinite(offset) || offset < 0 || offset % 32 !== 0) throw new Error("Invalid ABI string offset.");
    const start = offset * 2;
    const lengthWord = clean.slice(start, start + 64);
    if (lengthWord.length !== 64) throw new Error("Invalid ABI string length.");
    const length = Number(BigInt("0x" + lengthWord));
    const body = clean.slice(start + 64, start + 64 + length * 2);
    if (body.length !== length * 2) throw new Error("Truncated ABI string.");
    const bytes = new Uint8Array(length);
    for (let i = 0; i < length; i += 1) bytes[i] = parseInt(body.slice(i * 2, i * 2 + 2), 16);
    return new TextDecoder().decode(bytes);
  }

  function decodeStringOrBytes32(hex) {
    const clean = strip0x(hex);
    if (!clean) throw new Error("Empty return data.");
    try {
      const offset = BigInt("0x" + clean.slice(0, 64));
      if (offset === 32n) {
        const value = decodeString(hex);
        if (value) return value;
      }
    } catch (error) {
      /* Fall through to bytes32 decoding. */
    }
    const word = clean.slice(0, 64);
    const bytes = [];
    for (let i = 0; i < 32; i += 1) {
      const byte = parseInt(word.slice(i * 2, i * 2 + 2), 16);
      if (byte === 0) break;
      bytes.push(byte);
    }
    return new TextDecoder().decode(new Uint8Array(bytes));
  }

  function decodeCampaign(hex) {
    return {
      creator: decodeAddress(hex, 0),
      token: decodeAddress(hex, 1),
      goal: decodeUint(hex, 2),
      pledged: decodeUint(hex, 3),
      startAt: decodeUint(hex, 4),
      endAt: decodeUint(hex, 5),
      claimed: decodeBool(hex, 6),
      canceled: decodeBool(hex, 7),
    };
  }

  /* ---------------------------------------------------------------------- */
  /* Decimal-unit parsing and formatting                                     */
  /* ---------------------------------------------------------------------- */

  function expandDecimalString(input) {
    let value = String(input).trim();
    if (/^[+-]?\.?\d/.test(value) === false) throw new Error("Enter a valid number.");
    value = value.replace(/^\+/, "");
    if (!/[eE]/.test(value)) return value;
    const match = /^(-?)(\d*)(?:\.(\d*))?[eE]([+-]?\d+)$/.exec(value);
    if (!match) throw new Error("Enter a valid number.");
    const sign = match[1];
    const whole = match[2] || "";
    const fraction = match[3] || "";
    const exponent = Number(match[4]);
    if (!Number.isInteger(exponent) || Math.abs(exponent) > 100) throw new Error("Number is too large or too small.");
    const digits = whole + fraction;
    const decimalPosition = whole.length + exponent;
    let result;
    if (decimalPosition <= 0) result = "0." + "0".repeat(-decimalPosition) + digits;
    else if (decimalPosition >= digits.length) result = digits + "0".repeat(decimalPosition - digits.length);
    else result = digits.slice(0, decimalPosition) + "." + digits.slice(decimalPosition);
    return sign + result;
  }

  /**
   * Converts a human decimal string such as "1.5" into the token's smallest
   * unit, rejecting excess precision instead of silently rounding.
   */
  function parseUnits(value, decimals) {
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) throw new Error("Unsupported token decimals.");
    const expanded = expandDecimalString(value);
    if (!/^-?\d+(\.\d*)?$/.test(expanded) && !/^-?\.\d+$/.test(expanded)) throw new Error("Enter a valid number.");
    if (expanded.startsWith("-")) throw new Error("Amount must be positive.");
    const normalized = expanded.startsWith(".") ? "0" + expanded : expanded;
    const parts = normalized.split(".");
    const whole = parts[0] || "0";
    const fraction = parts[1] || "";
    if (fraction.length > decimals) throw new Error(`At most ${decimals} decimal place${decimals === 1 ? "" : "s"} allowed.`);
    const padded = (fraction + "0".repeat(decimals)).slice(0, decimals);
    return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded || "0");
  }

  /**
   * Formats a raw integer amount with trimmed trailing zeros and thousands separators.
   */
  function formatUnits(value, decimals, maxFraction) {
    let raw;
    try {
      raw = BigInt(value);
    } catch (error) {
      return "0";
    }
    const negative = raw < 0n;
    if (negative) raw = -raw;
    const digits = Number.isInteger(decimals) && decimals >= 0 ? decimals : 18;
    const base = 10n ** BigInt(digits);
    const whole = raw / base;
    let fraction = digits === 0 ? "" : (raw % base).toString().padStart(digits, "0");
    const limit = typeof maxFraction === "number" ? maxFraction : Math.min(digits, 4);
    if (limit < fraction.length) fraction = fraction.slice(0, Math.max(limit, 0));
    fraction = fraction.replace(/0+$/, "");
    const wholeText = whole.toLocaleString("en-US");
    return (negative ? "-" : "") + wholeText + (fraction ? "." + fraction : "");
  }

  function toHexQuantity(value) {
    const n = BigInt(value);
    return "0x" + n.toString(16);
  }

  /* ---------------------------------------------------------------------- */
  /* JSON-RPC helpers                                                        */
  /* ---------------------------------------------------------------------- */

  function requireProvider(provider) {
    if (!provider || typeof provider.request !== "function") throw new Error("No EIP-1193 wallet provider is available.");
  }

  async function rpc(provider, method, params) {
    requireProvider(provider);
    return provider.request({ method, params: params || [] });
  }

  async function ethCall(provider, to, data) {
    const result = await rpc(provider, "eth_call", [{ to, data }, "latest"]);
    if (typeof result !== "string" || result === "0x") {
      throw new Error("The contract returned no data. Check the contract and network.");
    }
    return result;
  }

  async function getCode(provider, address) {
    const result = await rpc(provider, "eth_getCode", [address, "latest"]);
    return typeof result === "string" ? result : "0x";
  }

  async function getCampaignCount(provider, contract) {
    return decodeUint(await ethCall(provider, contract, SELECTORS.campaignCount), 0);
  }

  async function getCampaign(provider, contract, id) {
    return decodeCampaign(await ethCall(provider, contract, encodeGetCampaign(id)));
  }

  async function getPledgedAmount(provider, contract, id, account) {
    return decodeUint(await ethCall(provider, contract, encodePledgedAmount(id, account)), 0);
  }

  async function getNativeBalance(provider, address) {
    const result = await rpc(provider, "eth_getBalance", [address, "latest"]);
    return BigInt(result);
  }

  async function getTokenBalance(provider, token, account) {
    return decodeUint(await ethCall(provider, token, encodeBalanceOf(account)), 0);
  }

  async function getAllowance(provider, token, owner, spender) {
    return decodeUint(await ethCall(provider, token, encodeAllowance(owner, spender)), 0);
  }

  async function getTokenInfo(provider, token) {
    if (!isAddress(token) || sameAddress(token, ZERO_ADDRESS)) throw new Error("Enter a valid ERC-20 token address.");
    const code = await getCode(provider, token);
    if (!code || code === "0x") throw new Error("No ERC-20 contract code found at that address on this network.");
    const [symbolResult, decimalsResult] = await Promise.allSettled([
      ethCall(provider, token, SELECTORS.symbol),
      ethCall(provider, token, SELECTORS.decimals),
    ]);
    let symbol = "TOKEN";
    if (symbolResult.status === "fulfilled") {
      try {
        const decoded = decodeStringOrBytes32(symbolResult.value).replace(/[^\x20-\x7E]/g, "").trim();
        if (decoded) symbol = decoded.slice(0, 12);
      } catch (error) {
        /* Keep fallback symbol. */
      }
    }
    let decimals = 18;
    if (decimalsResult.status === "fulfilled") {
      try {
        const decoded = Number(decodeUint(decimalsResult.value, 0));
        if (Number.isInteger(decoded) && decoded >= 0 && decoded <= 36) decimals = decoded;
      } catch (error) {
        /* Keep fallback decimals. */
      }
    }
    return { symbol, decimals };
  }

  /* ---------------------------------------------------------------------- */
  /* Transactions and errors                                                 */
  /* ---------------------------------------------------------------------- */

  function findRevertData(value, depth) {
    const level = depth || 0;
    if (!value || level > 5) return null;
    if (typeof value === "string") {
      return /^0x[0-9a-fA-F]{8,}$/.test(value) ? value : null;
    }
    if (typeof value !== "object") return null;
    const direct = value.data;
    if (typeof direct === "string") {
      const found = findRevertData(direct, level + 1);
      if (found) return found;
    }
    for (const key of ["originalError", "error", "info", "cause", "revert"]) {
      if (value[key]) {
        const found = findRevertData(value[key], level + 1);
        if (found) return found;
      }
    }
    if (direct && typeof direct === "object") {
      for (const nested of Object.values(direct)) {
        const found = findRevertData(nested, level + 1);
        if (found) return found;
      }
    }
    return null;
  }

  function panicMessage(code) {
    const map = {
      "0x1": "The call ran out of gas.",
      "0x11": "Arithmetic overflow or underflow.",
      "0x12": "Division by zero.",
      "0x32": "Array index out of bounds.",
      "0x41": "Out of memory.",
    };
    return map[code] || `The contract panicked (code ${code}).`;
  }

  function errorMessage(error) {
    if (!error) return "Something went wrong.";
    if (error.code === 4001 || error.code === "ACTION_REJECTED" || /user rejected|user denied/i.test(error.message || "")) {
      return "Request rejected in your wallet.";
    }
    if (error.code === -32002) return "A wallet request is already pending. Open your wallet to continue.";
    const data = findRevertData(error, 0);
    if (data) {
      const clean = data.toLowerCase();
      if (clean.startsWith("0x08c379a0")) {
        try {
          return decodeString("0x" + clean.slice(10));
        } catch (decodeError) {
          /* Fall through. */
        }
      }
      if (clean.startsWith("0x4e487b71")) {
        try {
          return panicMessage("0x" + decodeUint("0x" + clean.slice(10), 0).toString(16));
        } catch (decodeError) {
          /* Fall through. */
        }
      }
      const selector = clean.slice(0, 10);
      if (CUSTOM_ERRORS[selector]) return CUSTOM_ERRORS[selector];
    }
    const raw = error.shortMessage || error.message || String(error);
    if (/execution reverted/i.test(raw)) return "The transaction would revert on-chain. Check the campaign state and amount.";
    if (/insufficient funds/i.test(raw)) return "Insufficient funds to pay for the amount plus gas.";
    return raw.length > 180 ? raw.slice(0, 180) + "…" : raw;
  }

  async function sendTransaction(provider, tx, onHash) {
    requireProvider(provider);
    if (!tx || !isAddress(tx.from) || !isAddress(tx.to)) throw new Error("Invalid transaction.");
    const request = { from: tx.from, to: tx.to, data: tx.data || "0x" };
    if (tx.value !== undefined && BigInt(tx.value) !== 0n) request.value = toHexQuantity(tx.value);

    // Estimate first so a reverting call surfaces its revert reason before the wallet prompt.
    await rpc(provider, "eth_estimateGas", [request]);

    const hash = await rpc(provider, "eth_sendTransaction", [request]);
    if (typeof hash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new Error("The wallet did not return a transaction hash.");
    if (typeof onHash === "function") onHash(hash);

    const deadline = Date.now() + 180000;
    while (Date.now() < deadline) {
      const receipt = await rpc(provider, "eth_getTransactionReceipt", [hash]);
      if (receipt) {
        if (receipt.status !== "0x1" && receipt.status !== 1) throw new Error("Transaction reverted on-chain.");
        return receipt;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error("Timed out waiting for the transaction to be mined.");
  }

  window.FundChainChain = {
    ZERO_ADDRESS,
    SELECTORS,
    CUSTOM_ERRORS,
    isAddress,
    sameAddress,
    encUint,
    encAddress,
    encodeLaunch,
    encodeCancel,
    encodePledge,
    encodeUnpledge,
    encodeClaim,
    encodeRefund,
    encodeApprove,
    encodeTransfer,
    encodeBalanceOf,
    encodeAllowance,
    encodePledgedAmount,
    encodeGetCampaign,
    decodeUint,
    decodeAddress,
    decodeBool,
    decodeString,
    decodeStringOrBytes32,
    decodeCampaign,
    parseUnits,
    formatUnits,
    toHexQuantity,
    rpc,
    ethCall,
    getCode,
    getCampaignCount,
    getCampaign,
    getPledgedAmount,
    getNativeBalance,
    getTokenBalance,
    getAllowance,
    getTokenInfo,
    sendTransaction,
    errorMessage,
  };
})();
