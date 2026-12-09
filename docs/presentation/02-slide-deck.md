# Deliverable 2: Slide deck material

## Presentation strategy

| Item                   | Decision                                                                                                                                                                                                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Primary objective**  | The client agrees to a **pilot workspace** with one or two real teams.                                                                                                                                                                                                     |
| **Audience**           | Mixed room: a decision maker (head of delivery, CTO or operations), a champion (team lead or PM) and often IT or security.                                                                                                                                                 |
| **Duration**           | 30 minutes: 18 minutes of slides, an 8-minute live demo after slide 10, then questions. A 12-minute short version uses slides 1, 2, 4, 5, 9, 10, 12, 14 and 16.                                                                                                            |
| **Slides**             | 16 main slides, plus 2 appendix slides (architecture detail and ROI worksheet).                                                                                                                                                                                            |
| **Storytelling**       | Problem, then why the usual fixes fail, then TaskForge's three ideas, then proof in the product, then trust, then a low-risk next step. Every feature slide answers "so what for your team?".                                                                              |
| **Value proposition**  | _TaskForge helps teams plan, track and finish work together: a board that fits each team, a clear path from resolved to done, and an AI assistant on every task that never acts on its own._                                                                               |
| **Three key messages** | 1. **Every team, its own way, one workspace.** 2. **Done means done.** 3. **AI that helps and asks first.**                                                                                                                                                                |
| **Features to demo**   | (a) The board with swimlanes and a WIP limit. (b) Task detail and the AI assistant reading an attached document and proposing field changes with a before/after preview. (c) Resolve, then review, then complete, and the history. (d) Dashboard and export to PowerPoint. |

> Prices on slide 14 are the current database values. Check them in **Super Admin → Plans &
> limits** on the demo environment the day before and update the slide if they differ.

---

## Slide-by-slide content

### Slide 1: Title

- **Main message:** a focused tool for teams that need to deliver.
- **On the slide:**
  - **TaskForge**
  - Plan, track and finish work together.
  - Projects · Sprints · An AI assistant on every task
  - `[Tekworksoft logo]` · by Tekworksoft · `[date]` · `[client name]`
- **Visual:** the hero screenshot of the board in light mode, angled, on an indigo gradient
  (`#4A4EDB` to `#202463`).
- **Presenter notes:** introduce yourself and the goal. "In 30 minutes I'd like to show you
  how TaskForge helps your teams finish work with less chasing, and agree whether a pilot
  makes sense."
- **Transition:** "Let's start with what we hear from teams like yours."

### Slide 2: The problem

- **Main message:** delivery breaks down between tools, people and definitions of "done".
- **On the slide:**
  - **Work gets lost between the cracks**
  - 🔀 Each team uses a different tool, so nobody sees the whole picture.
  - ✅ "Done" means something different to everyone, so work comes back.
  - 🗂️ The context lives in chats, attachments and people's heads.
  - ⏱️ Managers spend their time chasing status.
- **Visual:** infographic 2 (problem versus solution), left half only. Four icons in a 2×2
  grid.
- **Talking points:** ask the client which of the four is most familiar, and note their answer
  for the demo.
- **Presenter notes:** no statistics. Let the client supply their own example. It is far more
  persuasive than an industry number.
- **Transition:** "Most teams try to fix this in one of three ways."

### Slide 3: Why the usual fixes fall short

- **Main message:** more tools, more process or more AI each solve one part and create a new
  problem.
- **On the slide:**

  | Usual fix                        | What happens                                |
  | -------------------------------- | ------------------------------------------- |
  | One rigid tool for everyone      | Teams work around it, or leave it           |
  | A separate tool per team         | No shared view; duplicate updates           |
  | Checklists and process documents | Ignored under deadline pressure             |
  | Generic AI chat tools            | Copy-paste context; no control over changes |

- **Visual:** a simple four-row table, with a muted red marker on the right column.
- **Presenter notes:** don't criticise named competitors. Describe approaches only.
- **Transition:** "We built TaskForge around three ideas that address these directly."

### Slide 4: Introducing TaskForge

- **Main message:** three ideas, one workspace.
- **On the slide:**
  - **TaskForge: one workspace, three ideas**
  - **Every team, its own way.** Kanban, Scrum, bug tracking or simple, each project with its
    own board.
  - **Done means done.** Resolve with notes, review, then complete, and keep the whole story.
  - **AI that helps and asks first.** An assistant on every task that proposes and waits for
    you.
- **Visual:** infographic 1 (product overview) or three pillar cards with icons: Columns,
  CheckCircle and Bot.
- **Presenter notes:** this is the slide to remember. Pause after each pillar. Everything
  after this proves one of the three.
- **Transition:** "Here's how a team gets going."

### Slide 5: How it works

- **Main message:** up and running in three steps; one path for every task.
- **On the slide:**
  - **1. Create your workspace.** Name it, choose how your team works, set your time zone.
  - **2. Invite your team.** By email or link, with a role for each person.
  - **3. Plan, track and finish.** Projects from templates, sprints, boards, AI help.
  - Task path: **To Do → In Progress → Resolved → Reviewed → Completed**
- **Visual:** a three-step horizontal flow, with infographic 3 (the task lifecycle) as a thin
  strip underneath. Screenshot thumbnails: the create-workspace wizard and the invite dialog.
- **Presenter notes:** the Free plan needs no credit card. Invitations only work for the
  invited email address.
- **Transition:** "Let's look at the first idea: every team, its own way."

### Slide 6: Boards your way

- **Main message:** each project's board fits how that team works.
- **On the slide:**
  - **Boards that fit each team**
  - Templates: Kanban · Scrum · Bug tracking · Simple
  - Per-project settings: columns, WIP limits, swimlanes, card fields
  - Drag and drop with mouse, touch or keyboard
  - Board and list views · search · filters
- **Visual:** a large screenshot of the board with swimlanes by assignee and a column showing a
  WIP limit, plus an inset of the board settings dialog.
- **Talking points:** marketing can run Kanban while engineering runs sprints and support
  triages bugs, all in the same workspace.
- **Presenter notes:** if the client said "teams on different tools" on slide 2, connect it
  here.
- **Transition:** "For teams that work in sprints…"

### Slide 7: Sprints and backlog

- **Main message:** plan in sprints without leaving the board.
- **On the slide:**
  - **Plan sprints, ship increments**
  - Backlog with drag-and-drop planning
  - Sprint goals and dates · one active sprint per project
  - Complete a sprint and carry unfinished work over
  - The sprint board shows the active sprint only
- **Visual:** screenshot of the backlog and sprints view, plus the sprint board.
- **Presenter notes:** don't claim burndown charts. They are on the roadmap.
- **Transition:** "Now, what does a single task look like?"

### Slide 8: Everything about a task, in one place

- **Main message:** the full context lives with the task.
- **On the slide:**
  - **One task, the whole story**
  - Rich description with autosave and version history
  - Checklist · threaded comments · private files
  - Status, priority, type, assignees, dates, points, labels
  - Activity timeline: who, what, when, and whether it came from a person, AI or an import
- **Visual:** a task detail screenshot with callouts on the description, checklist, files tab
  and activity.
- **Talking points:** any earlier description can be restored in one click. Two people editing
  the same task can't overwrite each other silently.
- **Transition:** "And when the work is finished…"

### Slide 9: Done means done

- **Main message:** a clear, recorded path from "resolved" to "done".
- **On the slide:**
  - **Resolve → Review → Complete**
  - **Resolve:** summary, root cause, changes, testing, concerns, links
  - **Review:** someone else approves or requests changes (can be required for your workspace)
  - **Complete:** only people with permission can complete the task
  - **Reopen:** always with a recorded reason
- **Visual:** infographic 3 (the task lifecycle), plus a screenshot of the resolution form.
- **Presenter notes:**
  - These rules are enforced by the system, not just suggested. Nobody can review their own
    work.
  - Resolution notes are required by default.
  - Required review and required testing evidence are workspace rules our team switches on at
    setup. There is no settings screen for them yet.
- **Transition:** "Our third idea is the one people ask about most: AI."

### Slide 10: An AI assistant on every task

- **Main message:** AI that knows the task and asks first.
- **On the slide:**
  - **AI that helps, and asks first**
  - Sees the whole task: fields, checklist, comments, history and attached documents (Word,
    PDF, Excel, PowerPoint, text)
  - 13 quick actions: explain, plan steps, subtasks, test cases, find issues, review my work,
    resolution notes and more
  - Proposes changes to any field, then shows a before/after preview
  - **Nothing changes until you click Apply**, and every change is labelled "AI" in the history
- **Visual:** a screenshot of the AI panel showing the before/after table ("Field / Now /
  After"), plus infographic 4 (the AI safety loop) as a small diagram.
- **Talking points:**
  - It works with Claude, OpenAI-compatible services or Gemini, with automatic fallback.
  - It only sees what the user can see.
- **Presenter notes:** switch to the **live demo** now (script below). Show it reading an
  attached document and proposing a priority, due date and assignee change.
- **Transition:** "After the demo: here's what managers see."

### Slide 11: Visibility, in and out

- **Main message:** status without chasing; data in and out in the formats you use.
- **On the slide:**
  - **See progress. Share it anywhere.**
  - Dashboard: open, overdue, workload by person, progress per project, weekly trend
  - Import from Excel or CSV, with every row checked first (all or nothing)
  - Export to Excel · CSV · PDF · Word · PowerPoint
- **Visual:** a dashboard screenshot, plus a row of five file-type icons and the export menu
  screenshot.
- **Presenter notes:** client reports can be exported straight to PowerPoint or Word.
  Spreadsheet exports are protected against formula injection.
- **Transition:** "All of this runs on a foundation built for trust."

### Slide 12: The right access for every person

- **Main message:** people see and do exactly what their role allows.
- **On the slide:**
  - **Roles that match your organisation**
  - Owner · Admin · Project manager · Member · Guest
  - Guests see only the projects they're added to
  - Menus adapt to each role, and the server checks every action
  - Plan limits are explained in place, with no surprises
- **Visual:** five role badges in a row, plus two screenshots side by side: the admin's view of
  the sidebar and the member's view.
- **Presenter notes:** guest access suits agencies with clients, or contractors.
- **Transition:** "And for your IT and security colleagues…"

### Slide 13: Security by design

- **Main message:** protections are enforced in the database, not just the app.
- **On the slide:**
  - **Built to keep your work safe**
  - 🔒 **Isolated workspaces.** Every query is checked against your workspace and role in the
    database.
  - 🧾 **Tamper-evident audit log.** Security events are chained, so edits can be detected.
  - 🔑 **Keys stay on the server.** AI keys never reach browsers or your data.
  - 📎 **Private files.** Only people who can see the task can open them, through 60-second
    links.
  - 🤖 **Safe AI.** Sees only what you can see, treated as untrusted input; changes need your approval.
- **Visual:** infographic 6 (layers of protection).
- **Presenter notes:**
  - Don't claim certifications, uptime or a hosting region.
  - If asked, say: "We're happy to walk your security team through the design. Hosting region
    and backups are set when we provision your environment."
- **Transition:** "Simple pricing to match."

### Slide 14: Plans and pricing

- **Main message:** flat price per workspace; start free.
- **On the slide** (prices per workspace per month, USD):

  |                           | Free    | Starter | Professional | Enterprise |
  | ------------------------- | ------- | ------- | ------------ | ---------- |
  | **Price**                 | $0      | $5      | $12          | On request |
  | Seats                     | 5       | 15      | 50           | Custom     |
  | Projects                  | 3       | 20      | 100          | Custom     |
  | Active tasks              | 500     | 10,000  | 100,000      | Custom     |
  | File storage              | 250 MB  | 5 GB    | 25 GB        | Custom     |
  | AI requests / month       | 25      | 250     | 1,000        | Custom     |
  | AI document analyses / mo | 5       | 30      | 150          | Custom     |
  | Exports / month           | 5       | 50      | 500          | Custom     |
  | Activity history          | 30 days | 90 days | 1 year       | Unlimited  |

  Footnotes on the slide:
  - Every plan includes boards, sprints, the AI assistant, files, dashboards, import and export.
  - Changing plans never deletes your data.

- **Visual:** a clean table with the Professional column highlighted in indigo.
- **Presenter notes:**
  - Plans are activated by our team, because online checkout is on the roadmap.
  - Per workspace, not per user.
  - Custom limits per workspace are possible on request.
- **Transition:** "Here's where we're heading next."

### Slide 15: Roadmap

- **Main message:** a clear direction, kept separate from what exists today.
- **On the slide:**
  - **What's next** (planned, not yet available)
  - **Next:** online payments, in-app and email notifications, live updates
  - **Then:** calendar and timeline views, burndown, time tracking
  - **Later:** automations, custom reports, custom roles editor, single sign-on, public API
- **Visual:** a three-column "Next / Then / Later" layout, in muted grey with indigo headings.
  No dates.
- **Presenter notes:**
  - Don't promise dates unless Tekworksoft has committed to them.
  - Invite the pilot team to shape priorities.
- **Transition:** "So how do we start?"

### Slide 16: Next steps

- **Main message:** a low-risk pilot with real work.
- **On the slide:**
  - **Let's run a pilot**
  - **1. Pick one or two teams** and a real project.
  - **2. We set up your workspace** and import your existing tasks from Excel.
  - **3. Work for 30 days.** Measure what matters to you.
  - **4. Review together** and decide.
  - `[contact name, email, phone]` · `[website]`
- **Visual:** a four-step timeline, the TaskForge logo and Tekworksoft contact details.
- **Presenter notes:**
  - Agree the pilot teams, the success measures (use the appendix B worksheet) and a review
    date before leaving the room.
  - The 30-day pilot length is a proposal; adjust it to the client.

### Appendix A: Architecture overview (for technical audiences)

- **On the slide:** infographic 5 (system architecture), built from its structured diagram
  specification.
- **Presenter notes:**
  - The web app talks only to the TaskForge API for product data.
  - The API runs every user request under the user's own permissions in the database.
  - The AI and email providers are called only from the server.

### Appendix B: ROI worksheet (filled in with the client; no invented numbers)

| Question (client's own numbers)                      | Today | After pilot |
| ---------------------------------------------------- | ----- | ----------- |
| Hours per week spent gathering status updates        |       |             |
| Tasks reopened per month                             |       |             |
| Tools currently used for task tracking               |       |             |
| Monthly tool cost (current) vs TaskForge plan        |       |             |
| Time to prepare a weekly client or management report |       |             |

---

## Live demo script (8 minutes, after slide 10)

**Preparation:**

- A demo workspace with three projects:
  - "Website relaunch" (Kanban);
  - "Mobile app" (Scrum, with an active sprint);
  - "Support" (bug tracking).
- About 40 realistic tasks with assignees and due dates.
- One task with a Word or PDF requirements document attached.
- The AI provider key configured, and "Read attachments" switched on.
- Use realistic but fictional names. Never use real client data.

| Time | Show                                                                                               | Say                                                                       |
| ---- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 0:00 | Home page, then Projects                                                                           | "Three teams, three ways of working, one workspace."                      |
| 0:45 | Website relaunch board: drag a card, show the WIP limit, switch swimlanes to assignee              | "Each board is set up for its team."                                      |
| 1:45 | Mobile app, Backlog: drag a task into the sprint                                                   | "Sprint planning lives right here."                                       |
| 2:30 | Open the task with the attachment: description, checklist, files, activity                         | "Everything about this task is in one place."                             |
| 3:15 | AI panel, "Analyze attachments", then ask: "Set priority to high, due next Friday, assign to Sara" | "It reads the document and proposes changes."                             |
| 4:30 | The before/after preview, then Apply. Show the "AI" label in the activity                          | "Nothing changed until I approved it, and history shows it came from AI." |
| 5:15 | Resolve the task with notes, then switch user and review                                           | "Done means done: resolved, reviewed, then complete."                     |
| 6:30 | Dashboard, then Export → PowerPoint, and open the file                                             | "Status without chasing, in the format your stakeholders use."            |
| 7:30 | Back to slides                                                                                     |                                                                           |

**Fallback:** if the network or AI fails, play the product video, or use the screenshots of
the AI preview.

---

## NotebookLM prompt (copy and paste)

Use it in **NotebookLM → Studio → Slide deck → Customize**. If the box limits the length,
use the short version that follows.

```
Create a professional, client-facing presentation for TaskForge by Tekworksoft, a project and task management platform for teams with an AI assistant on every task. The audience is a prospective customer team: a decision maker (head of delivery, CTO or operations lead), a team lead or project manager, and an IT or security reviewer. The goal of the presentation is for the client to agree to a 30-day pilot workspace.

Follow exactly this narrative and slide order (16 slides):
1 Title: "TaskForge — Plan, track and finish work together."
2 The problem: work gets lost between tools, "done" means different things, context is scattered, managers chase status.
3 Why the usual fixes fall short (one rigid tool, a tool per team, process documents, generic AI chat).
4 Introducing TaskForge: three ideas — Every team, its own way; Done means done; AI that helps and asks first.
5 How it works: create workspace, invite team, plan/track/finish; task path To Do → In Progress → Resolved → Reviewed → Completed.
6 Boards your way (Kanban, Scrum, Bug tracking, Simple; per-project columns, WIP limits, swimlanes, card fields).
7 Sprints and backlog.
8 One task, the whole story (description with version history, checklist, comments, private files, activity timeline).
9 Done means done (resolve with notes, review by someone else (can be required), complete with permission, reopen with a reason).
10 AI that helps, and asks first (sees the whole task and attached documents, 13 quick actions, proposes field changes with a before/after preview, nothing changes until the user clicks Apply, AI changes labelled in history).
11 See progress, share it anywhere (dashboard; import Excel/CSV; export Excel, CSV, PDF, Word, PowerPoint).
12 Roles that match your organisation (Owner, Admin, Project manager, Member, Guest).
13 Built to keep your work safe (isolated workspaces enforced in the database, tamper-evident audit log, AI keys stay on the server, private files via short-lived links, safe AI).
14 Plans and pricing per workspace per month in USD: Free $0, Starter $5, Professional $12, Enterprise on request, with the limits table from the source "Slide deck material".
15 Roadmap — clearly labelled "Planned, not yet available": online payments, notifications, live updates, calendar and timeline views, burndown, time tracking, automations, custom reports, custom roles editor, single sign-on, public API.
16 Next steps: a 30-day pilot in four steps, with placeholders for contact details.

Content rules:
- Use only facts stated in the uploaded sources. Do not invent features, integrations, customers, testimonials, statistics, percentages, performance figures, uptime, certifications or hosting regions.
- Features listed on the Roadmap slide must not appear anywhere else as available.
- Use the exact product terms from the "Consistency guidelines" source (workspace, project, task, board, sprint, backlog, resolve, review, complete, AI assistant, quick actions, suggestion, Apply).
- Every feature slide must say what it means for the client's team (benefit first, feature second).
- Keep each slide to a headline plus at most 5 short bullets; no paragraphs. Put detail in speaker notes.
- Keep technical language simple; the security slide should be understandable to a non-engineer.
- Add concise speaker notes to every slide based on the "Slide deck material" source.

Visual style:
- Clean, modern enterprise SaaS style with generous white space.
- Primary colour indigo #4A4EDB, dark navy #202463 for title slides, light indigo tint #F1F4FF for backgrounds, accent violet #AE42C5 used sparingly, success green #20A04E, text near-black #12161F and grey #515561.
- Sans-serif typography (Inter or similar), bold headlines, sentence case.
- Simple line icons; no stock photos of people, no clip art, no 3D illustrations.
- Prioritise the product screenshots provided in the sources on slides 6–12; where a screenshot is not available, use a simple labelled diagram instead of inventing a user interface.
- Consistent layout: headline top-left, visual on the right or full-width, small "TaskForge by Tekworksoft" footer.
```

**Short version, if the box limits the length:**

```
Client-facing deck for TaskForge by Tekworksoft, aimed at a prospective customer team; goal: agree to a 30-day pilot. Follow the 16-slide order in the source "Slide deck material" exactly. Use only facts in the sources — no invented features, customers, statistics, certifications or uptime claims. Roadmap items appear only on the Roadmap slide, labelled "Planned, not yet available". Benefit first, then feature; headline plus at most 5 short bullets; speaker notes on every slide. Style: clean enterprise SaaS, indigo #4A4EDB, navy #202463, light tint #F1F4FF, violet accent #AE42C5 sparingly, Inter-like sans-serif, line icons, no stock people. Use the provided product screenshots; never draw invented app screens.
```

## Sources to upload to NotebookLM

Upload them in this order. Fewer, cleaner sources give better results.

| #   | Source                                                                         | Why                                                                  |
| --- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| 1   | `06-notebooklm-fact-sheet.md`                                                  | The client-safe facts. This is the main source.                      |
| 2   | `02-slide-deck.md` (this file)                                                 | The slide order, slide text and speaker notes.                       |
| 3   | `05-consistency-guidelines.md`                                                 | Terms, colours and tone.                                             |
| 4   | A PDF of the fresh screenshots, one per page, with a caption under each        | So it can refer to real screens. Use the shot list in Deliverable 4. |
| 5   | Optional, technical audiences only: `docs/SECURITY.md`, `docs/ARCHITECTURE.md` | For the security slide and appendix A.                               |

**Don't upload:**

- `docs/STATUS.md`, because it mixes in internal "pending" items;
- the source code;
- `01-product-analysis.md`, because its internal gap list could leak into the deck.

Before presenting, review the generated deck against the "Do not claim" list in Deliverable 1.
If NotebookLM can't place your screenshots on specific slides, add them in your slide editor
afterwards.
