# The AI Startup Health Check — prototype

Interactive report concept by **Unfair** for **TinyFish**. Draft for review.

**All companies, numbers and findings are illustrative** (fictional companies on the reserved `.example` domain). No live TinyFish integration, no lead capture, no analytics provider.

## What's in it
1. **Hero** — headline, primary CTA "Check your startup's health", secondary "Explore the report", illustrative preview of a score dial, green/yellow/red band and signal cards.
2. **Health check (core)** — optional company name/domain (matched only against the demo dataset, with confirmation), 10 questions with "Not sure / skip", back button and progress. Score = points ÷ (2 × answered) × 100; at least 5 answers or "Not enough information for a score". Result: score, zone, answered count, breakdown, self-reported answers kept separate from public signals, up to 3 actions (weakest answer + zone + report), "How this score works".
3. **Findings** — 3 placeholder findings computed from the demo data; each opens the matching rows.
4. **Explore the dataset** — search, category and pricing filters, record details, methodology. "Not publicly found" is never shown as zero.
5. **Act + Share** — CTA; opt-in result share card (canvas, company name only if ticked, no answers), Share on X, download PNG; report share/copy link. No personal data in URLs.

## Swapping content
- `config.js` — health-check questions, points, thresholds, zone copy and recommendations (draft for client review); CTA destinations (all marked as placeholders until `confirmed: true`), lead capture flag, analytics debug, rows in preview.
- `data/companies.json` — dataset; schema is independent of the UI. Replace with verified records (add `source_url`, `last_checked`).
- Scoring is exposed as `window.__hc.scoreAnswers()` for testing known answer combinations.
- Analytics events (`report_view`, `dataset_search`, `dataset_filter`, `company_record_open`, `assessment_start`, `assessment_complete`, `tinyfish_cta_click`, `share_click`) are pushed to `window.dataLayer` if present.

## Run locally
```
python3 -m http.server 8812
```
Static site, no build step. Deployed with GitHub Pages.
