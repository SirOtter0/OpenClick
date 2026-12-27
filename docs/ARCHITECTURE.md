# Architecture

This document is about the browser extension. The program for Windows has [a section of its own](#openclick-for-windows).

The action popup edits configuration. A separate local extension tab lets the user review a profile before importing. An event-driven background coordinates access, and an isolated script in the authorized top document owns the running program. There is no remote service. Only a user command starts playback, target picking or recording.

```mermaid
flowchart LR
  P[Action popup] -->|Typed requests| B[Background coordinator]
  P -->|Open on request| I[Import tab]
  I -->|Preferences and confirmed import| B
  K[Browser commands] --> B
  B <-->|Revisioned library| S[(storage.local)]
  B <-->|Temporary stop routing| T[(storage.session)]
  B -->|Top frame, document ID| D[Document session]
  D -->|Status, selection, recording, badge| B
  D --> E[Click engine]
  E --> C[Clock and program cursor]
  E --> R[Target resolver]
  R --> X[DOM event dispatcher]
  D --> H[Visible page controls]
  D --> M[Trusted mouse recorder]
```

## Component map

| Concern              | Source                                                                                                                                           | Responsibility                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Browser entry points | [background](../entrypoints/background.ts), [engine](../entrypoints/engine.ts), [popup](../entrypoints/popup/), [import](../entrypoints/import/) | Register handlers synchronously, install one isolated session, mount the popup and profile review UI   |
| Configuration        | [model](../src/core/model.ts), [validation](../src/core/validate.ts)                                                                             | Discriminated types, safe numbers, allowed keys, ID references and bounds                              |
| Profiles             | [library](../src/core/library.ts)                                                                                                                | Serialized storage, revision checks, migration, JSON transfer and explicit recovery                    |
| Browser adapter      | [browser](../src/platform/browser.ts), [coordinator](../src/platform/coordinator.ts), [protocol](../src/platform/protocol.ts)                    | Browser API calls, sender checks, tab authorization, on-demand injection, command and reply validation |
| Playback             | [engine](../src/core/engine.ts), [clock](../src/core/clock.ts), [program](../src/core/program.ts), [statistics](../src/core/statistics.ts)       | Cancellable deadlines, ordered instructions, counts, progress and delay                                |
| Document lifecycle   | [session](../src/page/session.ts), [overlay](../src/page/overlay.ts)                                                                             | Page controls, pointer, picking, recording, review, navigation, pause and cleanup                      |
| Page interactions    | [targets](../src/page/targets.ts), [dispatch](../src/page/dispatch.ts), [recorder](../src/page/recorder.ts)                                      | Identity checks, hit testing, synthetic event groups, trusted inputs and timing                        |
| UI and languages     | [UI modules](../src/ui/), [strings](../src/i18n/), [browser messages](../public/_locales/)                                                       | DOM construction, accessible controls, editors, theme, EN/ES/CA strings and command descriptions       |

## Activation and lifetime

Chromium uses an MV3 service worker. Firefox uses nonpersistent background scripts. Both call the same coordinator through the WXT browser adapter. The manifest contains no persistent content script or website match patterns. The action and commands activate access under the browser's own rules.

1. Opening the popup requests the active tab, profile library and actual shortcut assignments. The coordinator first checks for a confirmed run in another tab. If one exists, the popup displays its status and stop control without injection. Otherwise the coordinator asks frame 0 for status. If it has no receiver, the coordinator rechecks the active tab and injects the packaged engine. Concurrent installations for the same tab share a promise. A page has three seconds for every reply. The popup draws the saved settings after 200 ms without one, offers **Stop** and keeps asking.
2. The content entry restricts itself to the top frame of HTTP, HTTPS or browser-authorized file documents that can hold HTML elements. A document-local guard prevents a second listener. Each session has a random document ID. Commands also have distinct IDs. The last 128 IDs bound duplicate suppression memory.
3. A UI request carries tab ID, document ID and the last accepted library revision. Playback, picking and recording reject stale settings. The coordinator strips unrelated profiles and macro names before sending a run. It rechecks active tab and the command generation after asynchronous work. A late start cannot overtake a stop that invalidated its generation. Local stop does not wait for a profile read. A command that begins something expires after two seconds, so a page that was blocked cannot start it late. A stop never expires. Without a reply it takes the route of the browser command and stays queued in the page.
4. The document validates incoming commands, compiles a private copy and rejects incompatible tools. The page can continue running when the popup closes or the background sleeps. There is no worker keepalive. The next popup or command reads live document state again.
5. Long editing lists keep at most 50 rows in the DOM. An in-memory range selector follows the edited step without changing the saved program. The popup polls at 250 ms while busy and 1 s while idle. It only patches statistics when the state is stable. It stops polling on teardown. Page markers refresh at most once per 100 ms during dispatch. A one-second health interval exists while activity or an indicator needs supervision. Neither the popup nor the background owns a high-rate clock.

### Fixed point across tabs

The popup offers a second start action when Clicker contains exactly one point. Confirmation creates a separate intent. The coordinator and the document check the profile shape independently. The visible page resolves and weakly binds the exact element before starting, including before a delay. Each action requires the same hit at the original document coordinates. Visibility changes do not pause this run. Hidden documents skip decorative markers and retain the host connection and mutation guards. Returning renews the visible indicator. The scheduler, count, duration and cancellation logic are shared.

[BackgroundRun](../src/platform/background-run.ts) serializes ownership and cleanup for one such run. A session entry holds just a tab number and random document and run IDs. It lets a newly awakened coordinator find the original receiver and check live status. It cannot reconstruct or start a program. A start failure attempts a scoped stop and releases the entry. A generation counter cancels pending starts. Emergency stop can send immediately after the session lookup without waiting behind a pending status request. A late stop or completion for a previous run cannot clear its successor.

Other tabs can display the shared BG badge. A popup there reads the original document's statistics and can stop that exact run. Toggle and pick shortcuts in another tab cannot duplicate it. The original page remains responsible for pause, resume, limits, teardown and reporting completion. Tab loss and stale receivers also trigger cleanup. No host access is added.

### State transitions

| Source        | Trigger                                                | Destination and effects                                                                                 |
| ------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| IDLE or ERROR | Explicit start on a valid program                      | RUNNING, fresh statistics and cursor. Wait for a missing pointer to rest, then for the initial delay.   |
| RUNNING       | Pause or ordinary run hidden                           | PAUSED, remember active clock position and cancel the outstanding task.                                 |
| RUNNING       | Confirmed single point hidden                          | RUNNING, dispatch only to the same node when the browser schedules a wakeup.                            |
| PAUSED        | Explicit resume in a visible, valid context            | RUNNING, shift the clock origin to preserve the remaining wait. Wait again for a pointer that has left. |
| Active        | Stop, limit, completed track or invalidated navigation | STOPPING, cancel and invalidate scheduled work, then IDLE.                                              |
| Active        | Resolve, dispatch or guard failure                     | STOPPING, then ERROR with a bounded error code.                                                         |
| ERROR         | Dismiss or stop                                        | IDLE with no pending click task.                                                                        |

Picking, reviewing, recording and saving are mutually exclusive session tools. They can report their own issue while the engine is idle. Clearing or stopping is idempotent. A closed shadow root contains the visible controls. Removing or altering the host's protected placement stops playback. The controls are a manual popover in the top layer. The session raises them again when the page enters full screen or opens a modal dialog, and handles a press that the browser reports on such a dialog instead. If they cover a target, they move to the other edge. A browser-owned animation hides an abandoned layer if the extension context is abruptly destroyed. A page that has blocked its own thread delays the renewal, so the session renews an expired layer before it judges it. Visibility restoration alone never starts a run.

The session checks the current location before dispatch, on incoming commands and at the watchdog. Pagehide and any change of the address invalidate its ID and clear the pointer. An empty fragment is no change.

The old document stays until a destination answers. Clicks in that time would only send the request again, so the run ends when the navigation starts. Chromium announces it in the page through the Navigation API. The session ignores downloads, routes inside the document, cancelled navigations and those that the page handles itself. Firefox sends the background a loading event at that moment, and the coordinator clears the session. Chromium sends the same event for every history entry, including those of frames. There the coordinator asks the document, which knows its own address, and drops the session only if nobody answers. The coordinator discards tab bookkeeping on removal. An extension reload invalidates the old bridge. Its event listeners are aborted on disposal, including before consuming a trusted Escape.

## Timing and statistics

An instruction cursor represents the current index, repetition and completed loops. Memory grows with the edited list. Repetitions and infinite loops are never expanded. A click step resolves step overrides, target overrides and finally profile defaults. Wait steps specify the full gap. The engine schedules a single cancellable wakeup against a monotonic deadline. A generation token discards callbacks from stopped or superseded runs.

Ordinary timeouts handle delays of at least four milliseconds. For shorter delays the clock prefers delayed `scheduler.postTask` with an AbortController when available. It falls back to setTimeout if unsupported, rejected or unavailable. Positive remainders get at least a 1 ms wait. The scheduler checks the time again on every wakeup. A slightly late action can recover phase gradually, with at least half the requested interval from its firing time. If the planned next slot already passed, a full fresh interval follows the completed work. There is no busy wait or backlog replay.

Statistics track the number of logical actions and the number of events returned by each completed dispatch, independently of page acceptance. A separate count and active-time clock enforce limits across a statistics reset. A synchronous page reaction may interrupt an event group. Exact browser observations and measurement definitions are in [PERFORMANCE.md](PERFORMANCE.md).

## Identity and recorder boundaries

Document points and cursor targets resolve from coordinates using hit testing. An element target stores a tag, a bounded vector of child indexes, relative offsets and a random local reference. Up to 1,024 weak bindings are retained. The live node must still be attached, visible, enabled and exactly under its computed location. A point or the pointer means whatever a real click would reach there, which can be a transparent control. A disabled, inert or sensitive node is refused in both cases. A replacement with the same tag and structural address cannot inherit a live binding. A stored path in a new document only proposes a candidate for explicit review. Confirmation rechecks identity and requires a separate start.

A hit inside an open shadow tree goes to the topmost node that the tree shows at that point, through nested trees and below the text of a slot. Every host around that node must pass the same checks. Only the outermost host has an address in the page. A selected or recorded node inside a tree is therefore stored as that host and a relative place in it. The host is the bound identity. Its content may be drawn again.

Recording runs in the document only on explicit request. Trusted mouse events pass a form and editable-region exclusion filter and a hit check before entering the timeline. Gaps are measured with the same monotonic clock. Target positions are relative to the selected node. The timeline groups nearby double clicks, caps target and step counts and discards temporary references on cancellation. A click that has no replayable target is left out with a notice, because the page has received it anyway. Saving commits one independent macro to the selected profile.

## Persistence and validation

The sole writer uses `storage.local.library`. Schema 1 contains a revision, active ID, profiles, theme and language. The schema-0 migration validates and upgrades an older development shape. Unknown versions fail closed. Only data that was read and rejected can be replaced, and the popup offers a raw copy first. A storage failure says nothing about the data. Writes serialize through a promise chain that remains usable after rejection. A captured selection or macro also carries the original profile ID, optional macro ID and revision. A stale write fails instead of overwriting newer edits.

Each valid popup edit sends its snapshot immediately. A random edit ID and the ID of an outstanding predecessor link consecutive requests from one popup. The background keeps at most one replaceable waiting snapshot. It merges direct successors at the same base revision until the write starts or another operation intervenes. A continuation after a committed edit must match its ID, original base and current stored revision. A different writer, a capture, an import or a restart breaks that chain. The IDs are transient. Only the resulting revision is acknowledged. Start, recording and target selection wait for the latest acknowledgement.

The [import tab](../src/ui/importer.ts) gets only the locale, theme and current revision through its own message channel. It makes no requests to a website. The file stays in the extension tab until the user approves the review. The coordinator accepts a bounded text payload from that specific extension URL and the single writer revalidates it before appending. Switching to another file or cancelling before approval causes no write. Reusing the same revision fails after the first commit.

Transfer uses an exact UTF-8 envelope with `format` equal to `OpenClick`, `schema` equal to 1 and one `profile`. The file parser checks size, fields, prototypes, numeric bounds, referential integrity and names. It assigns a fresh profile ID and fresh element references. Only fixed instructions exist in the model. There is no user script facility. The [technical review](SECURITY.md) explains the remaining trust assumptions.

## Change and test boundaries

Use the fake monotonic clock for engine changes, DOM tests for targeting and lifecycle, the simulated extension transport for UI transactions, and installed browser tests for focus, commands, actual clocks, native file dialogs and permissions. The loopback server and capture tooling are test-only. See [decisions](DECISIONS.md), [contribution instructions](../CONTRIBUTING.md) and [verification evidence](TEST_REPORT.md).

## OpenClick for Windows

The program in [`desktop/`](../desktop/README.md) shares the look, the words and the rules of a sequence with the extension, and nothing at run time. Rust decides and clicks. The panel is a page of the program that can be closed at any moment.

```mermaid
flowchart LR
  P[Panel in WebView2] -->|Ten commands| A[App]
  I[Icon and menu] --> A
  K[Two shortcuts] --> A
  O[Second start] --> A
  A <-->|One file| S[(openclick.json)]
  A -->|Start, pause, stop| R[Runner thread]
  R --> E[Engine: when and what]
  R --> D[Desk: where and how]
  D -->|UI Automation or window messages| G[The chosen program]
  D -->|Mouse input| H[Whatever is under the pointer]
```

| Part                                     | Responsibility                                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [`engine`](../desktop/engine/src/lib.rs) | Pure Rust without Windows. Model and limits, saved file, program cursor, timing, state of a run, words and questions |
| [`clicks`](../desktop/clicks/src/lib.rs) | Everything done to another program: find what the person points at, find it again, check it, press it or click on it |
| [`app`](../desktop/app/src/main.rs)      | Tauri. Windows, icon, shortcuts, notices and the commands of the panel. It contains no `unsafe` code                 |
| [`panel`](../desktop/panel/src/app.ts)   | TypeScript that draws what the app says. It holds no clock and decides nothing about a click                         |
| [`shared`](../desktop/shared/)           | Cases that the extension and the engine both have to pass, and the digests of the extension's packages               |
| [`store`](../desktop/store/)             | The [package for the Microsoft Store](desktop/STORE.md), with the same program as the installer                      |

### How a click is made

A target remembers the file name of its program, the kind and size of its window, the point, and the type, identifier and place of the control. The real window, page and control are held in memory for this session. Before each click the desk looks at the target again and gives one of these answers: click, leave this one out because the control is disabled, wait with a reason, end because the program is closed, or stop because the window has another size.

1. **Press a control** through UI Automation: `Invoke`, or the default action of the control where a program offers only that. It needs neither the pointer nor the focus, and works while the window is covered or minimized. Only a left click on a control can use it.
2. **Click on a point** with messages to the window that would get the click. It is for right, middle and double clicks, for programs without controls and for people who choose it. Chromium wants a part of its window in sight, other programs want the point itself in sight.

3. **Click where the pointer is** with the mouse input of Windows, for profiles that follow the pointer. Before each click the desk asks which window is there, how far Windows trusts its program, and whether the person is using the mouse or a modifier key. It never clicks on OpenClick, the taskbar, the Start menu or the desktop, and goes on once the pointer has rested somewhere else for 0.3 seconds.

An attempt is never repeated if it may have arrived. A question to a program that hangs is ended after three seconds, and the run waits. Edge hides the window of a page that nobody can see and puts the page to sleep later, so OpenClick presses nothing there until that window is back.

### Timing

One thread owns the targets and clicks. It sleeps until the deadline on the clock that Windows keeps, never waits busily and never catches up with clicks that were missed. The program asks Windows not to slow it down while its panel is closed. After the computer has slept, the run is paused.

### What starts and stops a run

Only the button in the panel, the second shortcut and **Resume** begin clicking. If a target is not where it was in this session, OpenClick marks it on the screen and asks first. Stop is a flag that every wait looks at, so it does not queue behind a program that hangs. The panel, the icon, the shortcut and **Exit** set it. A second start of OpenClick opens the panel of the first. Closing the panel ends the program when nothing runs, unless the profile follows the pointer and its shortcut is free. Then the icon stays.

### Trust

- The panel has a policy without remote sources, cannot open other pages and may call only the ten commands in [`panel.json`](../desktop/app/capabilities/panel.json). Rust checks every value again.
- The saved file is read with strict types, unknown fields are refused and sizes are bounded. A damaged file is kept under another name. A file from a newer version is not touched. A new file replaces the old one only once it is complete.
- Controls are asked for type, identifier, place, state and the page that they belong to. The address of a page stays in memory. Names, texts and window titles are not asked for.
- A window of a program with more rights than OpenClick is refused, and so are the taskbar, the Start menu, the desktop and OpenClick itself.
- `unsafe` appears only in `clicks`, with the reason beside every block.

### Checks

The engine and the panel are tested on any system. Everything that touches Windows runs on real desktops in the [Desktop workflow](../.github/workflows/desktop.yml): a page like a cookie game in Chrome, Edge, Firefox and three versions of Electron, and two kinds of Windows programs. A second program plays the person who moves the pointer and writes in another window at the same time. See the [test report](desktop/TEST_REPORT.md).
