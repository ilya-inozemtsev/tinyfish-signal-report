# The AI Startup Signal Report — prototype

Interactive report concept by **Unfair** for **TinyFish**. Draft for review.

**All companies, numbers and findings are illustrative** (fictional companies on the reserved `.example` domain). No live TinyFish integration, no lead capture, no analytics provider.

## What's in it
1. **Hero** — headline, scope, primary/secondary CTA.
2. **Findings** — 3 placeholder findings computed from the demo data; each opens the matching rows.
3. **Explore the dataset** — search, category and pricing filters, record details, methodology. "Not publicly found" is never shown as zero.
4. **Workflow check** — 4 questions → one recommendation (dataset / monitor / research) with reasons. Answers stay in the browser.
5. **Try + Share** — CTA, share card preview, copy link, share on X. No personal data in URLs.

## Swapping content
- `config.js` — CTA destinations (all marked as placeholders until `confirmed: true`), lead capture flag, analytics debug, rows in preview.
- `data/companies.json` — dataset; schema is independent of the UI. Replace with verified records (add `source_url`, `last_checked`).
- Analytics events (`report_view`, `dataset_search`, `dataset_filter`, `company_record_open`, `assessment_start`, `assessment_complete`, `tinyfish_cta_click`, `share_click`) are pushed to `window.dataLayer` if present.

## Run locally
```
python3 -m http.server 8812
```
Static site, no build step. Deployed with GitHub Pages.
