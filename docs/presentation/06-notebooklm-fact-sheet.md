# TaskForge by Tekworksoft: product fact sheet

_This is the source of truth for presentation content. Everything below is available in the
product today, unless it is listed under "Planned, not yet available"._

## What TaskForge is

TaskForge is a web application where teams plan, track and finish work together. A team
creates a **workspace**, invites people with a **role**, and runs **projects** on boards that
fit how each team works. Every **task** keeps its full story. An **AI assistant** on every task
helps with the details, but never changes anything until a person reviews and applies its
suggestion.

**Tagline:** Plan, track and finish work together.

**Three ideas:**

1. **Every team, its own way.** Each project chooses Kanban, Scrum, bug tracking or a simple
   list, with its own board settings.
2. **Done means done.** Tasks are resolved with notes, can be reviewed by someone else, and
   are then completed. Reopening always records a reason.
3. **AI that helps, and asks first.** The assistant reads the task and its attached documents,
   proposes changes, and waits for the user to click Apply.

## Who it is for

Teams that deliver work in projects:

- software and product teams;
- IT, support and service teams;
- agencies and consultancies;
- operations, marketing and project management offices.

The plans cover teams from 5 people (Free) to 50 (Professional), with no seat limit on
Enterprise.

## Problems it solves

- Teams use different tools, so nobody sees the whole picture.
- "Done" means different things, so work comes back.
- Task context is scattered across chats, files and people's memory.
- Managers spend time chasing status.
- Teams want help from AI but need control over what it changes and sees.

## Features available today

**Getting started**

- Sign up and sign in, with password reset and the sign-in providers the workspace operator
  enables.
- A two-step workspace set-up: name, way of working, time zone, then invite the team.
- Invitations by email, or by a link that only works for the invited email address.

**Roles**

- Owner, Admin, Project manager, Member and Guest.
- Guests see only the projects they are added to.
- Menus adapt to each role, and every action is checked on the server.

**Projects and boards**

- Project templates: Kanban, Scrum, Bug tracking, Simple. Each project has an icon, a colour
  and a progress indicator.
- Per-project board settings: Kanban or Scrum, visible columns, work-in-progress limits,
  swimlanes by assignee, priority or type, the fields shown on cards, compact cards.
- Drag and drop by mouse, touch or keyboard.
- A list view with sorting, filters and column choice; quick add, search, and filters by
  assignee and sprint.
- Archive, restore, and delete permanently, which needs archiving first and typing the
  project key.

**Sprints**

- A backlog with drag-and-drop planning.
- Sprints with goals and dates, one active sprint per project.
- Completing a sprint carries unfinished work over.

**Tasks**

- Title, status, priority, type, assignees, start and due dates, estimate, story points and
  labels.
- A rich-text description (headings, lists, task lists, tables, code blocks, links) with
  autosave and a version history you can restore from.
- Protection against two people silently overwriting each other's edits.
- A checklist, threaded comments and private file attachments.
- An activity history of every change: who, when, and whether it came from a person, the AI or
  an import.

**Done means done**

- A resolution form: summary, root cause, changes, testing, concerns, links.
- Review: someone other than the resolver approves or requests changes. A workspace can
  require review before completion.
- Only people with permission can complete a task. Reopening requires a reason.

**AI assistant on every task**

- It sees what the user can see on that task:
  - its fields, checklist, subtasks, comments and recent activity;
  - the workspace's statuses and members;
  - the list of attachments.
- With **Read attachments** switched on, it reads the text inside attached Word, PDF, Excel,
  PowerPoint, CSV, text, Markdown and JSON files.
- 13 quick actions:
  - Explain this task
  - How should I complete it?
  - Create implementation steps
  - Analyze attachments
  - Generate subtasks
  - Generate a checklist
  - Find possible issues
  - Suggest a solution
  - Generate test cases
  - Review my work
  - Write resolution notes
  - Summarize progress
  - What should I do next?
- Free chat with streamed answers and a stop button. Conversations can be private or shared.
- It can propose:
  - changes to the title, status, priority, type, dates, story points, estimate, labels and
    assignees;
  - a new description;
  - subtasks and checklist items;
  - ticking checklist items;
  - a comment;
  - resolution notes.
- Every proposal shows a before/after preview. **Nothing changes until the user clicks
  Apply.** Applied changes are labelled "AI" in the history.
- The AI never deletes anything and never runs code. Task content is treated as untrusted
  input.
- It works with Claude (Anthropic), OpenAI and OpenAI-compatible services, or Google Gemini,
  with automatic fallback. AI keys stay on the server.

**Visibility**

- The dashboard shows:
  - open, overdue and completed work;
  - workload by person;
  - progress per project;
  - tasks created versus completed each week.
- Import tasks from Excel (.xlsx) or CSV. Columns are matched automatically, every row is
  checked first, and nothing is created unless the whole file is valid.
- Export to Excel, CSV, PDF, Word and PowerPoint. Spreadsheet exports are protected against
  formula injection.

**Everyday use**

- A Ctrl/Cmd+K command palette.
- Light, dark and system themes.
- Works on phone-sized screens.
- Keyboard navigation.

## Security and reliability (verified in the product's design and tests)

- Every workspace is isolated in the database itself. Every query is checked against the
  user's workspace and role.
- Permissions are denied by default and checked on the server for every action.
- Important security events go to a tamper-evident audit log: entries are chained, so edits
  can be detected.
- Files are private. Only people who can see the task can open them, through links that expire
  after 60 seconds. File types that can run code are refused.
- AI provider keys are never sent to browsers or stored with customer data.
- Plan limits hold even under many simultaneous requests.
- Changing to a smaller plan never deletes data.
- Emails are queued and retried, so invitations are not lost if the email service is briefly
  unavailable.
- Rate limits and standard web security headers are in place.

## Plans (per workspace per month, USD)

| Plan         | Price      | Seats  | Projects | Active tasks | Storage | AI requests/mo | AI document analyses/mo | Exports/mo | History   |
| ------------ | ---------- | ------ | -------- | ------------ | ------- | -------------- | ----------------------- | ---------- | --------- |
| Free         | $0         | 5      | 3        | 500          | 250 MB  | 25             | 5                       | 5          | 30 days   |
| Starter      | $5         | 15     | 20       | 10,000       | 5 GB    | 250            | 30                      | 50         | 90 days   |
| Professional | $12        | 50     | 100      | 100,000      | 25 GB   | 1,000          | 150                     | 500        | 1 year    |
| Enterprise   | On request | Custom | Custom   | Custom       | Custom  | Custom         | Custom                  | Custom     | Unlimited |

- Imports per month: 3 on Free, 30 on Starter, 200 on Professional, custom on Enterprise.
- Every plan includes boards, sprints, the AI assistant, files, dashboards, import and export.
- Plans are currently activated by the Tekworksoft team. Online checkout is planned.

## Planned, not yet available

- Online payments.
- In-app and email notifications, and live updates.
- Calendar, timeline and workload views, a burndown chart and time tracking.
- Automations and saved custom reports.
- A custom roles editor, project-level membership, workspace and workflow settings screens.
- @mentions.
- Single sign-on and a public API.

## Do not claim

- Customer names, testimonials or statistics.
- Uptime or performance figures.
- Certifications or compliance standards.
- A hosting region.
- Native mobile apps.
- Integrations with other tools.
