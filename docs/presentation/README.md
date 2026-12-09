# TaskForge client presentation package

Prepared 2026-12-09 from the TaskForge source code, documentation and browser test runs
of the `claude/dreamy-keller-ule65a` branch.

| File                                                         | Deliverable                                                            |
| ------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [01-product-analysis.md](01-product-analysis.md)             | 1. Product analysis: what is built, for whom, what is missing          |
| [02-slide-deck.md](02-slide-deck.md)                         | 2. Slide-by-slide content, presenter notes, NotebookLM prompt, sources |
| [03-infographics.md](03-infographics.md)                     | 3. Six infographics: content, layout, image prompts, diagram specs     |
| [04-product-video.md](04-product-video.md)                   | 4. Product video: storyline, narration, storyboard, video prompts      |
| [05-consistency-guidelines.md](05-consistency-guidelines.md) | 5. Shared messaging, terminology, colours, typography                  |
| [06-notebooklm-fact-sheet.md](06-notebooklm-fact-sheet.md)   | Client-safe fact sheet to upload to NotebookLM as the main source      |

## Decisions this package is built on

These came from the product owner on 2026-12-09:

- **Audience:** teams buying TaskForge as a subscription (software, IT, support, agency and
  operations teams).
- **Status:** not live yet. Present it as a working, demo-ready product and offer a pilot.
- **Prices:** shown, as the current list prices (Free $0, Starter $5, Professional $12 per
  workspace per month, Enterprise on request). They can be changed in the Super Admin area.
- **Features that aren't built yet:** shown only on one clearly labelled Roadmap slide. Plan
  slides list only limits the product enforces today.
- **Brand:** "TaskForge by Tekworksoft", in the app's own indigo colour and the Inter typeface.

## Product understanding in one paragraph

TaskForge is a multi-tenant web application where a team creates a **workspace**, invites
people with a **role**, and runs **projects** on boards that fit how each team works (Kanban,
Scrum with sprints, bug tracking, or a simple list). Every **task** holds its description,
checklist, comments, files and a complete history. A task is **resolved** with notes (what
changed, root cause, how it was tested), can be **reviewed** by someone else, and only then
**completed**. An **AI assistant** sits on every task. It sees everything the user can see on
that task, including the text inside attached documents. It explains, plans, drafts and
proposes changes, but never changes anything until the user reviews and applies the
suggestion. Behind the scenes, workspace isolation, permissions, plan limits and a
tamper-evident audit log are enforced in the database itself.

## The story in three sentences

1. Teams lose time chasing status across tools, and "done" rarely means the same thing twice.
2. TaskForge gives each team a board that fits its way of working, a clear path from
   _resolved_ to _done_, and a complete history of every task.
3. Its AI assistant on every task helps with the details, but never acts on its own.

## Before you show this to a client

Do these three things first. They are explained in Deliverable 1, section 7.

1. Deploy a demo environment with real email, AI and storage keys, and rehearse on it.
2. Fix three small inconsistencies on the public landing page:
   - export formats are listed as CSV only;
   - the Professional and Enterprise cards list "Custom roles", which has no screen yet;
   - check that "Priority support" is a service Tekworksoft can actually provide.
3. Capture fresh screenshots on clean demo data, using the shot list in Deliverable 4.
