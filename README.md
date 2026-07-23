# GigScore — Alternative Credit Scoring for Gig Workers

**Live demo:** _add your GitHub Pages link here after deploying_

## The problem

Gig workers — delivery riders, cab drivers, freelance platform workers — often earn steady money over time, but their income doesn't look "steady" to a bank: no payslip, no ITR, no formal credit history, and income that swings week to week. Traditional credit scoring (CIBIL/FICO-style) is built almost entirely around *existing* borrowing history, so someone who has simply never taken a loan is treated the same as someone with bad credit — they're "credit invisible," not "high risk."

This pushes many gig workers toward unregulated, predatory instant-loan apps that exploit exactly this gap.

## What this project does

GigScore is a from-scratch, explainable credit-scoring engine that estimates a gig worker's creditworthiness from **income and activity patterns instead of a formal credit file** — plus a companion tool that helps a gig worker spot fake/typosquatted loan apps before they hand over money or data.

It's a single self-contained web app: no backend, no database, no build step. Open `index.html` and it runs.

## How the score is calculated

Every score is built from **four algorithms implemented from scratch** (no ML libraries), so every number is fully explainable:

| Factor | Weight | Algorithm |
|---|---|---|
| Income stability | 30% | Coefficient of variation (std dev ÷ mean) of 26 weeks of income |
| Income trend | 20% | Least-squares linear regression (written from scratch) on income over time |
| Activity consistency | 25% | Weighted moving average of active hours, recent weeks weighted more |
| Payment punctuality | 25% | Current on-time-payment streak + overall on-time rate |

These combine into a weighted score mapped onto a 300–900 scale (styled after CIBIL), with a loan band, suggested interest rate, and max loan amount attached.

**Why rule-based instead of ML?** Lending is a regulated space where a rejected applicant deserves to know *why*. A transparent, weighted scorecard can be explained in one sentence per factor. A black-box ML model would need extra tooling (like SHAP) just to reach the same level of explainability that this approach has by construction.

## Fake loan app checker

Real Indian lending apps must be traceable to an RBI-registered bank or NBFC. This tool:
- Checks a lender name against a reference list of verified lenders
- Uses **Levenshtein edit distance** (implemented from scratch via dynamic programming) to catch typosquatted names, e.g. `Kred1tBee` mimicking `KreditBee`
- Applies a weighted red-flag checklist (upfront fees, no physical address, excessive app permissions, no named bank/NBFC partner, pressure tactics)

## Live editing

The last 6 weeks of income for the selected profile are editable — change the numbers and hit "Recalculate score" to see the engine respond immediately, without touching any code.

## What's real vs. simulated

- **Real:** every scoring algorithm and the fraud-detection logic run as genuine, tested code (see `engine.js` and `lenderCheck.js`, which can be run standalone with Node for verification).
- **Simulated:** the income/activity data itself. A production version would source this through India's **RBI Account Aggregator framework**, where a user consents to share bank/UPI transaction data directly with a lender through a regulated intermediary — no data harvesting, no scraped PDFs. The verified-lender list would similarly pull live from RBI's CIMS registry instead of a static array.

## Tech stack

Vanilla HTML/CSS/JS. No frameworks, no build tools, no dependencies. `engine.js` and `lenderCheck.js` also run standalone under Node for testing:

```bash
node engine.js        # prints score breakdown for 4 sample profiles
node lenderCheck.js    # prints fraud-checker output for 3 sample lender names
```

## Run it

Just open `index.html` in any browser. No install, no server.

## Possible next steps

- Real RBI Account Aggregator integration
- A fairness/bias audit across worker segments before any real deployment
- Live-pulled RBI CIMS registry for the lender checker instead of a static list

## License

MIT — see `LICENSE`.
