# Data Model, Dataset & Keyword Extraction ("NLP")

## 1. Data Storage & Schema

All persistent data lives in `data/applications.json` with two top-level arrays:

### `applications[]`

```json
{
  "id": "uuid-v4",
  "company": "Linear",
  "role": "Product Designer",
  "stage": "Applied",
  "appliedDate": "2026-12-02",
  "followUp": "2026-12-09",
  "url": "https://...",
  "contact": "Recruiter Name",
  "email": "name@company.com",
  "contactPhone": "555-0100",
  "location": "Remote",
  "source": "LinkedIn",
  "salaryNote": "$140k-$160k",
  "tags": ["priority", "referral"],
  "jdText": "Full job description text...",
  "notes": "Freeform notes",
  "resume": { "name": "resume.pdf", "type": "application/pdf", "data": "data:application/pdf;base64,..." },
  "cover": null,
  "createdAt": "2026-12-02T08:00:00.000Z"
}
```

### `tasks[]`

```json
{
  "id": "uuid-v4",
  "title": "Follow up with Linear",
  "company": "Linear",
  "kind": "Reminder | Follow-up | To do",
  "due": "2026-12-09",
  "appId": "linked-application-uuid",
  "done": false
}
```

---

## 2. Dataset & Model Training Status

* **No trained ML model or external dataset exists in this workspace.**
* The application does not train, fine-tune, or run inference on any machine learning model.

## 3. How Keyword Extraction Works

Keyword extraction in the **Resume tailor** view is entirely rule-based and deterministic:

1. **Client-side (`analyzeJD()` in `app.js:33`):**
   * Requires at least 30 characters of input.
   * **Vocabulary match:** Checks `text.toLowerCase()` against a hardcoded list of 42 skills/terms (`javascript`, `typescript`, `react`, `node.js`, `python`, `sql`, `aws`, `figma`, `agile`, `ci/cd`, etc.).
   * **Frequency extraction:** Tokenizes words matching `/[a-z][a-z+#./-]{2,}/g`, filters out a static stopword set (`with`, `your`, `the`, `experience`, `years`, `required`, etc.), and keeps words appearing more than once (`n > 1`), sorted by descending frequency.
   * **Output:** Deduplicates vocabulary matches + top repeated terms, capped at 18 keywords. The first 8 are styled as `.priority` chips.

2. **Server-side (`POST /api/nlp/keywords` in `server.js:21`):**
   * Performs a simpler substring match against a 38-term hardcoded vocabulary and returns `{ skills: [...] }`.
   * Currently not called by the frontend.
