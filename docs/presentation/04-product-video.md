# Deliverable 4: Product introduction video

## Concept

| Item                  | Decision                                                                                                                                                                                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Title**             | _TaskForge: Plan, track and finish work together_                                                                                                                                                                                                                                                                                    |
| **Duration**          | **2 minutes 20 seconds.** Long enough to show the three ideas with real screens; short enough to send ahead of a meeting or play on the landing page. A 30-second cut is listed at the end.                                                                                                                                          |
| **Objective**         | A prospective team understands what TaskForge does, sees the AI review flow working, and asks for a pilot.                                                                                                                                                                                                                           |
| **Audience**          | Team leads, project managers and delivery or operations heads at software, IT, support and agency teams.                                                                                                                                                                                                                             |
| **Core storyline**    | Scattered work → one workspace, three ideas → see it working (boards, AI, done means done, visibility) → it's safe → start a pilot.                                                                                                                                                                                                  |
| **Production method** | **Hybrid. Recommended.** About 70% authentic screen recordings, plus animated infographics, short AI-generated abstract scenes (only scenes 1, 2 and 8), a professional voice-over, and final editing. AI video tools can't reliably render the TaskForge interface or exact text, so they must **not** be used for product screens. |

## Narration (about 330 words, calm and confident, about 145 words per minute)

> **[Scene 1]** Every team has its own way of working. Engineering runs sprints. Support
> triages bugs. Marketing moves cards on a board. And somewhere between the tools, the
> chats and the attachments… work gets lost.
>
> **[Scene 2]** "Done" means something different to everyone. Managers chase updates. And
> the context lives in people's heads.
>
> **[Scene 3]** Meet TaskForge, by Tekworksoft. One workspace, built on three ideas: every
> team works its own way, done means done, and AI that helps, but always asks first.
>
> **[Scene 4]** Each project gets the board that fits it: Kanban, Scrum, bug tracking or a
> simple list. Set the columns, work-in-progress limits and swimlanes. Plan sprints from
> the backlog, and carry unfinished work over when a sprint ends.
>
> **[Scene 5]** Every task holds the whole story: the description, checklist, comments,
> files and a complete history. And on every task there's an AI assistant. It reads the
> task, and even the documents attached to it. Ask it to explain, plan the steps, write test
> cases, or update the task. It proposes the changes, shows you exactly what will change,
> and waits. Nothing happens until you click Apply, and the history shows it came from AI.
>
> **[Scene 6]** When the work is finished, it's resolved with notes: what changed, the root
> cause, how it was tested. Someone else can review it before it's completed. And if it ever
> comes back, the reason is recorded.
>
> **[Scene 7]** Managers see open, overdue and completed work, and who has too much on their
> plate, without chasing anyone. Bring tasks in from Excel, and export to Excel, PDF, Word
> or PowerPoint.
>
> **[Scene 8]** Underneath, every workspace is isolated in the database, files are private,
> AI keys never leave our servers, and important actions go to a tamper-evident audit log.
>
> **[Scene 9]** TaskForge. Plan, track and finish work together. Start a pilot with your team
> today.

## Scene-by-scene storyboard

| #   | Time      | Visual                                                                                                                                                                                                                                                | On-screen text                                                                                                 | Source                                                        | Motion and transition                                                   |
| --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1   | 0:00–0:14 | Abstract: floating cards, chat bubbles and file icons drifting apart on a light grey field; a few cards fade out.                                                                                                                                     | _Work gets lost between the cracks_                                                                            | AI-generated or motion graphics                               | Slow drift; ends with a soft blur                                       |
| 2   | 0:14–0:24 | The left half of infographic 2 (Today) animates in, item by item.                                                                                                                                                                                     | _"Done" means different things_ · _Managers chase status_                                                      | Infographic 2                                                 | Items pop in on the narration; wipe right                               |
| 3   | 0:24–0:38 | The TaskForge logo resolves on an indigo-to-navy gradient; three pillar cards slide up.                                                                                                                                                               | **TaskForge** · Every team, its own way · Done means done · AI that asks first                                 | Motion graphics (infographic 1 style)                         | Logo scale-in 0.6 s; cards stagger 0.2 s                                |
| 4   | 0:38–0:58 | **Screen recording:** project list, then the board; drag a card; WIP limit badge; switch swimlanes; open the backlog and drag a task into the sprint.                                                                                                 | _Boards that fit each team_ · _Sprints & backlog_                                                              | Screen recording (shots S1–S4)                                | Gentle 110% zoom on the cursor area; cross-fade between clips           |
| 5   | 0:58–1:30 | **Screen recording:** task detail (pan over description, checklist, files, activity), then the AI panel: "Analyze attachments", then a request to update the task, the before/after table, a click on **Apply**, and the activity line labelled "AI". | _Reads the task and its documents_ · _Shows exactly what will change_ · **Nothing changes until you Apply**    | Screen recording (S5–S8); infographic 4 as a 2-second overlay | Highlight ring on the Apply button; pause 1 s on the before/after table |
| 6   | 1:30–1:48 | **Screen recording:** the resolution form being filled, then "Approve" by a second user, then the status becomes Completed. Infographic 3 animates as a lower-third strip.                                                                            | _Resolve → Review → Complete_                                                                                  | Screen recording (S9–S10) and infographic 3                   | Strip draws left to right in sync                                       |
| 7   | 1:48–2:00 | **Screen recording:** dashboard (light mode), then the Export menu, then the PowerPoint file opening.                                                                                                                                                 | _Status without chasing_ · _Excel · CSV · PDF · Word · PowerPoint_                                             | Screen recording (S11–S12)                                    | Quick cuts on the beat                                                  |
| 8   | 2:00–2:10 | Infographic 6 rings animate inward to the lock at the centre.                                                                                                                                                                                         | _Isolated workspaces · Private files · Keys stay on our servers · Audit log_                                   | Infographic 6 (motion)                                        | Rings draw inward                                                       |
| 9   | 2:10–2:20 | Navy end card: logo, tagline, call to action, contact details.                                                                                                                                                                                        | **TaskForge.** Plan, track and finish work together. · _Start a pilot:_ `[contact / website]` · by Tekworksoft | Motion graphics                                               | Fade to the end card; hold 4 s                                          |

## Screen-recording requirements (shot list, also used for slide screenshots)

**Set-up:**

- A demo workspace on the deployed environment, with fictional but realistic data (see the
  demo preparation in Deliverable 2).
- Chrome at 1920×1080, browser zoom 110%, light theme (one dark-mode clip is optional).
- Hide bookmarks and extensions. Use a clean user name such as "Alex Morgan".
- Record at 60 fps. Move the mouse slowly; no typing mistakes.
- Keep raw clips 2–3 s longer than needed.

| ID  | Screen                                                                    | Used in           |
| --- | ------------------------------------------------------------------------- | ----------------- |
| S1  | Projects page with three projects and progress                            | Slide 6, scene 4  |
| S2  | Kanban board with swimlanes by assignee and a WIP limit visible           | Slide 6, scene 4  |
| S3  | Board settings dialog                                                     | Slide 6           |
| S4  | Backlog & sprints view, dragging a task into the sprint                   | Slide 7, scene 4  |
| S5  | Task detail page (description, checklist, files tab, activity)            | Slide 8, scene 5  |
| S6  | AI panel with the quick actions and "Read attachments" switched on        | Slide 10, scene 5 |
| S7  | AI reply with the before/after **update preview** ("Field / Now / After") | Slide 10, scene 5 |
| S8  | Activity timeline showing the AI-labelled change                          | Slide 10, scene 5 |
| S9  | Resolution form filled in                                                 | Slide 9, scene 6  |
| S10 | Review (approve) by the second user, then status Completed                | Slide 9, scene 6  |
| S11 | Dashboard                                                                 | Slide 11, scene 7 |
| S12 | Export menu with the five formats, and the exported PowerPoint opened     | Slide 11, scene 7 |
| S13 | Members page with roles; the sidebar as admin and as member               | Slide 12          |
| S14 | Create-workspace wizard and the invite dialog                             | Slide 5           |
| S15 | Excel import mapping and check screen                                     | Slide 11          |

## Audio direction

- **Voice-over:**
  - Warm, confident and unhurried; mid-range voice; neutral international English.
  - Pauses of about 0.5 s between scenes.
  - Emphasise "asks first", "nothing happens until you click Apply" and "done means done".
  - Either a professional voice artist or a high-quality text-to-speech voice. Keep the same
    voice for every TaskForge video.
- **Music:**
  - Licensed, modern corporate or ambient electronic music at 95–110 BPM.
  - Light piano or pluck motif, no vocals.
  - Duck to −18 dB under the voice.
  - Lift slightly at scene 3 (the reveal) and at scene 9 (the end card).
- **Sound design:** soft UI clicks on Apply and card drops only. No whooshes on every
  transition.
- **Captions:** burn in English subtitles. Many viewers watch with the sound off.

## AI video-generation prompts

Use these **only for the abstract scenes 1, 2, 3 and 8**, in tools such as Runway, Google
Veo, Sora, Kling or Pika. Product screens come from the screen recordings. Add the logo and
all on-screen text in the editor, not in the generator.

**Master style prompt** (prefix it to every scene prompt):

```
Professional enterprise software brand film style. Clean flat 2D motion graphics, minimal, calm and premium. Colour palette: indigo #4A4EDB, navy #202463, light indigo #F1F4FF and #A1B1FF, sparing violet #AE42C5 accents, white backgrounds. Soft shadows, rounded rectangles, thin line icons. Smooth eased camera moves, no shaky cam. No people, no faces, no hands, no robots, no readable text, no letters, no logos, no user interfaces or app screenshots. 16:9, 1920x1080, 24 fps.
```

**Scene 1, "scattered work"** (14 s):

```
[Master style] On a very light grey background, dozens of small rounded white cards, chat-bubble shapes and document icons float slowly in different directions, drifting apart; thin connecting lines between them stretch and snap. A few cards gently fade out of existence. Slow push-in camera. Mood: mild disorder, not chaos. Ends with a soft defocus.
```

**Scene 2, "nobody agrees on done"** (10 s):

```
[Master style] Three identical rounded cards each show a different-coloured check mark (green, amber, grey) that flickers between states; a small circular arrow repeatedly sends one card back to the start of a line. Light grey background, indigo outlines. Static camera, subtle parallax.
```

**Scene 3, "the reveal"** (14 s):

```
[Master style] The scattered cards from before fly inward and snap into a neat grid of columns on a white surface, forming an orderly board-like pattern of blank rounded cards (no text). Background transitions to a smooth indigo-to-navy gradient. Leave the centre third empty for a logo to be added in editing. Then three blank rounded panels rise from the bottom in a row, evenly spaced.
```

**Scene 8, "layers of protection"** (10 s):

```
[Master style] Five concentric rounded rings draw themselves inward one by one, from light indigo on the outside to navy at the centre, where a simple flat lock shape appears and glows softly. Calm, trustworthy. Leave space on the right third for labels added in editing.
```

**One-tool alternative:**

```
Create a 2 minute 20 second professional product introduction video for "TaskForge by Tekworksoft", a project and task management web application with an AI assistant on every task. Follow the attached script and storyboard scene by scene and the timings exactly. Use ONLY the uploaded screen recordings and screenshots for any software interface; never generate or imitate an app screen. Use the uploaded infographics for diagrams. Generate only abstract flat motion-graphic backgrounds for scenes 1, 2, 3 and 8 in indigo #4A4EDB, navy #202463 and light indigo #F1F4FF. Voice-over: warm, confident, neutral English, about 145 words per minute, using the narration text verbatim. On-screen text in Inter, sentence case, white on navy or navy on white, maximum 8 words per caption, each held at least 2 seconds. Smooth cross-fades and gentle zooms; no flashy transitions. Licensed calm corporate background music ducked under the voice. Burned-in English captions. End card: TaskForge logo, "Plan, track and finish work together", "Start a pilot", contact placeholder, "by Tekworksoft". Do not add any features, statistics, customer logos or claims not in the script.
```

This suits tools such as Synthesia, HeyGen, Pictory, Descript or Canva video, which build a
video from uploaded media and a script.

## Edit and finishing checklist

- [ ] Assemble in an editor such as Premiere, DaVinci Resolve, Final Cut, CapCut or Descript.
- [ ] Every product screen is a real recording from the deployed app.
- [ ] Captions are spelled correctly and match the narration.
- [ ] No roadmap feature appears.
- [ ] Export at 1080p H.264, about 12 Mbps, plus a square 1080×1080 cut for social media.

## 30-second cut

Use scenes 3, 5 (AI preview and Apply only) and 9:

> "Meet TaskForge: one workspace where every team works its own way, done means done, and
> AI helps on every task. It reads the task and its documents, proposes changes, and waits.
> Nothing happens until you click Apply. TaskForge by Tekworksoft. Start a pilot today."
