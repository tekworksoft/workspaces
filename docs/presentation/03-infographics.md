# Deliverable 3: Infographics

## Recommended set (six)

| #   | Infographic                         | Used on                       | Build method                                                      |
| --- | ----------------------------------- | ----------------------------- | ----------------------------------------------------------------- |
| 1   | TaskForge at a glance               | Slide 4, video scene 3        | AI image for the background and icons; text set in Canva or Figma |
| 2   | From scattered to finished          | Slides 2–3, video scene 1–2   | AI image, plus text overlay                                       |
| 3   | Done means done: the task lifecycle | Slides 5 and 9, video scene 6 | **Structured diagram** (spec below); AI styling only              |
| 4   | AI that asks first                  | Slide 10, video scene 5       | **Structured diagram** plus AI styling                            |
| 5   | How TaskForge is built              | Appendix A                    | **Structured diagram only** (precise labels)                      |
| 6   | Layers of protection                | Slide 13, video scene 8       | AI image, plus text overlay                                       |

Not recommended:

- **A plans infographic.** Prices change in the database, so a live table on the slide is
  easier to keep accurate.
- **A generic "user journey".** Slide 5 already covers it.

### How to get accurate results

AI image generators still misspell words and invent interface details. For every infographic:

1. Generate the **visual only**, with the prompt's "no text" variant.
2. Place the exact text below in Canva, Figma or Google Slides, in Inter.

Each prompt still includes the full text, for tools that render text well. Proof-read every
word. Never let a generator draw a TaskForge screen. Use real screenshots instead.

### Shared visual direction (applies to all six)

- **Format:**
  - 16:9 at 1920×1080 for slides;
  - 1080×1350 portrait for social media or leave-behinds where marked.
- **Background:** white `#FFFFFF`, or a very light indigo tint `#F1F4FF`.
- **Colours:**
  - indigo `#4A4EDB` (primary);
  - navy `#202463` (headings and dark panels);
  - light indigo `#A1B1FF` (connectors);
  - violet `#AE42C5` (AI elements only);
  - green `#20A04E` (success and done);
  - amber `#E89D00` (review and warnings);
  - red `#DB2B33` (problems only);
  - text `#12161F` and `#515561`.
- **Style:** flat vector, rounded rectangles (12 px radius), 2 px line icons in the Lucide
  style, soft shadows, lots of white space. No people photos, no 3D, no gradients except a
  subtle indigo-to-navy on headers.
- **Typography:** Inter. Titles 600 weight, body 400. Sentence case.
- **Footer:** "TaskForge by Tekworksoft", small, grey, bottom-right.

---

## 1. TaskForge at a glance

**Objective:** show in one look what the product is and its main modules.

**Exact text:**

- **Title:** TaskForge at a glance
- **Subtitle:** Plan, track and finish work together
- **Centre:** TaskForge (logo)
- **Six modules around it:**
  1. **Boards your way.** Kanban, Scrum, bug tracking, simple.
  2. **Sprints & backlog.** Plan, start, complete, carry over.
  3. **One task, the whole story.** Description, checklist, comments, files, history.
  4. **Done means done.** Resolve, review, complete.
  5. **AI on every task.** Reads the task and its documents; asks before changing anything.
  6. **Visibility.** Dashboards; import Excel/CSV; export to 5 formats.
- **Foundation bar:** Roles & permissions · Isolated workspaces · Audit log · Plans per
  workspace

**Layout:** the TaskForge logo in a central circle (navy) with six cards in a hexagonal ring,
joined to the centre by thin light-indigo lines. A full-width foundation bar along the bottom
in light indigo. Reading order is clockwise from the top.

**Icons (Lucide names):**

- `columns-3`
- `calendar-range`
- `file-text`
- `check-circle-2`
- `bot` (violet)
- `bar-chart-3`
- foundation: `shield`, `lock`, `history`, `users`

**AI image prompt:**

```
Clean flat vector enterprise infographic, 16:9, white background with very light indigo (#F1F4FF) tint. Centre: a navy (#202463) circle containing the word "TaskForge". Around it, six evenly spaced rounded white cards in a hexagonal ring connected to the centre with thin light indigo (#A1B1FF) lines. Each card has a simple 2px line icon in indigo (#4A4EDB) and a short title: "Boards your way" (columns icon), "Sprints & backlog" (calendar icon), "One task, the whole story" (document icon), "Done means done" (check circle icon), "AI on every task" (robot icon in violet #AE42C5), "Visibility" (bar chart icon). Bottom: a full-width light indigo bar with four small icons and the words "Roles & permissions · Isolated workspaces · Audit log · Plans per workspace". Title top-left "TaskForge at a glance", subtitle "Plan, track and finish work together", Inter font, sentence case. Minimal, generous white space, soft shadows, no people, no 3D, no photos, no extra text, no software screenshots.
```

**No-text variant:** add _"Leave every card and the centre circle empty with no letters or
words; icons only."_

---

## 2. From scattered to finished

**Objective:** a problem-versus-solution contrast that sets up the pitch.

**Exact text:**

- **Title:** From scattered to finished
- **Left column, "Today"** (muted red markers):
  - Different tools per team, so no shared view
  - "Done" means different things, so work comes back
  - Context in chats, files and heads
  - Managers chase status updates
  - AI tools that need copy-paste and can't be controlled
- **Right column, "With TaskForge"** (green check marks):
  - One workspace; each project keeps its own board
  - Resolve → review → complete, with reasons recorded
  - Description, checklist, comments, files and history on every task
  - Dashboards with workload, overdue and progress
  - AI on every task that proposes and waits for your OK

**Layout:**

- Two columns separated by a thin vertical line, with a small indigo arrow pointing right.
- The left side is grey and slightly cluttered: scattered small cards at slight angles.
- The right side is ordered, aligned cards on white.
- Rows match one-to-one across the columns.

**Icons:**

- Left: `shuffle`, `rotate-ccw`, `message-square`, `phone`, `clipboard`.
- Right: `columns-3`, `check-circle-2`, `file-text`, `bar-chart-3`, `bot`.

**AI image prompt:**

```
Flat vector problem-versus-solution infographic, 16:9, Inter typography. Title "From scattered to finished". Left half labelled "Today": light grey background, five small cards scattered at slight angles with muted red (#DB2B33) markers and line icons (shuffle, rotate arrow, chat bubble, phone, clipboard). Right half labelled "With TaskForge": white background, five neatly aligned rounded cards with green (#20A04E) check marks and indigo (#4A4EDB) line icons (columns, check circle, document, bar chart, robot in violet #AE42C5). A small indigo arrow between the halves pointing right. Rows aligned left-to-right. Clean enterprise style, lots of white space, no people, no photos, no 3D, no software screenshots. Text on cards exactly as follows — left: "Different tools per team", "'Done' means different things", "Context in chats and heads", "Managers chase status", "AI you can't control"; right: "One workspace, boards per team", "Resolve, review, complete", "The whole story on every task", "Dashboards, not chasing", "AI that asks first".
```

---

## 3. Done means done: the task lifecycle

**Objective:** explain TaskForge's distinctive workflow precisely.

**Facts this must match (from the code):**

- The default statuses include To Do, In Progress, In Review, Testing, Resolved, Completed,
  Reopened, Blocked, On Hold and Cancelled.
- Resolution notes are required by default.
- Testing evidence and reviewer approval are optional workspace rules. There is no settings
  screen yet; our team switches them on at setup.
- Nobody can review their own resolution.
- Reopening requires a reason (the default).

**Structured diagram specification** (build it in Figma, draw.io, Excalidraw or Mermaid):

```mermaid
flowchart LR
  A[To Do] --> B[In Progress]
  B --> C[Resolved<br/>summary · root cause · changes · testing]
  C --> D{Review<br/>by someone else}
  D -- Approve --> E[Completed]
  D -- Request changes --> B
  E -. Reopen with a reason .-> F[Reopened]
  F --> B
```

**Exact text:**

- **Title:** Done means done
- **Subtitle:** A clear, recorded path from "resolved" to "completed"
- **Step captions:**
  - **Resolve.** Record what changed, the root cause and how it was tested.
  - **Review.** Someone else approves or requests changes. _(Can be required for your
    workspace.)_
  - **Complete.** Only people with permission can complete a task.
  - **Reopen.** Always with a reason, kept in the history.
- **Bottom ribbon:** Every step is recorded in the activity history.

**Colours:**

- To Do and In Progress: indigo.
- Resolved and Review: amber `#E89D00`.
- Completed: green `#20A04E`.
- Reopen loop: a dashed grey line.

**AI image prompt** (styling only; overlay the diagram text yourself):

```
Flat vector horizontal process diagram, 16:9, white background, Inter font. Five rounded rectangles left to right connected by arrows: "To Do" and "In Progress" in indigo (#4A4EDB), "Resolved" in amber (#E89D00), a diamond "Review" in amber, "Completed" in green (#20A04E). A curved arrow from the Review diamond back to "In Progress" labelled "Request changes". A dashed grey loop from "Completed" back to "In Progress" labelled "Reopen with a reason". Under each shape a small line icon (list, play, clipboard-check, eye, check-circle). Title "Done means done". Bottom ribbon in light indigo: "Every step is recorded in the activity history". Clean, minimal, no people, no 3D, no extra text.
```

---

## 4. AI that asks first

**Objective:** make the AI safety model visible and reassuring.

**Structured diagram specification:**

```mermaid
flowchart LR
  U([You ask<br/>or pick a quick action]) --> C[TaskForge gathers what<br/>YOU can see on the task<br/>+ attached documents]
  C --> M[AI provider<br/>Claude · OpenAI-compatible · Gemini]
  M --> S[Suggestion<br/>e.g. priority High, due Fri, assign Sara]
  S --> P{Before / after<br/>preview}
  P -- Apply --> A[Change saved<br/>labelled “AI” in history]
  P -- Dismiss --> X[Nothing changes]
```

**Exact text:**

- **Title:** AI that helps, and asks first
- **Five numbered steps:**
  1. **You ask.** Chat, or one of 13 quick actions.
  2. **It reads the task.** Only what you can see, including attached Word, PDF, Excel and
     PowerPoint files.
  3. **It proposes.** Field changes, subtasks, a checklist, a description, a comment or
     resolution notes.
  4. **You review.** A before/after preview.
  5. **You decide.** Apply, or dismiss. Applied changes are labelled "AI" in the history.
- **Guarantees strip** (three chips):
  - Never acts on its own
  - Never deletes
  - Keys stay on our servers

**Colours:** a violet `#AE42C5` accent for the AI step only. The user steps are in indigo.
The Apply path is green; the Dismiss path is grey.

**AI image prompt:**

```
Flat vector circular five-step loop infographic, 16:9, white background, Inter font. Five rounded nodes around a circle connected by arrows. Node 1 indigo (#4A4EDB) speech-bubble icon "You ask". Node 2 indigo document icon "It reads the task". Node 3 violet (#AE42C5) sparkle/robot icon "It proposes". Node 4 indigo eye icon "You review". Node 5 green (#20A04E) check icon "You decide". In the centre: "AI that helps, and asks first". Below the circle, three small pill-shaped chips: "Never acts on its own", "Never deletes", "Keys stay on our servers". Clean enterprise style, soft shadows, no people, no robots with faces, no 3D, no software screenshots, no other text.
```

**Portrait variant (1080×1350):** the same, with the circle at the top and the chips stacked
below.

---

## 5. How TaskForge is built (system architecture)

**Objective:** an accurate technical overview for IT and security audiences.

**Build it as a structured diagram only.** Do not use an image generator: the labels must be
exact.

**Structured diagram specification:**

```mermaid
flowchart LR
  subgraph Client["Your team's browser"]
    W[TaskForge web app<br/>React]
  end
  subgraph Cloud["TaskForge platform"]
    API[TaskForge API<br/>NestJS<br/>permissions · plan limits · AI router]
    DB[(PostgreSQL on Supabase<br/>row-level security on every table<br/>audit log · activity history)]
    ST[(Private file storage<br/>Supabase Storage)]
    AUTH[Sign-in<br/>Supabase Auth]
    Q[Email outbox worker]
  end
  subgraph Ext["External services (server-side only)"]
    AI[AI providers<br/>Claude · OpenAI-compatible · Gemini]
    EM[Brevo email]
  end
  W -- sign in --> AUTH
  W -- all product data, HTTPS --> API
  W -- upload / download via short-lived links --> ST
  API -- every request runs with the user's own permissions --> DB
  API -- registers files, checks real size --> ST
  API -- task context, keys never leave the server --> AI
  DB --> Q --> EM
```

**Labelling rules:**

- Use exactly the component names above.
- Do not add load balancers, caches, queues, regions or CDNs that aren't in the code.
- The web app reads the public plan list and sign-in from Supabase directly. All other data
  goes through the API.

**Layout:** three vertical bands (Client · TaskForge platform · External services), left to
right, light indigo band backgrounds, database icons for PostgreSQL and storage. The lock icon
sits on the API-to-database arrow.

---

## 6. Layers of protection

**Objective:** a security story a non-engineer understands.

**Exact text:**

- **Title:** Built to keep your work safe
- **Five concentric layers, from the outside in:**
  1. **Secure access.** Verified sign-in; rate limits; security headers.
  2. **Roles & permissions.** Deny by default; checked on every action.
  3. **Isolated workspaces.** Enforced in the database for every query.
  4. **Private files.** Only for people who can see the task; links expire in 60 seconds.
  5. **Your data** (centre). Every important action goes to a tamper-evident audit log.
- **Side panel, "Safe AI":** only what you can see · treated as untrusted input · changes need
  your approval · keys never leave the server

**Layout:** concentric rounded rings (shield-like) from light indigo on the outside to navy in
the centre, with labels on leader lines to the right and the "Safe AI" panel on the left with
a violet accent.

**AI image prompt:**

```
Flat vector security infographic, 16:9, white background, Inter font. Five concentric rounded rings forming a shield-like target, outer ring light indigo (#E0E6FF) darkening to navy (#202463) at the centre, small lock icon in the centre. Thin leader lines from each ring to labels on the right: "Secure access", "Roles & permissions", "Isolated workspaces", "Private files", "Your data". On the left a small card with a violet (#AE42C5) robot line icon titled "Safe AI" with four short lines. Title "Built to keep your work safe". Minimal, calm, trustworthy, no padlock clip art, no hackers, no binary code, no people, no 3D.
```

---

## Consistency check before use

- [ ] Every feature named appears in Deliverable 1, section 2.1. Nothing comes from the
      roadmap.
- [ ] The status names are To Do, In Progress, Resolved, Completed and Reopened. Never "Done"
      as a status name: "Done means done" is the slogan only.
- [ ] The AI providers are listed as "Claude · OpenAI-compatible · Gemini".
- [ ] The colours and fonts are those in Deliverable 5.
- [ ] Every word has been proof-read after generation.
