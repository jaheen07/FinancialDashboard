# Ads P&L Tracking: demo dashboard

Static site (HTML, CSS, vanilla JS, Chart.js). No build step. All data is dummy data.

## Deploy on Vercel
1. Push this folder to a Git repo (or use `vercel` CLI from this folder).
2. Framework preset: **Other**. Build command: none. Output directory: leave empty (root).
3. Deploy.

## Run locally
Open through a local server (the page loads `data/data.json`, so double clicking the file will not work):

    python3 -m http.server 8000

then visit http://localhost:8000

## Structure
- `index.html`, `css/style.css`, `js/app.js`: the dashboard
- `js/chart.umd.min.js`: Chart.js (bundled, no CDN needed)
- `data/data.json`: dummy stores, products and 20 days of daily rows
- `tools/generate-data.js`: regenerates the dummy data (`node tools/generate-data.js`)

## Behaviour
- Store and product filters update the dashboard immediately. Changing the store resets the product.
- Start and end dates apply when **Refresh Data** is clicked (range must be inside the data, max 20 days).
- **Full Re-Sync** shows a simulated popup. Nothing is changed.
- Every KPI, chart and table value is recalculated from `data.json` for the current selection.
