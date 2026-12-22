# Decentralized Crowdfunding Platform

A production-oriented Foundry project for launching ETH- or ERC-20-funded crowdfunding
campaigns. Creators define a goal, start time, and deadline (maximum 90 days). Backers
pledge while a campaign is live and may withdraw before the deadline. After the deadline:

- **Goal reached** — the creator claims the funds; an optional platform fee is deducted.
- **Goal missed** — each backer pulls a full refund of their remaining pledge.

The contract is written in Solidity `^0.8.24` and uses OpenZeppelin Contracts for
`Ownable`, `ReentrancyGuard`, `SafeERC20`, and `IERC20`.

## Live Demo

**Try it now → [aryann-4.github.io/crowdfunding-platform](https://aryann-4.github.io/crowdfunding-platform/)**

[![FundChain demo overview](docs/screenshots/overview.png)](https://aryann-4.github.io/crowdfunding-platform/)

| Explore campaigns | Back a campaign |
| --- | --- |
| [![Campaign grid](docs/screenshots/campaigns.png)](https://aryann-4.github.io/crowdfunding-platform/#campaigns) | [![Pledge modal](docs/screenshots/pledge.png)](https://aryann-4.github.io/crowdfunding-platform/?demo=pledge) |
| **Launch a campaign** | **Campaign details** |
| [![Launch campaign modal](docs/screenshots/launch.png)](https://aryann-4.github.io/crowdfunding-platform/?demo=launch) | [![Campaign details](docs/screenshots/detail.png)](https://aryann-4.github.io/crowdfunding-platform/?demo=detail) |

> The hosted demo opens in **simulation mode** with browser-only ETH/USDC balances. Click
> **Connect wallet** and use a browser wallet on a network with a deployed contract to
> switch to **on-chain mode**, where ETH and any ERC-20 token in the wallet can be
> pledged through the real contract. See [Wallet connection and on-chain mode](#wallet-connection-and-on-chain-mode).

## Repository Layout

```
crowdfunding-platform/
├── src/
│   └── CrowdfundingPlatform.sol      # Core platform contract
├── test/
│   ├── CrowdfundingPlatform.t.sol    # Unit, edge-case, security, and fuzz tests
│   └── mocks/
│       └── MockERC20.sol             # Mintable ERC-20 used by tests
├── script/
│   └── Deploy.s.sol                  # Environment-driven deployment script
├── docs/                             # Static dApp (GitHub Pages)
│   ├── index.html
│   ├── styles.css
│   ├── config.js                     # Supported networks, contract and token addresses
│   ├── chain.js                      # Minimal ABI coder + JSON-RPC / transaction helpers
│   ├── wallet.js                     # EIP-1193 / EIP-6963 wallet discovery and connection
│   ├── app.js                        # Simulation UI + on-chain mode controllers
│   ├── assets/
│   │   ├── emoji/
│   │   └── fonts/
│   └── screenshots/
├── deliverables/                     # Report, presentation and viva notes
│   ├── FundChain_Project_Report.docx
│   ├── FundChain_Project_Presentation.pptx
│   ├── FundChain_Viva_and_Speaker_Notes.md
│   └── report_assets/                # Editorial diagrams embedded in the report
├── .github/workflows/test.yml        # CI: fmt, build sizes, full test suite
├── foundry.toml
├── remappings.txt
├── Makefile                           # install/build/test/deploy shortcuts
├── .env.example
├── LICENSE
└── README.md
```

## Deliverables

| Deliverable | File | Notes |
| --- | --- | --- |
| Project report (SPPU / Department of Technology format) | [`deliverables/FundChain_Project_Report.docx`](deliverables/FundChain_Project_Report.docx) | Cover, abstract, acknowledgment, contents, list of figures/tables, chapters 1–8, references and appendices A–B. Times New Roman throughout, A4, 1-inch margins, 1.5 line spacing, justified body, 13 captioned figures and 31 tables. Before printing, replace `[Roll No]` and `[Guide Name]`, then press `Ctrl+A` followed by `F9` in Microsoft Word so the contents and lists resolve their page numbers. |
| Presentation | [`deliverables/FundChain_Project_Presentation.pptx`](deliverables/FundChain_Project_Presentation.pptx) | Exactly 6 slides: title, problem statement, solution, technology used, system working, conclusion & future scope. Every slide carries speaker notes. |
| Viva and speaker notes | [`deliverables/FundChain_Viva_and_Speaker_Notes.md`](deliverables/FundChain_Viva_and_Speaker_Notes.md) | Timed six-slide script, live-demo runbook, contract/test/frontend deep dive, team roles, 58 viva questions with model answers, day-of checklist and a last-minute fact sheet. |
| Report diagrams | [`deliverables/report_assets/`](deliverables/report_assets/) | Eight diagrams (use case, ER, DFD level 0/1, activity, state, architecture, class) used in the report. |

## Setup

### Prerequisites

- [Foundry](https://book.getfoundry.sh/getting-started/installation)

```bash
curl -L https://foundry.paradigm.xyz | bash
foundryup
```

### Install dependencies

```bash
git clone <repository-url>
cd crowdfunding-platform
make install
```

`lib/` is intentionally not committed. `make install` installs the pinned versions:

- `forge-std` v1.9.6
- `OpenZeppelin/openzeppelin-contracts` v5.1.0

Equivalent direct commands:

```bash
forge install foundry-rs/forge-std@v1.9.6 --no-git
forge install OpenZeppelin/openzeppelin-contracts@v5.1.0 --no-git
```

## Build and Test

Using the `Makefile`:

```bash
make install    # install pinned dependencies after cloning
make build
make test
make test-v     # verbose traces
make gas        # gas report
make snapshot   # gas snapshot
```

Or call Foundry directly:

```bash
forge build
forge test
forge test -vvv                 # verbose traces
forge test --match-test Claim   # run a subset
forge test --gas-report         # gas snapshots
FOUNDRY_PROFILE=ci forge test   # 1,000 fuzz runs per fuzz test
```

GitHub Actions runs formatting, compilation with contract sizes, and the full CI test
profile on every push and pull request.

The suite covers:

- Campaign creation for ETH and ERC-20, including all timestamp/goal/token validation.
- Pledging, partial/full unpledging, overfunding, and every active-window boundary.
- Successful claims with and without platform fees for both asset types.
- Failed-campaign refunds, multiple backers, and refunds after partial withdrawal.
- Reverts for non-creators, early claims, missed goals, double claims, double refunds,
  zero-value pledges, ETH sent to ERC-20 campaigns, and unknown campaign IDs.
- Reentrancy simulation through a malicious ETH receiver.
- Fuzz tests for ETH/ERC-20 pledge and refund amounts, plus partial unpledging.

## Interactive Demo dApp

The `docs/` folder contains a dependency-free static dApp with two modes:

1. **Simulation mode** (default) — browse campaigns, filter by status, pledge ETH/USDC,
   unpledge, launch a campaign, and claim a refund using simulated balances stored in
   `localStorage`. No network calls, no wallet, no real funds. Reset it from the footer.
2. **On-chain mode** — connect a real browser wallet, read campaigns from a deployed
   `CrowdfundingPlatform` contract, and sign real transactions: launch ETH or ERC-20
   campaigns, pledge native ETH, approve and pledge any ERC-20 token in the wallet,
   unpledge while live, claim funds as the creator, cancel before start, and claim
   refunds after a missed goal.

Run it locally:

```bash
make demo
# or: python3 -m http.server 8787 --directory docs
# open http://127.0.0.1:8787/
```

It is deployed automatically from the repository's `docs/` folder via GitHub Pages:
<https://aryann-4.github.io/crowdfunding-platform/>.

### Wallet connection and on-chain mode

**Wallets.** The dApp discovers injected wallets through EIP-6963 announcements
(MetaMask, Rabby, Coinbase Wallet, Brave, etc.) and falls back to `window.ethereum`. All
signing happens inside the wallet; the dApp never sees a private key. After a successful
connection the provider key is remembered and the wallet reconnects silently on the next
visit using `eth_accounts` (no prompt). **Disconnect** clears that key and forgets the
session. Account and network changes emitted by the wallet are followed automatically.

**Networks and contract address.** `docs/config.js` configures `Anvil Localhost` (chain
ID `31337`) with the deterministic first-deployment address
`0x5FbDB2315678afecb367f032d93F642f64180aa3`, and `Sepolia` (chain ID `11155111`) with the
live deployment `0x88e679d42190f06f184754051d709d0f2832c36D`. `Base Sepolia` (chain ID
`84532`) has an empty `contractAddress` placeholder; no contract is deployed at a
default address there yet. After connecting, the contract is resolved as:

1. the `contract` query parameter (`.../?contract=0x...`),
2. the address saved for that chain from the wallet dialog (**Use contract**),
3. `contractAddress` in `docs/config.js` for that chain.

If none exists, the wallet dialog explains that the network has no configured contract
and stays in simulation until one is supplied. Switching chains uses
`wallet_switchEthereumChain`, adding the network from `config.js` with
`wallet_addEthereumChain` when the wallet does not know it yet.

**Transactions.**

| Action | Call | Notes |
| --- | --- | --- |
| Launch ETH / ERC-20 campaign | `launch(token, goal, startAt, endAt)` | ERC-20 address is validated on-chain; pick a token already used by a campaign, a configured token, or paste another token address. |
| Pledge ETH | `pledge{value: amount}(id, amount)` | `msg.value` must equal `amount`. |
| Pledge ERC-20 | `approve(platform, amount)` then `pledge(id, amount)` | The dApp reads `allowance` and only asks for approval when it is insufficient. A non-zero allowance below the amount is first reset to zero (USDT-style tokens), then approved for the exact amount. |
| Withdraw while live | `unpledge(id, amount)` | Withdraws the wallet's full remaining pledge for that campaign. |
| Creator claims | `claim(id)` | Only offered to the connected creator after the deadline when the goal is met. |
| Creator cancels | `cancel(id)` | Only offered before `startAt`. |
| Backer refund | `refund(id)` | Only offered after the deadline/cancellation when the goal is missed. |

Reverts are decoded from the contract's custom errors into readable messages. Gas is
estimated before the wallet prompt, so a transaction that would revert is explained
without opening the wallet. Campaign statuses use the **chain's** latest block timestamp,
not the computer's clock, so they agree with `block.timestamp`.

**ERC-20 tokens.** Any standard ERC-20 held by the connected wallet is accepted. For
tokens with 6 or 18 decimals the amount input is parsed exactly with `BigInt` (no float
rounding, excess decimal places rejected). `symbol()` as a string or `bytes32` and
`decimals()` are read from the token contract. The stat card counts `USDC`, `USDT`, `DAI`
and `TUSD` as stablecoins; other symbols display as `<amount> <SYMBOL>`.

**What the contract does not store.** `launch` records only the creator, token, goal,
timestamps, and flags — there is no title, category, or story field. The dApp therefore
keeps campaign titles, stories, categories, and icons in `localStorage`
(`fundchain-onchain-meta-v1`) keyed by chain ID, contract, and campaign ID. On a browser
that did not create the campaign, the card falls back to `Campaign #<id>` with the
on-chain goal, token, amounts, and status. The contract also does not track a backer
count, so on-chain cards show “On-chain escrow” instead of a number. Treat the metadata
as a UI convenience, not as on-chain data.

**Launch timing.** A new on-chain campaign starts `20` seconds after the chain's latest
block timestamp (`LAUNCH_START_BUFFER_SECONDS` in `docs/app.js`) so the `startAt >=
block.timestamp` check passes when the launch transaction is mined. It shows as
*Upcoming* for those few seconds, then becomes *Live* automatically.

#### Try on-chain mode locally

```bash
# Terminal 1 — local chain (chain ID 31337, http://127.0.0.1:8545)
make anvil

# Terminal 2 — deploy from Anvil account #0 (nonce 0 → 0x5FbD...0aa3)
cp .env.example .env
# set PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
# and RPC_URL=http://127.0.0.1:8545
make deploy

# Optional — deploy an ERC-20 to test token pledges
forge create test/mocks/MockERC20.sol:MockERC20 \
  --rpc-url http://127.0.0.1:8545 --private-key "$PRIVATE_KEY" --broadcast \
  --constructor-args "Test USD" "TUSD" 6
# mint yourself some: cast send <token> "mint(address,uint256)" <your-address> 1000000000 ...

# Terminal 3 — serve the dApp
make demo
```

Open <http://127.0.0.1:8787/>, click **Connect wallet**, and approve the connection in
MetaMask (or another injected wallet) on the Anvil network. For Anvil, import an Anvil
test account into the wallet or connect the wallet's own funded account and deploy using
that account, then paste the resulting contract address under **On-chain contract**.
With an ERC-20 campaign, pick **Other ERC-20 token…** in the launch dialog and paste the
token address; pledging from an account that holds the token triggers the approve step
first.

The current Sepolia deployment is at
[`0x88e679d42190f06f184754051d709d0f2832c36D`](https://sepolia.etherscan.io/address/0x88e679d42190f06f184754051d709d0f2832c36D).
To redeploy, or to deploy to another public testnet with a funded account, use the
commands below and then point the dApp at the new address. `Sepolia` (chain ID `11155111`,
explorer `sepolia.etherscan.io`) and `Base Sepolia` (chain ID `84532`, explorer
`sepolia.basescan.org`) are both listed in `docs/config.js`; a wallet connected to an
unlisted chain shows “No FundChain contract is configured for Chain `<id>`” until you
add that chain to `config.js` or supply an address.

```bash
# Sepolia example — for Base Sepolia use RPC_URL=https://sepolia.base.org
export RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
export PRIVATE_KEY=0xYourFundedTestnetKey
forge script script/Deploy.s.sol --rpc-url "$RPC_URL" --private-key "$PRIVATE_KEY" --broadcast
```

Put the printed address in `docs/config.js` under that chain (or paste it in the wallet
dialog, or open `.../?contract=0xYourAddress`), and fund the wallet with testnet ETH.
Base Sepolia also has test USDC at
`0x036CbD53842c5426634e7929541eC2318f3dCF7e` (6 decimals); uncomment it under `tokens`
in `config.js` if you want it offered in the launch form. The public RPC in `config.js`
is used only when adding the network to a wallet; reads and writes always go through
the wallet's own RPC connection.

> Note: the on-chain flow is exercised end to end against a local Anvil node
> (wallet connect, ETH + ERC-20 launch/pledge/approve, account switch, unpledge,
> cancel, refund, creator claim, disconnect, and simulation fallback). The contract is
> deployed on Sepolia, but the full UI flow has not been end-to-end tested on Sepolia,
> Base Sepolia or Ethereum mainnet.

## Architecture

### Campaign storage

```solidity
struct Campaign {
    address creator;
    address token;      // address(0) => native ETH
    uint256 goal;
    uint256 pledged;
    uint64 startAt;
    uint64 endAt;
    bool claimed;
    bool canceled;
}
```

Per-backer accounting lives in:

```solidity
mapping(uint256 => mapping(address => uint256)) public pledgedAmount;
```

Campaigns are identified by a monotonically increasing `campaignCount`. A campaign
exists when `id < campaignCount`.

### Lifecycle

```
launch ──► scheduled ──► active ──► ended ──┬── goal reached ──► claim (creator)
             │             │                │
             │             └── unpledge ◄────┘
             │                              └── goal missed ───► refund (each backer)
             └── cancel (creator, before startAt)
```

- Pledging is enabled for `startAt <= block.timestamp <= endAt`.
- Unpledging is enabled for `startAt <= block.timestamp < endAt`.
- Settlement (claim or refund) requires `block.timestamp > endAt`.
- Cancellation is only possible while `block.timestamp < startAt`; no funds can be
  pledged yet, so cancellation needs no refund logic.

### Function flows

#### `launch(token, goal, startAt, endAt)`

1. Reject zero goal, past start, non-increasing end, duration above 90 days, and
   non-contract ERC-20 addresses.
2. Allocate the next campaign ID (`campaignCount++`).
3. Persist the campaign and emit `CampaignLaunched`.

#### `pledge(id, amount)` — payable, `nonReentrant`

1. Load the campaign and require it is not canceled and is inside its active window.
2. **ETH campaign** (`token == address(0)`): require `msg.value > 0` and
   `amount == msg.value`.
3. **ERC-20 campaign**: require `msg.value == 0`, `amount > 0`, then
   `safeTransferFrom(msg.sender, address(this), amount)`.
4. Increase campaign and backer accounting, then emit `Pledged`.

Overfunding is allowed. A campaign succeeds whenever `pledged >= goal`.

#### `unpledge(id, amount)` — `nonReentrant`

1. Require the campaign is active and `amount > 0`.
2. Require the caller's recorded balance is sufficient.
3. Decrement both balances **before** transferring ETH or tokens back.
4. Emit `Unpledged`, then pay out.

#### `claim(id)` — `nonReentrant`

1. Require caller is the creator, the deadline has passed, the goal was reached, and
   the campaign has not been claimed.
2. Set `claimed = true` **before** any transfer.
3. Compute `fee = pledged * platformFeeBps / 10_000`.
4. Pay `pledged - fee` to the creator and `fee` to `feeRecipient`.
5. Emit `Claimed`.

#### `refund(id)` — `nonReentrant`

1. Require the deadline has passed and the goal was missed (`pledged < goal`).
2. Read the caller's balance; require it is non-zero.
3. Clear the backer balance and decrement the campaign total **before** transferring.
4. Emit `Refunded`, then pay out the full remaining pledge.

Refunds are pull-based: each backer claims independently, so one reverting receiver
cannot block other refunds.

## Security Properties

- **Checks-Effects-Interactions** — all accounting is updated before external calls.
- **Reentrancy protection** — every value-moving entry point uses `nonReentrant`.
- **Safe token handling** — `SafeERC20` handles non-standard ERC-20 return values.
- **Safe ETH transfers** — low-level `call{value: ...}` with explicit success checks;
  no `.transfer()` / `.send()` gas assumptions.
- **No direct ETH** — `receive()` and `fallback()` revert, preventing accidental or
  forced accounting mismatches.
- **Custom errors** — gas-efficient, typed failures such as `NotCreator`,
  `CampaignNotActive`, `GoalNotReached`, `GoalAlreadyReached`, `InvalidAmount`, and
  `TransferFailed`.
- **Bounded platform fee** — owner-configurable fee is capped at 500 bps (5%).
- **Checks before state changes** — campaign IDs are validated before use, and
  duplicate claims/refunds are impossible.

### Notes on trust assumptions

- The owner can change the platform fee up to 5% and the fee recipient. Fees apply at
  claim time. Deploy with a fee you are comfortable with, or use a timelock/multisig
  owner in production.
- ERC-20 campaigns inherit the risk profile of the accepted token (fee-on-transfer,
  rebasing, or malicious tokens). Use reputable tokens; the contract credits the
  requested `amount`, so fee-on-transfer tokens may leave the contract undercollateralized.

## Deployment

The `Makefile` loads `.env` automatically, so `make deploy` can use `RPC_URL`,
`PRIVATE_KEY`, and the optional settings directly from that file.

```bash
cp .env.example .env
```

Minimal `.env` for a local dry run:

```dotenv
# Anvil account #0 — public test key, never use for real funds
PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
RPC_URL=http://127.0.0.1:8545
```

For a testnet or mainnet deployment, use a funded key and a real RPC endpoint.
Never commit `.env`.

`OWNER` defaults to the deployer, `FEE_RECIPIENT` defaults to `OWNER`, and
`PLATFORM_FEE_BPS` defaults to `0`. Empty or zero-address values fall back to those
defaults.

### Local end-to-end deployment

Terminal 1:

```bash
make anvil
```

Terminal 2 (with the Anvil key and RPC URL in `.env`):

```bash
make deploy-dry   # simulate only
make deploy       # broadcast to local Anvil
```

### Testnet deployment

```bash
# .env: set PRIVATE_KEY to a funded testnet key and RPC_URL to the testnet RPC

make deploy-dry
make deploy
```

Equivalent direct Foundry commands:

```bash
forge script script/Deploy.s.sol --rpc-url "$RPC_URL"

forge script script/Deploy.s.sol \
  --rpc-url "$RPC_URL" \
  --broadcast \
  --verify
```

## Example Usage

```solidity
// Launch an ETH campaign starting now, ending in 7 days, goal 10 ETH.
uint256 id = platform.launch(
    address(0),
    10 ether,
    uint64(block.timestamp),
    uint64(block.timestamp + 7 days)
);

// Pledge 1 ETH.
platform.pledge{value: 1 ether}(id, 1 ether);

// Withdraw 0.25 ETH before the deadline.
platform.unpledge(id, 0.25 ether);

// After the deadline:
// - If the goal was met, the creator calls claim(id).
// - If the goal was missed, each backer calls refund(id).
```

For an ERC-20 campaign, pass the token address at launch, approve the platform, and
call `pledge(id, amount)` with no ETH value.

## License

MIT
