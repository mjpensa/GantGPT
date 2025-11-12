# Static Gantt Template (No Install)

A single-page, browser-only Gantt chart that reads a JSON config and exports to PNG. No Node, no build tools—just open `index.html`.

## Features
- Perfectly replicates the provided Gantt style (Inter font, spacing, colors, grid lines).
- Two timeline modes:
  - Index mode: columns are W1..Wn; tasks use numeric `start`/`end` with `end` exclusive.
  - Date mode: columns are computed from `startDate`→`endDate` by `unit` (day/week/month/quarter); `end` is inclusive and converted under the hood.
- Swimlanes + task rows per lane.
- PNG export via html2canvas.

## Quick start
- Double-click `index.html` to open in your browser.
- The default chart is rendered from the inline JSON inside the page.

## Customizing
You have two easy options:

1) Inline JSON (works with file://)
- In `index.html`, find the `<script type="application/json" id="gantt-config">` block.
- Replace its JSON with your roadmap config.

2) External `config.json` (best for GitHub Pages)
- Copy `config.sample.json` to `config.json` and edit it.
- Remove or empty the inline block in `index.html`.
- When hosted (or served), the app fetches `config.json` automatically.

### JSON schema
```jsonc
{
  "title": "Gantt Chart for App",
  "scale": {
    "mode": "index" | "date",
    // index mode
    "columns": 9,
    "headerLabels": ["W1", "W2", ...],
    // date mode
    "startDate": "2025-01-06",
    "endDate": "2025-03-07",
    "unit": "day" | "week" | "month" | "quarter",
    "labelFormat": "" // optional
  },
  "lanes": [{ "id": "planning", "label": "PLANNING" }],
  "tasks": [{
    "id": "assess",
    "label": "Project Assessment",
    "laneId": "planning",
    // index-mode values are numbers; date-mode values are ISO strings
    "start": 1, // or "2025-01-06"
    "end": 3,   // or "2025-01-19" (inclusive in date-mode)
    "color": "blue" // or hex like "#0ea5e9"
  }]
}
```

Notes:
- Index mode uses exclusive `end`: `grid-column: start / end`.
- Date mode treats `end` as inclusive; it becomes exclusive internally (`+1` column).

## Exporting
Click "Export as PNG". The chart is rasterized with html2canvas and downloaded.

## Host on GitHub Pages (no installs)
1. Create a GitHub repo via the web UI.
2. Upload `index.html`, `styles.css`, `app.js`, and optionally `config.json`.
3. Repo Settings → Pages → Deploy from branch (main) → root → Save.
4. Use https://<username>.github.io/<repo>/ to view.

## Optional PDF export
Uncomment jsPDF in `index.html` and add a simple hook in `app.js` to convert the canvas to a PDF if desired.

## License
MIT (adjust as you wish).
