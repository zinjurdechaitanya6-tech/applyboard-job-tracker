# Data Flow

## 1. Initial Load

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as server.js
    participant F as data/applications.json

    B->>S: GET /
    S-->>B: index.html (with extra.css & features.js injected)
    B->>S: GET /api/applications
    S->>F: readFile()
    F-->>S: JSON string
    S-->>B: { applications, tasks }
    B->>B: render() updates KPIs, table, funnel, tasks
```

## 2. Creating an Application (Modal Form)

1. User submits `#applicationForm` in `index.html`.
2. `app.js` has a capture-phase `submit` listener (`app.js:40`) that calls `e.stopImmediatePropagation()` (bypassing the earlier listener at `app.js:34`), reads `resume` and `cover` files via `FileReader.readAsDataURL()`, constructs the application object, and optionally pushes a reminder task if `followUp` is set.
3. `app.js` calls `save()`, which sends `PUT /api/applications` with the full `{ applications, tasks }` payload.
4. `features.js` (`features.js:12-13`) wraps `window.fetch`. If `window.__creatingApplication` was set by clicking the submit button, it intercepts the `PUT /api/applications` body, injects `location`, `source`, `salaryNote`, `tags`, `contactPhone`, and `jdText` into `payload.applications[0]`, forwards the request, and triggers `location.reload()` after 500ms.

## 3. Stage Updates & Kanban Drag-and-Drop

* **List / Table dropdown (`[data-stage]`):** Updates `a.stage` in memory and calls `save()` (`PUT /api/applications`).
* **Kanban Board (`features.js:11`):** Fetches `GET /api/applications` when opened, renders 4 columns (`Applied`, `OA`, `Interview`, `Offer`), and on drop sends `PATCH /api/applications/:id` with `{ stage }`, then reloads the page.

## 4. Imports & Exports

* **CSV Import (`features.js:4-5`):** Parses CSV client-side (supporting quoted fields and flexible header aliases), posts `{ applications }` to `POST /api/import/csv`, and reloads.
* **Quick Add (`features.js:10`):** Prompts for company, role, URL, location, and source, then sends `POST /api/applications`.
* **Calendar Export:** Browser downloads `GET /api/calendar.ics`, which converts incomplete tasks with a `due` date into `VEVENT` entries.
* **JSON Export (`app.js:35`):** Serializes the in-memory `data` object to a `Blob` and downloads `applyboard-export.json` directly in the browser.
