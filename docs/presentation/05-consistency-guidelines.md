# Deliverable 5: Consistency guidelines

Use these for the slide deck, the infographics, the video and any follow-up material.

## 1. Messaging

**Tagline:** Plan, track and finish work together.

**Value proposition** (one sentence, used word for word):

> TaskForge helps teams plan, track and finish work together: a board that fits each team, a
> clear path from resolved to done, and an AI assistant on every task that never acts on its
> own.

**The three pillars.** Always in this order, always with these names:

| Pillar                            | One-line proof                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------- |
| **Every team, its own way**       | Kanban, Scrum, bug tracking or simple, with per-project board settings.         |
| **Done means done**               | Resolve with notes, review by someone else, complete, and reopen with a reason. |
| **AI that helps, and asks first** | Reads the task and its documents, proposes changes, waits for you to Apply.     |

**Supporting messages:**

- One task, the whole story.
- Status without chasing.
- Built to keep your work safe.
- Flat price per workspace.

**Tone:** clear, calm and concrete. Benefit first, then the feature. Short sentences.
"You" and "your team". No hype words ("revolutionary", "magic", "10×"). No fear-based
selling.

**Call to action:** "Start a pilot with your team." Use "Start free" only once there's a live
environment.

**Claims rules:**

- Only features in Deliverable 1, section 2.1. Roadmap items appear only under the heading
  "Planned, not yet available".
- No statistics, customer names, testimonials, uptime, certifications or hosting regions.
- Prices are always "per workspace per month, USD", and checked against the live plan table
  before use.

## 2. Product terminology

| Use                                                              | Don't use                                        | Note                                                            |
| ---------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------- |
| Workspace                                                        | Account, organisation, tenant                    | One team or company; plans apply per workspace                  |
| Project                                                          | Board (as the container), space                  | A project _has_ a board                                         |
| Task                                                             | Ticket, issue, card (except "card" on the board) |                                                                 |
| Board · List view · Backlog · Sprint                             | Kanban view, iteration                           | Templates: Kanban, Scrum, Bug tracking, Simple                  |
| Resolve → Review → Complete · Reopen                             | Close, finish, mark done                         | Status names: To Do, In Progress, Resolved, Completed, Reopened |
| Done means done                                                  | —                                                | The slogan. Never a status name.                                |
| AI assistant                                                     | AI agent, copilot, autopilot, bot                | It suggests; it does not act                                    |
| Quick actions                                                    | Prompts, commands                                | There are 13                                                    |
| Suggestion · before/after preview · **Apply**                    | Auto-update, AI edits                            | Apply is the user's action                                      |
| Read attachments · document analyses                             | File upload to AI                                | Metered per plan                                                |
| Activity history · version history                               | Logs (for users)                                 | "Audit log" is the security log only                            |
| Roles: Owner, Admin, Project manager, Member, Guest              | Super user, viewer                               |                                                                 |
| Plan & usage · plan limits                                       | Paywall, quota (to clients)                      | Plans: Free, Starter, Professional, Enterprise                  |
| Import (Excel, CSV) · Export (Excel, CSV, PDF, Word, PowerPoint) | Sync, integration                                | There are no live integrations with other tools                 |
| TaskForge by Tekworksoft                                         | Taskforge, Task Forge, TASKFORGE                 | One word, capital T and F                                       |

Never say: realtime, automations, SSO, API access, integrations, mobile app, notifications.
None of these is built.

## 3. Visual identity

These colours are taken from the product's own design tokens, so the assets match the app.

| Role                     | Name       | Hex       |
| ------------------------ | ---------- | --------- |
| Primary                  | Indigo 600 | `#4A4EDB` |
| Primary (lighter, hover) | Indigo 500 | `#5D67EE` |
| Headlines, dark slides   | Navy 900   | `#202463` |
| Deep accent              | Indigo 700 | `#3D3FBB` |
| Connectors, borders      | Indigo 300 | `#A1B1FF` |
| Tinted backgrounds       | Indigo 100 | `#E0E6FF` |
| Page background tint     | Indigo 50  | `#F1F4FF` |
| AI elements only         | Violet 600 | `#AE42C5` |
| AI highlight             | Violet 500 | `#C35DD9` |
| Success, Completed       | Green      | `#20A04E` |
| Review, warnings         | Amber      | `#E89D00` |
| Problems, errors only    | Red        | `#DB2B33` |
| Body text                | Ink        | `#12161F` |
| Secondary text           | Slate      | `#515561` |
| Background               | White      | `#FFFFFF` |

**Usage:**

- Use about 60% white or light tint, 30% navy and ink text, and 10% indigo.
- Violet is reserved for the AI assistant, so viewers learn "violet = AI".
- Use the signature gradient (indigo `#4A4EDB` to navy `#202463`, top-left to bottom-right)
  only on title slides, the video's reveal and the end card.

**Imagery:**

- Real product screenshots in light mode, with 12 px rounded corners and a soft shadow,
  optionally in a minimal browser frame.
- Line icons in the Lucide style, 2 px stroke (the icon set the app uses).
- No stock photos of people, no 3D, no clip art.

**Logo:** `[Tekworksoft logo]` placeholder. Until a TaskForge logo is supplied, use the
wordmark "TaskForge" in Inter Semibold with the indigo gradient on "Forge". Put "by
Tekworksoft" in Slate, at 40% of the size.

## 4. Typography

| Use                     | Font           | Weight       | Size (slides) |
| ----------------------- | -------------- | ------------ | ------------- |
| Headlines               | Inter          | Semibold 600 | 36–44 pt      |
| Subheads                | Inter          | Medium 500   | 22–26 pt      |
| Body and bullets        | Inter          | Regular 400  | 18–22 pt      |
| Captions, footers       | Inter          | Regular 400  | 11–12 pt      |
| Code or technical names | JetBrains Mono | Regular      | 14–16 pt      |

- Sentence case for every headline.
- At most 5 bullets per slide and 8 words per video caption.
- Left-aligned text; numbers in tables right-aligned.
- If Inter isn't available, use Arial or Helvetica. The app itself uses Inter.

## 5. Layout

- 16:9 slides with a 64 px margin.
- Headline at the top left. The visual takes the right 55% or the full width.
- Footer: "TaskForge by Tekworksoft" and the slide number, in Slate at 11 pt.
- One idea per slide.
- Infographics follow the same grid. The same icon always means the same feature in every
  asset:
  - `columns-3`: boards;
  - `calendar-range`: sprints;
  - `check-circle-2`: done means done;
  - `bot`: AI;
  - `bar-chart-3`: dashboards;
  - `shield`: security.
