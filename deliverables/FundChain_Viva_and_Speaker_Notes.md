# FundChain — Viva, Speaker Notes and Live-Demo Runbook

**Project:** FundChain: A Decentralized Crowdfunding Platform on Ethereum  
**Student:** Aaryan N · **Course:** BSc in Blockchain Technology · Academic Year 2026–2027  
**Department of Technology, Savitribai Phule Pune University, Pune**  
**Repository:** <https://github.com/Aryann-4/crowdfunding-platform>  
**Live demo:** <https://aryann-4.github.io/crowdfunding-platform/>

> How to use this document: Sections 1–4 are for preparing and delivering the 6-slide
> presentation and the live demo. Sections 5–8 are the technical explanation of the
> contract, tests, deployment and frontend that every member must know for the individual
> viva. Section 9 divides the work when several members present. Section 10 lists
> expected viva questions with model answers. Section 11 is the day-of checklist and
> Section 12 is a one-page fact sheet to revise in the last ten minutes.
>
> **Currency note (wallet update):** the dApp in `docs/` now opens in the original
> simulation mode but can also connect a browser wallet and send real ETH / ERC-20
> transactions to the deployed contract. The contract is now deployed on Ethereum
> Sepolia at `0x88e679d42190f06f184754051d709d0f2832c36D` (deployment tx
> `0xdc839c083a093c4b17a1b1397a52d69f42957077cad5140f59f522ca46e8b6bb`), and the hosted
> dApp points at it. The full UI transaction flow was verified end to end on local
> Anvil only; loading the real Sepolia contract through the dApp was verified read-only.
> Source-code verification on Etherscan is still pending an API key. This document has
> been updated to match. The existing 6-slide deck still
> says "simulated funds" on Slides 3–5 and lists "Wallet & testnet launch" as future
> scope on Slide 6; the spoken scripts in Section 3 below phrase those lines so they
> stay accurate when presenting that deck unchanged. The Solidity contract was not
> modified, so all 65 contract tests and the gas/size numbers still apply.

---

## 1. Deliverables and submission checklist

| Deliverable | File / Location | Notes |
| --- | --- | --- |
| Strict 6-slide presentation | `deliverables/FundChain_Project_Presentation.pptx` | Title, Problem Statement, Solution, Technology Used, System Working, Conclusion & Future Scope. Exactly 6 slides, speaker notes inside each slide. Fill your Roll No / Guide Name if the department requires them on the title slide. |
| Project report (SPPU / Department of Technology format) | `deliverables/FundChain_Project_Report.docx` | Cover, Abstract, Acknowledgment, Contents, List of Figures, List of Tables, Chapters 1–8, References, Appendices A–B. 13 captioned figures, 31 tables. Times New Roman throughout, A4, 1" margins, 1.5 line spacing, justified body. |
| Report diagrams | `deliverables/report_assets/` | 8 generated diagrams (use case, ER, DFD 0/1, activity, state, architecture, class) embedded in the report and reused for study. |
| Viva and speaker notes | `deliverables/FundChain_Viva_and_Speaker_Notes.md` | This document. |
| Smart contract | `src/CrowdfundingPlatform.sol` | Solidity `^0.8.24`, 422 lines including comments. |
| Test suite | `test/CrowdfundingPlatform.t.sol` | 65 tests; `test/mocks/MockERC20.sol` is a test-only token. |
| Deployment script and commands | `script/Deploy.s.sol`, `Makefile`, `.env.example` | Environment-driven; documented in Section 7 and report Appendix A. |
| Browser demo | `docs/` | Static HTML/CSS/JS published on GitHub Pages. Opens in **simulation mode** (simulated ETH/USDC balances, `localStorage`); **Connect wallet** switches to **on-chain mode** where an EIP-1193 wallet signs real ETH and ERC-20 transactions against `CrowdfundingPlatform`. Files: `index.html`, `styles.css`, `config.js`, `chain.js`, `wallet.js`, `app.js`. |
| CI workflow | `.github/workflows/test.yml` | `forge fmt --check`, `forge build --sizes`, `FOUNDRY_PROFILE=ci forge test -vvv`. |

**Before printing or submitting:**

1. **Replace the two placeholders in the report:** `[Roll No]` and `[Guide Name]`
   (cover, Acknowledgment and Section 1.2). They are the only placeholders left.
2. **Update the Word cross-reference fields.** Open the report in Microsoft Word, press
   `Ctrl+A` and then `F9` (on some keyboards `Fn+F9`); choose "Update entire table" if
   asked. Contents, List of Figures and List of Tables are Word `PAGEREF` fields and may
   display `0` until refreshed. Saving after the refresh stores the page numbers. Print
   the hardcopy from Word after the refresh and check the page numbers once.
3. **Check the PPT title slide** contains the correct student name, course, college and
   academic year (`Aaryan N`, `BSc in Blockchain Technology`, `Department of
   Technology, SPPU, Pune`, `2026–2027`). If the department requires a Roll No or Guide
   Name on the slide, add it in PowerPoint.
4. **Open the hosted demo and the repository** from the same laptop that will be used for
   the presentation; if the venue network is unreliable, run the local fallback in
   Section 4.1.
5. **Confirm `forge test` passes on the presentation laptop** before leaving
   (`export PATH="$HOME/.foundry/bin:$PATH"` first if `forge` is not found).

---

## 2. Project at a glance (the numbers to memorise)

| Item | Value |
| --- | --- |
| Project title | FundChain: A Decentralized Crowdfunding Platform on Ethereum |
| Core contract | `src/CrowdfundingPlatform.sol`, 422 lines, one production contract, not upgradeable |
| Language / compiler | Solidity `^0.8.24`, solc 0.8.24, EVM target Cancun, optimizer on (200 runs) |
| Toolchain | Foundry 1.9.0 (`forge`, `cast`, `anvil`, `chisel`) |
| Libraries | OpenZeppelin Contracts 5.1.0 (`Ownable`, `ReentrancyGuard`, `SafeERC20`, `IERC20`); forge-std 1.9.6 (tests and script only) |
| External functions | 9: `launch`, `cancel`, `pledge`, `unpledge`, `claim`, `refund`, `setPlatformFee`, `setFeeRecipient`, `getCampaign` (plus compiler-generated public getters and `receive`/`fallback`) |
| Events / custom errors | 8 events / 18 custom errors |
| Assets supported | Native ETH (`token == address(0)`) and any ERC-20 token (contract address) |
| Limits | `MAX_CAMPAIGN_DURATION = 90 days` (7,776,000 s); `MAX_FEE_BPS = 500` (5%); `BPS_DENOMINATOR = 10,000` |
| Campaign lifecycle | Scheduled (before `startAt`) → Active (`startAt ≤ now ≤ endAt`) → Ended (`now > endAt`) → Claimed (goal met) or Refunded per backer (goal missed); Canceled only before `startAt` |
| Core settlement rule | `pledged ≥ goal` → creator calls `claim`; `pledged < goal` → each backer calls `refund` |
| Fee formula | `fee = (pledged × platformFeeBps) / 10,000` (integer, rounds down); `creatorAmount = pledged − fee`; fee paid only at claim time |
| Tests | **65 passed, 0 failed, 0 skipped** — Launch 10, Cancel 4, Pledge 13, Unpledge 7, Claim 9, Refund 8, Security & admin 10, Fuzz 4 |
| Fuzz runs | 256 per fuzz test locally (default profile); 1,000 per fuzz test in CI (`FOUNDRY_PROFILE=ci`) |
| Deployed bytecode | **5,893 bytes** (EIP-170 limit 24,576 bytes; headroom 18,683 bytes) |
| Deployment cost | **1,273,083 gas** (measured with `forge test --gas-report`) |
| Demo state (simulation mode) | `localStorage` key `fundchain-demo-v1`; 6 seeded campaigns; simulated ETH and USDC balances; two demo wallets. No network calls, no real funds |
| On-chain mode | Connect an injected wallet (EIP-6963 discovery + `window.ethereum` fallback); contract resolved from `?contract=` → address saved in the wallet dialog → `docs/config.js` for that chain. Anvil Localhost (chain 31337) is preconfigured with `0x5FbDB2315678afecb367f032d93F642f64180aa3`; Sepolia (11155111) is preconfigured with the live deployment `0x88e679d42190f06f184754051d709d0f2832c36D`; Base Sepolia (84532) has an empty placeholder |
| On-chain transactions | `launch`, `pledge` (ETH with `value = amount`; ERC-20 after `approve` when allowance is insufficient), `unpledge`, `claim`, `refund`, `cancel` — all signed in the wallet |
| On-chain metadata | Campaign titles/stories/categories/icons are browser-local (`localStorage` key `fundchain-onchain-meta-v1`); the contract stores no title, story or backer count |
| Demo statuses | `upcoming`, `live`, `funded`, `failed`; "Missed" is the label shown for `failed` |
| Live demo rule | Hosted demo opens in simulation mode (no wallet/RPC needed). On-chain mode makes real transactions on the connected network — full transaction flow verified against local Anvil only; the Sepolia deployment was loaded read-only through the dApp |

**The one-sentence pitch:** FundChain moves crowdfunding escrow from a company account
into a Solidity contract, so any creator can launch a campaign, backers can pledge and
withdraw while it is live, and after the deadline the code itself decides whether the
creator claims the funds (less a fee capped at 5%) or every backer pulls back a full
refund.

**The five design choices to mention at least once:**

1. **Permissionless launch** — no owner approval; only objective limits (goal > 0,
   future start, deadline after start, duration ≤ 90 days, token is ETH or a contract).
2. **Live exit** — backers can `unpledge` part or all of their pledge before the deadline
   (`startAt ≤ now < endAt`), and withdrawals are allowed at the start boundary.
3. **Rule-based settlement** — `claim` requires `msg.sender == creator`, `now > endAt`,
   not already claimed and `pledged ≥ goal`; `refund` requires `now > endAt` and
   `pledged < goal`, and is **pull-payment per backer**.
4. **Bounded, minimal admin** — the `Ownable` owner can only change the fee (≤ 500 bps)
   and the fee recipient (non-zero); the owner cannot pause, cancel, move or block funds.
5. **Security by construction and verified by tests** — Checks-Effects-Interactions on all
   outgoing transfers, `nonReentrant` on all four value-moving functions, `SafeERC20` for
   tokens, low-level `call` with explicit success check for ETH, rejection of unsolicited
   ETH and unknown calldata, custom errors, and 65 tests including a real reentrancy
   attacker contract and four fuzz tests.

---

## 3. Six-slide speaker script

Timings are for a 10–12 minute slot with a 3–4 minute live demo (about 11 minutes in
total). If you have only 10 minutes, trim the detail in Slides 2 and 4, use demo steps
1–5 and 7 of Section 4 (skip the optional refund step 8), and keep the timings in
brackets on each slide heading. Never cut the opening sentence or the conclusion. The
notes already stored inside the PPTX give a shorter version of each script.

### Slide 1 — Title (0:00–0:45)

**On screen:** FundChain wordmark, tagline, student/course/college/academic year, repo
and live-demo addresses, editorial demo screenshot.

**Goal:** Say who you are, what FundChain is, and what you will show.

**Script:**

> Good morning. We are presenting **FundChain**, a decentralized crowdfunding platform on
> Ethereum. Today a crowdfunding site decides who can raise, holds the money, sets its
> fees and decides whether backers get refunded. FundChain replaces those promises with
> a Solidity smart contract: it holds every pledge in escrow, enforces a fee cap of five
> per cent, and decides settlement automatically from the campaign's goal and deadline.
> We built the complete project — the smart contract, a Foundry test suite of 65
> tests, a deployment script with CI, and a live browser demonstration. The repository
> and the demo link are on the screen. Here is the problem we are solving.

*(If presenting as a team: each member introduces themselves and the part they own in
one sentence after the first sentence. If solo, omit that step.)*

### Slide 2 — Problem Statement (0:45–2:00)

**On screen:** Four pain-point cards — gatekeepers, opaque fees, refunds depend on
trust, funds sit with intermediaries — and the gap banner.

**Goal:** Make the audience feel the four concrete problems, then state the gap.

**Script:**

> Crowdfunding is popular, but the model has a structural weakness: both sides have to
> trust the platform. A creator first has to be **accepted** by the platform, which
> curates listings and can change the rules after a campaign goes live. The creator
> cannot see the true **cost** in advance, because listing, payment-processing and
> payout fees are set off-chain and can vary.
>
> For a backer the risk is sharper. When a campaign misses its goal, the contribution
> is sitting in the platform's bank account. Whether and when it is refunded is a
> **platform policy** — a support ticket, not a right that the backer can enforce. And
> while a campaign is running, the money is under the **custody** of an intermediary;
> neither side can verify the settlement rules from the outside.
>
> So our gap is: a transparent escrow with enforceable refunds and automatic
> settlement, where the rules are visible to everyone and cannot be quietly
> overridden. That is what FundChain implements.

**Transition:** "Here is our solution."

### Slide 3 — Solution (2:00–3:30)

**On screen:** Three numbered steps (Launch → Pledge and unpledge → Settle by rule),
the core rule `pledged ≥ goal → creator claims / pledged < goal → backers refund`, and
four property chips: on-chain escrow, withdraw while live, ETH + ERC-20, fee capped at
5%.

**Goal:** Explain the product in three moments and state the core rule exactly.

**Script:**

> FundChain is a smart-contract escrow. It works in three moments.
>
> **First, launch.** A creator calls `launch` with the funding goal, the asset — native
> ETH or an ERC-20 token — a start time and a deadline. The only limits are objective:
> the goal must be positive, the start cannot be in the past, the deadline must be after
> the start, and the campaign can last at most 90 days. There is no listing approval
> and no listing fee.
>
> **Second, pledge and unpledge.** During the live window, from `startAt` through
> `endAt`, any backer can pledge. If the campaign is live, a backer can also change
> their mind and withdraw part or all of their pledge before the deadline. That is
> `unpledge`, and it is deliberately one step.
>
> **Third, settle by rule.** After the deadline exactly one of two things is true.
> If the total pledged is at least the goal, only the creator can call `claim`. The
> contract keeps a platform fee of at most five per cent — 500 basis points — and sends
> the rest to the creator. If the total is below the goal, each backer calls `refund`
> and gets their full remaining pledge back.
>
> The refunds are **pull-payment**: the contract does not loop over backers. Each
> backer withdraws independently, so one bad or blocked receiver cannot stop anyone
> else. A refund is a contract guarantee, not a support ticket.

**Transition:** "The stack we used to make that small and verifiable is on the next
slide."

### Slide 4 — Technology Used (3:30–4:45)

**On screen:** Six technology cards (Solidity 0.8.24, OpenZeppelin 5.1.0, Foundry,
HTML/CSS/JavaScript, GitHub Actions + Pages, ETH/ERC-20) and a toolchain strip.

**Goal:** Justify each tool by the job it does; do not read the cards.

**Script:**

> Every choice here is about keeping the trust-critical code small and testable.
>
> The contract is **Solidity 0.8.24**, compiled for the Cancun EVM. We did not write
> the security primitives ourselves; we used **OpenZeppelin Contracts 5.1.0** — three
> modules. `Ownable` restricts the two configuration functions to one owner.
> `ReentrancyGuard` puts the `nonReentrant` lock on every value-moving function.
> `SafeERC20` handles tokens whose transfer does not return a Boolean, and
> `IERC20` is the token's interface.
>
> Development and verification use **Foundry**: `forge` builds, tests and produces gas
> reports; `anvil` gives us a local chain; `cast` is used for calls and inspection.
> The suite has **65 tests**, including four fuzz tests that run 1,000 inputs each in
> continuous integration.
>
> The frontend is **plain HTML, CSS and JavaScript** with no framework, bundler or
> external dependency — served directly from the `docs/` folder by **GitHub Pages**.
> It has two modes: a zero-setup simulation and an on-chain mode that connects an
> injected Ethereum wallet (EIP-1193/EIP-6963) and sends real transactions to the
> contract. **GitHub Actions** runs formatting, a size check and the full test profile
> on every push. And the one lifecycle covers both native **ETH** and standard **ERC-20**
> tokens. The important point is that there is no off-chain backend server holding
> state: the smart contract is the backend logic.

**Transition:** "Let me show how it actually runs."

### Slide 5 — System Working (4:45–6:00, then switch to browser for the live demo)

**On screen:** Architecture strip (Actors → FundChain dApp → CrowdfundingPlatform.sol →
ETH/ERC-20 escrow), four steps (Explore, Launch, Back, Track & settle), the demo
boundary note, and demo screenshots.

**Goal:** Connect the architecture to the demo in one breath, then start the live
walkthrough. Do not describe every screenshot — the browser is the demo.

**Script:**

> This slide is the whole system in one picture. Actors — creator, backer and owner —
> use the FundChain interface, which calls one contract, `CrowdfundingPlatform`, and
> the contract holds the ETH or ERC-20 escrow. The lifecycle has just three phases:
> scheduled, active and ended. A campaign can be cancelled only by its creator and
> only before it starts. While active, `pledge` adds to the campaign total and to the
> backer's ledger, and `unpledge` subtracts both before sending funds back. After the
> deadline, `claim` pays the creator only if the goal was met; `refund` pays each
> backer only if the goal was missed.
>
> The interface opens in a **simulation** that uses simulated ETH and USDC balances in
> the browser, so every flow can be shown without a wallet or real funds. From the
> header we can also **connect a browser wallet** and switch to on-chain mode, where the
> same buttons sign real ETH and ERC-20 transactions against the deployed contract. The
> Solidity contract remains the source of truth for settlement. Let me show you on the
> live demo.

*(Switch to the browser tab with the hosted demo. Follow Section 4; come back to Slide 6
after the demo. If the network fails, use the local fallback in Section 4.1 or point to
the report screenshots in Figures 6.3–6.7.)*

### Slide 6 — Conclusion & Future Scope (after demo, ~1.5 minutes)

**On screen:** Four achievement cards, four metrics (65 tests, 2 asset types, ≤ 5%
maximum fee, ≤ 90 days per campaign), five future-scope items, thank-you line.

**Goal:** Summarise what exists now, state limits honestly, and show the path forward.

**Script:**

> To conclude: FundChain delivers the complete crowdfunding lifecycle as enforceable
> on-chain logic. We have a working contract, **65 passing tests**, a live responsive
> demo, and a deployment script with CI. The outcomes that matter are that a refund is
> enforced by code, the fee can never exceed five per cent, and ETH and ERC-20
> campaigns share one tested lifecycle.
>
> We are equally clear about what is **not** done. Wallet connection and on-chain ETH
> and ERC-20 pledges work, and the contract is deployed on Ethereum Sepolia
> (`0x88e679d42190f06f184754051d709d0f2832c36D`) with the hosted dApp pointing at it. The
> full transaction flow, however, has been verified end to end only against a local
> Anvil chain, not by sending transactions through the UI on Sepolia or mainnet; and
> campaign titles and stories are kept in browser storage because the contract does not
> store them. The contract has not had an independent audit, and the owner is a single
> account. That gives us five concrete next steps:
>
> **One**, verify the Sepolia source on Etherscan (needs an Etherscan API key) and run
> the full UI transaction flow on Sepolia.
> **Two**, index events with a subgraph for discovery and notifications, so campaign
> metadata and backer counts do not depend on one browser. **Three**, production
> hardening: an independent audit, a multisig with a timelock as owner, and explicit
> support for fee-on-transfer tokens. **Four**, milestone funding, so creators receive
> funds in tranches approved by backers. And **five**, mobile packaging with account
> abstraction and gasless onboarding.
>
> Thank you. We are happy to take questions and to walk through any function in the
> code.

---

## 4. Live-demo runbook (3–4 minutes)

### 4.1 Before the presentation

- Open the hosted demo: <https://aryann-4.github.io/crowdfunding-platform/>.
- Click **Reset demo** in the footer once so you start from the six seeded campaigns.
  The page opens in **simulation mode** (header shows “Demo network”). Do not connect a
  real wallet unless you deliberately want the optional on-chain segment (Section 4.2.1).
- Open the repository in a second browser tab: <https://github.com/Aryann-4/crowdfunding-platform> — so you can show the code instantly if asked.
- Keep a terminal in the repository with `forge test` already run once (scrollback visible), and a third tab ready for the local fallback if needed:

  ```bash
  make demo
  # or: python3 -m http.server 8787 --directory docs
  # open http://127.0.0.1:8787/
  ```

- Browser zoom 100–125 %; notifications off; no other tabs visible. Have the demo
  section (click **Explore campaigns**) at the top so the grid is visible.

**Seeded campaigns (after Reset):**

| # | Title | Asset | Goal | Pledged | Backers | Timing | Derived status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Solar micro-grids for Kibera | ETH | 45 | 31.4 | 184 | started 5 days ago, ends in 9 days | live |
| 2 | Open-source prosthetic hand | USDC | 80,000 | 92,400 | 612 | ended 2 days ago | funded |
| 3 | Community radio for the Andes | ETH | 18 | 6.2 | 47 | ended 4 days ago | failed ("Missed") |
| 4 | Reef restoration drones | USDC | 120,000 | 47,500 | 238 | started 9 days ago, ends in 21 days | live |
| 5 | Learn-to-code scholarships | ETH | 60 | 60 | 301 | ended 1 day ago | funded |
| 6 | Mobile clinic for rural Ghana | USDC | 50,000 | 12,300 | 92 | started 10 days ago, ends in 4 days | live |

**Demo wallets:** `0xA14c...9C42` (10 ETH, 25,000 USDC) and `0x7B02...31E8` (2.5 ETH,
5,000 USDC). The demo headline shows the hero with **Connect wallet / Launch campaign /
Explore campaigns**, four statistic cards (Pledged in ETH, Pledged in USDC, Live
campaigns, Total backers). Below that is the campaign grid with a row of four status
filters — All, Live, Funded and Missed (Missed selects the failed campaign) — and no
search box. After a demo account is chosen, the header button shows its truncated
address and reveals the ETH and USDC balances in a tooltip; the pledge dialog shows
the spendable balance for the selected asset.

### 4.2 The walkthrough

| # | Do this | Point this out | Say this | Contract mirror |
| --- | --- | --- | --- | --- |
| 1 | Load the page, point at the four statistic cards and the campaign cards. | The numbers are computed from the demo state; three live, two funded, one missed. | "These are the six simulated campaigns. Status is derived from the clock and pledged versus goal, exactly like the contract's time guards and success condition." | `statusOf()` ≈ `_requireActive`, `claim`/`refund` guards |
| 2 | In the campaigns section, click **Live**, then **Missed** (shows the failed campaign), then **All**. | The grid filters to live or failed campaigns; the active button is highlighted and marked pressed. | "Discovery is a frontend concern; the contract only stores ids, assets, amounts and timestamps, and emits events an indexer would use." | Events (`CampaignLaunched`, `Pledged`, …) are the indexing surface |
| 3 | Click **Connect wallet** (top-right). Point out the browser-wallet section at the top (empty if no extension is installed) and the two demo accounts under "Simulation accounts". Choose `0xA14c...9C42`. | The button now shows the truncated address; its tooltip lists 10 ETH and 25,000 USDC. The pill stays "Demo network". | "For this walkthrough I am choosing a simulated account — no extension, no real funds. The buttons above it list real browser wallets and switch the page to on-chain mode; I will show that only if you want to see a live transaction." | Represents `msg.sender`; the real-wallet buttons use EIP-1193 `eth_requestAccounts` |
| 4 | Open **Solar micro-grids for Kibera** ("Back this campaign") → in the pledge dialog enter `999` ETH and click **Pledge now**. Then enter `0.5` and pledge. | First: inline error "more than your demo balance", `aria-invalid` set next to the field. Then: raised rises from 31.4 to 31.9, backers from 184 to 185, the dialog's balance line drops from 10 to 9.5 ETH (and the header tooltip agrees), toast confirms. | "Validation is the same idea as `InvalidAmount`: positive and affordable. A pledge adds to both the campaign total and my personal ledger." | `pledge(id, amount)`: active window, asset checks, `campaign.pledged += amount`, `pledgedAmount[id][sender] += amount`, `Pledged` event |
| 5 | Open the same campaign's detail dialog; point at "You have pledged 0.5 ETH" and click **Withdraw pledge**. | The pledge clears, wallet returns to 10 ETH, raised returns to 31.4, backers to 184; the withdraw button disappears. | "This is `unpledge`: allowed only while the campaign is live, and the accounting is reduced before the transfer goes out." | `unpledge(id, amount)`: not canceled, `startAt ≤ now < endAt`, decrements both balances, then `_payout` |
| 6 | Click **Launch campaign**; submit with the title empty, then with goal `0`; then create a campaign with title "Community solar for Oakwood", goal `25`, ETH, 30 days and a short story. | Both invalid submissions show field-level errors and no campaign is added. The valid one appears at the top of the grid as **Live**, raised 0 of 25 ETH. | "This simulation validates a title and a positive goal, and offers durations of 7, 14, 30, 60 or 90 days — so it cannot create a campaign that breaks the contract's 90-day limit. In simulation the campaign goes live immediately; on-chain, `launch` takes explicit `startAt`/`endAt` and the dApp schedules the start shortly after the latest block." | `launch(token, goal, startAt, endAt)` + `CampaignLaunched` |
| 7 | Open **Open-source prosthetic hand** (funded) and **Community radio for the Andes** (failed, no pledge). | Funded shows a disabled **Goal reached**; failed without a pledge shows a disabled **Campaign ended**. | "Whether a settlement action exists depends on the outcome: successful campaigns are claimable by the creator; failed campaigns are refundable by each backer who pledged." | `claim` guard `pledged ≥ goal`; `refund` guard `pledged < goal` |
| 8 | (Optional, 45 s) Demonstrate **refund** by simulating time passing. Back Solar micro-grids with 0.5 ETH if you have not already; open DevTools console and run the snippet below; reload; open the campaign and click **Claim refund**. | The card becomes **Missed**; the dialog offers **Claim refund**; clicking it returns 0.5 ETH and clears the pledge. | "In the browser we simulate the deadline passing, just as the Foundry tests use `vm.warp`. In the contract the same rule is enforced with `block.timestamp > endAt` and `pledged < goal`." | `refund(id)`: `now > endAt`, `pledged < goal`, balance > 0, zeroes ledger, reduces total, emits `Refunded`, pays out |
| 9 | Click **Reset demo** in the footer. | The six seeded campaigns return and the demo wallet disconnects. (If a real wallet were connected, use **Disconnect** in the wallet dialog instead; Reset only resets the simulation state.) | "Reset clears the simulation state so the next examiner gets the same starting point." | No on-chain equivalent; the hosted demo is stateless on the server |

**Snippet for step 8 (paste into the browser DevTools console):**

```js
// Demo-only "time travel": make campaign id "1" (Solar micro-grids) fail after reload.
const k = "fundchain-demo-v1";
const s = JSON.parse(localStorage.getItem(k));
const c = s.campaigns.find((x) => x.id === "1");
c.endAt = Date.now() - 1000;          // deadline in the past
localStorage.setItem(k, JSON.stringify(s));
location.reload();
```

Why this works: campaign 1 has goal 45 ETH and about 31.9 ETH pledged after a 0.5 ETH
demo pledge, so `pledged < goal`. Once `endAt` is in the past, `statusOf()` returns
`failed`, and if you have a pledge the detail dialog offers **Claim refund**. A demo
wallet holds at most 10 ETH, while campaign 1 needs about 13.6 ETH more to reach its
45 ETH goal, so a single visitor cannot push it over the goal from the seed state
(31.4 + 10 < 45) — a 0.5 ETH pledge keeps `pledged < goal`. You can use either live
campaign. Be transparent that
this is a demo device for compressing time; the contract has no such switch and uses
`block.timestamp`.

**If asked during the demo "Is this a real transaction?"** Answer plainly. In the
default **simulation mode**: "No — this mode uses browser balances so the demo works
without a wallet or testnet; the transaction counts here are simulated. The contract
rules it mirrors are verified separately by 65 Foundry tests." In **on-chain mode**
(header pill names the network, e.g. "Anvil Localhost", and the banner names the
contract): "Yes — that was signed in my wallet and sent to the contract on this
network; the campaign total I just refreshed is read from the chain." Never imply
simulated activity is on-chain, and never call a local-Anvil transaction a mainnet one.

### 4.2.1 Optional on-chain segment (3–4 minutes, needs a wallet + local Anvil)

Rehearse this only if the presentation machine has MetaMask (or another injected
wallet) and Anvil/Foundry available; otherwise keep the hosted simulation walkthrough.
Full setup commands are in the README ("Try on-chain mode locally"). In short:
`anvil` on `127.0.0.1:8545` (chain 31337), deploy `CrowdfundingPlatform` from Anvil
account #0 so it lands at `0x5FbDB2315678afecb367f032d93F642f64180aa3` (already in
`docs/config.js`), optionally deploy `MockERC20` and mint yourself tokens, and import an
Anvil test account into the wallet. Anvil accounts are public test keys — never use
them with real funds. The hosted GitHub Pages site can be used with local Anvil only if
the wallet is on chain 31337 and the page is allowed to reach it (in practice, serve
`docs/` locally with `make demo`).

| # | Do this | Point this out | Say this | Contract mirror |
| --- | --- | --- | --- | --- |
| O1 | Open `http://127.0.0.1:8787/`, click **Connect wallet**. The dialog lists detected browser wallets (EIP-6963) and keeps the two demo accounts below. Choose the browser wallet and approve the connection. | Header pill changes to the network name, a banner names the contract, and the empty on-chain grid says no on-chain campaigns yet. | "The dApp only sees the account the wallet exposes; signing happens inside the wallet. On-chain mode reads campaigns straight from the contract." | `eth_requestAccounts`; reads `campaignCount` and `getCampaign(id)` |
| O2 | Click **Launch campaign**, fill a title, ETH, goal `10`, duration `7` days, and publish. | The transaction is signed in the wallet; for about 20 seconds the new card is **Upcoming**, then **Live**. | "`launch` requires `startAt ≥ block.timestamp` and `endAt > startAt`, so the dApp schedules the start 20 seconds after the latest block. The title and story stay in localStorage because the contract does not store them." | `launch(address(0), 10e18, startAt, endAt)`; `CampaignLaunched` |
| O3 | Open the campaign, click **Back this campaign on-chain**, enter a small ETH amount, confirm. Then open the detail dialog and click **Withdraw my pledge**. | The wallet prompts once per action; the raised total, progress bar and your pledge refresh from the chain after each receipt; **Withdraw** disappears after use. | "For ETH, `pledge` is payable and requires `msg.value == amount`. Unpledge returns the full recorded pledge while the campaign is live — here the read-back comes from the chain, not localStorage." | `pledge{value: amount}(id, amount)`; `unpledge(id, amount)` |
| O4 | (Optional ERC-20) Launch a campaign with **Other ERC-20 token…** and the deployed token address, then pledge from a wallet that holds the token. | The pledge dialog shows the token balance and an approval note; the wallet asks for **approve** first, then **pledge**. | "ERC-20 tokens are pulled with `transferFrom`, so the dApp first checks `allowance` and only asks for approval when it is too low. Non-standard tokens like USDT need the allowance reset to zero first, and the dApp handles that." | `approve(platform, amount)` then `pledge(id, amount)` |
| O5 | Click **Disconnect** in the wallet dialog. | The simulation campaigns and the Demo network pill return; **Reset demo** is available again. | "Disconnecting clears the auto-reconnect key and restores the simulation state, so the hosted demo still works with no wallet." | `eth_accounts` is empty; no chain state is changed |

**If asked about timing or settlement during on-chain mode:** status uses the latest
block's `block.timestamp` anchored in the browser, not the computer clock, so the cards
agree with the contract's guards. After the deadline, a missed campaign offers **Claim
refund on-chain** to a wallet that pledged, and a funded campaign offers **Claim funds
(creator)** only to the creator's address. Use `cast rpc evm_increaseTime` / `evm_mine`
on Anvil to fast-forward time for this demonstration.

**What was actually tested:** during development an automated headless-Chromium run
against local Anvil passed 10 groups with no console errors — wallet connect via an
injected provider, launch and pre-start cancel, reload with silent auto-reconnect, ETH
launch/pledge/unpledge/re-pledge, ERC-20 launch + approve + pledge, account switch,
overfunding to 600 TUSD against a 500 goal, time-jump refund (exactly 3 ETH out) and
creator claim (600 TUSD out, fee included), backer-cannot-claim, validation errors,
contract validation, disconnect → simulation restored, and the original demo-wallet
pledge. That script lives outside the repository; there is no committed browser test
suite. The real Sepolia deployment was loaded read-only through the dApp with a
MetaMask-like provider (connected wallet, Sepolia banner, empty on-chain grid, no
errors). No UI transaction was sent on Sepolia or mainnet.

### 4.3 Fallback if the browser or network fails

- If the hosted site cannot load: run `make demo` (or `python3 -m http.server 8787 --directory docs`) from the repository and open `http://127.0.0.1:8787/`.
- If no laptop/browser is available: present Slide 5 and the report Figures 6.3–6.7
  (the five screenshots) and run the contract tests in the terminal instead.
- Deep links for a short demonstration: use the four supported values —
  `?demo=launch` (pre-filled launch dialog), `?demo=pledge` (connects a demo wallet and
  opens the pledge dialog for campaign 1), `?demo=detail` (opens campaign 1's detail),
  `?demo=wallet` (opens the wallet chooser).

---

## 5. Smart-contract deep dive

**File:** `src/CrowdfundingPlatform.sol` (422 lines). If you learn one file thoroughly,
learn this one. Everything else in the project verifies or demonstrates it.

### 5.1 Skeleton and state

```solidity
contract CrowdfundingPlatform is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_CAMPAIGN_DURATION = 90 days; // 7,776,000 seconds
    uint256 public constant MAX_FEE_BPS = 500;               // 5%
    uint256 public constant BPS_DENOMINATOR = 10_000;

    struct Campaign {
        address creator;   // who launched it; may cancel before start and claim after success
        address token;     // address(0) = native ETH, otherwise the ERC-20 contract
        uint256 goal;      // target in wei or token smallest unit; must be > 0
        uint256 pledged;   // running total currently held for this campaign
        uint64  startAt;   // inclusive start of pledge window
        uint64  endAt;     // inclusive end of pledge window; claim/refund after it
        bool    claimed;   // true once the creator has claimed
        bool    canceled;  // true once the creator canceled before startAt
    }

    uint256 public campaignCount;                                   // number of campaigns; ids are 0..count-1
    mapping(uint256 => Campaign) public campaigns;                  // campaign records by id
    mapping(uint256 => mapping(address => uint256)) public pledgedAmount; // per-backer ledger
    uint256 public platformFeeBps;                                  // 0..500, read at claim time
    address public feeRecipient;                                    // receives the fee on claim
}
```

- **Inheritance:** `Ownable` gives `owner()` and `onlyOwner`; `ReentrancyGuard` gives
  `nonReentrant`. `using SafeERC20 for IERC20` adds `safeTransferFrom` and
  `safeTransfer` to the token interface.
- **Storage:** each `Campaign` takes 5 slots (creator, token, goal, pledged, and one
  packed slot for `startAt` + `endAt` + `claimed` + `canceled`). The two mappings hold
  the campaign records and the per-backer ledger. `campaignCount`, `platformFeeBps` and
  `feeRecipient` are scalars.
- **Constants:** 90 days = 7,776,000 seconds; fee cap = 500 bps = 5%;
  `BPS_DENOMINATOR` = 10,000. Constants are compiled into the bytecode and cannot be
  changed by anyone (unlike `platformFeeBps`, which is storage set at construction).
- **Units:** all amounts are integers in the asset's smallest unit — wei for ETH
  (1 ETH = 10^18 wei), the token's base unit for ERC-20. There is no floating point
  anywhere in the contract.
- **Interface:** 8 events (`CampaignLaunched`, `CampaignCanceled`, `Pledged`,
  `Unpledged`, `Claimed`, `Refunded`, `PlatformFeeUpdated`, `FeeRecipientUpdated`) and
  18 custom errors. The event names and indexed parameters are listed in report
  Tables 6.3–6.4 and Appendix B.

### 5.2 Lifecycle and guard matrix

The phases are determined by `block.timestamp` (`now`) and two flags; there is no
separate status variable.

| Phase | Condition | What is allowed |
| --- | --- | --- |
| Scheduled | `now < startAt` and not canceled | Creator may `cancel`. Pledging and unpledging revert. |
| Canceled | `canceled == true` | Terminal. `pledge` and `unpledge` revert with `CampaignNotActive`; `claim` reverts with `GoalNotReached` (pledged is 0 and goal > 0); `refund` reverts with `InvalidAmount` (balance 0). |
| Active | `startAt ≤ now ≤ endAt` and not canceled | `pledge` (ETH or ERC-20); `unpledge` only while `now < endAt`. `claim`/`refund` revert with `CampaignStillActive` while `now ≤ endAt`. |
| Ended, goal met | `now > endAt` and `pledged ≥ goal` | Creator may `claim` once. `refund` reverts with `GoalAlreadyReached`. |
| Ended, goal missed | `now > endAt` and `pledged < goal` | Each backer with a recorded balance may `refund` once. `claim` reverts with `GoalNotReached`. |

Note the deliberate asymmetry at the boundaries: **pledge is inclusive** of `endAt`;
**unpledge is exclusive** of `endAt` (`startAt ≤ now < endAt`); **claim and refund
require strictly after** `endAt`; **cancel requires strictly before** `startAt`; and
**pledge is allowed at `startAt`**. This leaves no instant at which an operation could
both remove funds and settle them, and it is covered by boundary tests
(`test_PledgeETHAtDeadline`, `test_UnpledgeRevertsAfterEnd`,
`test_ClaimRevertsBeforeEnd`, `test_CancelRevertsAfterStart`, etc.).

**Full function reference:**

| Function | Who / when | Checks (in code order) | State changes and transfers | Event |
| --- | --- | --- | --- | --- |
| `constructor(initialOwner, initialFeeRecipient, initialPlatformFeeBps)` | Deployment | `initialPlatformFeeBps ≤ 500` (else `InvalidFeeBps`); `initialFeeRecipient != 0` (else `InvalidFeeRecipient`); `Ownable(initialOwner)` rejects zero owner | Sets `platformFeeBps`, `feeRecipient` | `PlatformFeeUpdated(0, fee)`, `FeeRecipientUpdated(0, recipient)` |
| `launch(token, goal, startAt, endAt) → id` | Anyone; permissionless | `goal > 0` (`InvalidAmount`); `startAt ≥ now` (`InvalidStartTime`); `endAt > startAt` (`InvalidEndTime`); `endAt − startAt ≤ 90 days` (`InvalidDuration`); `token == 0` or `token.code.length > 0` (`InvalidToken`) | `id = campaignCount++`; writes `campaigns[id]` with `creator = msg.sender`, `pledged = 0`, both flags false; no funds move | `CampaignLaunched(id, msg.sender, token, goal, startAt, endAt)` |
| `cancel(id)` | Creator only; `now < startAt` | Campaign exists (`CampaignNotFound`); caller is creator (`NotCreator`); not already canceled (`CampaignAlreadyCanceled`); `now < startAt` (`CampaignAlreadyStarted`) | `canceled = true`; no funds exist yet, so no refund needed | `CampaignCanceled(id, creator)` |
| `pledge(id, amount)` payable, `nonReentrant` | Any backer; `startAt ≤ now ≤ endAt`; not canceled | Campaign exists; `_requireActive` (`CampaignNotActive`). ETH path: `msg.value > 0` and `amount == msg.value` (`InvalidAmount`). ERC-20 path: `msg.value == 0` and `amount > 0` (`InvalidAmount`); `safeTransferFrom(msg.sender, this, amount)` | ETH: value is already in the contract. ERC-20: tokens pulled first. Then `campaign.pledged += amount` and `pledgedAmount[id][msg.sender] += amount`. Overfunding allowed | `Pledged(id, msg.sender, amount)` |
| `unpledge(id, amount)` `nonReentrant` | Any backer with a balance; `startAt ≤ now < endAt`; not canceled | Campaign exists; not canceled, `now ≥ startAt`, `now < endAt` (`CampaignNotActive`); `amount > 0` (`InvalidAmount`); `amount ≤ pledgedAmount[id][msg.sender]` (`InvalidAmount`) | In `unchecked`: reduces the caller's balance and `campaign.pledged` by `amount`; then `_payout(token, msg.sender, amount)` | `Unpledged(id, msg.sender, amount)` |
| `claim(id)` `nonReentrant` | Creator only; `now > endAt`; `pledged ≥ goal`; not claimed | Campaign exists; `msg.sender == creator` (`NotCreator`); `now > endAt` (`CampaignStillActive`); `!claimed` (`AlreadyClaimed`); `pledged ≥ goal` (`GoalNotReached`) | `claimed = true`; `fee = pledged × platformFeeBps / 10_000`; `creatorAmount = pledged − fee`; pays creator, then fee recipient if `fee != 0` | `Claimed(id, creator, creatorAmount, fee)` |
| `refund(id)` `nonReentrant` | Any backer with a balance; `now > endAt`; `pledged < goal` | Campaign exists; `now > endAt` (`CampaignStillActive`); `pledged < goal` (`GoalAlreadyReached`); caller balance `> 0` (`InvalidAmount`) | Clears the caller's ledger entry; `campaign.pledged -= balance`; pays the caller the full balance | `Refunded(id, msg.sender, balance)` |
| `setPlatformFee(newFeeBps)` | Owner only | `newFeeBps ≤ 500` (`InvalidFeeBps`) | `platformFeeBps = newFeeBps` | `PlatformFeeUpdated(previous, new)` |
| `setFeeRecipient(newRecipient)` | Owner only | `newRecipient != 0` (`InvalidFeeRecipient`) | `feeRecipient = newRecipient` | `FeeRecipientUpdated(previous, new)` |
| `getCampaign(id)` view | Anyone | Reverts with `CampaignNotFound` when `id ≥ campaignCount` | None; returns the `Campaign` struct | — |
| `receive()` / `fallback()` | Anyone | Always revert with `DirectEthTransferNotAllowed` | None; rejects plain ETH and unknown calldata | — |
| Public getters | Anyone | `campaigns(id)` returns zero values for a nonexistent id; `getCampaign(id)` is the existence-checked alternative | Read-only | — |
| `_getCampaign(id)` private view | Internal | `id ≥ campaignCount` → `CampaignNotFound` | Returns storage pointer | — |
| `_requireActive(campaign)` private view | Internal | Canceled, `now < startAt` or `now > endAt` → `CampaignNotActive` | None | — |
| `_payout(token, to, amount)` private | Internal; called by `unpledge`, `claim`, `refund` | Returns immediately if `amount == 0`; ETH: low-level `call{value: amount}("")`, reverts `TransferFailed` on failure; ERC-20: `safeTransfer` | Sends ETH or tokens | — |

**Two subtleties worth knowing:**

- **No explicit `canceled`/`claimed` checks in some guards.**
  `claim` does not test `canceled`: a canceled campaign always has `pledged == 0` and
  `goal > 0`, so it fails `pledged < goal` and reverts with `GoalNotReached`. `refund`
  does not test `canceled` or `claimed` either: canceled campaigns have no pledged
  balance (`InvalidAmount`), and a claimed campaign necessarily had `pledged ≥ goal`,
  so it reverts with `GoalAlreadyReached`. `unpledge` needs no `claimed` check because
  `unpledge` is possible only while `now < endAt`, whereas `claim` requires
  `now > endAt`; the two windows never overlap.
- **Order of checks in `unpledge` and `launch` arithmetic.** In `launch`,
  `_endAt - _startAt` is evaluated only after `if (_endAt <= _startAt) revert
  InvalidEndTime();`, so the checked subtraction cannot underflow. In `unpledge`, the
  `unchecked` block is safe because `_amount ≤ balance` (caller's ledger) and the
  campaign total is always at least any single ledger entry by invariant I1 below.

### 5.3 Function-by-function: what to say in 30 seconds each

**`launch` — "Any address can create a campaign, but only within objective limits."**

- Checks: positive goal, start not in the past, end after start, duration at most 90
  days, and a non-zero token must have deployed code. It does **not** check that the
  token is a well-behaved ERC-20 (see trust assumptions).
- Allocates the id by `campaignCount++` (0, 1, 2, …), writes a zero-pledged,
  unclaimed, uncanceled record with `creator = msg.sender`, and emits
  `CampaignLaunched`.
- `startAt` may equal `block.timestamp`: such a campaign is active immediately in the
  same block; `test_LaunchAtCurrentTimestamp` covers this.

**`cancel` — "Only the creator, and only before anyone could have pledged."**

- Time guard `now < startAt`; at `startAt` the campaign is active and cancellation is
  closed (`CampaignAlreadyStarted`). Because `pledge` requires `now ≥ startAt`, a
  canceled campaign can never hold funds, so cancellation needs no refund logic.
- Unknown id → `CampaignNotFound` via `_getCampaign`; non-creator → `NotCreator`;
  second cancel → `CampaignAlreadyCanceled`.

**`pledge` — "Two asset paths, one accounting update."**

- First load the campaign and enforce `!canceled && startAt ≤ now ≤ endAt`
  (`_requireActive`).
- ETH campaign (`token == address(0)`): require `msg.value > 0` and
  `_amount == msg.value`, so the ETH sent is exactly the amount credited; otherwise
  `InvalidAmount`.
- ERC-20 campaign: require `msg.value == 0` and `_amount > 0`; pull tokens with
  `safeTransferFrom(msg.sender, address(this), _amount)` (the caller must have approved
  the contract first; the test fixture pre-approves).
- After the transfer succeeds, credit **both** `campaign.pledged` and
  `pledgedAmount[id][msg.sender]`, then emit `Pledged`. Overfunding is allowed with no
  upper bound.
- Security note for the viva: for ERC-20 pledges the external token call happens before
  the state credit (safe because `nonReentrant` blocks re-entry into any guarded
  function and a failed transfer reverts the whole transaction). For all outgoing
  transfers — `unpledge`, `claim`, `refund` — state is fully updated before the payout
  (strict Checks-Effects-Interactions).

**`unpledge` — "Withdraw part or all of your own pledge before the deadline."**

- Guard: not canceled, `startAt ≤ now < endAt` (at `endAt` withdrawals stop, one second
  before settlement becomes possible at `endAt + 1`); `_amount > 0` and
  `_amount ≤ balance`.
- Effects first: subtract from the caller's ledger and from `campaign.pledged` inside
  `unchecked`; emit `Unpledged`; then `_payout`. A backer can pledge and unpledge
  repeatedly while the campaign is live.

**`claim` — "Only the creator, only after the deadline, only if the goal was met."**

- Guards: `msg.sender == creator`; `now > endAt`; `!claimed`; `pledged ≥ goal`.
- Effects: set `claimed = true` first (prevents a second claim even without the lock);
  compute `fee = (total × platformFeeBps) / BPS_DENOMINATOR` and
  `creatorAmount = total − fee`; emit `Claimed`.
- Interactions: pay the creator the full remaining amount (not merely the goal — the
  test `test_ClaimOverfundedCampaign` checks this), then pay the fee recipient if the
  fee is non-zero. If `platformFeeBps` is 0, the creator receives everything and no
  second transfer occurs.
- The fee is read from **current storage at claim time**, not snapshotted at launch.

**`refund` — "Only if the goal was missed, and each backer pulls their own money."**

- Guards: `now > endAt`; `pledged < goal`; caller's recorded balance > 0.
- Effects: set the caller's ledger entry to 0 and decrement `campaign.pledged` by that
  balance; emit `Refunded`.
- Interaction: pay the caller their entire remaining balance. A second call sees
  balance 0 and reverts with `InvalidAmount` (`test_RefundRevertsOnDoubleRefund`). A
  backer who partially withdrew before the deadline refunds only what remains
  (`test_RefundAfterPartialUnpledge`).

**`setPlatformFee` / `setFeeRecipient` — "Small, bounded, owner-only configuration."**

- `onlyOwner`; fee must be ≤ 500 bps; recipient must be non-zero; both emit an event
  with the old and new value. They touch no campaign state and move no funds. Setting
  the same value is permitted and emits the event with equal values.

**`getCampaign`, public getters, `receive`/`fallback`**

- `getCampaign(id)` returns the struct or reverts `CampaignNotFound`; the compiler-made
  getters (`campaigns`, `pledgedAmount`, `campaignCount`, `platformFeeBps`,
  `feeRecipient`, `owner`, the three constants) are read-only.
- `receive()` and `fallback()` always revert with `DirectEthTransferNotAllowed`, so ETH
  can enter only through `pledge` and is always matched by a ledger credit. Unknown
  calldata is rejected as well (`test_UnknownCalldataReverts`).

**`_payout` — "One place where value leaves the contract."**

```solidity
function _payout(address _token, address _to, uint256 _amount) private {
    if (_amount == 0) return;
    if (_token == address(0)) {
        (bool success,) = payable(_to).call{value: _amount}("");
        if (!success) revert TransferFailed();
    } else {
        IERC20(_token).safeTransfer(_to, _amount);
    }
}
```

ETH is sent with a low-level `call` and an explicit success check rather than
`transfer`/`send`, because `transfer` forwards only 2,300 gas, which breaks smart-contract
recipients and is not guaranteed to remain adequate; safety comes from the
`nonReentrant` lock and from state changes that happen before this call. ERC-20 payouts
use `safeTransfer` so tokens that return `false` or return nothing are handled
correctly.

### 5.4 Accounting model and invariants

The contract holds all ETH for all ETH campaigns in one balance and all of a given
ERC-20 token for all its campaigns in one token balance. Per campaign it tracks two
totals: `campaigns[id].pledged` (total currently held for that campaign) and the
per-backer `pledgedAmount[id][backer]`. Four invariants explain why the accounting is
sound:

- **I1 — ledger consistency:** for every campaign, the sum of `pledgedAmount[id][b]`
  over all backers equals `campaigns[id].pledged`. This holds initially (0 = 0), and
  every `pledge` adds the same amount to both, every `unpledge` or `refund` subtracts
  the same amount from both. It is why `unchecked` subtraction in `unpledge` cannot
  underflow the campaign total: `amount ≤ pledgedAmount[id][sender] ≤ campaign.pledged`.
- **I2 — solvency:** the contract's balance of an asset is at least the sum of all
  outstanding `campaigns[id].pledged` for campaigns in that asset (equality when no
  ETH was force-sent to the contract). Every incoming amount is credited and every
  outgoing amount is debited first.
- **I3 — single settlement:** once `claimed` is true, no function can pay that campaign
  again; once a backer's ledger entry is zeroed by `refund`, a second refund is
  impossible. The two outcomes are mutually exclusive because `claim` requires
  `pledged ≥ goal` and `refund` requires `pledged < goal` at the same post-deadline
  state.
- **I4 — no withdrawal after the deadline:** `unpledge` requires `now < endAt`, so
  after the deadline a pledge either waits for the creator's claim (goal met) or for
  the backer's own refund (goal missed). Cancellation is impossible after `startAt`,
  so it cannot be used to bypass this.

**Pooled balances, per-campaign accounting:** "Where is the ETH for campaign 7?" — it
is inside the single contract balance, not in a separate address. The contract knows
how much belongs to campaign 7 through `campaigns[7].pledged` and to each backer
through `pledgedAmount[7][backer]`. Aggregate solvency (I2) plus per-campaign accounting
(I1, I3, I4) is what makes that safe.

### 5.5 ETH versus ERC-20: side-by-side

| Topic | Native ETH campaign (`token == address(0)`) | ERC-20 campaign (`token` = contract) |
| --- | --- | --- |
| Launch check | None beyond the common checks | `token.code.length > 0` at launch, else `InvalidToken` |
| Pledge | `pledge{value: a}(id, a)`; requires `msg.value > 0` and `a == msg.value` | `approve(platform, a)` first; `pledge(id, a)` with `msg.value == 0` and `a > 0`; pulled via `safeTransferFrom` |
| Pledging ETH by mistake | — | Reverts `InvalidAmount` (`msg.value != 0`) |
| Unpledge payout | Low-level `call{value: a}("")`, failure → `TransferFailed` | `safeTransfer(to, a)` |
| Claim payout | Creator and fee recipient paid in ETH via `_payout` | Paid in tokens via `_payout` |
| Refund payout | Full remaining pledge in ETH | Full remaining pledge in tokens |
| Unsolicited transfers | `receive`/`fallback` revert | Direct token transfers to the contract are possible in ERC-20 (no hook), but they are **not credited** to any campaign; only `pledgedAmount` is spendable |
| Non-standard tokens | Not applicable | `SafeERC20` treats missing return data as success and reverts on `false`; fee-on-transfer, rebasing, blacklisting or reentrant tokens are outside what the contract can correct (trust assumption) |

### 5.6 Worked fee examples

`fee = (total × platformFeeBps) / 10_000` with integer division (rounds down).

| Scenario | `total` | `platformFeeBps` | `fee` | Creator receives |
| --- | --- | --- | --- | --- |
| Zero fee | 10 ETH | 0 | 0 | 10 ETH |
| 2.5% fee, round numbers | 10 ETH | 250 | 0.25 ETH | 9.75 ETH |
| 5% cap | 12 ETH (overfunded; goal 10) | 500 | 0.6 ETH | 11.4 ETH |
| Rounding favours the creator | 1 wei | 500 | 0 (`0.05` wei floors to 0) | 1 wei |
| Odd amount | 1,001 wei | 250 | 25 wei (`25.025` floors) | 976 wei |

Every example satisfies `fee + creatorAmount = total` exactly, so the contract never
pays out more than it holds. The fee recipient receives the fee only when it is
non-zero and only at claim time. The 5% cap is enforced both in the constructor and in
`setPlatformFee`, so no owner action can exceed 500 bps.

### 5.7 Security model: threat, mitigation, evidence

| Threat | Mitigation in the contract | Evidence |
| --- | --- | --- |
| Reentrancy from a malicious ETH receiver during refund/claim/unpledge | `nonReentrant` on `pledge`, `unpledge`, `claim`, `refund`; all state updated before the external payout; low-level call with success check | `test_RefundReentrancyIsBlocked`: `ReentrantRefunder.receive()` attempts to re-enter `refund`; `reentryAttempts == 1` yet the attacker receives exactly its 1 ETH pledge and the contract ends at 0 balance |
| Double claim | `claimed = true` before transfers and `AlreadyClaimed` guard | `test_ClaimRevertsOnDoubleClaim` |
| Double refund | Caller's ledger entry zeroed before payout; second call sees balance 0 → `InvalidAmount` | `test_RefundRevertsOnDoubleRefund` |
| Unsolicited ETH / accounting drift | `receive` and `fallback` revert; ETH enters only via `pledge` and is credited 1:1 | `test_DirectETHTransferReverts`, `test_UnknownCalldataReverts` |
| Access-control bypass | `onlyOwner` on fee/recipient; `msg.sender == creator` on `cancel`/`claim`; no `tx.origin` anywhere | `test_CancelRevertsIfNotCreator`, `test_ClaimRevertsIfNotCreator`, `test_SetPlatformFeeRevertsIfNotOwner` |
| Excess fee / zero recipient | Hard cap `MAX_FEE_BPS = 500` in constructor and setter; zero recipient rejected | `test_ConstructorRevertsForFeeAboveMax`, `test_SetPlatformFeeRevertsAboveMax`, `test_SetFeeRecipientRevertsForZeroAddress`, `test_ConstructorRevertsForZeroFeeRecipient` |
| Early or invalid settlement | `now > endAt`, `pledged ≥ goal` for claim, `pledged < goal` for refund; inclusive/exclusive window comparisons | `test_ClaimRevertsBeforeEnd`, `test_ClaimRevertsIfGoalNotReached`, `test_RefundRevertsBeforeDeadline`, `test_RefundRevertsWhenGoalReached` |
| Non-standard ERC-20 returns | `SafeERC20` for `transferFrom` and `transfer`; `msg.value == 0` enforced for token pledges | `test_PledgeERC20RevertsWithEthValue`, `test_PledgeERC20RevertsWithoutAllowance`; `test_PledgeERC20`, `test_UnpledgeERC20`, `test_ClaimERC20`, `test_RefundERC20AfterFailedCampaign` |
| Arithmetic overflow/underflow | Solidity 0.8 checked arithmetic; single `unchecked` block justified by the preceding balance guard and invariant I1 | Fuzz tests; `test_UnpledgeRevertsForMoreThanBalance` |
| Malicious or non-standard tokens, or forced ETH | Documented trust assumptions: only reputable standard ERC-20 tokens should be used; forced ETH (e.g. via `selfdestruct`) cannot be blocked but is never credited to a campaign | Scope/limitations discussion; Section 7.6 of the report |

**Threats *not* solved by the contract (say these plainly):**

- **Owner configuration risk:** the owner can raise the fee up to 5% and redirect the
  fee recipient at any time; those values apply to campaigns not yet claimed. The owner
  cannot take principal, pause, cancel, or stop a refund. A multisig/timelock owner is
  recommended for production.
- **Malicious or non-standard token:** if a creator launches with a fee-on-transfer,
  rebasing, blacklisting or malicious token, credits equal the requested amount, not
  the amount actually received, and transfers may fail. The contract checks only that
  the token has code.
- **Receiver that rejects ETH:** a creator who cannot receive ETH cannot claim, and a
  fee recipient that rejects ETH causes `claim` to revert with `TransferFailed`. A
  backer that rejects ETH only blocks their own `refund` (the pull-payment design
  protects other backers). The creator can be a smart contract that accepts ETH, or
  claim from an EOA.
- **No audit / no upgradeability:** the code is tested, not formally audited; bugs
  cannot be patched in place, which also means rules cannot be silently changed. A new
  deployment would be required to change rules.
- **Timestamp dependence:** validators can drift `block.timestamp` by small amounts;
  boundaries are exact in tests and the 90-day window limits exposure.

### 5.8 Gas, size and design trade-offs

- Deployment: **1,273,083 gas**, deployed code **5,893 bytes** (limit 24,576; 18,683
  bytes headroom). forge build --sizes shows the same. The contract is small because it
  stores only what settlement needs: no titles, stories, strings, arrays, loops, or
  on-chain indexes.
- Measured function gas (default profile, `forge test --gas-report`; see report
  Table 6.5 for full statistics):
  - `launch`: min 22,337, avg 124,204, max 141,905 (1,079 calls)
  - `pledge`: min 28,959, avg 88,507, max 115,800 (1,065 calls)
  - `unpledge`: min 31,473, avg 52,636, max 61,933 (265 calls)
  - `claim`: min 30,992, avg 57,980, max 108,766 (10 calls)
  - `refund`: min 30,993, avg 58,975, max 63,683 (524 calls)
  - `cancel`: min 25,850, avg 30,004, max 32,678 (6 calls)
  - `setPlatformFee`: min 23,671, avg 37,728, max 47,102 (5 calls)
  - `setFeeRecipient`: min 23,797, avg 27,112, max 30,427 (2 calls)
- Why `launch` varies: first write to a fresh `campaignCount` slot and fresh campaign
  slots (cold SSTORE, 20,000 gas each) versus updating warm slots across tests.
- Why `pledge` varies: ETH pledge of a first-time backer needs two cold SSTOREs; a
  repeat pledge to the same campaign is cheaper; ERC-20 adds an external call and
  token storage changes.
- Why `claim` has the widest range: fee = 0 (no second transfer, no fee-recipient
  balance change) versus fee > 0 (extra ETH call or token transfer that may create a
  new recipient balance).
- **O(1) operations:** every function does a constant number of storage reads/writes
  and at most two transfers (claim with fee). There is no loop over backers or
  campaigns, so cost does not grow with the number of users. The pull-payment refund
  is the key design choice that makes this possible.
- Trade-off: no on-chain list of backers or campaigns' titles; discovery relies on
  events and off-chain indexing. `campaignCount` plus the public mapping is enough for
  enumeration from an indexer.

---

## 6. Test suite: what is tested and how to prove it

**File:** `test/CrowdfundingPlatform.t.sol` (872 lines, 65 tests).

### 6.1 Fixture and helpers

- `setUp()` warps the EVM clock to a fixed timestamp (1,700,000,000), deploys
  `CrowdfundingPlatform(owner, feeRecipient, 0)` with the test contract as owner and
  zero fee, deploys `MockERC20("Mock Token", "MOCK", 18)` as the ERC-20, sets
  `start = now + 1 day` and `end = now + 8 days`, funds the creator, Alice and Bob with
  1,000 ETH each, mints 1,000,000e18 tokens to Alice and Bob, and pre-approves the
  platform to spend their tokens.
- Helpers `_launchETH(goal)`, `_launchToken(goal)`, `_pledgeETH(id, backer, amount)`,
  `_pledgeToken(id, backer, amount)` use `vm.prank` to act as the creator or backer.
- `ReentrantRefunder` (in the same test file, test-only) is a contract that pledges
  ETH, then on `attack(id)` calls `refund(id)`; its `receive()` attempts to call
  `refund` again while the outer refund is executing, catching any revert. It records
  `reentryAttempts`.
- Tests move time with `vm.warp` to exact boundaries and switch callers with
  `vm.prank`. Reverts are asserted against the specific custom error, not just "any
  revert", and events are asserted with `vm.expectEmit` where relevant.

### 6.2 The 65 tests by category

| Category | Count | Tests |
| --- | --- | --- |
| Launch | 10 | `test_LaunchETHCampaign`, `test_LaunchERC20Campaign`, `test_LaunchAtCurrentTimestamp`, `test_LaunchAllowsExactlyNinetyDays`, `test_LaunchRevertsForPastStart`, `test_LaunchRevertsWhenEndEqualsStart`, `test_LaunchRevertsWhenEndBeforeStart`, `test_LaunchRevertsWhenDurationExceedsNinetyDays`, `test_LaunchRevertsForZeroGoal`, `test_LaunchRevertsForNonContractToken` |
| Cancel | 4 | `test_CancelBeforeStart`, `test_CancelRevertsIfNotCreator`, `test_CancelRevertsAfterStart`, `test_CancelRevertsWhenAlreadyCanceled` |
| Pledge | 13 | `test_PledgeETH`, `test_PledgeETHAtDeadline`, `test_PledgeETHRevertsWithZeroValue`, `test_PledgeETHRevertsOnAmountMismatch`, `test_PledgeETHRevertsBeforeStart`, `test_PledgeETHRevertsAfterEnd`, `test_PledgeRevertsForCanceledCampaign`, `test_PledgeRevertsForUnknownCampaign`, `test_PledgeAllowsOverfunding`, `test_PledgeERC20`, `test_PledgeERC20RevertsWithEthValue`, `test_PledgeERC20RevertsWithZeroAmount`, `test_PledgeERC20RevertsWithoutAllowance` |
| Unpledge | 7 | `test_UnpledgeETHPartial`, `test_UnpledgeETHFull`, `test_UnpledgeERC20`, `test_UnpledgeRevertsAfterEnd`, `test_UnpledgeRevertsForMoreThanBalance`, `test_UnpledgeRevertsWithZeroAmount`, `test_UnpledgeRevertsWithoutPledge` |
| Claim | 9 | `test_ClaimETH`, `test_ClaimETHWithPlatformFee`, `test_ClaimERC20`, `test_ClaimERC20WithPlatformFee`, `test_ClaimOverfundedCampaign`, `test_ClaimRevertsIfNotCreator`, `test_ClaimRevertsBeforeEnd`, `test_ClaimRevertsIfGoalNotReached`, `test_ClaimRevertsOnDoubleClaim` |
| Refund | 8 | `test_RefundETHAfterFailedCampaign`, `test_RefundERC20AfterFailedCampaign`, `test_MultipleBackersCanRefund`, `test_RefundAfterPartialUnpledge`, `test_RefundRevertsBeforeDeadline`, `test_RefundRevertsWhenGoalReached`, `test_RefundRevertsOnDoubleRefund`, `test_RefundRevertsWithoutPledge` |
| Security & admin | 10 | `test_DirectETHTransferReverts`, `test_UnknownCalldataReverts`, `test_RefundReentrancyIsBlocked`, `test_SetPlatformFee`, `test_SetPlatformFeeRevertsAboveMax`, `test_SetPlatformFeeRevertsIfNotOwner`, `test_SetFeeRecipient`, `test_SetFeeRecipientRevertsForZeroAddress`, `test_ConstructorRevertsForFeeAboveMax`, `test_ConstructorRevertsForZeroFeeRecipient` |
| Fuzz | 4 | `testFuzz_PledgeETH`, `testFuzz_PledgeAndRefundETH`, `testFuzz_PledgeAndRefundERC20`, `testFuzz_UnpledgeETH` |
| **Total** | **65** | 65 passed, 0 failed, 0 skipped |

The category-to-table mapping is in report Section 8.3 (Tables 8.2–8.11).

### 6.3 Five tests to show live (if asked "prove it")

```bash
export PATH="$HOME/.foundry/bin:$PATH"
forge test --match-test test_RefundReentrancyIsBlocked -vv
forge test --match-test "test_(ClaimRevertsOnDoubleClaim|RefundRevertsOnDoubleRefund)" -vv
forge test --match-test "test_(LaunchAllowsExactlyNinetyDays|LaunchRevertsWhenDurationExceedsNinetyDays)" -vv
forge test --match-test "test_(PledgeETHAtDeadline|UnpledgeRevertsAfterEnd)" -vv
forge test --match-test testFuzz_UnpledgeETH -vv
```

Then run the whole suite: `forge test` → "Suite result: ok. 65 passed; 0 failed; 0
skipped". With `FOUNDRY_PROFILE=ci forge test` the same 65 pass, with 1,000 runs per
fuzz test instead of 256.

### 6.4 What each important group actually proves

- **Launch:** the happy path for ETH and ERC-20 stores exactly the inputs and emits the
  event; `startAt` at the current timestamp and a duration of exactly 90 days are
  accepted; a past start, an end equal to or before the start, 90 days + 1 second, a
  zero goal, and a non-contract token address all revert with their specific errors.
- **Cancel:** the creator can cancel before `startAt` and the flag/event are set; a
  non-creator cannot; cancel at `startAt` fails; a second cancel fails.
- **Pledge:** ETH pledge at `startAt` credits campaign, ledger and contract balance
  one-to-one and emits `Pledged`; a pledge at exactly `endAt` succeeds; before start,
  after end, to a canceled campaign, and to an unknown id revert with the right error;
  zero ETH value and `msg.value != amount` revert; overfunding is allowed; ERC-20
  pledges move tokens and update balances symmetrically; sending ETH to a token
  campaign, a zero token amount, and missing allowance all revert.
- **Unpledge:** partial and full ETH withdrawals and ERC-20 withdrawals return the
  correct amount and update both accounting entries; unpledge at `endAt` or after
  reverts; more than the balance, zero, and no pledge revert.
- **Claim:** ETH and ERC-20 claims with zero and non-zero fee pay the creator and fee
  recipient exactly; overfunded campaigns pay the whole pledged total less fee; a
  non-creator cannot claim; before or at `endAt` it reverts with `CampaignStillActive`;
  a missed goal reverts with `GoalNotReached`; a second claim reverts with
  `AlreadyClaimed`.
- **Refund:** failed ETH and ERC-20 campaigns refund the full balance; two backers each
  refund independently and the contract ends at zero; a backer who unpledged part
  before the deadline refunds the remainder and the total returned equals the original
  pledge; before the deadline it reverts; if the goal was reached it reverts with
  `GoalAlreadyReached`; double refund and refund-without-pledge revert.
- **Security & admin:** direct ETH and unknown calldata fail with zero balance change;
  the reentrancy attacker gets exactly one pledge and zero extra; fee and recipient
  updates succeed for the owner and emit the right events; >500 bps, non-owner calls,
  zero recipient, and bad constructor inputs revert.
- **Fuzz properties:**
  - `testFuzz_PledgeETH(uint96)`: amount bounded to `[1, 100 ether]`; after a pledge,
    `pledgedAmount`, `campaign.pledged` and the contract's ETH balance all equal the
    amount.
  - `testFuzz_PledgeAndRefundETH(uint96)`: for any amount in `[1, 100 ether]`, pledging
    and then refunding after `end + 1` returns exactly the amount, zeroes the ledger
    and leaves zero ETH in the contract.
  - `testFuzz_PledgeAndRefundERC20(uint96)`: amount bounded to `[1, 100,000e18]`;
    after a pledge and a post-deadline refund the backer's token balance is restored
    to its initial 1,000,000e18 and the contract holds zero tokens.
  - `testFuzz_UnpledgeETH(uint96, uint96)`: amount in `[1, 100 ether]`, withdrawal in
    `[1, amount]`; after unpledging, ledger, campaign total and contract balance all
    equal `amount − withdraw`.

### 6.5 How to talk about testing honestly

- The tests are **automated, deterministic and reproducible** (`forge test`), and the
  reentrancy test is a real attack simulation, not just a guard check.
- The fuzz tests cover arithmetic paths for random inputs but are not a full
  handler-based invariant campaign; that is stated as future work in the report.
- The UI verification in the report is a **manual** 22-check acceptance walkthrough
  (report Table 8.9) of the original simulation screens, not a committed automated
  browser test suite. For the wallet/on-chain addition, a headless-Chromium script was
  run against a local Anvil node during development (10 scenario groups, all passing);
  that script is not part of the repository or CI. The live Sepolia contract was also
  loaded read-only in that script to confirm the dApp banner, wallet and empty grid
  render. Do not claim a committed Playwright/Selenium suite or any Sepolia/mainnet UI
  transaction test coverage.
- No test was deleted or weakened to obtain a pass; there are 65 tests and all 65 pass.

---

## 7. "Backend", deployment and CI explained

### 7.1 There is no off-chain backend — the contract is the backend

In a traditional web app, a server validates requests, keeps a database and moves
money through a payment gateway. FundChain has none of those. The **smart contract is
the backend**: its storage is the database, its functions are the API, its guards are
the business rules, its events are the audit log and the chain's transaction
processing is the settlement. The frontend in `docs/` is a presentation layer with two
modes: simulation mode uses browser-local balances, and on-chain mode reads the contract
and sends transactions through the browser wallet's EIP-1193 provider (no dApp server,
API key or database). Campaign titles/stories are browser-local metadata in on-chain
mode, because the contract does not store them.

### 7.2 Deployment script (`script/Deploy.s.sol`)

- It reads `PRIVATE_KEY` and validates it: non-empty, numeric non-zero, and hex length
  64 or 66 (32 bytes with or without `0x`). The deployer address is derived with
  `vm.addr(deployerPrivateKey)`.
- Optional variables, with fallbacks via helper functions: `OWNER` (default: deployer;
  blank or zero address falls back), `FEE_RECIPIENT` (default: owner; blank or zero
  falls back), `PLATFORM_FEE_BPS` (default 0; parsed with `vm.parseUint`; a value above
  500 is rejected by the constructor).
- Then `vm.startBroadcast(deployerPrivateKey); platform = new
  CrowdfundingPlatform(owner, feeRecipient, platformFeeBps); vm.stopBroadcast();` and
  logs the deployed address, deployer, owner, fee recipient and fee.
- The same script works unchanged on Anvil, a testnet or mainnet; only the environment
  values change.

### 7.3 Makefile, `.env` and commands

- `Makefile` starts with `-include .env` and exports `PRIVATE_KEY`, `RPC_URL`, `OWNER`,
  `FEE_RECIPIENT`, `PLATFORM_FEE_BPS`, so `make deploy` works once `.env` is filled in.
- `make deploy` first checks that `RPC_URL` is non-empty, then runs
  `forge script script/Deploy.s.sol --rpc-url "$(RPC_URL)" --broadcast`. `make
  deploy-dry` runs the script without `--broadcast`.
- `.env.example` documents the five variables. The Anvil account #0 key printed in
  `.env.example`/README is a **public test key** — mention that it must never be used
  for real funds.
- `make anvil` starts a local chain on `127.0.0.1:8545` for a rehearsal.

### 7.4 Commands cheat sheet

```bash
export PATH="$HOME/.foundry/bin:$PATH"     # Foundry tools
cd ~/crowdfunding-platform

make install          # installs foundry-rs/forge-std@v1.9.6 + OpenZeppelin/openzeppelin-contracts@v5.1.0
make build            # forge build
make test             # forge test  -> 65 passed, 0 failed, 0 skipped
FOUNDRY_PROFILE=ci forge test   # same 65 tests, 1,000 fuzz runs per fuzz test
forge test --gas-report         # gas table + deployment cost/size
forge test -vvv                 # verbose traces
forge test --match-test test_RefundReentrancyIsBlocked -vv
forge fmt --check               # formatting gate (also run in CI)
forge build --sizes             # contract sizes vs 24,576-byte limit
forge snapshot                  # gas snapshot

# Local end-to-end rehearsal
make anvil                      # terminal 1: local chain at 127.0.0.1:8545
# terminal 2: .env has PRIVATE_KEY=<anvil key> and RPC_URL=http://127.0.0.1:8545
make deploy-dry                 # simulate only
make deploy                     # broadcast; prints deployed address and config
cast call <PLATFORM_ADDRESS> "campaignCount()(uint256)" --rpc-url http://127.0.0.1:8545
cast call <PLATFORM_ADDRESS> "owner()(address)" --rpc-url http://127.0.0.1:8545

# Demo locally
make demo                       # python3 -m http.server 8787 --directory docs
# open http://127.0.0.1:8787/
```

### 7.5 Continuous integration (`.github/workflows/test.yml`)

On every push to any branch and every pull request, GitHub Actions on `ubuntu-latest`
runs: checkout → install Foundry v1.9.0 (`foundry-rs/foundry-toolchain@v1`) →
restore/save a cache for `lib` keyed by `foundry.toml` and `remappings.txt` → install
the two pinned dependencies from source when they are missing (a restored cache is
reused) → `forge fmt --check` → `forge build --sizes` → `FOUNDRY_PROFILE=ci forge test
-vvv`. Pinned versions and the separate `ci` profile (1,000 fuzz runs per test) are the
two details to mention: every green build is reproducible, and CI fuzzes more
aggressively than the local default.

---

## 8. Frontend dApp explained

The `docs/` folder is a dependency-free static dApp with **two modes** sharing one UI:

- **Simulation mode** (default, zero setup) — the original browser-only walkthrough with
  simulated ETH/USDC balances in `localStorage`. No network calls and no real funds.
- **On-chain mode** — a real EIP-1193 browser wallet signs transactions against a
  deployed `CrowdfundingPlatform` contract: ETH and ERC-20 launch, ETH pledge, ERC-20
  approve + pledge, unpledge, creator claim, pre-start cancel, and backer refund.

### 8.1 Files and architecture

| File | Role |
| --- | --- |
| `docs/index.html` | Structure: header with wallet button and network pill, mode banner, hero, stats cards, campaign grid with status filters, footer Reset demo control, "how it works" and FAQ sections, and the four modal dialogs (wallet, launch, pledge, detail) with ARIA attributes (`role="dialog"`, `aria-modal`, `aria-labelledby`, `aria-hidden`). Loads `config.js`, `chain.js`, `wallet.js`, `app.js`. |
| `docs/styles.css` | Paper-and-ink design system: warm off-white background, deep-green primary, dark ink text, serif display type, cards, responsive grid, modal, wallet and mode-banner styles. |
| `docs/config.js` | `window.FUNDCHAIN_CONFIG`: supported networks, RPC URLs for `wallet_addEthereumChain`, explorer links, `contractAddress` per chain, optional token suggestions. Anvil Localhost (31337) points at `0x5FbDB2315678afecb367f032d93F642f64180aa3`; Sepolia (11155111) points at the live deployment `0x88e679d42190f06f184754051d709d0f2832c36D`; Base Sepolia (84532) is an empty placeholder. |
| `docs/chain.js` | `window.FundChainChain`: hand-written function selectors/ABI encoders/decoders (no ethers/viem), `parseUnits`/`formatUnits` using `BigInt`, JSON-RPC helpers, `getCampaignCount`/`getCampaign`/`getPledgedAmount`, token `symbol()`/`decimals()`/`balanceOf`/`allowance`, `getCode`, `sendTransaction` (estimate gas → `eth_sendTransaction` → wait for receipt) and decoding of the 18 custom errors into readable messages. |
| `docs/wallet.js` | `window.FundChainWallet`: EIP-6963 provider discovery plus `window.ethereum` fallback, `connect` (`eth_requestAccounts` + `eth_chainId`), `switchChain` (`wallet_switchEthereumChain` with `wallet_addEthereumChain` fallback), account/chain/disconnect event subscriptions, `revoke`. |
| `docs/app.js` | All state and logic: simulation functions plus the on-chain layer (`onchain` state, `loadOnchain`, `refreshChainClock`/`chainNow`, `tryAutoConnect`, `activateWalletSession`, `refreshSession`, `disconnectRealWallet`, `useContractFromInput`, `openOnchainPledge`/`confirmOnchainPledge`, `publishOnchainCampaign`, `unpledgeOnchain`, `refundOnchain`, `claimOnchain`, `cancelOnchainCampaign`, `sendOnchainTx`). |
| `docs/assets/` | Emoji artwork (SVG) and fonts. |
| `docs/screenshots/` | Five 1440 × 1000 screenshots of the simulation mode used in the README and report (Figures 6.3–6.7). |

No framework, no bundler, no `package.json`, no external scripts. Simulation mode makes
no network calls; on-chain mode talks only to the connected wallet provider.

### 8.2 State model and persistence

- Simulation storage key: `fundchain-demo-v1` in `localStorage`. The stored object has
  `campaigns` (array), `pledges` (map campaign id → amount pledged by the single demo
  visitor), `wallet` (`null` or `{address, label, eth, usdc}`) and `filter` (active
  status filter).
- On first load (or if the stored data is missing/malformed), `makeSeed()` creates six
  campaigns with a mix of ETH/USDC, live/funded/failed statuses (table in Section 4.1).
  `save()` writes after each mutation and is a no-op in on-chain mode; `Reset demo`
  removes the key and re-seeds, disconnects the demo wallet and clears filters.
- Demo wallets: `0xA14c...9C42` (10 ETH, 25,000 USDC) and `0x7B02...31E8` (2.5 ETH,
  5,000 USDC). No key, seed phrase or signature is involved.
- Each seeded campaign has id `"1"` … `"6"`; campaigns launched in simulation mode get
  `c${Date.now()}`; on-chain campaign ids are their `uint256` contract ids as strings.
- When an on-chain session activates, the simulation state is parked in `simState` and
  `state` becomes a view over `onchain.campaigns`/`onchain.pledges`. Disconnecting or
  leaving the chain view restores `simState` untouched (`leaveChainView()` also clears
  `onchain.active`, so the UI cannot get stuck in a mixed mode).
- Other storage keys: `fundchain-wallet-auto-v1` (provider key `rdns || id`, or
  `"injected"`, for silent reconnect via `eth_accounts`; cleared by Disconnect),
  `fundchain-contract-<chainId>` (address saved from the wallet dialog),
  `fundchain-onchain-meta-v1` (campaign title/category/story/emoji keyed by
  `chainId:contract:id` — UI convenience only, not on-chain data).

### 8.3 Status derivation — the contract rules in the browser

```js
function statusOf(campaign) {
  const now = campaignNow(campaign); // chain clock in on-chain mode, Date.now() in simulation
  if (campaign.canceled) return "failed";
  if (now < campaign.startAt) return "upcoming";
  if (now <= campaign.endAt) return "live";
  return campaign.pledged >= campaign.goal ? "funded" : "failed";
}
```

- `upcoming` ↔ before `startAt`; `live` ↔ `startAt ≤ now ≤ endAt` (inclusive, matching
  `_requireActive`); `funded` ↔ after `endAt` with `pledged ≥ goal` (claimable);
  `failed` (label "Missed") ↔ after `endAt` with `pledged < goal` (refundable).
- **Chain clock:** in on-chain mode `refreshChainClock()` reads the latest block's
  `timestamp`, stores it as `chainClock.timestamp` and anchors it against
  `performance.now()`; `chainNow()` advances from that anchor. Statuses therefore agree
  with `block.timestamp` even if the computer clock or timezone differs. Simulation mode
  keeps `Date.now()`.
- The four stat cards aggregate from `state.campaigns`: total pledged in ETH across ETH
  campaigns, total pledged in stablecoins (`USDC`, `USDT`, `DAI`, `TUSD` symbols) across
  those campaigns, number of live campaigns, and total backers. In on-chain mode the
  backers card shows "—" (the contract does not count backers), and the labels/notes are
  switched to say so.

### 8.4 Functions in `docs/app.js` and their contract mirrors

**Simulation mode (original functions, unchanged behaviour):**

| `app.js` function | What it does | Contract counterpart |
| --- | --- | --- |
| `makeSeed()`, `loadState()`, `save()` | Seed, load and persist the simulated state | None — presentation/demo layer |
| `statusOf(campaign)`, `statusLabel()` | Derive the phase from timestamps and `pledged` vs `goal` | `_requireActive`, `claim`/`refund` guards |
| `render()`, `renderStats()`, `renderCampaigns()`, `renderWallet()` | Re-render stats, filtered cards and wallet button; `escapeHtml()` prevents markup injection from campaign text | View functions conceptually (`getCampaign`, getters) |
| `openWallet()`, `connectWallet(address)` | Open the wallet dialog; choose a demo wallet (or connect a real provider); if a pledge was pending, continue to the pledge dialog after connecting | Represents the backer's account / `msg.sender` |
| `openDetail(id)` | Fill the detail dialog; show `Withdraw pledge` only when `live` and the visitor has a pledge; primary action: "Back this campaign" (live), "Claim refund" (failed and visitor pledged), "Goal reached"/"Starts soon"/"Campaign ended" (disabled otherwise) | `getCampaign(id)` + `pledgedAmount(id, backer)` read pattern; UI for `unpledge`/`refund` |
| `openPledge(id)`, `confirmPledge()` | In simulation mode: require a demo wallet (else open wallet first) and a live campaign; validate finite amount > 0 and ≤ simulated balance with inline error and `aria-invalid`; on success subtract from the wallet balance, add to `campaign.pledged`, increment `backers` on the visitor's first pledge, add to `state.pledges[id]`, save and re-render. In on-chain mode they delegate to `openOnchainPledge` / `confirmOnchainPledge` | `pledge(id, amount)`: active check, positive/affordable amount, ledger and total credit |
| `withdrawPledge(id)` | In simulation mode: only while `live`; return the whole visitor pledge to the simulated wallet, reduce `campaign.pledged`, decrement `backers`, zero the pledge entry, re-render and reopen detail. On-chain mode delegates to `unpledgeOnchain` | `unpledge(id, amount)` — the dApp offers a full withdrawal of the wallet's recorded pledge, not partial amounts |
| `refundPledge(id)` | Simulation mode: only when `failed` and the visitor has a pledge; return the amount to the wallet, reduce `campaign.pledged`, clear the pledge, close dialogs | `refund(id)` |
| `launchCampaign(event)` | Simulation mode: validate non-empty title and finite goal > 0; read category, token (ETH/USDC), duration (7/14/30/60/90 days) and optional story; create a campaign with `startAt = Date.now()`, `endAt = Date.now() + duration × DAY`, `pledged = 0`; prepend it, set filter to "all", save, render, reset form. On-chain mode delegates to `publishOnchainCampaign` | `launch(token, goal, startAt, endAt)` + `CampaignLaunched` |
| `resetDemo()` | Remove the storage key, rebuild the seed, close dialogs, re-render (in on-chain mode it resets the parked simulation state and flags) | None (demo convenience) |
| `wireEvents()`, modal/focus handlers | Attach click/submit/input handlers; open/close dialogs; trap Tab focus; close on Escape; restore focus to the trigger; clear errors on input | None (UI concerns) |
| `handleDemoParams()` | `?demo=launch`, `?demo=pledge`, `?demo=detail`, `?demo=wallet` open the matching dialog (launch pre-fills "Community solar for Oakwood", ETH, goal 25, 30 days; pledge connects a wallet if needed and opens the pledge dialog for campaign 1; detail opens campaign 1) | None — demonstration/presentation convenience |

**On-chain layer (added for wallet connection and token acceptance):**

| `app.js` function | What it does | Contract counterpart |
| --- | --- | --- |
| `connectRealWallet(provider)`, `activateWalletSession(...)` | Connect the chosen EIP-1193 provider, read account + chain, remember the provider key for silent reconnect, subscribe to `accountsChanged`/`chainChanged`/`disconnect`; then `refreshSession()` | `eth_requestAccounts`, `eth_chainId`; no contract call |
| `resolveContract(chainId)` | Contract address order: `?contract=` query parameter → `localStorage["fundchain-contract-<chainId>"]` → `config.js` `contractAddress` for that chain | The address the dApp calls |
| `useContractFromInput()` | Validate the pasted address, check `getCode` is non-empty, save it per chain, reload campaigns | `eth_getCode`; then reads below |
| `refreshSession(source)`, `loadOnchain()`, `tryAutoConnect()` | Resolve contract; read `campaignCount` and for each id (newest first, capped at 60) `getCampaign(id)` and `pledgedAmount(id, connectedAddress)` in parallel; read token `symbol()`/`decimals()`, platform fee, and the chain clock; merge browser metadata; activate the on-chain view. Auto-reconnect runs `eth_accounts` silently on load and never prompts | `campaignCount()`, campaigns getter, `pledgedAmount` mapping, `platformFeeBps()`, token `symbol()`/`decimals()` |
| `openOnchainPledge(campaign)`, `confirmOnchainPledge()` | Read the connected wallet's ETH balance, or token `balanceOf` + `allowance(owner, platform)`; show the balance and an approval hint; validate amount via `Chain.parseUnits` (BigInt, exact decimals), > 0 and ≤ balance; then send `pledge` (ETH `value = amount`) or, for ERC-20, reset allowance to 0 if a smaller non-zero allowance exists, `approve(platform, amount)` if allowance is insufficient, then `pledge(id, amount)`. Reload from chain after the receipt | `pledge(id, amount)` payable; `approve` + `pledge` for ERC-20; custom-error reverts decoded into inline errors |
| `sendOnchainTx(tx)` | Estimate gas (`eth_estimateGas`, so a reverting transaction is explained before the wallet prompt), then `eth_sendTransaction` and poll `eth_getTransactionReceipt` until confirmed; a rejection is reported as a wallet rejection | Any state-changing contract call |
| `publishOnchainCampaign()` | Validate title, duration 1–90 days, story length, token (`ETH`, a listed token, or a pasted ERC-20 address whose `symbol`/`decimals` are read on-chain) and goal via `parseUnits`; compute `startAt = max(browser now, latest block timestamp) + 20 s` and `endAt = startAt + duration × 86400`; send `launch(tokenAddress, goal, startAt, endAt)`; save title/category/story/emoji in `fundchain-onchain-meta-v1` for the new id; reload | `launch(address _token, uint256 _goal, uint64 _startAt, uint64 _endAt)`; `startAt ≥ block.timestamp` and `endAt > startAt` are enforced on-chain |
| `unpledgeOnchain(id)`, `refundOnchain(id)`, `claimOnchain(id)`, `cancelOnchainCampaign(id)` | Send `unpledge(id, fullPledgedAmount)`, `refund(id)`, `claim(id)` (creator only, goal met, after deadline), `cancel(id)` (creator only, before `startAt`); decode custom errors into toasts; reload and re-open the detail dialog | `unpledge`, `refund`, `claim`, `cancel` with the same guards |
| `openDetail(id)`, detail actions | For on-chain campaigns show "—" for backers, "(you)" beside the creator when the connected account is the creator, and "Withdraw my pledge (on-chain)"; primary action: "Back this campaign on-chain" (live), "Claim refund on-chain" (failed, wallet pledged), "Claim funds (creator)" or "Funds claimed"/"Goal reached" (funded), disabled otherwise; cancel button appears for the creator before start | `pledgedAmount`, `creator`, `claimed`, `canceled`, time guards |
| `disconnectRealWallet()` | Clear the auto-reconnect key, reset on-chain state, call `wallet_revokePermissions` when supported, restore the parked simulation state and re-render | None; chain state unchanged |

### 8.5 Simulation mode versus contract: be upfront about the differences

| Aspect | Simulation mode | Contract (and on-chain mode) |
| --- | --- | --- |
| Funds | Simulated balances in `localStorage` | Real ETH or ERC-20 held in escrow; on-chain mode shows wallet balances and real totals read from the chain |
| Identity | Choose one of two demo wallets; no signature | `msg.sender` after a transaction signed in the browser wallet |
| Assets | ETH or USDC only (displayed as tokens) | ETH or any standard ERC-20; on-chain mode launches with ETH, listed tokens or any pasted ERC-20 address, and pledges after approve |
| Time | Browser clock; the deadline can only pass naturally (or be simulated for a demo by editing `endAt` in DevTools) | `block.timestamp`; on-chain mode derives status from the latest block timestamp, and the contract enforces the guards |
| Launch | Fixed durations 7/14/30/60/90 days; validates title and positive goal | `startAt`/`endAt` within the 90-day limit; on-chain mode starts 20 s after the latest block timestamp; title/story/category stored only in `localStorage` |
| Unpledge | Full withdrawal of the visitor's single pledge per campaign | Partial or full `unpledge(id, amount)`; on-chain mode withdraws the wallet's full recorded pledge while live |
| Cancel | No cancel controls (a canceled campaign would be treated as failed if it existed in state) | Creator calls `cancel` before `startAt`; on-chain mode exposes a creator-only cancel button before start |
| Claim | No creator claim action; funded campaigns show a disabled "Goal reached" | Creator calls `claim` after the deadline and receives pledged − fee; on-chain mode offers this to the creator's connected address |
| Fees | Not modelled in the demo balances | Fee in basis points, read at claim time, cap 500 bps (5%); the launch dialog shows the contract's current fee when in on-chain mode |
| Backers count | Simulated counter | Not stored by the contract; on-chain cards show "On-chain escrow" and the detail shows "—" |
| Persistence | Browser `localStorage` | On-chain storage across blocks and nodes; only campaign display metadata and the optional contract address are in `localStorage` |

Simulation mode is therefore a **faithful walkthrough of the backer/creator journey and
the status rules**, while on-chain mode exercises the real contract. Do not claim the
simulation is connected to Ethereum. The full on-chain mode transaction flow was
verified against local Anvil only; on Sepolia the contract is deployed and loaded
read-only by the dApp, but the UI transaction flow has not been exercised there.

### 8.6 Accessibility and UX points to mention

- Dialogs use `role="dialog"`, `aria-modal="true"`, an accessible title via
  `aria-labelledby`, and `aria-hidden`/inert handling for the background.
- Keyboard: Tab is trapped inside the open dialog, Shift+Tab wraps, and Escape closes
  the dialog by toggling the `is-open` class off the modal; focus returns to the control
  that opened the dialog (`modalReturnFocus`).
- Form errors are text in `role="alert"` elements next to the fields; inputs get
  `aria-invalid="true"` and focus moves to the offending field. Custom contract errors
  are decoded into these messages, and offline gas estimation surfaces a revert before
  the wallet prompt.
- Responsive layout on narrow viewports (campaign grid 3 → 2 → 1 columns; the filter
  group moves below the section heading), visible focus styles, labelled controls.
- The interface states its mode explicitly: simulation mode shows the "Demo network"
  pill and notes that pledges are simulated; on-chain mode shows the chain name in the
  pill, a banner naming the contract and signer, and the launch/pledge dialogs state
  that the wallet will sign the transaction. The design is paper-and-ink with status
  badges + colour.

---

## 9. Team roles and the individual viva

The report and title slide currently name **Aaryan N** as the student. If the
department requires a team presentation, adjust the title slide and the report cover
accordingly, and make sure **every member can answer every question in Section 10** —
the individual viva is where gaps show. The allocation below works for three or four
presenters; merge or split as needed.

| Role | Owns | Must be able to do unaided | Backup owner |
| --- | --- | --- | --- |
| **A — Contract and security** | `src/CrowdfundingPlatform.sol`, state machine, security reasoning, gas/size numbers | Trace `launch → pledge → unpledge → claim/refund` line by line; explain every guard and every custom error; explain CEI and the reentrancy test; justify `_payout` and `unchecked` | C |
| **B — Tests, deployment and CI** | `test/`, `script/Deploy.s.sol`, `foundry.toml`, `Makefile`, `.github/workflows/test.yml` | Run `forge test`, the CI profile, and a targeted test; explain the fixture, the fuzz properties and the reentrancy attacker; explain each env variable and the CI steps | A |
| **C — Frontend, wallet and live demo** | `docs/index.html`, `docs/styles.css`, `docs/config.js`, `docs/chain.js`, `docs/wallet.js`, `docs/app.js` | Drive both modes end to end; explain simulation state/localStorage, `statusOf` and the chain clock, the EIP-1193/EIP-6963 wallet flow, contract resolution, ETH vs ERC-20 approve + pledge, the demo-vs-contract differences and accessibility choices | D |
| **D — Presentation, report and Q&A lead** | 6-slide deck, report, these notes | Open the deck, explain the problem and solution slides, keep time, answer scope/future questions, handle field management; know the report contents and where each chapter maps to the code | B |

**What every member must be able to explain (no exceptions):**

1. The four campaign phases and the exact rule that decides claim versus refund.
2. The three functions a backer touches (`pledge`, `unpledge`, `refund`) and the one
   only the creator calls to settle a successful campaign (`claim`).
3. Why refunds are pull-payment and why that matters when one receiver fails.
4. Why the contract is safe from reentrancy (CEI + `nonReentrant`) and what
   `SafeERC20` does.
5. What the owner can and cannot do, and the 500 bps fee cap.
6. The evidence: 65 passing tests, four fuzz tests, 5,893 bytes, 1,273,083 deployment
   gas.
7. The scope limits: the hosted demo's default mode is simulated; wallet connection and
   on-chain ETH/ERC-20 pledges exist and the contract is deployed on Sepolia, but the
   full UI transaction flow was verified only on local Anvil; Sepolia source verification
   is pending an Etherscan API key; the contract is not audited; campaign titles/stories
   are browser-local metadata in on-chain mode.

**The 60-second codebase map every member should rehearse:**

> "The project has four parts. One, `src/CrowdfundingPlatform.sol`: the contract storing
> campaigns and per-backer pledges, with `launch`, `cancel`, `pledge`, `unpledge`,
> `claim` and `refund`, plus owner-only fee settings. Two, `test/`: 65 Foundry tests —
> unit, boundary, access-control, reentrancy and fuzz — all passing. Three, `script/`
> and the `Makefile`: environment-driven deployment and CI. Four, `docs/`: the static
> dApp — a zero-setup simulation plus a wallet-connected on-chain mode that signs real
> ETH and ERC-20 transactions. The contract is the source of truth; everything else
> verifies or demonstrates it."

**Rehearsal routine:** run the full presentation three times with a timer — once
slide-only, once with the live demo, once with each member taking the lead on their
role and answering two questions from Section 10 asked by another member. Confirm the
handover lines between speakers (end of each script in Section 3).

---

## 10. Expected viva questions and model answers

### A. Concept and problem

**Q1. Why does crowdfunding need a blockchain at all? Couldn't you use a normal database?**
A normal database is controlled by the operator: the operator can change rules, freeze
balances, refuse a refund or deny a listing, and users must trust that it will not. A
smart contract is a neutral escrow: any address can launch a campaign, funds are held
by code, and settlement is a deterministic rule anyone can inspect. For interactions
between strangers who do not trust a single intermediary, a blockchain gives
verifiable, censorship-resistant execution. For a single trusted company, a database
would be simpler — we are addressing the trust problem, not claiming blockchain is
always faster.

**Q2. What exactly is a smart contract?**
Code deployed to an Ethereum address. It has storage, functions, events and a balance.
When a transaction calls a function, every node executes it and the resulting state
change is recorded in a block. Once deployed, its code cannot be changed (our contract
is not upgradeable).

**Q3. Why only crowdfunding, and why goal-based (all-or-nothing)?**
Goal-based campaigns are the cleanest model: one objective condition (pledged ≥ goal)
decides between two settlement outcomes, so the rules are small enough to verify
completely. Reward tiers, equity and milestone releases add legal and accounting
complexity that is out of scope; milestone funding is listed as future work.

**Q4. What is the "gap" your slide 2 mentions?**
Transparent escrow plus enforceable refunds plus automatic settlement. The contract
holds the money, the failure branch guarantees each backer's refund, and the deadline
plus goal decide settlement without a human operator.

**Q5. What was the hardest part of the project?**
Acceptable answer example: making the time boundaries consistent across the functions
(pledge inclusive of `endAt`, unpledge exclusive of `endAt`, claim/refund strictly after
`endAt`, cancel strictly before `startAt`) and then proving them at the exact seconds
with `vm.warp` tests; and writing a reentrancy test that actually attacks the contract
rather than merely checking for the modifier. (If you prefer another genuine answer,
use it — just keep it specific.)

### B. Contract mechanics

**Q6. Walk me through a campaign from launch to settlement.**
`launch` validates inputs, assigns `id = campaignCount++`, stores the campaign and
emits `CampaignLaunched`. Before `startAt` the only possible action is the creator's
`cancel`. From `startAt` through `endAt`, backers call `pledge` (ETH or ERC-20) and may
call `unpledge` before `endAt`. After `endAt`, if `pledged ≥ goal` only the creator can
call `claim` once: the contract sets `claimed`, takes the fee from the total and pays
the creator and fee recipient. If `pledged < goal`, each backer with a balance calls
`refund` once and receives their full remaining pledge.

**Q7. Which functions are external? Which are payable? Which are nonReentrant?**
External: `launch`, `cancel`, `pledge`, `unpledge`, `claim`, `refund`, `setPlatformFee`,
`setFeeRecipient`, `getCampaign`, plus `receive`, `fallback` and compiler getters.
Payable: `pledge`, `receive`, `fallback` (the last two revert). `nonReentrant`:
`pledge`, `unpledge`, `claim`, `refund`. `onlyOwner`: `setPlatformFee`,
`setFeeRecipient`.

**Q8. Why is `pledge` payable and `_amount` is also passed? Isn't that redundant?**
`msg.value` is the ETH actually sent; `_amount` is the amount to record. Requiring
`msg.value > 0` and `_amount == msg.value` makes the credited amount and the received
ETH identical, and prevents a mismatch. For an ERC-20 campaign `msg.value` must be 0
and `_amount` is the token quantity pulled by `safeTransferFrom`.

**Q9. Who can call `launch`? Is there any approval or listing fee?**
Any address. The only constraints are objective: goal > 0, `startAt ≥ now`, `endAt >
startAt`, duration ≤ 90 days, and the token is ETH or has deployed code. No listing
fee; the only fee is the platform fee on a successful claim, capped at 5%.

**Q10. Can a campaign be canceled after it starts? Why or why not?**
No. After `startAt` backers can pledge, so a unilateral cancellation would let the
creator escape their obligations or strands backers' funds. `cancel` requires `now <
startAt` (`CampaignAlreadyStarted` otherwise). Before `startAt` no pledge is possible,
so no refund logic is needed, and only the creator may cancel. After `startAt` the only
exit is the ordinary settlement rule.

**Q11. When exactly can a backer pledge and unpledge?**
Pledge: not canceled and `startAt ≤ now ≤ endAt` — the deadline second is included
(tested by `test_PledgeETHAtDeadline`). Unpledge: not canceled and `startAt ≤ now <
endAt` — not at `endAt` itself. Claim and refund need `now > endAt`.

**Q12. Why is unpledge not allowed at exactly `endAt`, while pledge is?**
The deadline is the last moment a pledge can still count towards the goal. If someone
could unpledge at `endAt`, they could observe the campaign is failing and pull out at
the same instant the outcome is fixed. Closing withdrawals at `endAt` and reopening
settlement at `endAt + 1` gives a clean separation between the funding window and the
settlement phase. The asymmetry is deliberate and pinned by
`test_UnpledgeRevertsAfterEnd`.

**Q13. Can a backer pledge more than the goal?**
Yes. There is no upper cap: `pledged` simply accumulates. If the campaign succeeds, the
creator claims the whole pledged total (not just the goal) minus the fee —
`test_ClaimOverfundedCampaign` checks this. Backers who think the campaign may raise
more than its goal should know that once the goal is met, refunds are not available;
they can still unpledge before the deadline.

**Q14. What happens if a campaign reaches its goal before the deadline and then people keep pledging? Or if people unpledge and it falls below?**
The outcome is evaluated only after `endAt` from the current `pledged` total. During
the active window pledges and unpledges keep changing the total; at settlement time
the final total decides. There is no snapshot at the moment the goal is first crossed.

**Q15. Who pays gas? What does it cost?**
The sender of each transaction: the creator pays for `launch`, `cancel` and `claim`;
each backer pays for `pledge`, `unpledge` and `refund`; the owner pays for config
changes. Gas is the execution fee on Ethereum. Measured figures in Table 6.5: for
example a typical `pledge` averages about 88.5k gas and a `refund` about 59k gas;
deployment costs 1,273,083 gas. The demo has no gas because it is off-chain.

**Q16. Who receives the fee, and how is it calculated?**
`fee = (pledged × platformFeeBps) / 10,000`, paid to `feeRecipient` at claim time when
non-zero. `platformFeeBps` is at most 500 (5%). Example: 10 ETH pledged at 250 bps
gives 0.25 ETH fee and 9.75 ETH to the creator. Integer division rounds the fee down,
so the fee can never exceed the basis-point rate and `fee + creatorAmount` equals the
total exactly.

**Q17. Can the owner change the fee after people have pledged? Does that affect existing campaigns?**
Yes, the owner can change `platformFeeBps` up to 500 bps at any time; it is read at
claim time, so it applies to any campaign claimed after the change, including existing
ones. It is bounded at 5%, applies only to the fee (never to the principal) and is
event-logged (`PlatformFeeUpdated`). This is a documented trust assumption; a
timelock/multisig owner is recommended for production.

**Q18. What can the owner do? Can the owner stop a campaign or take the money?**
The owner can call `setPlatformFee` (≤ 500) and `setFeeRecipient` (non-zero), and
inherits `transferOwnership`/`renounceOwnership` from `Ownable`. There is no pause, no
withdraw, no cancel-for-others and no way to change a campaign's goal or deadline.
Once a backer pledges, the only paths for that money are the campaign's `unpledge`
(backer), `refund` (backer, if failed) or the creator's `claim` (if successful).

**Q19. What happens to funds if the creator never calls `claim`?**
The funds stay in the contract indefinitely and only the creator can claim them (less
the fee). There is no expiry that releases them to backers or to the owner. That is a
deliberate conservative choice: a missed claim does not put backers' funds at further
risk, and the creator can claim whenever they have access to their address. A
production extension could allow backers to recover funds if the creator abandons a
successful campaign after a long delay, but that adds a new governance rule and is not
in this version.

**Q20. What if a backer pledged in an ERC-20 campaign and the campaign succeeds? Can they get a refund?**
No. When `pledged ≥ goal`, refunds revert with `GoalAlreadyReached`; the creator claims
the total and the fee recipient receives the fee. Backers could withdraw before the
deadline via `unpledge`. This is the inherent meaning of a promise-based campaign:
committed funds settle with the goal. It is important that the frontend makes the
irreversibility after the deadline clear.

### C. Security

**Q21. What is reentrancy, and how does the contract prevent it?**
A malicious recipient contract, during the ETH transfer it receives, calls back into the
contract before the first call has finished. If state balances are not yet updated, it
could withdraw repeatedly. FundChain uses OpenZeppelin's `ReentrancyGuard`:
`pledge`, `unpledge`, `claim` and `refund` all carry `nonReentrant`, a shared lock per
contract, so a second guarded call while one is executing reverts. In addition, every
outgoing-value path updates state **before** calling `_payout` (Checks-Effects-
Interactions), so even a successful re-entry would see zero balance or `claimed =
true`. `test_RefundReentrancyIsBlocked` proves this with a real attacker contract that
records its re-entry attempt: `reentryAttempts == 1`, yet it receives exactly its 1 ETH
pledge and the contract holds zero.

**Q22. Show me the Checks-Effects-Interactions ordering.**
- `unpledge`: checks → decrement ledger and total → `Unpledged` → `_payout`.
- `claim`: checks → `claimed = true` → compute split → `Claimed` → pay creator → pay fee.
- `refund`: checks → zero the ledger entry, decrement total → `Refunded` → `_payout`.
For ERC-20 `pledge`, the incoming token transfer happens before the credit because
there is no outgoing value and the entire transaction reverts if the transfer fails;
`nonReentrant` blocks any callback from the token into a guarded function.

**Q23. Why use `call` for ETH instead of `transfer` or `send`?**
`transfer` forwards only 2,300 gas, which breaks recipients whose `receive` needs more
gas (e.g. contracts, smart accounts) and can become unusable if gas costs change; it
also reverts on failure rather than returning a flag. `call{value: amount}("")` forwards
available gas and returns a success boolean, which `_payout` checks and converts into
`TransferFailed`. Safety comes from the guard and CEI, not from the stipend.

**Q24. What if a backer is a contract that refuses ETH? Does it block everyone's refund?**
No. Refunds are pull-payment: each backer calls `refund` for their own balance. If one
recipient's `receive` reverts, only that recipient's transaction fails; other backers'
refunds are independent. In the contract's own error handling, that refund call reverts
with `TransferFailed` and the ledger entry is rolled back, so the backer can fix their
receiving contract and try again. The same design means no loop over all backers.

**Q25. What happens if the creator or fee recipient is a contract that rejects ETH?**
For the creator: their `claim` call reverts with `TransferFailed` and they cannot claim
until they can receive ETH; funds stay in the contract. For the fee recipient: if the
fee is non-zero and the fee-recipient transfer fails, the whole `claim` reverts. The
owner controls the fee recipient, so it must be a working address; a zero fee avoids
the transfer. This is a documented limitation; paying the fee from a separate pull
balance would be a future hardening step.

**Q26. Why reject direct ETH transfers and unknown calldata?**
If ETH could arrive via a plain transfer, the contract's balance would exceed the sum
of recorded pledges (accounting drift) and that ETH would be stuck with no function to
recover it. `receive` and `fallback` both revert with `DirectEthTransferNotAllowed`.
ETH can enter only through `pledge`, which always credits the sender's ledger. Forced
ETH (for example through `selfdestruct` from another contract) cannot be prevented by
any contract, but it is never credited to a campaign and does not affect solvency or
any payout.

**Q27. Could someone send ERC-20 tokens directly to the contract without calling `pledge`?**
Yes — ERC-20 transfers to a contract do not trigger a receiver hook unless the token
implements one. Such tokens are uncredited and unrecoverable; the contract pays out
only what its ledger records. The interface and README instruct backers to use
`pledge`. No user's recorded balance is affected.

**Q28. Why `SafeERC20`? What is the problem it solves?**
Some ERC-20 tokens return `false` instead of reverting on failure, and some return
nothing at all (e.g. certain tokens compiled before the standard was finalised).
`IERC20(token).transfer(...)` alone would silently succeed for a no-return token or not
check the boolean. `SafeERC20.safeTransfer`/`safeTransferFrom` handle missing return
data as success and revert on `false`, with consistent custom errors. It does not fix
fee-on-transfer or rebasing behaviour: the contract credits the requested amount, so
only standard, reputable tokens should be used.

**Q29. Why use custom errors instead of `require(condition, "message")`?**
They are typed, cheaper (no revert strings stored), testable by selector and clearer in
tooling. The tests assert specific errors such as `NotCreator`, `GoalAlreadyReached`
and `CampaignStillActive`, proving each guard fires for the intended reason.

**Q30. Is `tx.origin` used anywhere?**
No. Authorisation uses `msg.sender`, which is the immediate caller; `tx.origin` is the
transaction's originator and is unsafe for access control because of phishing via
intermediate contracts.

**Q31. What about overflow and the `unchecked` block in `unpledge`?**
Solidity 0.8.x reverts on arithmetic overflow/underflow by default, so no SafeMath is
needed. The single `unchecked` block in `unpledge` saves gas for two subtractions that
are provably safe: `_amount ≤ balance` is checked immediately above, and
`campaign.pledged ≥ balance` always holds by invariant I1 (the campaign total is the
sum of all per-backer entries). Anything that breaks I1 would be a bug in the
accounting updates, which the fuzz tests exercise for random amounts.

**Q32. Could an attacker create many campaigns and make the platform unusable?**
Anyone can launch a campaign, so an attacker can create many ids, but each costs the
attacker gas and only touches their own storage slots. No core function loops over
campaigns or backers (`launch`, `pledge`, `claim`, `refund` are O(1)), so other users'
transactions are unaffected except for normal network congestion. Discovery is an
off-chain indexing concern; the frontend would filter by events/scores. DoS through
state bloat is a general Ethereum limitation, not specific to this design.

**Q33. Is the contract upgradeable? What if a bug is found?**
No. Non-upgradeable was chosen so users' rules cannot be changed by an administrator
after they rely on them. The trade-off is that a bug cannot be patched in place; a
migration to a new contract would be needed. This is another reason a production
deployment should be audited first. The owner can only adjust the two bounded
configuration values.

**Q34. What is `receive()` vs `fallback()`?**
`receive()` handles plain ETH transfers with empty calldata; `fallback()` handles calls
with calldata that match no function (or empty calldata when no `receive` exists). Both
are `external payable` here and both immediately revert with
`DirectEthTransferNotAllowed`. `fallback` is `payable` so that an ETH-attached call
with unknown calldata reaches it and reverts rather than failing for a different
reason; either way, the call fails and no ETH stays.

**Q35. Do you need to worry about `selfdestruct` forced ETH?**
The forced ETH is a donation that cannot be rejected, but it is not recorded in any
campaign's `pledged` or any backer's balance and is never paid out by any function.
Since payouts are driven purely by the ledger, solvency for users is unaffected.
Because of EIP-6780 (Cancun), `selfdestruct` only transfers the balance when the
contract is created and destroyed in the same transaction, but forced ETH via other
protocol paths can still exist in principle.

### D. Testing, gas and tooling

**Q36. How many tests, and how do they break down?**
65 in total: Launch 10, Cancel 4, Pledge 13, Unpledge 7, Claim 9, Refund 8, Security &
administration 10, Fuzz 4. All pass (`65 passed; 0 failed; 0 skipped`).

**Q37. What is a fuzz test? What do your four fuzz tests prove and what do they not?**
Foundry generates random inputs for the parameters and checks the assertions for each
run (256 by default; 1,000 in CI). They prove invariants for arbitrary values within
the bound: pledge credits all three balances equally, a pledge followed by a refund
returns exactly the amount and empties the contract, the same round trip holds for
ERC-20 tokens, and partial unpledging leaves exactly `amount − withdraw` in all three
places. They do not replace a stateful handler-based invariant campaign over
sequences of random user actions; that is future work.

**Q38. How do you test time-dependent behaviour?**
With Foundry's `vm.warp(timestamp)` cheatcode, which sets `block.timestamp` for the
test. The fixture starts at 1,700,000,000; tests warp to `start`, `end`, `end + 1`, and
`start - 1` as needed. Boundary tests cover pledge at `endAt`, unpledge at `endAt`,
claim before the end, cancel at `startAt`, a 90-day campaign, and 90 days plus one
second.

**Q39. The reentrancy test — explain what `ReentrantRefunder` does.**
It is a malicious receiver contract in the test file. It pledges 1 ETH to a campaign
through its own `pledge` function. After the deadline, the test calls its `attack(id)`,
which calls `platform.refund(id)`. When the platform sends 1 ETH back, the attacker's
`receive()` tries to call `platform.refund(id)` again. That re-entry reverts (the
guard, and the zeroed balance), is caught, and is counted. The test asserts the
attacker's balance is exactly 1 ETH (not 2), the re-entry was attempted once, its
recorded balance is zero and the platform holds zero. So the attack was real and the
defence held.

**Q40. What is gas, and why do the numbers in Table 6.5 differ between functions?**
Gas measures EVM computation; each storage write, especially a first write to a slot
(cold SSTORE), costs much more than arithmetic. `launch` writes new slots; `pledge`
may write a fresh per-backer slot plus the campaign slot, and ERC-20 also calls an
external token contract; `claim` with a fee makes an extra transfer to a new recipient
(creating a zero-to-nonzero balance). Min/avg/median/max therefore differ by path and
storage warmth. Values are test-run measurements, not a price quote.

**Q41. Why Foundry rather than Hardhat or Truffle?**
Solidity-native tests are fast, run in a local EVM with cheatcodes (`warp`, `prank`,
`expectRevert`, `expectEmit`), and have built-in fuzzing, gas reports and Solidity
scripts, with no JavaScript test toolchain to maintain. This matched a
Solidity-centred project; Hardhat is also a valid choice, and the contract is standard
Solidity that any tool could compile.

**Q42. How does CI work and why is there a separate `ci` profile?**
GitHub Actions runs on each push/PR: installs Foundry 1.9.0 and the two pinned
dependencies, checks `forge fmt --check`, builds with `forge build --sizes`, and runs
the full suite with `FOUNDRY_PROFILE=ci`, which raises fuzz runs to 1,000 per test.
More fuzz runs in CI than locally (256) reduces the chance of an untested input with
fast local iteration.

**Q43. What is the deployed bytecode size and why does it matter?**
5,893 bytes, versus the EIP-170 limit of 24,576 bytes (18,683 bytes of headroom). If
the code exceeded the limit the contract could not be deployed on Ethereum; the small
size comes from having no loops, no strings, no arrays and no upgrade machinery.

**Q44. Prove the suite passes right now.**
Run `forge test` live (it takes under a second after build): "Suite result: ok. 65
passed; 0 failed; 0 skipped". If `forge` is not on PATH, use
`export PATH="$HOME/.foundry/bin:$PATH"`.

**Q45. What is not tested automatically?**
The browser UI in the committed repository: the checks grouped into the 14 areas of
Table 8.9 are a manual acceptance walkthrough (dialogs, filters, validation,
persistence, reset, deep links, keyboard and focus). For the wallet/on-chain addition, a
headless-Chromium script was run locally against Anvil during development and passed 10
scenario groups, but that script is not committed and there is no CI browser suite. The
contract creation transaction was broadcast on Sepolia (`0xdc839c08...e8b6bb`), but the
UI transaction flow was not exercised on Sepolia or mainnet; saying so is part of honest
scope.

### E. Demo and frontend

**Q46. Is the browser demo actually interacting with the blockchain?**
It depends on the mode, and the interface says which one is active. By default it is a
static **simulation** with simulated ETH/USDC balances in `localStorage`: no wallet, no
RPC call, no transaction. After **Connect wallet** on a network with a deployed
contract (Anvil Localhost is preconfigured), **on-chain mode** reads campaigns from the
contract and sends real signed transactions — ETH `pledge` with `value`, ERC-20
`approve` then `pledge`, `launch`, `unpledge`, `claim`, `refund`, `cancel`. We verified
that mode on a local Anvil chain only; the contract itself is what the 65 Foundry tests
verify.

**Q47. What happens when I pledge in each mode?**
In **simulation mode**, `confirmPledge` validates the amount (finite, > 0, ≤ the
selected demo wallet's balance for that asset), then reduces the wallet balance, adds
the same amount to the campaign's `pledged` total, increases the backer count only on
your first pledge to that campaign, records the pledge in `state.pledges[id]`, persists
the state to `localStorage` and re-renders the statistics, cards and wallet. In
**on-chain mode**, `confirmOnchainPledge` reads the wallet's ETH balance or the token's
`balanceOf` and `allowance(owner, platform)`, parses the amount with `BigInt`
(`Chain.parseUnits`, exact decimals), rejects zero or more-than-balance amounts inline,
then sends the transaction: for ETH, `pledge(id, amount)` with `value = amount`; for an
ERC-20, an `approve(platform, amount)` first when the allowance is too low (resetting a
smaller non-zero allowance to zero first for USDT-style tokens), then `pledge(id, amount)`.
After the receipt it reloads `campaign.pledged` and `pledgedAmount(id, wallet)` from the
chain — the numbers on screen are the chain's, not localStorage's.

**Q48. What is the difference between `funded` and `failed` in the demo?**
They are derived after the deadline (`now > endAt`): `funded` if `pledged ≥ goal`
(shown as "Funded", detail shows disabled "Goal reached"), `failed` if `pledged < goal`
(shown as "Missed"; the detail shows "Claim refund" if you have a pledge, else
disabled "Campaign ended"). This matches the contract's `pledged ≥ goal` condition for
claim versus refund.

**Q49. How did you connect the dApp to the real contract?**
`docs/wallet.js` discovers injected wallets through EIP-6963 announcements and falls
back to `window.ethereum`, then requests accounts with `eth_requestAccounts` and reads
`eth_chainId`. `docs/chain.js` encodes the calls directly (no ethers/viem dependency):
it implements the selectors and ABI encoding/decoding for `launch`, `pledge`,
`unpledge`, `claim`, `refund`, `cancel`, the getters, `approve`, `balanceOf` and
`allowance`. Each action estimates gas with `eth_estimateGas`, sends
`eth_sendTransaction` through the wallet, and polls `eth_getTransactionReceipt` before
reloading state from the contract. The contract address comes from `?contract=`, the
address saved in the wallet dialog, or `config.js` per chain. Only display metadata
(title, story, category, icon) stays in `localStorage`, because the contract does not
store it.

**Q50. Why does simulation mode only have ETH, USDC and no cancel or claim button?**
Simulation mode is a presentation-focused client for a short zero-setup walkthrough:
two assets, a fixed set of durations, and a small set of flows let every screen be shown
quickly. All of those contract features are exposed in **on-chain mode**: ETH, listed
tokens, or any pasted ERC-20 address; 7/14/30/60/90-day durations; creator `claim` after
a funded deadline; creator `cancel` before start; and `refund` after a missed deadline.
The simulation-vs-contract table in Section 8.5 and the report explain the difference.

**Q51. How does the dApp keep state between reloads, and how do you reset it?**
Simulation mode stores a JSON object under `localStorage["fundchain-demo-v1"]` after
every mutation and loads it on start; if missing or invalid, a fresh seeded state is
created. "Reset demo" removes the key, re-seeds the six campaigns, disconnects the demo
wallet and clears dialogs and filters. On-chain mode does not store campaigns or
pledges locally — it reloads them from the contract on every visit and after every
transaction. It remembers only the provider key (`fundchain-wallet-auto-v1`) for silent
reconnect via `eth_accounts`, the optional contract address per chain
(`fundchain-contract-<chainId>`), and the campaign display metadata
(`fundchain-onchain-meta-v1`). **Disconnect** clears the auto-reconnect key and restores
the parked simulation state.

**Q52. What did you change in the UI redesign, and why?**
The previous UI was replaced with a paper-and-ink editorial system: warm off-white
background, deep-green primary, ink-coloured serif headings, generous spacing and
status badges that pair colour with a text label. The aim was a calmer, more legible
interface where the campaign's status, goal and progress are immediately readable, and
the dialogs were made keyboard-accessible (focus trap, Escape to close, focus restore,
announced errors). The README screenshots and report Figures 6.3–6.7 show the result.

**Q53. How do you get the refund button in the demo?**
A refund is offered only for a `failed` campaign you have pledged to. In simulation
mode, since the seeded failed campaign has already ended, you can simulate the deadline
passing for a live campaign you backed by setting its `endAt` to the past in the
`localStorage` object (DevTools) and reloading — the same role `vm.warp` plays in the
tests. In on-chain mode, a wallet that pledged to a missed or canceled campaign sees
**Claim refund on-chain** in the detail dialog; for a local demonstration, fast-forward
Anvil time with `cast rpc evm_increaseTime <seconds>` followed by `cast rpc evm_mine`
and refresh the page. The contract enforces `block.timestamp > endAt` and `pledged <
goal`; the host clock is never trusted for status.

### F. Scope, limitations and future work

**Q54. What are the limitations of the current project?**
The full on-chain wallet transaction flow was verified only on local Anvil; the contract
is deployed on Sepolia (`0x88e679d42190f06f184754051d709d0f2832c36D`) and loaded read-only
by the dApp, but source verification is pending an Etherscan API key and UI transactions
were not tested on Sepolia or mainnet. Campaign titles, stories,
categories and icons are stored in the browser, not on-chain, so another browser shows
"Campaign #id" with the on-chain amounts; backer counts are not tracked on-chain.
Simulation mode remains the zero-setup default and has no cancel/claim controls. The
contract has not been audited; the owner is a single account and can change fee/recipient
within limits at any time; non-standard tokens (fee-on-transfer, rebasing, blacklisting)
are not supported; a creator or fee recipient that cannot receive ETH can block their
own payout; ERC-20 tokens sent directly to the contract are not credited; discovery
needs an off-chain indexer. All are listed in the report scope/trust sections.

**Q55. What is your future scope?**
(1) Verify the Sepolia source on Etherscan (needs an API key) and run the full UI
transaction flow on Sepolia, then a mainnet launch; (2) event indexing/subgraph and
notifications, which would also allow campaign metadata and backer counts to live
off-chain but shared across users; (3) production hardening: independent audit, multisig
+ timelock owner, explicit handling of fee-on-transfer tokens and pull-style fee payout;
(4) milestone/tranche funding released by backer approval; (5) mobile PWA with account
abstraction and gasless onboarding. The deck's Slide 6 still lists "Wallet & testnet
launch" as future scope; if presenting the deck unchanged, say the wallet part and
Sepolia deployment are now done, and what remains is Sepolia Etherscan verification and
end-to-end UI transaction testing on the testnet.

**Q56. What did you personally learn?**
Answer genuinely and specifically, e.g.: how to turn a business rule into exact
preconditions and boundary comparisons; why CEI and pull payments matter; how to test
adversarially with a real reentrancy attacker and fuzz properties; how to keep a
demonstration honest about what is simulated and what is on-chain; how to debug a
wallet flow against a local chain (approve vs allowance, chain timestamp vs browser
clock); and how to document a project to a prescribed format. Avoid generic phrases
such as "I learnt blockchain".

**Q57. Why should this project receive innovation marks?**
Because it implements a complete trust-minimised escrow lifecycle (not a static front
end or a mock) with a fee-capped, rule-based settlement, a pull-payment refund that
eliminates the need for loops and admin control, a real reentrancy test, fuzz
properties, measured gas and a dependency-free dApp whose zero-setup simulation and
real wallet-connected ETH/ERC-20 mode share one interface. The innovation is in the
combination of bounded admin, complete lifecycle, verifiable evidence, and a frontend
that goes from simulated walkthrough to signed transactions without a framework or
build step.

**Q58. How do you know nobody else's work was copied?**
The contract, tests, deployment script, demo and documentation in the repository are
original for this project; the only reused components are standard OpenZeppelin
Contracts 5.1.0 and forge-std 1.9.6 tools, which are acknowledged in the report,
README and references. All cited external sources are listed in the References
section.

---

## 11. Day-of checklist

**Submission kit:** printed report (after field refresh), soft copy of report + PPT +
these notes on a USB drive and/or the repository links; PPT also emailed to yourself as
a backup; formal attire; college ID if required.

**Laptop and venue:**

- [ ] Laptop charged + charger + HDMI/USB-C adapter (test the projector once before the session).
- [ ] PPT open in presenter view; clicker works; check the projector aspect ratio (deck is 16:9).
- [ ] Browser tabs: hosted demo (reset, simulation mode), GitHub repo, local demo (`http://127.0.0.1:8787`) as fallback, terminal with the repository.
- [ ] Network: phone hotspot ready as backup if venue Wi-Fi fails; if no network, the local demo and local repo work offline (the repo README and contract are local).
- [ ] Optional on-chain segment only: `anvil` running on 127.0.0.1:8545, contract deployed, wallet on chain 31337 with an Anvil funded account imported, dApp served locally and already reset to simulation mode before the talk.
- [ ] Terminal: `export PATH="$HOME/.foundry/bin:$PATH"`, `forge test` run once so the key result is in scrollback; font size large enough for the projector.
- [ ] Notifications muted, desktop clean, only the needed windows open.
- [ ] Demo reset right before the session; close the DevTools console used for the refund trick.
- [ ] Water; all team members present; roles and handovers confirmed.

**During the presentation:**

- Stand aside from the projector, speak to the audience, use the slides as prompts — do
  not read them.
- Keep to the timings in Section 3; if running long, shorten Slides 2 and 4 and the
  optional refund step 8 of the demo.
- During the demo narrate the contract mapping (Section 4.2 table).
- If a demo step misbehaves: click Reset and continue, or switch to the local fallback,
  or use the screenshots and say so calmly. Never claim simulated activity is on-chain.
- If the optional on-chain segment fails (wallet locked, wrong chain, Anvil not running):
  click **Disconnect** in the wallet dialog, which restores simulation mode instantly,
  and continue with the standard walkthrough. Do not debug the wallet for more than a
  few seconds in front of the examiner.
- In the viva, if a question is about something not implemented, say "not implemented;
  here is the limitation and what we would add" — honesty scores better than bluffing.
- Every member should be ready to answer from Section 10; route a question to the
  owner of that area only after you can also answer it yourself.

---

## 12. Last-minute fact sheet

- **Name:** FundChain — a decentralized crowdfunding platform on Ethereum. **Student:** Aaryan N, BSc in Blockchain Technology, Department of Technology, SPPU, Pune, 2026–2027.
- **Repo:** github.com/Aryann-4/crowdfunding-platform · **Demo:** aryann-4.github.io/crowdfunding-platform/
- **Stack:** Solidity ^0.8.24 (solc 0.8.24, Cancun, optimizer 200) · Foundry 1.9.0 · OpenZeppelin 5.1.0 (`Ownable`, `ReentrancyGuard`, `SafeERC20`, `IERC20`) · forge-std 1.9.6 (tests/script) · static HTML/CSS/JS · GitHub Actions + Pages.
- **Contract:** one file, `src/CrowdfundingPlatform.sol`, 422 lines, no upgradeability. 9 external functions; 8 events; 18 custom errors. Public getters for `campaignCount`, `campaigns`, `pledgedAmount`, `platformFeeBps`, `feeRecipient`, `owner`, constants.
- **Limits:** `MAX_CAMPAIGN_DURATION = 90 days` (7,776,000 s) · `MAX_FEE_BPS = 500` (5%) · `BPS_DENOMINATOR = 10,000`.
- **Phase rules:** pledge `startAt ≤ now ≤ endAt` (not canceled) · unpledge `startAt ≤ now < endAt` · cancel `now < startAt` (creator) · claim `now > endAt`, creator, not claimed, `pledged ≥ goal` · refund `now > endAt`, `pledged < goal`, balance > 0.
- **Fee:** `fee = pledged × platformFeeBps / 10,000` at claim time; creator gets `pledged − fee`; paid only if non-zero.
- **Security:** CEI on all outgoing transfers; `nonReentrant` on pledge, unpledge, claim, refund; `SafeERC20`; ETH paid by low-level `call` + success check (`TransferFailed`); `receive`/`fallback` revert (`DirectEthTransferNotAllowed`); `onlyOwner` only for fee/recipient; no `tx.origin`; 0.8 checked math; `unchecked` only in unpledge after balance check.
- **Numbers:** **65 tests** = Launch 10 + Cancel 4 + Pledge 13 + Unpledge 7 + Claim 9 + Refund 8 + Security/admin 10 + Fuzz 4 · 0 failed · fuzz 256 runs locally, 1,000 in CI · deployed size **5,893 bytes** of 24,576 (headroom 18,683) · deployment **1,273,083 gas** · launch avg 124,204 / pledge avg 88,507 / claim avg 57,980 / refund avg 58,975 gas.
- **Simulation mode (default):** `localStorage` key `fundchain-demo-v1`; 6 seeded campaigns; ETH + USDC; two demo wallets (`0xA14c...9C42`: 10 ETH, 25,000 USDC; `0x7B02...31E8`: 2.5 ETH, 5,000 USDC); statuses `upcoming`/`live`/`funded`/`failed`; fixed durations 7/14/30/60/90 days; Reset in footer; deep links `?demo=launch|pledge|detail|wallet`; dialogs accessible (focus trap, Escape, role=dialog, inline alert errors); **simulated funds, no wallet/RPC**.
- **On-chain mode (Connect wallet):** EIP-6963 discovery + `window.ethereum` fallback; silent reconnect via `eth_accounts` using `fundchain-wallet-auto-v1`; contract order `?contract=` → wallet-dialog address saved per chain (`fundchain-contract-<chainId>`) → `config.js`; Anvil 31337 preconfigured contract `0x5FbDB2315678afecb367f032d93F642f64180aa3`, Sepolia 11155111 preconfigured contract `0x88e679d42190f06f184754051d709d0f2832c36D`, Base Sepolia 84532 empty placeholder. Transactions: `launch`, `pledge` (ETH `value = amount`; ERC-20 reset/approve then pledge), `unpledge` (full wallet pledge while live), `claim` (creator, funded), `refund` (backer, missed), `cancel` (creator, before start). Metadata (`fundchain-onchain-meta-v1`) is browser-local; backer counts not stored on-chain (cards show "On-chain escrow"); status uses chain block time (`chainNow`); launch opens 20 s after latest block time. Full transaction flow verified on **local Anvil only** (10 scripted headless-Chromium groups, not committed); Sepolia deployment loaded read-only by the dApp, with no UI transaction tested on Sepolia/mainnet; source verification on Etherscan pending API key; contract unchanged (65 Foundry tests still apply).
- **Differences to admit:** demo has no cancel or creator-claim button, only full withdrawal of the viewer's pledge, only ETH/USDC; contract allows any standard ERC-20, partial unpledge, cancel, claim; not audited; owner is single account; fee can change up to 5%; fee/creator contracts that reject ETH can block their own payout; token sent directly to the contract isn't credited.
- **Future scope:** Sepolia source verification + end-to-end UI transaction testing on Sepolia, then mainnet · subgraph/indexing and notifications (also enables shared metadata/backer counts) · audit + multisig/timelock + fee-on-transfer handling and pull fee payout · milestone/tranche funding · mobile PWA + account abstraction.
- **Commands:** `forge test` (65 pass) · `FOUNDRY_PROFILE=ci forge test` · `forge test --gas-report` · `forge build --sizes` · `forge fmt --check` · `make demo` · `make install` · `make anvil` + `make deploy-dry` / `make deploy`.
- **Live Sepolia:** contract `0x88e679d42190f06f184754051d709d0f2832c36D` · deployment tx `0xdc839c083a093c4b17a1b1397a52d69f42957077cad5140f59f522ca46e8b6bb` · owner/fee recipient `0xAD9e80b7367B828a0A9795bF10d5B1BFc717289a` · fee 0 bps · 0 campaigns at deployment · Etherscan tracking live, source verification pending API key.
