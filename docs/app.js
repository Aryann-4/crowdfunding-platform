/*
 * FundChain dApp — interactive UI with two modes:
 *   1. Simulation mode (default): browser-only demo with simulated ETH/USDC
 *      balances in localStorage. No network calls and no real funds.
 *   2. On-chain mode: connect a real EIP-1193 browser wallet, point the page at
 *      a deployed CrowdfundingPlatform contract, and pledge with native ETH or
 *      any ERC-20 token held by the wallet (approve + pledge).
 */

const STORAGE_KEY = "fundchain-demo-v1";
const ONCHAIN_META_KEY = "fundchain-onchain-meta-v1";
const CONTRACT_STORAGE_PREFIX = "fundchain-contract-";
const WALLET_AUTO_KEY = "fundchain-wallet-auto-v1";
const MAX_ONCHAIN_CAMPAIGNS = 60;
const LAUNCH_START_BUFFER_SECONDS = 20;
const DAY = 24 * 60 * 60 * 1000;

const CHAIN_CONFIG = (window.FUNDCHAIN_CONFIG && window.FUNDCHAIN_CONFIG.chains) || {};
const Chain = window.FundChainChain;
const Wallet = window.FundChainWallet;
const ZERO_ADDRESS = (Chain && Chain.ZERO_ADDRESS) || "0x0000000000000000000000000000000000000000";

const PALETTES = {
  Climate: ["#2e5a4c", "#2e5a4c"],
  Health: ["#6b4f3f", "#6b4f3f"],
  Education: ["#34506b", "#34506b"],
  Media: ["#70483f", "#70483f"],
  Community: ["#5c5a32", "#5c5a32"],
  Technology: ["#2c3e50", "#2c3e50"],
  "On-chain": ["#2e5a4c", "#2e5a4c"],
};

const EMOJIS = {
  Climate: "sun",
  Health: "ambulance",
  Education: "grad",
  Media: "radio",
  Community: "handshake",
  Technology: "rocket",
  "On-chain": "rocket",
};

const EMOJI_FILES = {
  "☀️": "sun",
  "🦾": "arm",
  "📻": "radio",
  "🐠": "fish",
  "🎓": "grad",
  "🚑": "ambulance",
  "🚀": "rocket",
  "🤝": "handshake",
  "⚖️": "scales",
  "👛": "purse",
};

function emojiPath(value) {
  const file = EMOJI_FILES[value] || value || "rocket";
  return `assets/emoji/${file}.svg`;
}

const WALLET_OPTIONS = {
  "0xA14c...9C42": { address: "0xA14c...9C42", eth: 10, usdc: 25000 },
  "0x7B02...31E8": { address: "0x7B02...31E8", eth: 2.5, usdc: 5000 },
};

function makeSeed() {
  const now = Date.now();
  return [
    {
      id: "1",
      title: "Solar micro-grids for Kibera",
      category: "Climate",
      token: "ETH",
      goal: 45,
      pledged: 31.4,
      backers: 184,
      startAt: now - 5 * DAY,
      endAt: now + 9 * DAY,
      story:
        "Clean, community-owned power for 240 homes and 12 local businesses — built and maintained by Kibera residents.",
      emoji: "sun",
      creator: "0x7A3f...9F2c",
    },
    {
      id: "2",
      title: "Open-source prosthetic hand",
      category: "Health",
      token: "USDC",
      goal: 80000,
      pledged: 92400,
      backers: 612,
      startAt: now - 32 * DAY,
      endAt: now - 2 * DAY,
      story:
        "A fully documented, 3D-printed prosthetic with adaptive grip — free for clinics in low-resource regions.",
      emoji: "arm",
      creator: "0x91Bd...44Aa",
    },
    {
      id: "3",
      title: "Community radio for the Andes",
      category: "Media",
      token: "ETH",
      goal: 18,
      pledged: 6.2,
      backers: 47,
      startAt: now - 25 * DAY,
      endAt: now - 4 * DAY,
      story:
        "A solar-powered radio station connecting 38 remote villages with weather alerts, local news, and education.",
      emoji: "radio",
      creator: "0x3C8e...71D0",
    },
    {
      id: "4",
      title: "Reef restoration drones",
      category: "Climate",
      token: "USDC",
      goal: 120000,
      pledged: 47500,
      backers: 238,
      startAt: now - 9 * DAY,
      endAt: now + 21 * DAY,
      story:
        "Autonomous drones that map, seed, and monitor coral reefs at ten times the speed of dive teams.",
      emoji: "fish",
      creator: "0xE52a...0B19",
    },
    {
      id: "5",
      title: "Learn-to-code scholarships",
      category: "Education",
      token: "ETH",
      goal: 60,
      pledged: 60,
      backers: 301,
      startAt: now - 31 * DAY,
      endAt: now - 1 * DAY,
      story:
        "Full scholarships, laptops, and mentorship for 120 first-generation students entering software careers.",
      emoji: "grad",
      creator: "0x6D1f...A8C4",
    },
    {
      id: "6",
      title: "Mobile clinic for rural Ghana",
      category: "Health",
      token: "USDC",
      goal: 50000,
      pledged: 12300,
      backers: 92,
      startAt: now - 10 * DAY,
      endAt: now + 4 * DAY,
      story:
        "A fully equipped clinic on wheels bringing maternal care and vaccinations to 14 communities every month.",
      emoji: "ambulance",
      creator: "0x8Fa0...2E77",
    },
  ];
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.campaigns) && parsed.campaigns.length) {
        return {
          campaigns: parsed.campaigns,
          pledges: parsed.pledges || {},
          wallet: parsed.wallet || null,
          filter: parsed.filter || "all",
        };
      }
    }
  } catch (error) {
    /* Fall back to fresh demo data. */
  }
  return { campaigns: makeSeed(), pledges: {}, wallet: null, filter: "all" };
}

let state = loadState();
let currentPledgeId = null;
let currentDetailId = null;
let pendingPledgeId = null;
let pendingLaunch = false;
let toastTimer = null;

/* On-chain mode state. While a real wallet session is active, `state` is a
 * view over `onchain.campaigns` and the simulation state is parked in
 * `simState` so switching back restores it untouched. */
let simState = null;
const onchain = {
  active: false,
  connecting: false,
  provider: null,
  providerKey: "",
  address: null,
  chainId: null,
  contract: null,
  campaigns: [],
  pledges: {},
  meta: {},
  tokenCache: {},
  tokenList: [],
  platformFeeBps: null,
  pledgeContext: null,
  loading: false,
  busy: false,
  autoRunning: false,
  loadedContract: "",
  providerChoices: [],
  lastTxHash: "",
  error: "",
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function save() {
  if (onchain.active) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    /* Ignore storage failures (private mode, etc.). */
  }
}

const NETWORK_LABELS = {
  1: "Ethereum Mainnet",
  8453: "Base",
  11155111: "Sepolia",
  84532: "Base Sepolia",
  31337: "Anvil Localhost",
};

function chainName(chainId) {
  const config = CHAIN_CONFIG[chainId];
  if (config) return config.name;
  return NETWORK_LABELS[Number(chainId)] || `Chain ${chainId}`;
}

function isZeroAddress(address) {
  return String(address || "").toLowerCase() === ZERO_ADDRESS;
}

function isStableSymbol(symbol) {
  return ["USDC", "USDT", "DAI", "TUSD"].includes(String(symbol || "").toUpperCase());
}

function explorerTxUrl(chainId, hash) {
  const base = CHAIN_CONFIG[chainId] && CHAIN_CONFIG[chainId].explorerUrl;
  return base && hash ? `${base.replace(/\/$/, "")}/tx/${hash}` : "";
}

function plainUnits(value, decimals, maxFraction) {
  try {
    return Chain.formatUnits(value, decimals, maxFraction).replaceAll(",", "");
  } catch (error) {
    return "0";
  }
}

/* On-chain campaign status must follow the chain's clock, not the browser's.
 * The latest block timestamp is anchored against performance.now() and then
 * advanced locally until the next refresh. */
const chainClock = { timestamp: 0, anchoredAt: 0 };

function chainNow() {
  if (!chainClock.timestamp) return Date.now();
  return chainClock.timestamp + Math.max(0, performance.now() - chainClock.anchoredAt);
}

function campaignNow(campaign) {
  return campaign && campaign.isOnchain && onchain.active ? chainNow() : Date.now();
}

async function refreshChainClock(provider) {
  try {
    const block = await Chain.rpc(provider, "eth_getBlockByNumber", ["latest", false]);
    const timestamp = Number.parseInt(block && block.timestamp, 16);
    if (Number.isFinite(timestamp) && timestamp > 0) {
      chainClock.timestamp = timestamp * 1000;
      chainClock.anchoredAt = performance.now();
    }
  } catch (error) {
    /* Keep the previous anchor; the browser clock is the last resort. */
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function shortAddress(address) {
  if (!address) return "0x...";
  if (address.includes("...")) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function statusOf(campaign) {
  const now = campaignNow(campaign);
  if (campaign.canceled) return "failed";
  if (now < campaign.startAt) return "upcoming";
  if (now <= campaign.endAt) return "live";
  return campaign.pledged >= campaign.goal ? "funded" : "failed";
}

function statusLabel(campaign) {
  if (campaign.canceled) return "Canceled";
  return {
    live: "Live",
    funded: "Funded",
    failed: "Missed",
    upcoming: "Upcoming",
  }[statusOf(campaign)];
}

function percent(campaign) {
  if (!campaign.goal) return 0;
  return Math.round((campaign.pledged / campaign.goal) * 100);
}

function formatEth(value) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(value);
}

function formatUsd(value) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function formatAmount(campaign, value) {
  if (campaign.token === "ETH") return `Ξ ${formatEth(value)}`;
  if (isStableSymbol(campaign.token)) return `$${formatUsd(value)}`;
  return `${formatEth(value)} ${campaign.token}`;
}

function formatGoal(campaign) {
  return formatAmount(campaign, campaign.goal);
}

function backersLabel(campaign) {
  if (campaign.backers === null || campaign.backers === undefined) return "On-chain escrow";
  return `${campaign.backers.toLocaleString("en-US")} backers`;
}

function paletteFor(category) {
  return PALETTES[category] || PALETTES.Technology;
}

function deadlineText(campaign) {
  const now = campaignNow(campaign);
  const end = new Date(campaign.endAt);
  const days = Math.ceil((campaign.endAt - now) / DAY);
  if (now < campaign.startAt) {
    const until = Math.ceil((campaign.startAt - now) / 1000);
    if (until > 60) return `Starts in ${Math.ceil(until / 60)} min`;
    return `Starts in ${Math.max(until, 1)} sec`;
  }
  if (days > 1) return `${days} days left`;
  if (days === 1) return "1 day left";
  if (days === 0) return "Ends today";
  return `Ended ${end.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

function cardTemplate(campaign) {
  const status = statusOf(campaign);
  const [g1, g2] = paletteFor(campaign.category);
  const progress = Math.min(percent(campaign), 100);
  const userPledge = state.pledges[campaign.id] || 0;
  const cta =
    status === "live"
      ? "Back campaign"
      : status === "failed" && userPledge > 0
        ? "Claim refund"
        : status === "funded"
          ? "View funded campaign"
          : "View campaign";

  return `
    <article class="card" data-campaign="${escapeHtml(campaign.id)}">
      <div class="card-art" style="--g1:${g1};--g2:${g2}">
        <span class="status-badge status-badge--${status}">
          <span class="status-dot"></span>
          ${statusLabel(campaign)}
        </span>
        <span class="token-badge">${escapeHtml(campaign.token)}</span>
        <img class="card-emoji" src="${emojiPath(campaign.emoji)}" alt="" aria-hidden="true" />
      </div>
      <div class="card-body">
        <div class="card-meta"><span>${escapeHtml(campaign.category)}</span><span>·</span><span>by ${escapeHtml(shortAddress(campaign.creator))}</span></div>
        <h3>${escapeHtml(campaign.title)}</h3>
        <p class="card-story">${escapeHtml(campaign.story)}</p>
        <div class="progress-meta">
          <span><strong>${formatAmount(campaign, campaign.pledged)}</strong> raised</span>
          <span>${percent(campaign)}%</span>
        </div>
        <div class="progress"><span style="width:${progress}%"></span></div>
        <div class="card-footer">
          <span>${backersLabel(campaign)}</span>
          <span>${deadlineText(campaign)}</span>
        </div>
        <button class="card-cta ${status !== "live" ? "card-cta--muted" : ""}" type="button" data-view="${escapeHtml(campaign.id)}">${cta}</button>
      </div>
    </article>
  `;
}

function renderStats() {
  if (onchain.active) {
    const eth = state.campaigns
      .filter((campaign) => campaign.token === "ETH")
      .reduce((sum, campaign) => sum + campaign.pledged, 0);
    const stable = state.campaigns
      .filter((campaign) => isStableSymbol(campaign.token) && campaign.token !== "ETH")
      .reduce((sum, campaign) => sum + campaign.pledged, 0);
    const live = state.campaigns.filter((campaign) => statusOf(campaign) === "live").length;
    const total = state.campaigns.length;
    $("#statEthLabel").textContent = "Pledged in ETH";
    $("#statEthNote").textContent = `Across ${total} on-chain campaign${total === 1 ? "" : "s"}`;
    $("#statUsdcLabel").textContent = "Pledged in stablecoins";
    $("#statUsdcNote").textContent = "USDC, USDT, DAI and TUSD campaigns";
    $("#statBackersLabel").textContent = "Backers";
    $("#statBackersNote").textContent = "Not tracked on-chain";
    $("#statEth").textContent = formatEth(eth);
    $("#statUsdc").textContent = formatUsd(stable);
    $("#statLive").textContent = live;
    $("#statBackers").textContent = "—";
    return;
  }

  const eth = state.campaigns
    .filter((campaign) => campaign.token === "ETH")
    .reduce((sum, campaign) => sum + campaign.pledged, 0);
  const usdc = state.campaigns
    .filter((campaign) => campaign.token === "USDC")
    .reduce((sum, campaign) => sum + campaign.pledged, 0);
  const live = state.campaigns.filter((campaign) => statusOf(campaign) === "live").length;
  const backers = state.campaigns.reduce((sum, campaign) => sum + (campaign.backers || 0), 0);

  $("#statEthLabel").textContent = "Pledged in ETH";
  $("#statEthNote").textContent = "Across all demo campaigns";
  $("#statUsdcLabel").textContent = "Pledged in USDC";
  $("#statUsdcNote").textContent = "Stablecoin-funded projects";
  $("#statBackersLabel").textContent = "Total backers";
  $("#statBackersNote").textContent = "Simulated demo participants";
  $("#statEth").textContent = formatEth(eth);
  $("#statUsdc").textContent = formatUsd(usdc);
  $("#statLive").textContent = live;
  $("#statBackers").textContent = backers.toLocaleString("en-US");
}

function renderCampaigns() {
  const grid = $("#campaignGrid");
  const campaigns = state.campaigns.filter((campaign) => {
    if (state.filter === "all") return true;
    return statusOf(campaign) === state.filter;
  });

  if (onchain.active && onchain.loading && !state.campaigns.length) {
    grid.innerHTML = `<div class="empty">
        <p>Loading campaigns from ${escapeHtml(chainName(onchain.chainId))}…</p>
      </div>`;
  } else if (onchain.active && onchain.error && !state.campaigns.length) {
    grid.innerHTML = `<div class="empty">
        <p>${escapeHtml(onchain.error)}</p>
        <button class="btn btn--outline" type="button" data-retry-onchain>Retry</button>
      </div>`;
  } else {
    grid.innerHTML = campaigns.length
      ? campaigns.map(cardTemplate).join("")
      : `<div class="empty">
        <p>${onchain.active ? "No on-chain campaigns match this filter yet." : "No campaigns match this filter yet."}</p>
        <button class="btn btn--outline" type="button" data-empty-launch>Launch a campaign</button>
      </div>`;
  }

  $$(".filter").forEach((button) => {
    const active = button.dataset.filter === state.filter;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function renderWallet() {
  const button = $("#walletBtn");
  const label = $("#walletLabel");
  if (onchain.active && onchain.address) {
    button.classList.add("is-connected", "is-onchain");
    label.textContent = shortAddress(onchain.address);
    button.title = `Connected wallet: ${onchain.address} on ${chainName(onchain.chainId)}`;
  } else if (state.wallet) {
    button.classList.add("is-connected");
    button.classList.remove("is-onchain");
    label.textContent = shortAddress(state.wallet.address);
    button.title = `Demo wallet: ${state.wallet.eth} ETH · ${state.wallet.usdc.toLocaleString("en-US")} USDC`;
  } else {
    button.classList.remove("is-connected", "is-onchain");
    label.textContent = "Connect wallet";
    button.removeAttribute("title");
  }
}

function renderChrome() {
  const banner = $("#modeBanner");
  const pill = $("#networkPill");
  const pillLabel = $("#networkPillLabel");
  const isOnchain = onchain.active;
  const launchSub = $("#launchSub");
  const feeNote = $("#launchFeeNote");
  const pledgeNote = $("#pledgeNote");

  banner.hidden = !isOnchain;
  pill.classList.toggle("is-onchain", isOnchain);
  if (isOnchain) {
    pillLabel.textContent = chainName(onchain.chainId);
    $("#modeText").textContent =
      `On-chain mode · ${chainName(onchain.chainId)} · contract ${shortAddress(onchain.contract || "")} · transactions are signed by ${shortAddress(onchain.address)}`;
    launchSub.textContent =
      "Set a goal and timeline. Publishing sends a launch transaction from your connected wallet. Campaign titles and stories are stored in this browser.";
    const feeBps = onchain.platformFeeBps;
    feeNote.innerHTML =
      `<span class="info-dot" aria-hidden="true">i</span> ` +
      (feeBps === null
        ? "The contract's platform fee applies only to successfully funded campaigns."
        : `Platform fee: ${feeBps / 100}% of a successfully funded campaign, set by the contract owner.`);
    pledgeNote.textContent =
      "On-chain pledge — your wallet signs this transaction. Funds are held in escrow by the contract and refundable if the goal is missed.";
  } else {
    pillLabel.textContent = "Demo network";
    launchSub.textContent =
      "Set your funding target and timeline. Your campaign goes live immediately in this demo.";
    feeNote.innerHTML =
      '<span class="info-dot" aria-hidden="true">i</span> A 2.5% platform fee applies only to successfully funded campaigns.';
    pledgeNote.textContent =
      "Simulation only — no transaction will be signed. In the contract, funds are held in escrow and refundable if the goal is missed.";
  }
  renderLaunchTokens();
}

function render() {
  renderChrome();
  renderStats();
  renderCampaigns();
  renderWallet();
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3200);
}

let modalReturnFocus = null;

function focusableIn(modal) {
  return $$(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    modal,
  ).filter((element) => element.offsetParent !== null);
}

function openModal(id) {
  const hadModal = Boolean(document.querySelector(".modal.is-open"));
  if (!hadModal) modalReturnFocus = document.activeElement;

  $$(".modal.is-open").forEach((modal) => {
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
  });

  const modal = document.getElementById(id);
  if (!modal) return;

  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";

  const card = modal.querySelector(".modal-card");
  if (card) card.setAttribute("tabindex", "-1");
  const preferred =
    modal.querySelector("input:not([type=hidden]), select, textarea") || card;
  if (preferred) setTimeout(() => preferred.focus(), 40);
}

function closeModal(modal) {
  if (!modal) return;
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
  if (!document.querySelector(".modal.is-open")) {
    document.body.style.overflow = "";
    if (modalReturnFocus && typeof modalReturnFocus.focus === "function") {
      modalReturnFocus.focus();
    }
    modalReturnFocus = null;
  }
}

function closeAllModals() {
  $$(".modal.is-open").forEach((modal) => {
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
  });
  document.body.style.overflow = "";
  if (modalReturnFocus && typeof modalReturnFocus.focus === "function") {
    modalReturnFocus.focus();
  }
  modalReturnFocus = null;
}

function setFieldError(id, message) {
  const element = document.getElementById(id);
  if (element) element.textContent = message || "";
}

function clearPledgeError() {
  setFieldError("pledgeError", "");
  $("#pledgeAmount").removeAttribute("aria-invalid");
}

function clearLaunchError() {
  setFieldError("launchError", "");
  $("#launchName").removeAttribute("aria-invalid");
  $("#launchGoal").removeAttribute("aria-invalid");
}

function openWallet() {
  setFieldError("walletError", "");
  setFieldError("contractError", "");
  renderWalletModal();
  openModal("walletModal");
  setTimeout(() => {
    const providerButton = $("#walletProviders .wallet-provider");
    if (providerButton) providerButton.focus();
  }, 80);
}

function connectWallet(address) {
  const option = WALLET_OPTIONS[address];
  if (!option) return;
  if (onchain.active) disconnectRealWallet({ silent: true, keepModal: true });
  pendingLaunch = false;
  state.wallet = { ...option };
  save();
  renderWallet();
  closeModal($("#walletModal"));
  showToast(`Demo wallet connected · ${shortAddress(address)}`);

  if (pendingPledgeId) {
    const id = pendingPledgeId;
    pendingPledgeId = null;
    setTimeout(() => openPledge(id), 180);
  }
}

/* ---------------------------------------------------------------------- */
/* On-chain wallet session                                                 */
/* ---------------------------------------------------------------------- */

function accountKey() {
  return `${onchain.chainId}:${String(onchain.contract || "").toLowerCase()}`;
}

function loadOnchainMeta() {
  try {
    const raw = localStorage.getItem(ONCHAIN_META_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    onchain.meta = parsed && typeof parsed === "object" ? parsed : {};
  } catch (error) {
    onchain.meta = {};
  }
}

function contractMetaRoot() {
  const key = accountKey();
  if (!onchain.meta[key] || typeof onchain.meta[key] !== "object") onchain.meta[key] = {};
  return onchain.meta[key];
}

function saveOnchainMeta() {
  try {
    localStorage.setItem(ONCHAIN_META_KEY, JSON.stringify(onchain.meta));
  } catch (error) {
    /* Metadata is a convenience; on-chain state is unaffected. */
  }
}

function resolveContract(chainId) {
  let candidate = "";
  try {
    candidate = new URLSearchParams(window.location.search).get("contract") || "";
  } catch (error) {
    candidate = "";
  }
  if (!Chain.isAddress(candidate)) candidate = "";
  if (!candidate) {
    try {
      candidate = localStorage.getItem(CONTRACT_STORAGE_PREFIX + chainId) || "";
    } catch (error) {
      candidate = "";
    }
  }
  if (!Chain.isAddress(candidate)) {
    const config = CHAIN_CONFIG[chainId];
    candidate = config && Chain.isAddress(config.contractAddress) ? config.contractAddress : "";
  }
  return candidate;
}

function indexOnchainTokens(campaigns) {
  const map = new Map();
  (onchain.tokenList || []).forEach((token) => {
    if (token && Chain.isAddress(token.address)) map.set(token.address.toLowerCase(), { ...token });
  });
  (campaigns || []).forEach((campaign) => {
    if (campaign.tokenAddress && !isZeroAddress(campaign.tokenAddress)) {
      map.set(campaign.tokenAddress.toLowerCase(), {
        address: campaign.tokenAddress,
        symbol: campaign.token,
        decimals: campaign.decimals,
      });
    }
  });
  const configured = (CHAIN_CONFIG[onchain.chainId] && CHAIN_CONFIG[onchain.chainId].tokens) || [];
  configured.forEach((token) => {
    if (token && Chain.isAddress(token.address) && !map.has(token.address.toLowerCase())) {
      map.set(token.address.toLowerCase(), {
        address: token.address,
        symbol: token.symbol || "TOKEN",
        decimals: Number.isInteger(token.decimals) ? token.decimals : 18,
      });
    }
  });
  onchain.tokenList = [...map.values()];
}

function renderLaunchTokens() {
  const select = $("#launchToken");
  if (!select) return;
  const previous = select.value;
  let options;
  if (onchain.active) {
    options = [{ value: "ETH", label: "ETH (native)" }];
    (onchain.tokenList || []).forEach((token) => {
      if (!token || isZeroAddress(token.address)) return;
      options.push({
        value: token.address,
        label: `${token.symbol} · ${shortAddress(token.address)}`,
      });
    });
    options.push({ value: "ERC20", label: "Other ERC-20 token…" });
  } else {
    options = [
      { value: "ETH", label: "ETH" },
      { value: "USDC", label: "USDC" },
    ];
  }
  select.innerHTML = options
    .map((option) => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`)
    .join("");
  select.value = options.some((option) => option.value === previous) ? previous : "ETH";
  updateLaunchTokenField();
}

function updateLaunchTokenField() {
  const select = $("#launchToken");
  const field = $("#launchTokenAddressField");
  if (!select || !field) return;
  const show = onchain.active && select.value === "ERC20";
  field.hidden = !show;
  const input = $("#launchTokenAddress");
  if (input) input.required = show;
}

function renderWalletProviders() {
  const wrap = $("#walletProviders");
  if (!wrap) return;
  const list = Wallet && typeof Wallet.listProviders === "function" ? Wallet.listProviders() : [];
  onchain.providerChoices = list;
  $("#walletNoProvider").hidden = list.length > 0;
  wrap.innerHTML = list
    .map((item, index) => {
      const icon = item.icon
        ? `<img class="wallet-provider__icon" src="${escapeHtml(item.icon)}" alt="" />`
        : `<span class="wallet-provider__icon wallet-provider__icon--fallback" aria-hidden="true">${escapeHtml((item.name || "W").slice(0, 1).toUpperCase())}</span>`;
      const isCurrent = onchain.provider === item.provider && onchain.active;
      return `<button class="wallet-provider${isCurrent ? " is-current" : ""}" type="button" data-provider-index="${index}">
        ${icon}
        <span class="wallet-provider__name">${escapeHtml(item.name || "Browser wallet")}</span>
        <span class="wallet-provider__cta">${isCurrent ? "Connected" : "Connect"}</span>
      </button>`;
    })
    .join("");
}

function renderWalletModal() {
  renderWalletProviders();

  const connected = Boolean(onchain.provider && onchain.address);
  const box = $("#walletConnectedBox");
  box.hidden = !connected;
  if (connected) {
    $("#walletConnectedAddress").textContent = shortAddress(onchain.address);
    $("#walletConnectedAddress").title = onchain.address;
    $("#walletConnectedNetwork").textContent = `${chainName(onchain.chainId)} · chain ${onchain.chainId}`;
    $("#walletConnectedBalance").textContent = "Reading balance…";
  }

  const contractInput = $("#contractInput");
  const current = onchain.contract || (connected ? resolveContract(onchain.chainId) : "");
  if (document.activeElement !== contractInput || !contractInput.value) {
    contractInput.value = current || "";
  }
  $("#contractChainLabel").textContent = connected ? `on ${chainName(onchain.chainId)}` : "";
  let hint;
  if (!connected) {
    hint = "Connect a browser wallet first. The contract address is read from config.js, a ?contract= link, or this dialog.";
  } else if (onchain.contract) {
    hint = `Contract in use on ${chainName(onchain.chainId)}. Campaign titles and stories are kept in this browser.`;
  } else if (!CHAIN_CONFIG[onchain.chainId]) {
    hint = `${chainName(onchain.chainId)} is not a supported network. Switch to Sepolia or Base Sepolia with the buttons above, then paste a deployed contract if needed.`;
  } else {
    hint = `No contract is configured for ${chainName(onchain.chainId)}. Deploy CrowdfundingPlatform on this network and paste its address, or switch networks above.`;
  }
  $("#contractHint").textContent = hint;

  const networkRow = $("#walletNetworkActions");
  if (connected) {
    const otherChains = Object.keys(CHAIN_CONFIG).filter((id) => Number(id) !== Number(onchain.chainId));
    networkRow.innerHTML = otherChains
      .map(
        (id) =>
          `<button class="btn btn--ghost btn--tiny" type="button" data-switch-chain="${escapeHtml(id)}">Switch to ${escapeHtml(CHAIN_CONFIG[id].name)}</button>`,
      )
      .join("");
  } else {
    networkRow.innerHTML = "";
  }

  if (connected) refreshWalletBalance();
}

async function refreshWalletBalance() {
  if (!onchain.provider || !onchain.address) return;
  const target = onchain.address;
  try {
    const wei = await Chain.getNativeBalance(onchain.provider, target);
    if (target !== onchain.address) return;
    $("#walletConnectedBalance").textContent = `${formatEth(Number(plainUnits(wei, 18, 4)))} ETH`;
  } catch (error) {
    if (target === onchain.address) $("#walletConnectedBalance").textContent = "—";
  }
}

function providerKeyFor(choice) {
  if (choice && (choice.rdns || choice.id)) return choice.rdns || choice.id;
  return "injected";
}

async function connectRealWallet(provider) {
  if (!provider || onchain.connecting) return;
  setFieldError("walletError", "");
  const choice = (onchain.providerChoices || []).find((item) => item.provider === provider);
  onchain.connecting = true;
  showToast("Check your wallet to connect");
  try {
    const session = await Wallet.connect(provider);
    await activateWalletSession(provider, session.address, session.chainId, choice, "connect");
  } catch (error) {
    setFieldError("walletError", Chain.errorMessage(error));
  } finally {
    onchain.connecting = false;
  }
}

async function activateWalletSession(provider, address, chainId, choice, source) {
  if (!Chain.isAddress(address) || !Number.isFinite(Number(chainId))) {
    setFieldError("walletError", "The wallet returned an invalid account or network.");
    return;
  }
  onchain.provider = provider;
  onchain.address = address;
  onchain.chainId = Number(chainId);
  onchain.providerKey = providerKeyFor(choice);
  onchain.error = "";
  if (source !== "auto") {
    try {
      localStorage.setItem(WALLET_AUTO_KEY, onchain.providerKey);
    } catch (error) {
      /* Auto-reconnect is a convenience only. */
    }
  }

  Wallet.subscribe(provider, {
    onAccountsChanged(accounts) {
      if (provider !== onchain.provider) return;
      handleAccountsChanged(accounts);
    },
    onChainChanged(hexChainId) {
      if (provider !== onchain.provider) return;
      handleChainChanged(hexChainId);
    },
    onDisconnect() {
      if (provider !== onchain.provider) return;
      disconnectRealWallet({ silent: true });
      showToast("Wallet disconnected");
    },
  });

  await refreshSession(source);
}

async function refreshSession(source) {
  const network = chainName(onchain.chainId);
  const contract = resolveContract(onchain.chainId);
  onchain.contract = contract || "";
  if (!contract) {
    onchain.error = CHAIN_CONFIG[onchain.chainId]
      ? `No FundChain contract is configured for ${network}. Paste a deployed CrowdfundingPlatform address in the wallet dialog.`
      : `${network} is not supported by this dApp. Switch to Sepolia or Base Sepolia with the network buttons in the wallet dialog.`;
    leaveChainView();
    render();
    renderWalletModal();
    if (source === "connect" || source === "change") setFieldError("walletError", onchain.error);
    return;
  }
  const previousContract = onchain.loadedContract;
  if (previousContract !== onchain.contract || source === "connect") {
    onchain.tokenCache = {};
    onchain.tokenList = [];
  }
  const ok = await loadOnchain();
  if (ok) {
    onchain.loadedContract = onchain.contract;
    setFieldError("walletError", "");
  }
  renderWalletModal();

  if (source === "connect") {
    if (ok) {
      setFieldError("walletError", "");
      closeModal($("#walletModal"));
      showToast(`Wallet connected · ${shortAddress(onchain.address)} on ${network}`);
      resumePending();
    } else {
      setFieldError("walletError", onchain.error || "Could not read campaigns from the contract.");
    }
  } else if (source === "change") {
    showToast(ok ? `Network switched to ${network}` : onchain.error || "Could not read the new network");
  } else if (source === "account") {
    showToast(ok ? `Account switched · ${shortAddress(onchain.address)}` : onchain.error || "Could not refresh the account");
  }
}

function resumePending() {
  if (pendingPledgeId) {
    const id = pendingPledgeId;
    pendingPledgeId = null;
    setTimeout(() => openPledge(id), 180);
  } else if (pendingLaunch) {
    pendingLaunch = false;
    openModal("launchModal");
    showToast("Wallet connected — review and publish your campaign");
  }
}

function handleAccountsChanged(accounts) {
  if (!Array.isArray(accounts) || !accounts.length) {
    disconnectRealWallet({ silent: true });
    showToast("Wallet disconnected");
    return;
  }
  const next = accounts[0];
  if (!Chain.isAddress(next) || (onchain.address && next.toLowerCase() === onchain.address.toLowerCase())) return;
  onchain.address = next;
  refreshSession("account");
}

function handleChainChanged(hexChainId) {
  const parsed = Number.parseInt(hexChainId, 16);
  if (!Number.isFinite(parsed)) return;
  onchain.chainId = parsed;
  refreshSession("change");
}

async function handleSwitchChain(chainId) {
  if (!onchain.provider) return;
  setFieldError("walletError", "");
  try {
    await Wallet.switchChain(onchain.provider, Number(chainId), CHAIN_CONFIG[chainId]);
  } catch (error) {
    const message = error && (error.message || "");
    setFieldError("walletError", /reject|denied/i.test(message) ? "Network switch rejected in your wallet." : Chain.errorMessage(error));
  }
}

async function disconnectRealWallet(options = {}) {
  const provider = onchain.provider;
  onchain.active = false;
  onchain.provider = null;
  onchain.providerKey = "";
  onchain.address = null;
  onchain.chainId = null;
  onchain.contract = "";
  onchain.loadedContract = "";
  onchain.error = "";
  onchain.loading = false;
  onchain.busy = false;
  onchain.platformFeeBps = null;
  onchain.tokenCache = {};
  onchain.tokenList = [];
  onchain.pledgeContext = null;
  onchain.providerChoices = [];
  pendingLaunch = false;
  try {
    localStorage.removeItem(WALLET_AUTO_KEY);
  } catch (error) {
    /* Ignore storage failures. */
  }
  leaveChainView();
  render();
  if ($("#walletModal").classList.contains("is-open")) renderWalletModal();
  if (provider && Wallet) {
    try {
      await Wallet.revoke(provider);
    } catch (error) {
      /* Disconnecting locally is enough. */
    }
  }
  if (!options.silent) showToast("Wallet disconnected");
}

async function useContractFromInput() {
  setFieldError("contractError", "");
  if (!onchain.provider || !onchain.address) {
    setFieldError("contractError", "Connect a browser wallet first so the dApp can reach its network.");
    return;
  }
  const input = $("#contractInput");
  const candidate = input.value.trim();
  if (!Chain.isAddress(candidate)) {
    setFieldError("contractError", "Enter a valid contract address (0x followed by 40 hex characters).");
    input.focus();
    return;
  }
  const button = $("#contractSave");
  const label = button.textContent;
  button.disabled = true;
  button.textContent = "Checking…";
  try {
    const code = await Chain.getCode(onchain.provider, candidate);
    if (!code || code === "0x") {
      setFieldError("contractError", `No contract code found at that address on ${chainName(onchain.chainId)}.`);
      return;
    }
    try {
      localStorage.setItem(CONTRACT_STORAGE_PREFIX + onchain.chainId, candidate);
    } catch (error) {
      /* Session still works without persistence. */
    }
    onchain.contract = candidate;
    onchain.tokenCache = {};
    onchain.tokenList = [];
    const ok = await loadOnchain();
    if (ok) {
      onchain.loadedContract = candidate;
      setFieldError("contractError", "");
      renderWalletModal();
      showToast(`Contract in use · ${shortAddress(candidate)} on ${chainName(onchain.chainId)}`);
    } else {
      onchain.loadedContract = "";
      setFieldError("contractError", onchain.error || "Could not read campaigns from that contract.");
    }
  } catch (error) {
    setFieldError("contractError", Chain.errorMessage(error));
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

async function tryAutoConnect() {
  if (onchain.active || onchain.connecting || onchain.autoRunning || !Wallet) return;
  let key = "";
  try {
    key = localStorage.getItem(WALLET_AUTO_KEY) || "";
  } catch (error) {
    key = "";
  }
  if (!key) return;
  const choices = Wallet.listProviders ? Wallet.listProviders() : [];
  const choice = choices.find((item) => item.rdns === key || item.id === key);
  if (!choice) return;
  onchain.autoRunning = true;
  try {
    const accounts = await choice.provider.request({ method: "eth_accounts" });
    if (!Array.isArray(accounts) || !accounts.length || !Chain.isAddress(accounts[0])) {
      localStorage.removeItem(WALLET_AUTO_KEY);
      return;
    }
    const hexChainId = await choice.provider.request({ method: "eth_chainId" });
    const chainId = Number.parseInt(hexChainId, 16);
    if (!Number.isFinite(chainId)) return;
    await activateWalletSession(choice.provider, accounts[0], chainId, choice, "auto");
  } catch (error) {
    /* Silent: auto-connect must never block the demo. */
  } finally {
    onchain.autoRunning = false;
  }
}

function openDetail(id) {
  const campaign = state.campaigns.find((item) => item.id === id);
  if (!campaign) return;
  currentDetailId = id;

  const status = statusOf(campaign);
  const [g1, g2] = paletteFor(campaign.category);
  const art = $("#detailArt");
  art.style.setProperty("--g1", g1);
  art.style.setProperty("--g2", g2);

  const badge = $("#detailStatus");
  badge.className = `status-badge status-badge--${status}`;
  badge.innerHTML = `<span class="status-dot"></span>${statusLabel(campaign)}`;
  $("#detailEmoji").src = emojiPath(campaign.emoji);
  $("#detailToken").textContent = campaign.token;
  $("#detailCategory").textContent = `${campaign.category} · ${campaign.token} campaign`;
  $("#detailTitle").textContent = campaign.title;
  $("#detailStory").textContent = campaign.story;
  $("#detailRaised").textContent = formatAmount(campaign, campaign.pledged);
  $("#detailGoal").textContent = formatAmount(campaign, campaign.goal);
  $("#detailBackers").textContent =
    campaign.backers === null || campaign.backers === undefined ? "—" : campaign.backers.toLocaleString("en-US");
  $("#detailProgress").style.width = `${Math.min(percent(campaign), 100)}%`;
  const isCreator = Boolean(campaign.isOnchain && onchain.address && Chain.sameAddress(campaign.creator, onchain.address));
  $("#detailCreator").textContent = `by ${shortAddress(campaign.creator)}${isCreator ? " (you)" : ""}`;
  $("#detailDeadline").textContent = deadlineText(campaign);

  const userPledge = state.pledges[id] || 0;
  const userPledgeEl = $("#detailUserPledge");
  userPledgeEl.textContent = userPledge
    ? `You have pledged ${formatAmount(campaign, userPledge)} to this campaign.`
    : "";
  userPledgeEl.classList.toggle("is-visible", Boolean(userPledge));
  $("#detailWithdraw").classList.toggle(
    "is-visible",
    status === "live" && userPledge > 0,
  );
  $("#detailWithdraw").textContent = campaign.isOnchain ? "Withdraw my pledge (on-chain)" : "Withdraw my pledge";
  const canCancel = Boolean(campaign.isOnchain && isCreator && !campaign.canceled && !campaign.claimed && campaignNow(campaign) < campaign.startAt);
  $("#detailCancel").classList.toggle("is-visible", canCancel);

  const action = $("#detailAction");
  action.disabled = false;
  action.className = "btn btn--primary";

  if (status === "live") {
    action.textContent = campaign.isOnchain ? "Back this campaign on-chain" : "Back this campaign";
    action.dataset.action = "pledge";
  } else if (status === "failed" && userPledge > 0) {
    action.textContent = campaign.isOnchain ? "Claim refund on-chain" : "Claim refund";
    action.dataset.action = "refund";
  } else if (status === "funded" && campaign.isOnchain) {
    if (campaign.claimed) {
      action.textContent = "Funds claimed";
      action.disabled = true;
      action.classList.add("btn--outline");
    } else if (isCreator) {
      action.textContent = "Claim funds (creator)";
      action.dataset.action = "claim";
    } else {
      action.textContent = "Goal reached";
      action.disabled = true;
      action.classList.add("btn--outline");
    }
  } else if (status === "funded") {
    action.textContent = "Goal reached";
    action.disabled = true;
    action.classList.add("btn--outline");
  } else if (status === "upcoming") {
    action.textContent = campaign.isOnchain ? "Pledging opens soon" : "Starts soon";
    action.disabled = true;
    action.classList.add("btn--outline");
  } else {
    action.textContent = campaign.canceled ? "Campaign canceled" : "Campaign ended";
    action.disabled = true;
    action.classList.add("btn--outline");
  }

  openModal("detailModal");
}

function openPledge(id) {
  const campaign = state.campaigns.find((item) => item.id === id);
  if (!campaign) return;

  if (onchain.active) {
    openOnchainPledge(campaign);
    return;
  }

  if (!state.wallet) {
    pendingPledgeId = id;
    openWallet();
    showToast("Connect a demo wallet to continue");
    return;
  }

  if (statusOf(campaign) !== "live") {
    openDetail(id);
    return;
  }

  currentPledgeId = id;
  const balance = state.wallet[campaign.token === "ETH" ? "eth" : "usdc"];

  $("#pledgeKicker").textContent = `Back this ${campaign.category.toLowerCase()} campaign`;
  $("#pledgeTitle").textContent = campaign.title;
  $("#pledgeSub").textContent =
    statusOf(campaign) === "live"
      ? `${deadlineText(campaign)} · funds held in escrow until settlement.`
      : `This campaign is ${statusLabel(campaign).toLowerCase()}.`;
  $("#pledgeRaised").textContent = formatAmount(campaign, campaign.pledged);
  $("#pledgeGoal").textContent = formatAmount(campaign, campaign.goal);
  $("#pledgeBackers").textContent = campaign.backers.toLocaleString("en-US");
  $("#pledgeUnit").textContent = campaign.token;
  $("#pledgeBalance").textContent = `Balance: ${campaign.token === "ETH" ? formatEth(balance) : formatUsd(balance)} ${campaign.token}`;

  const input = $("#pledgeAmount");
  input.value = "";
  input.step = campaign.token === "ETH" ? "0.01" : "1";
  input.placeholder = campaign.token === "ETH" ? "0.50" : "500";
  clearPledgeError();

  const quickAmounts =
    campaign.token === "ETH" ? [0.1, 0.5, 1, 2] : [100, 500, 1000, 2500];
  $("#quickAmounts").innerHTML = quickAmounts
    .map(
      (amount) =>
        `<button type="button" data-quick="${amount}">${campaign.token === "ETH" ? amount : amount.toLocaleString("en-US")} ${campaign.token}</button>`,
    )
    .join("");

  const action = $("#confirmPledge");
  action.disabled = false;
  action.textContent = "Pledge now";
  action.className = "btn btn--primary";

  openModal("pledgeModal");
}

function confirmPledge() {
  if (onchain.active) {
    confirmOnchainPledge();
    return;
  }
  const campaign = state.campaigns.find((item) => item.id === currentPledgeId);
  if (!campaign || !state.wallet) return;

  const input = $("#pledgeAmount");
  const amount = Number(input.value);
  const key = campaign.token === "ETH" ? "eth" : "usdc";
  const balance = state.wallet[key];

  if (!Number.isFinite(amount) || amount <= 0) {
    setFieldError("pledgeError", "Enter an amount greater than zero.");
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  if (amount > balance) {
    setFieldError(
      "pledgeError",
      `That is more than your demo balance — the maximum is ${campaign.token === "ETH" ? formatEth(balance) : formatUsd(balance)} ${campaign.token}.`,
    );
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  if (statusOf(campaign) !== "live") {
    showToast("This campaign is no longer accepting pledges");
    return;
  }

  clearPledgeError();
  const isFirstPledge = !state.pledges[campaign.id];
  state.wallet[key] = Number((balance - amount).toFixed(6));
  campaign.pledged = Number((campaign.pledged + amount).toFixed(6));
  if (isFirstPledge) campaign.backers += 1;
  state.pledges[campaign.id] = Number(((state.pledges[campaign.id] || 0) + amount).toFixed(6));

  save();
  render();
  closeModal($("#pledgeModal"));
  showToast(`Pledged ${formatAmount(campaign, amount)} to “${campaign.title}”`);
}

function withdrawPledge(id) {
  if (onchain.active) {
    unpledgeOnchain(id);
    return;
  }
  const campaign = state.campaigns.find((item) => item.id === id);
  if (!campaign) return;
  const amount = state.pledges[id] || 0;
  if (!amount) return;

  if (statusOf(campaign) !== "live") {
    showToast("Pledges can only be withdrawn while a campaign is live");
    return;
  }

  const key = campaign.token === "ETH" ? "eth" : "usdc";
  if (state.wallet) state.wallet[key] = Number((state.wallet[key] + amount).toFixed(6));
  campaign.pledged = Number(Math.max(campaign.pledged - amount, 0).toFixed(6));
  campaign.backers = Math.max(campaign.backers - 1, 0);
  state.pledges[id] = 0;
  save();
  render();
  openDetail(id);
  showToast(`Withdrew ${formatAmount(campaign, amount)} from “${campaign.title}”`);
}

function refundPledge(id) {
  const campaign = state.campaigns.find((item) => item.id === id);
  if (!campaign) return;
  const amount = state.pledges[id] || 0;
  if (!amount) return;

  if (statusOf(campaign) !== "failed") {
    showToast("Refunds are only available after a campaign misses its goal");
    return;
  }

  const key = campaign.token === "ETH" ? "eth" : "usdc";
  if (state.wallet) state.wallet[key] = Number((state.wallet[key] + amount).toFixed(6));
  campaign.pledged = Number(Math.max(campaign.pledged - amount, 0).toFixed(6));
  state.pledges[id] = 0;
  save();
  render();
  closeAllModals();
  showToast(`Refunded ${formatAmount(campaign, amount)} to your demo wallet`);
}

function launchCampaign(event) {
  event.preventDefault();

  if (onchain.active) {
    publishOnchainCampaign();
    return;
  }

  const title = $("#launchName").value.trim();
  const category = $("#launchCategory").value;
  const token = $("#launchToken").value;
  const goal = Number($("#launchGoal").value);
  const duration = Number($("#launchDuration").value);
  const story = $("#launchStory").value.trim();

  if (!title) {
    setFieldError("launchError", "Give your campaign a title.");
    $("#launchName").setAttribute("aria-invalid", "true");
    $("#launchName").focus();
    return;
  }
  if (!Number.isFinite(goal) || goal <= 0) {
    setFieldError("launchError", "Enter a funding goal greater than zero.");
    $("#launchGoal").setAttribute("aria-invalid", "true");
    $("#launchGoal").focus();
    return;
  }

  clearLaunchError();
  const [g1, g2] = paletteFor(category);
  const campaign = {
    id: `c${Date.now()}`,
    title,
    category,
    token,
    goal: Number(goal.toFixed(4)),
    pledged: 0,
    backers: 0,
    startAt: Date.now(),
    endAt: Date.now() + duration * DAY,
    story:
      story ||
      `A new ${category.toLowerCase()} campaign raising ${token} to bring this idea to life.`,
    emoji: EMOJIS[category] || "rocket",
    creator: state.wallet ? state.wallet.address : "0xYou...0001",
    g1,
    g2,
  };

  state.campaigns.unshift(campaign);
  state.filter = "all";
  save();
  render();
  closeModal($("#launchModal"));
  $("#launchForm").reset();

  showToast("Campaign published — you're live!");
  setTimeout(() => {
    document.getElementById("campaigns").scrollIntoView({ behavior: "smooth", block: "start" });
  }, 120);
}

function resetDemo() {
  localStorage.removeItem(STORAGE_KEY);
  const fresh = { campaigns: makeSeed(), pledges: {}, wallet: null, filter: "all" };
  currentPledgeId = null;
  pendingPledgeId = null;
  clearPledgeError();
  clearLaunchError();
  if (onchain.active) {
    simState = fresh;
    render();
    showToast("Demo data reset");
    return;
  }
  state = fresh;
  clearLaunchError();
  closeAllModals();
  render();
  showToast("Demo data reset");
}

function wireEvents() {
  $("#walletBtn").addEventListener("click", openWallet);

  $$("[data-open]").forEach((button) => {
    button.addEventListener("click", () => {
      const target = button.dataset.open;
      if (target === "launch") {
        $("#launchForm").reset();
        clearLaunchError();
        openModal("launchModal");
      }
    });
  });

  $$("[data-close]").forEach((element) => {
    element.addEventListener("click", () => closeModal(element.closest(".modal")));
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeAllModals();
      return;
    }
    if (event.key !== "Tab") return;

    const modal = document.querySelector(".modal.is-open");
    if (!modal) return;
    const focusable = focusableIn(modal);
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!modal.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  $$(".filter").forEach((button) => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      save();
      renderCampaigns();
    });
  });

  $("#campaignGrid").addEventListener("click", (event) => {
    if (event.target.closest("[data-retry-onchain]")) {
      loadOnchain().then((ok) => {
        if (!ok) showToast(onchain.error || "Could not load on-chain campaigns");
      });
      return;
    }
    if (event.target.closest("[data-empty-launch]")) {
      $("#launchForm").reset();
      clearLaunchError();
      openModal("launchModal");
      return;
    }
    const card = event.target.closest("[data-campaign]");
    if (!card) return;
    openDetail(card.dataset.campaign);
  });

  $$(".wallet-option").forEach((button) => {
    button.addEventListener("click", () => connectWallet(button.dataset.wallet));
  });

  $("#walletProviders").addEventListener("click", (event) => {
    const button = event.target.closest("[data-provider-index]");
    if (!button) return;
    const choice = (onchain.providerChoices || [])[Number(button.dataset.providerIndex)];
    if (choice) connectRealWallet(choice.provider);
  });

  $("#walletDisconnect").addEventListener("click", () => {
    pendingLaunch = false;
    pendingPledgeId = null;
    disconnectRealWallet();
  });

  $("#walletRefresh").addEventListener("click", () => {
    refreshWalletBalance();
    if (onchain.active && onchain.contract) {
      loadOnchain().then((ok) => {
        renderWalletModal();
        showToast(ok ? "On-chain data refreshed" : onchain.error || "Refresh failed");
      });
    }
  });

  $("#contractSave").addEventListener("click", useContractFromInput);
  $("#contractInput").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      useContractFromInput();
    }
  });

  $("#walletNetworkActions").addEventListener("click", (event) => {
    const button = event.target.closest("[data-switch-chain]");
    if (button) handleSwitchChain(Number(button.dataset.switchChain));
  });

  $("#launchToken").addEventListener("change", updateLaunchTokenField);

  $("#quickAmounts").addEventListener("click", (event) => {
    const button = event.target.closest("[data-quick]");
    if (!button) return;
    $("#pledgeAmount").value = button.dataset.quick;
    clearPledgeError();
    $("#pledgeAmount").focus();
  });

  $("#confirmPledge").addEventListener("click", confirmPledge);

  $("#pledgeAmount").addEventListener("input", clearPledgeError);
  $("#pledgeAmount").addEventListener("keydown", (event) => {
    if (event.key === "Enter") confirmPledge();
  });

  $("#launchName").addEventListener("input", clearLaunchError);
  $("#launchGoal").addEventListener("input", clearLaunchError);
  $("#launchForm").addEventListener("submit", launchCampaign);

  $("#detailWithdraw").addEventListener("click", () => {
    if (currentDetailId) withdrawPledge(currentDetailId);
  });

  $("#detailCancel").addEventListener("click", () => {
    if (currentDetailId) cancelOnchainCampaign(currentDetailId);
  });

  $("#detailAction").addEventListener("click", () => {
    if (!currentDetailId) return;
    const campaign = state.campaigns.find((item) => item.id === currentDetailId);
    if (!campaign) return;
    if (onchain.active) {
      if (campaign.isOnchain && statusOf(campaign) === "live") {
        closeModal($("#detailModal"));
        setTimeout(() => openPledge(currentDetailId), 100);
      } else if (campaign.isOnchain && statusOf(campaign) === "failed" && (state.pledges[currentDetailId] || 0) > 0) {
        refundOnchain(currentDetailId);
      } else if (campaign.isOnchain && statusOf(campaign) === "funded" && !campaign.claimed && Chain.sameAddress(campaign.creator, onchain.address)) {
        claimOnchain(currentDetailId);
      }
      return;
    }
    if (statusOf(campaign) === "live") {
      closeModal($("#detailModal"));
      setTimeout(() => openPledge(currentDetailId), 100);
    } else if (statusOf(campaign) === "failed" && (state.pledges[currentDetailId] || 0) > 0) {
      refundPledge(currentDetailId);
    }
  });

  $("#resetDemo").addEventListener("click", resetDemo);
}

/* ---------------------------------------------------------------------- */
/* On-chain data loading                                                   */
/* ---------------------------------------------------------------------- */

function leaveChainView() {
  onchain.active = false;
  if (!simState) return;
  state = simState;
  simState = null;
}

async function getTokenMeta(tokenAddress) {
  if (isZeroAddress(tokenAddress)) {
    return { symbol: "ETH", decimals: 18, address: ZERO_ADDRESS, native: true };
  }
  const key = tokenCacheKey(tokenAddress);
  if (!onchain.tokenCache[key]) {
    const info = await Chain.getTokenInfo(onchain.provider, tokenAddress);
    onchain.tokenCache[key] = {
      symbol: String(info.symbol || "TOKEN").slice(0, 12),
      decimals: Number.isInteger(info.decimals) && info.decimals >= 0 && info.decimals <= 36 ? info.decimals : 18,
    };
  }
  return { ...onchain.tokenCache[key], address: tokenAddress, native: false };
}

function tokenCacheKey(tokenAddress) {
  return `${onchain.chainId}:${String(tokenAddress).toLowerCase()}`;
}

async function loadOnchain() {
  if (!onchain.provider || !onchain.contract || !onchain.address) return false;
  onchain.loading = true;
  onchain.error = "";
  if (!onchain.active) renderCampaigns();

  try {
    await refreshChainClock(onchain.provider);
    const count = Number(await Chain.getCampaignCount(onchain.provider, onchain.contract));
    const total = Math.min(count, MAX_ONCHAIN_CAMPAIGNS);
    const ids = Array.from({ length: total }, (_, index) => index);
    const rows = await Promise.all(
      ids.map(async (id) => {
        const [raw, pledgedRaw] = await Promise.all([
          Chain.getCampaign(onchain.provider, onchain.contract, id),
          Chain.getPledgedAmount(onchain.provider, onchain.contract, id, onchain.address),
        ]);
        return { id, raw, pledgedRaw };
      }),
    );

    const tokenAddresses = [...new Set(rows.map((row) => String(row.raw.token).toLowerCase()))];
    const tokenMeta = {};
    await Promise.all(
      tokenAddresses.map(async (address) => {
        try {
          tokenMeta[address] = await getTokenMeta(address);
        } catch (error) {
          tokenMeta[address] = { symbol: "TOKEN", decimals: 18, address, native: false };
        }
      }),
    );

    try {
      onchain.platformFeeBps = Number(
        Chain.decodeUint(
          await Chain.ethCall(onchain.provider, onchain.contract, Chain.SELECTORS.platformFeeBps),
          0,
        ),
      );
    } catch (error) {
      onchain.platformFeeBps = null;
    }

    const metaRoot = contractMetaRoot();
    const loaded = rows.map(({ id, raw, pledgedRaw }) => {
      const tokenAddress = isZeroAddress(raw.token) ? ZERO_ADDRESS : raw.token;
      const meta = tokenMeta[String(raw.token).toLowerCase()] || { symbol: "TOKEN", decimals: 18 };
      const symbol = meta.symbol;
      const decimals = meta.decimals;
      const goal = Number(plainUnits(raw.goal, decimals, 6));
      const pledged = Number(plainUnits(raw.pledged, decimals, 6));
      const userAmount = Number(plainUnits(pledgedRaw, decimals, 6));
      const stored = metaRoot[String(id)] || {};
      const category = stored.category || "On-chain";
      const startAt = Number(raw.startAt) * 1000;
      const endAt = Number(raw.endAt) * 1000;
      const campaign = {
        id: String(id),
        onchainId: id,
        isOnchain: true,
        title: stored.title || `Campaign #${id}`,
        category,
        token: symbol,
        tokenAddress,
        decimals,
        goal,
        goalRaw: raw.goal,
        pledged,
        pledgedRaw: raw.pledged,
        userPledgeRaw: pledgedRaw,
        backers: null,
        startAt,
        endAt,
        story:
          stored.story ||
          `An on-chain campaign raising ${symbol} toward a goal of ${formatEth(goal)} ${symbol}.`,
        emoji: stored.emoji || EMOJIS[category] || "rocket",
        creator: raw.creator,
        claimed: Boolean(raw.claimed),
        canceled: Boolean(raw.canceled),
      };
      return { campaign, userAmount };
    });

    // Newest campaign first, mirroring the simulation's unshift() ordering.
    loaded.reverse();
    onchain.campaigns = loaded.map((entry) => entry.campaign);
    onchain.pledges = {};
    loaded.forEach(({ campaign, userAmount }) => {
      onchain.pledges[campaign.id] = userAmount;
    });
    indexOnchainTokens(onchain.campaigns);

    const currentFilter = onchain.active ? state.filter : "all";
    if (!simState) simState = state;
    onchain.active = true;
    state = {
      campaigns: onchain.campaigns,
      pledges: onchain.pledges,
      wallet: { address: shortAddress(onchain.address), onchain: true },
      filter: currentFilter,
    };

    onchain.loading = false;
    render();
    return true;
  } catch (error) {
    onchain.loading = false;
    onchain.error = Chain.errorMessage(error);
    leaveChainView();
    render();
    return false;
  }
}

function initOnchain() {
  if (!Chain || !Wallet) return;
  onchain.loadedContract = "";
  loadOnchainMeta();
  Wallet.setOnChange(() => {
    if ($("#walletModal").classList.contains("is-open")) renderWalletProviders();
    tryAutoConnect();
  });
  setTimeout(tryAutoConnect, 350);
}

/* ---------------------------------------------------------------------- */
/* On-chain transactions                                                   */
/* ---------------------------------------------------------------------- */

async function sendOnchainTx(tx) {
  const provider = onchain.provider;
  if (!provider || !onchain.address || !onchain.contract) {
    throw new Error("Connect a browser wallet first.");
  }
  return Chain.sendTransaction(
    provider,
    {
      from: onchain.address,
      to: tx.to || onchain.contract,
      data: tx.data,
      value: tx.value || 0n,
    },
    (hash) => {
      onchain.lastTxHash = hash;
      showToast(`Transaction sent · ${shortAddress(hash)} — waiting for confirmation`);
    },
  );
}

function quickPresetsFor(campaign, balanceRaw) {
  const presets = isZeroAddress(campaign.tokenAddress)
    ? ["0.1", "0.5", "1", "2"]
    : isStableSymbol(campaign.token)
      ? ["100", "500", "1000", "2500"]
      : ["1", "10", "100", "1000"];
  return presets.filter((preset) => {
    try {
      return Chain.parseUnits(preset, campaign.decimals) <= balanceRaw;
    } catch (error) {
      return false;
    }
  });
}

async function openOnchainPledge(campaign) {
  if (!onchain.active || !campaign.isOnchain) return;
  if (statusOf(campaign) !== "live") {
    openDetail(campaign.id);
    return;
  }
  const id = campaign.id;
  const native = isZeroAddress(campaign.tokenAddress);
  let balanceRaw = 0n;
  let allowanceRaw = 0n;
  try {
    if (native) {
      balanceRaw = await Chain.getNativeBalance(onchain.provider, onchain.address);
    } else {
      [balanceRaw, allowanceRaw] = await Promise.all([
        Chain.getTokenBalance(onchain.provider, campaign.tokenAddress, onchain.address),
        Chain.getAllowance(onchain.provider, campaign.tokenAddress, onchain.address, onchain.contract),
      ]);
    }
  } catch (error) {
    showToast(Chain.errorMessage(error));
    return;
  }
  if (!onchain.active || !state.campaigns.some((item) => item.id === id && item.isOnchain)) return;

  currentPledgeId = id;
  onchain.pledgeContext = {
    campaignId: id,
    native,
    balanceRaw,
    decimals: campaign.decimals,
    symbol: campaign.token,
  };

  const input = $("#pledgeAmount");
  $("#pledgeKicker").textContent = `Back this ${campaign.category.toLowerCase()} campaign · on-chain`;
  $("#pledgeTitle").textContent = campaign.title;
  $("#pledgeSub").textContent = `${deadlineText(campaign)} · funds held in escrow by the contract until settlement.`;
  $("#pledgeRaised").textContent = formatAmount(campaign, campaign.pledged);
  $("#pledgeGoal").textContent = formatAmount(campaign, campaign.goal);
  $("#pledgeBackers").textContent = "—";
  $("#pledgeUnit").textContent = campaign.token;
  $("#pledgeBalance").textContent = `Wallet balance: ${Chain.formatUnits(balanceRaw, campaign.decimals, 6)} ${campaign.token}`;

  input.value = "";
  input.min = "0";
  input.step = "any";
  input.placeholder = isZeroAddress(campaign.tokenAddress) ? "0.10" : isStableSymbol(campaign.token) ? "100" : "1";

  const allowanceEl = $("#pledgeAllowance");
  if (native) {
    allowanceEl.hidden = true;
    allowanceEl.textContent = "";
  } else {
    allowanceEl.hidden = false;
    allowanceEl.textContent =
      allowanceRaw >= balanceRaw && balanceRaw > 0n
        ? `ERC-20 pledge: ${campaign.token} is already approved for the contract — your wallet signs one pledge transaction.`
        : `ERC-20 pledge: your wallet first approves ${campaign.token} for the contract, then confirms the pledge (two transactions when allowance is insufficient).`;
  }

  const presets = quickPresetsFor(campaign, balanceRaw);
  $("#quickAmounts").innerHTML = presets
    .map(
      (preset) =>
        `<button type="button" data-quick="${escapeHtml(preset)}">${escapeHtml(preset)} ${escapeHtml(campaign.token)}</button>`,
    )
    .join("");

  clearPledgeError();
  const action = $("#confirmPledge");
  action.disabled = false;
  action.textContent = "Pledge on-chain";
  action.className = "btn btn--primary";

  openModal("pledgeModal");
}

async function confirmOnchainPledge() {
  if (onchain.busy) return;
  const context = onchain.pledgeContext;
  const campaign = state.campaigns.find((item) => item.id === currentPledgeId);
  if (!onchain.active || !context || !campaign || context.campaignId !== campaign.id) return;

  const input = $("#pledgeAmount");
  const button = $("#confirmPledge");
  const amountText = String(input.value).trim();

  const fail = (message) => {
    setFieldError("pledgeError", message);
    input.setAttribute("aria-invalid", "true");
    input.focus();
  };

  let amountRaw;
  try {
    amountRaw = Chain.parseUnits(amountText, context.decimals);
  } catch (error) {
    fail(error && error.message ? error.message : "Enter a valid amount.");
    return;
  }
  if (amountRaw <= 0n) {
    fail("Enter an amount greater than zero.");
    return;
  }
  if (statusOf(campaign) !== "live") {
    showToast("This campaign is no longer accepting pledges");
    return;
  }
  if (amountRaw > context.balanceRaw) {
    fail(
      `That is more than your wallet balance — the maximum is ${Chain.formatUnits(context.balanceRaw, context.decimals, 6)} ${context.symbol}.`,
    );
    return;
  }

  clearPledgeError();
  onchain.busy = true;
  button.disabled = true;
  button.textContent = "Confirm in wallet…";
  let succeeded = false;

  try {
    if (!context.native) {
      const allowance = await Chain.getAllowance(
        onchain.provider,
        campaign.tokenAddress,
        onchain.address,
        onchain.contract,
      );
      if (allowance < amountRaw) {
        // Some tokens (for example USDT) reject a direct change between two
        // non-zero allowances, so reset to zero first when needed.
        if (allowance > 0n) {
          button.textContent = "Reset approval in wallet…";
          await sendOnchainTx({
            to: campaign.tokenAddress,
            data: Chain.encodeApprove(onchain.contract, 0n),
          });
        }
        button.textContent = "Approve token in wallet…";
        await sendOnchainTx({
          to: campaign.tokenAddress,
          data: Chain.encodeApprove(onchain.contract, amountRaw),
        });
        showToast(`Approved ${context.symbol} — confirm the pledge transaction next`);
      }
    }

    button.textContent = "Confirm pledge in wallet…";
    await sendOnchainTx({
      to: onchain.contract,
      data: Chain.encodePledge(campaign.onchainId, amountRaw),
      value: context.native ? amountRaw : 0n,
    });

    succeeded = true;
    onchain.pledgeContext = null;
    const display = Chain.formatUnits(amountRaw, context.decimals, 6);
    closeModal($("#pledgeModal"));
    showToast(`Pledged ${display} ${context.symbol} on-chain to “${campaign.title}”`);
    const ok = await loadOnchain();
    if (!ok) showToast(onchain.error || "Pledge sent, but refreshing the campaign list failed.");
  } catch (error) {
    if (!succeeded) fail(Chain.errorMessage(error));
    else showToast(Chain.errorMessage(error));
  } finally {
    onchain.busy = false;
    button.disabled = false;
    button.textContent = "Pledge on-chain";
  }
}

async function publishOnchainCampaign() {
  if (onchain.busy) return;
  if (!onchain.active || !onchain.provider || !onchain.address || !onchain.contract) {
    pendingLaunch = true;
    openWallet();
    showToast("Connect a browser wallet to publish on-chain");
    return;
  }

  const form = $("#launchForm");
  const button = form.querySelector('button[type="submit"]');
  const buttonHtml = button.innerHTML;
  const title = $("#launchName").value.trim();
  const category = $("#launchCategory").value;
  const choice = $("#launchToken").value;
  const duration = Number($("#launchDuration").value);
  const story = $("#launchStory").value.trim();
  const goalText = String($("#launchGoal").value).trim();

  const fail = (message, fieldId) => {
    setFieldError("launchError", message);
    const field = fieldId ? document.getElementById(fieldId) : null;
    if (field) {
      field.setAttribute("aria-invalid", "true");
      field.focus();
    }
  };
  clearLaunchError();

  if (!title) {
    fail("Give your campaign a title.", "launchName");
    return;
  }
  if (!Number.isFinite(duration) || duration <= 0 || duration > 90) {
    fail("Choose a campaign duration between 7 and 90 days.", "launchDuration");
    return;
  }
  if (story.length > 220) {
    fail("Keep the short story to 220 characters or fewer.", "launchStory");
    return;
  }

  let tokenAddress = ZERO_ADDRESS;
  let decimals = 18;
  let symbol = "ETH";
  try {
    if (choice === "ERC20") {
      const manual = $("#launchTokenAddress").value.trim();
      if (!Chain.isAddress(manual)) {
        fail("Enter the ERC-20 token's contract address (0x followed by 40 hex characters).", "launchTokenAddress");
        return;
      }
      const info = await Chain.getTokenInfo(onchain.provider, manual);
      tokenAddress = manual;
      decimals = info.decimals;
      symbol = info.symbol;
    } else if (choice !== "ETH") {
      if (!Chain.isAddress(choice)) {
        fail("Choose a token from the list or select “Other ERC-20 token…”.", "launchToken");
        return;
      }
      const info = await Chain.getTokenInfo(onchain.provider, choice);
      tokenAddress = choice;
      decimals = info.decimals;
      symbol = info.symbol;
    }
  } catch (error) {
    fail(Chain.errorMessage(error), choice === "ERC20" ? "launchTokenAddress" : "launchToken");
    return;
  }

  let goalRaw;
  try {
    goalRaw = Chain.parseUnits(goalText, decimals);
  } catch (error) {
    fail(error && error.message ? error.message : "Enter a valid funding goal.", "launchGoal");
    return;
  }
  if (goalRaw <= 0n) {
    fail("Enter a funding goal greater than zero.", "launchGoal");
    return;
  }

  // Start from the chain's clock (not the browser's) so the launch stays valid
  // even if the two drift apart. Pledging opens after a short buffer.
  let baseTimestamp = Math.floor(Date.now() / 1000);
  try {
    const latest = await Chain.rpc(onchain.provider, "eth_getBlockByNumber", ["latest", false]);
    const chainTimestamp = Number.parseInt(latest && latest.timestamp, 16);
    if (Number.isFinite(chainTimestamp) && chainTimestamp > 0) {
      baseTimestamp = Math.max(baseTimestamp, chainTimestamp);
    }
  } catch (error) {
    /* Fall back to the browser clock. */
  }
  const startAt = baseTimestamp + LAUNCH_START_BUFFER_SECONDS;
  const endAt = startAt + Math.round(duration * 86400);
  const data = Chain.encodeLaunch(tokenAddress, goalRaw, startAt, endAt);

  onchain.busy = true;
  button.disabled = true;
  button.textContent = "Confirm in wallet…";

  try {
    await sendOnchainTx({ to: onchain.contract, data });
    const count = Number(await Chain.getCampaignCount(onchain.provider, onchain.contract));
    const id = String(count - 1);

    const root = contractMetaRoot();
    root[id] = {
      title,
      category,
      story:
        story ||
        `A new ${category.toLowerCase()} campaign raising ${symbol} to bring this idea to life.`,
      emoji: EMOJIS[category] || "rocket",
    };
    saveOnchainMeta();
    if (!isZeroAddress(tokenAddress)) {
      onchain.tokenCache[tokenCacheKey(tokenAddress)] = { symbol, decimals };
    }

    form.reset();
    closeModal($("#launchModal"));
    if (onchain.active) state.filter = "all";
    const ok = await loadOnchain();
    if (onchain.active) {
      state.filter = "all";
      render();
    }
    if (!ok) {
      showToast(onchain.error || "Campaign launched, but refreshing the list failed");
      return;
    }
    showToast(`Campaign #${id} launched on-chain — pledging opens in about ${LAUNCH_START_BUFFER_SECONDS} seconds`);
    setTimeout(() => {
      const section = document.getElementById("campaigns");
      if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  } catch (error) {
    setFieldError("launchError", Chain.errorMessage(error));
  } finally {
    onchain.busy = false;
    button.disabled = false;
    button.innerHTML = buttonHtml;
  }
}

function onchainCampaign(id) {
  const campaign = state.campaigns.find((item) => item.id === id);
  if (!campaign || !campaign.isOnchain) return null;
  return campaign;
}

async function unpledgeOnchain(id) {
  if (onchain.busy) return;
  const campaign = onchainCampaign(id);
  if (!campaign) return;
  const amountRaw = campaign.userPledgeRaw;
  if (!amountRaw || amountRaw === 0n) {
    showToast("This wallet has no pledge to withdraw from this campaign");
    return;
  }
  if (statusOf(campaign) !== "live") {
    showToast("Pledges can only be withdrawn while a campaign is live");
    return;
  }
  const button = $("#detailWithdraw");
  const label = button.textContent;
  let refreshed = false;
  onchain.busy = true;
  button.disabled = true;
  button.textContent = "Confirm in wallet…";
  try {
    await sendOnchainTx({
      to: onchain.contract,
      data: Chain.encodeUnpledge(campaign.onchainId, amountRaw),
    });
    showToast(`Withdrew ${Chain.formatUnits(amountRaw, campaign.decimals, 6)} ${campaign.token} on-chain`);
    const ok = await loadOnchain();
    if (ok && onchain.active && $("#detailModal").classList.contains("is-open")) {
      refreshed = true;
      openDetail(id);
    }
  } catch (error) {
    showToast(Chain.errorMessage(error));
  } finally {
    onchain.busy = false;
    if (!refreshed) {
      button.disabled = false;
      button.textContent = label;
    }
  }
}

async function refundOnchain(id) {
  if (onchain.busy) return;
  const campaign = onchainCampaign(id);
  if (!campaign) return;
  if (statusOf(campaign) !== "failed") {
    showToast("Refunds are only available after a campaign is canceled or misses its goal");
    return;
  }
  const amountRaw = campaign.userPledgeRaw;
  if (!amountRaw || amountRaw === 0n) {
    showToast("This wallet has no pledge to refund on this campaign");
    return;
  }
  const button = $("#detailAction");
  const label = button.textContent;
  let refreshed = false;
  onchain.busy = true;
  button.disabled = true;
  button.textContent = "Confirm in wallet…";
  try {
    await sendOnchainTx({
      to: onchain.contract,
      data: Chain.encodeRefund(campaign.onchainId),
    });
    showToast(`Refunded ${Chain.formatUnits(amountRaw, campaign.decimals, 6)} ${campaign.token} to your wallet`);
    const ok = await loadOnchain();
    if (ok && onchain.active && $("#detailModal").classList.contains("is-open")) {
      refreshed = true;
      openDetail(id);
    }
  } catch (error) {
    showToast(Chain.errorMessage(error));
  } finally {
    onchain.busy = false;
    if (!refreshed) {
      button.disabled = false;
      button.textContent = label;
    }
  }
}

async function claimOnchain(id) {
  if (onchain.busy) return;
  const campaign = onchainCampaign(id);
  if (!campaign) return;
  if (statusOf(campaign) !== "funded" || campaign.claimed) {
    showToast("This campaign has no funds available to claim");
    return;
  }
  if (!Chain.sameAddress(campaign.creator, onchain.address)) {
    showToast("Only the campaign creator can claim the funds");
    return;
  }
  const button = $("#detailAction");
  const label = button.textContent;
  let refreshed = false;
  onchain.busy = true;
  button.disabled = true;
  button.textContent = "Confirm in wallet…";
  try {
    await sendOnchainTx({
      to: onchain.contract,
      data: Chain.encodeClaim(campaign.onchainId),
    });
    showToast("Funds claimed — the platform fee was sent to the fee recipient");
    const ok = await loadOnchain();
    if (ok && onchain.active && $("#detailModal").classList.contains("is-open")) {
      refreshed = true;
      openDetail(id);
    }
  } catch (error) {
    showToast(Chain.errorMessage(error));
  } finally {
    onchain.busy = false;
    if (!refreshed) {
      button.disabled = false;
      button.textContent = label;
    }
  }
}

async function cancelOnchainCampaign(id) {
  if (onchain.busy) return;
  const campaign = onchainCampaign(id);
  if (!campaign) return;
  if (!Chain.sameAddress(campaign.creator, onchain.address)) {
    showToast("Only the campaign creator can cancel it");
    return;
  }
  if (campaign.canceled || campaignNow(campaign) >= campaign.startAt) {
    showToast("A campaign can only be canceled before its start time");
    return;
  }
  const button = $("#detailCancel");
  const label = button.textContent;
  let refreshed = false;
  onchain.busy = true;
  button.disabled = true;
  button.textContent = "Confirm in wallet…";
  try {
    await sendOnchainTx({
      to: onchain.contract,
      data: Chain.encodeCancel(campaign.onchainId),
    });
    showToast(`Campaign #${campaign.onchainId} canceled`);
    const ok = await loadOnchain();
    if (ok && onchain.active && $("#detailModal").classList.contains("is-open")) {
      refreshed = true;
      openDetail(id);
    }
  } catch (error) {
    showToast(Chain.errorMessage(error));
  } finally {
    onchain.busy = false;
    if (!refreshed) {
      button.disabled = false;
      button.textContent = label;
    }
  }
}

function handleDemoParams() {
  const demo = new URLSearchParams(window.location.search).get("demo");
  if (!demo) return;

  if (demo === "launch") {
    $("#launchName").value = "Community solar for Oakwood";
    $("#launchCategory").value = "Climate";
    $("#launchToken").value = "ETH";
    $("#launchGoal").value = "25";
    $("#launchDuration").value = "30";
    $("#launchStory").value =
      "Rooftop solar and battery storage for a neighborhood-owned community center, cutting energy bills by 70%.";
    openModal("launchModal");
  }

  if (demo === "pledge") {
    if (!state.wallet) {
      state.wallet = { ...WALLET_OPTIONS["0xA14c...9C42"] };
      save();
      renderWallet();
    }
    setTimeout(() => openPledge("1"), 120);
  }

  if (demo === "detail") {
    setTimeout(() => openDetail("1"), 120);
  }

  if (demo === "wallet") {
    openWallet();
  }
}

render();
initOnchain();
wireEvents();
handleDemoParams();
