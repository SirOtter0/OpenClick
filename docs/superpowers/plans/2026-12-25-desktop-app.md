# OpenClick for Windows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Windows program that clicks one chosen button or point at a steady pace while the person works in other windows, with the panel, the words and the look of the extension.

**Architecture:** A pure Rust engine decides when to click and what to do when it cannot. A second crate is the only part that talks to other programs: it presses a control through UI Automation or sends a mouse click to one window. Tauri shows a panel written in TypeScript, which shares its parts with the extension, and keeps an icon next to the clock when the panel is closed.

**Tech Stack:** Rust 1.101.0, Tauri 2.13.1, `windows` 0.101.0, TypeScript 6.0.3, Vite 8.4.5, Vitest 5.1.2, Playwright 1.66.1, Node 24.22.3, pnpm 11.25.0.

**Spec:** [the approved design](../specs/2026-12-25-desktop-app-design.md). Read both. Where they differ, the section "What changed since the design" below decides.

## How it is carried out

The owner approved the design on 25 December 2026. The same day they asked for the finished program, followed by a short prompt with which Claude Code tries it on their computer and publishes the extension and the program. So the tasks run one after another without a stop for a first build, and the real Cookie Clicker is tried at the end, before anything is published.

Everything happens on the branch `claude/friendly-feynman-owzvpz`. Nothing reaches `main`, no tag is made and nothing is published from here: the owner does that with the prompt of Task 16.

## Global Constraints

- Windows 11 and Windows 10 22H2, 64 bit. No administrator rights, no driver, no connection, no log.
- Exact versions (`=` in `Cargo.toml`, both lockfiles committed, `--locked` and `--frozen-lockfile` everywhere): tauri 2.13.1, tauri-build 2.8.1, tauri-plugin-global-shortcut 2.4.1, tauri-plugin-single-instance 2.5.5, tauri-plugin-notification 2.8.1, windows 0.101.0, serde 1.0.230, serde_json 1.0.157, sys-locale 0.3.2, `@tauri-apps/cli` 2.13.1.
- `engine` has `#![forbid(unsafe_code)]` and no dependency on `windows`. `unsafe` lives only in `clicks` and in the few lines of `app` that Windows needs.
- The program never types, never reads what a window shows and never takes a picture of it. It asks for the type, identifier, place, size, enabled state and actions of a control, for the address of a page, and in Firefox whether a tab is in front.
- Stored: file name of the program, kind and size of the window, point, type, identifier and place of the control, and the settings. Never window titles, texts, addresses, folders or a history. Addresses are compared in memory only.
- Speed from one click a day to 100 a second. Default 10. Choosing a double click raises a shorter interval to 700 ms.
- The two packages of the extension stay the same byte for byte: `OpenClick-1.2.0-chromium.zip` `ce8d05be7bb00c96d18c0afc4167dec26a38c0be09806b289ec359aafc736ca6`, `OpenClick-1.2.0-firefox-unsigned.xpi` `7be1c7d8be5d275baaf5b33c2c6d67c4a6e319a66a1912249a482cc081fb158e`.
- Every text exists in English, Spanish and Catalan. Technical documents are in English.
- No code is copied from `spikes/`. Task 15 deletes that folder and its two workflows.
- The rules of [AGENTS.md](../../../AGENTS.md) hold: public repository, small commits, no private data, tests for scheduling, targeting, storage and messages, and only loopback pages in the checks.

## What changed since the design

Measured on GitHub's Windows machines on 25 December 2026 with [a second throwaway check](https://github.com/SirOtter0/OpenClick/tree/b3ff86775ff56f6006a7d64b4e30e8c1c59f090c/spikes/windows-shell) ([first run](https://github.com/SirOtter0/OpenClick/actions/runs/51837493225), [tabs](https://github.com/SirOtter0/OpenClick/actions/runs/51839272649), [screen](https://github.com/SirOtter0/OpenClick/actions/runs/51840234321)):

- **One process is enough.** After closing the panel no WebView2 process was left within 0.9 s, and the program stayed with 5 MB of private memory and no processor use.
- **The page tells by itself whether it can be seen.** Chrome and Edge give each tab a child window, `Chrome_RenderWidgetHostHWND`. They hide it as soon as nobody can see the page: covered, minimized, another tab, another desktop, locked, or the screen turned off. So "part of the window in sight" is `IsWindowVisible` of that child, and OpenClick does not have to work out what covers what.
- **A click on a point can end in another tab of Firefox.** All its tabs share one window, and three clicks for a hidden tab arrived in the tab in front. `IsSelected` of the tab was right in every scene, so OpenClick asks it before each click on a point. In Chrome and Edge such clicks never reached the other tab.
- **For Edge, a hidden page is one of these:** `IsIconic`, `DWMWA_CLOAKED`, an input desktop that is not `Default`, a chain of parents that ends before it reaches the window, which means another tab in front, or a screen that is off (`GUID_CONSOLE_DISPLAY_STATE` is 0). With the screen off Edge put the page to sleep like a minimized one: 131 of 1,200 clicks arrived ([measured](https://github.com/SirOtter0/OpenClick/actions/runs/51840234310)). A page that is only covered has the child hidden and none of these signs, and all 1,200 arrived.
- **A covered page in Edge sleeps too.** This came out on 26 December, when the finished program worked for twenty minutes behind an ordinary window: after 15 minutes Edge counted nothing more. With the time set to 30 seconds the clicks piled up behind such a window and arrived all at once afterwards ([measured](https://github.com/SirOtter0/OpenClick/actions/runs/51922786384)). With any strip of the page in sight every click arrived. Why the page stayed awake in the measurements above is not known. Their cover had exactly the size of the browser and was always on top. So in Edge the program now waits whenever the child is hidden, and this replaces what the design and the tasks below say about a covered Edge window.
- **The panel cannot be driven through a debugging port,** because wry replaces the arguments of WebView2. The checks use UI Automation, where the identifier of an element is its HTML `id`.
- **Sizes.** The installer in three languages has 1.2 MB. The machines can imitate 125, 150 and 175 % scaling, but not 200 % or a second screen.

## File map

| Path                                                                    | Responsibility                                                                                                       |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `desktop/Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`               | Workspace, versions, lints and release profile                                                                       |
| `desktop/engine/src/model.rs`                                           | Targets, profiles, library and their checks                                                                          |
| `desktop/engine/src/store.rs`                                           | The one file: read, atomic write, damaged copies                                                                     |
| `desktop/engine/src/program.rs`                                         | A profile as a list of instructions, the cursor over it and the next beat                                            |
| `desktop/engine/src/run.rs`                                             | One run as a state machine with a clock from outside                                                                 |
| `desktop/engine/src/runner.rs`                                          | The thread that owns the hand and drives a run                                                                       |
| `desktop/engine/src/rules.rs`                                           | Which way to click, what the person may do with the window, which control is the same one                            |
| `desktop/engine/src/round.rs`                                           | Which window to ask about after a restart                                                                            |
| `desktop/clicks/src/{lib,windows,point,control,page,choose,overlay}.rs` | Everything that talks to other programs                                                                              |
| `desktop/clicks/examples/{hand,person}.rs`                              | For the checks: the engine on a line protocol, and the hands of a person                                             |
| `desktop/app/`                                                          | Tauri: `main.rs`, `commands.rs`, `state.rs`, `tray.rs`, `keys.rs`, `words.rs`, configuration, icons, installer       |
| `desktop/panel/`                                                        | The panel: `src/{main,app,bridge,model,words,clicks,targets,sequence,profiles,settings,help}.ts`, `style.css`, tests |
| `desktop/shared/{cases,library,words}.json`                             | What Rust and TypeScript must agree on                                                                               |
| `desktop/check/`                                                        | The checks on real Windows desktops: `run.mjs`, `game.html`, `plain.ps1`                                             |
| `.github/workflows/desktop.yml`                                         | Build, tests and desktop checks for each push that touches them                                                      |
| `src/ui/panel.ts`                                                       | The small interface between the shared parts and either panel                                                        |

`desktop/package.json` holds only `@tauri-apps/cli`, with its own lockfile and `pnpm-workspace.yaml`. Vite, Vitest, Playwright and TypeScript come from the root.

## Commands

```bash
cd desktop && cargo test -p engine --locked
cd desktop && cargo clippy --workspace --exclude openclick --all-targets --target x86_64-pc-windows-gnu --locked -- -D warnings
cd desktop && node ../node_modules/vitest/vitest.mjs run --config panel/vitest.config.ts
cd desktop && node ../node_modules/vite/bin/vite.js build --config panel/vite.config.ts && node panel/tests/panel.mjs
pnpm verify && pnpm package && (cd dist && sha256sum --check ../desktop/shared/extension.sha256)
```

Windows itself is only on GitHub's machines: `desktop.yml` runs `node desktop/check/run.mjs <family>` for each program.

---

## Part 1: engine

### Task 1: The model and its file

**Files:** Create `desktop/{Cargo.toml,Cargo.lock,rust-toolchain.toml,README.md}`, `desktop/engine/{Cargo.toml,src/lib.rs,src/model.rs,src/store.rs,tests/model.rs,tests/store.rs}`, `desktop/shared/library.json`. Modify `.gitignore`, `.prettierignore`, `eslint.config.js`, `AGENTS.md`.

**Interfaces — produces** (JSON in camelCase, unknown fields refused):

```rust
pub enum Button { Left, Right, Middle, Double }
pub enum Way { Auto, Press, Point }
pub enum Limit { Infinite, Count { value: u32 }, Duration { value: u32 } }          // tag "kind"
pub struct Spot { pub x: i32, pub y: i32 }                                           // client area, physical pixels
pub struct Area { pub x: i32, pub y: i32, pub width: i32, pub height: i32 }
pub struct WindowSpec { pub kind: String, pub inner: String, pub width: i32, pub height: i32, pub dpi: u32 }
pub struct ControlSpec { pub kind: i32 /* "type" */, pub id: String, pub area: Area }
pub struct Place { pub program: String, pub window: WindowSpec, pub point: Spot, pub control: Option<ControlSpec> }
pub struct Target { pub id: String, pub place: Place, pub way: Way, pub button: Option<Button>, pub interval_ms: Option<f64> }
pub enum Step { Click { target_id: String, button: Option<Button>, interval_ms: Option<f64>, repeat: u32 }, Wait { ms: u32 } }
pub struct Sequence { pub steps: Vec<Step>, pub loops: u32 }
pub struct Profile { id, name, mode: Mode, interval_ms: f64, unit: Unit, button, limit, delay_ms: u32, targets: Vec<Target>, sequence }
pub struct Keys { pub stop: String, pub toggle: Option<String> }
pub struct Library { schema: u32, active: String, profiles: Vec<Profile>, theme, language, keys: Keys, told: bool }
pub enum Fault { Invalid, Range, Version, Capacity, Oversize, Storage, Busy, Empty, Missing, Unbound }
impl Library { pub fn fresh() -> Library; pub fn check(&self) -> Result<(), Fault>; pub fn active(&self) -> &Profile; }
pub enum Loaded { Ready(Library), Damaged, Newer, Unreadable }
impl Store { pub fn new(folder: PathBuf) -> Store; pub fn load(&self) -> Loaded; pub fn save(&self, library: &Library) -> Result<(), Fault>; pub fn set_aside(&self) -> Result<(), Fault>; }
```

Limits are those of `src/core/model.ts` and `src/core/validate.ts` (256 targets, 2000 steps, 50 profiles, one day, seven days, 10⁹ actions, 10⁶ repeats, 4 MiB), except the shortest interval, 10 ms. A program is a file name of 1 to 260 characters without `\ / : * ? " < > |` or control characters. Kinds and identifiers have at most 256 characters without control characters. Points and areas stay within ±100 000, sizes within 1 to 100 000 and the scaling within 48 to 960. Shortcuts match `(Control|Alt|Shift|Super)(\+…)*\+[A-Za-z0-9]{1,20}`; the default for Stop is `Control+Shift+F8`.

- [ ] **Step 1: Failing tests.** `the_sample_survives_a_round_trip` (`serde_json::to_value(from_str::<Library>(sample)) == from_str::<Value>(sample)` and `check()` is `Ok`), `a_fresh_library_is_valid`, `refuses_what_the_panel_never_writes` (a table of JSON pointer, value and fault: interval 9.9 → `Range`, 101 profiles → `Capacity`, name `" a"` → `Invalid`, name with U+202E → `Invalid`, program `C:\\a.exe` → `Invalid`, step for an unknown target → `Invalid`, repeated id → `Invalid`, an extra field → does not parse). For the file: `a_missing_file_gives_a_fresh_library`, `a_damaged_file_is_kept` (`Damaged`, bytes unchanged, `set_aside` renames it to `openclick.damaged-1.json`, a second time to `-2`, and saving works again), `a_newer_file_is_not_damaged` (`schema: 2` → `Newer`, and `save` refuses with `Version`), `a_file_that_cannot_be_read_is_not_damaged` (a folder in its place → `Unreadable`, and `save` → `Storage`), `a_leftover_of_a_broken_write_changes_nothing`, `a_huge_file_is_damaged` (over 4 MiB, without reading it whole).
- [ ] **Step 2: Run** `cargo test -p engine`. Expected: does not compile, then fails.
- [ ] **Step 3: Implement.** `openclick.json` is written as `openclick.json.new`, `sync_all`, then `rename`.
- [ ] **Step 4: Run** the tests, `cargo fmt --check`, clippy, `pnpm format:check` and `pnpm lint`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(desktop): read, check and keep the file of profiles`.

### Task 2: A run, with the cases that both engines share

**Files:** Create `desktop/engine/src/{program,run}.rs`, `desktop/engine/tests/{cases,run}.rs`, `desktop/shared/cases.json`, `desktop/panel/{vitest.config.ts,tests/cases.test.ts}`.

**Interfaces — produces:**

```rust
pub struct Click { pub target: usize, pub button: Button, pub interval_ms: f64, pub repeat: u32 }
pub enum Instruction { Click(Click), Wait(f64) }
pub struct Program { pub instructions: Vec<Instruction>, pub loops: u32, pub limit: Limit }
pub fn compile(profile: &Profile) -> Result<Program, Fault>;                         // Empty, Missing
pub fn next_beat(due: f64, period: f64, fired: f64, finished: f64) -> f64;           // as in src/core/clock.ts

pub enum Wait { Sight, Edge, Gone, Silent }
pub enum Pause { Person, Resized, Slept }
pub enum End { Person, Limit, Done, Closed, Failed }
pub enum Phase { Running, Waiting(Wait), Paused(Pause), Ended(End) }
pub struct Order { pub ticket: u64, pub target: usize, pub button: Button, pub interval_ms: f64, pub due: f64 }
pub enum Next { Rest, Until(f64), Click(Order), Look(Order) }
pub enum Outcome { Sent, Skipped, Blocked(Wait), Unsure(Wait), Resized, Closed, Failed }
pub enum Found { Ready, Still(Wait), Resized, Closed }
pub enum Notice { Waiting(Wait), Paused(Pause), Ended(End) }
impl Run {
    pub fn new(program: Program, mode: Mode, rate_ms: f64, delay_ms: u32, now: f64) -> Run;
    pub fn next(&mut self, now: f64) -> Next;
    pub fn clicked(&mut self, ticket: u64, now: f64, outcome: Outcome);
    pub fn looked(&mut self, now: f64, found: Found);
    pub fn pause(&mut self, now: f64); pub fn resume(&mut self, now: f64); pub fn stop(&mut self, now: f64); pub fn reset(&mut self, now: f64);
    pub fn phase(&self) -> Phase;
    pub fn status(&self, now: f64) -> Status;            // { phase, why, stats }, stats with the fields of Snapshot in src/core/engine.ts
    pub fn notice(&mut self, now: f64) -> Option<Notice>;
}
```

Rules that the types do not tell:

- `Blocked`: nothing was sent. The time stops at the moment the click was ordered, and the same click is sent when the wait is over. `Unsure`: the press had begun, so the click is spent and not counted. `Skipped`: spent and not counted, without a wait.
- While waiting, `Look` comes every 250 ms for 30 s and then every 5 s. After `Ready` the run goes on 500 ms later.
- Waiting and pausing stop the time and the time limit. The count limit counts only `Sent`.
- If two calls are more than 10 s apart while the run is running or waiting, the computer slept: `Paused(Slept)`, with the time stopped at the earlier call.
- A `Sent` that comes after Stop still counts if its ticket belongs to this run.
- `notice` tells each fact once: a wait that has lasted 10 s, a pause or an end that the person did not ask for.

- [ ] **Step 1: Record the shared cases.** `cases.test.ts` plays `src/core/engine.ts` with `FakeClock` and a dispatch that takes a set time, spies on `Scheduler.prototype.at` and writes for each case the profile, the events (`click` with `due`, `now`, `done`, `target`, `button`; `pause`, `resume`, `reset` with `now`) and the final `Snapshot`. It compares them with `cases.json` and writes that file only with `UPDATE_CASES=1`. Cases: ten a second; seven a second; a hundred a second with late wakes; one stall of 250 ms; a click longer than its interval; five clicks; one second; a delay of 500 ms; two targets with their own speeds; click ×3, wait 250, click, two loops; a pause; a reset.
- [ ] **Step 2: Failing Rust tests.** `replays_the_shared_cases`: for each event `next(due − 0.001)` is `Until(due)` unless that moment has passed, `next(now)` is `Click` with the same `due`, `target` and `button`, and the final `stats` are equal within 10⁻⁶. `a_blocked_click_is_sent_later_and_counted_once`, `an_unsure_click_is_not_repeated`, `waiting_stops_the_time_limit`, `looks_every_quarter_and_later_every_five_seconds`, `goes_on_half_a_second_after_it_is_ready`, `a_disabled_control_is_left_out`, `a_sequence_waits_at_the_missing_target`, `a_gap_of_ten_seconds_pauses`, `a_late_answer_counts_only_for_its_run`, `stop_wins_over_everything`, `tells_each_fact_once`.
- [ ] **Step 3: Implement**, run both suites, see them pass.
- [ ] **Step 4: Commit** `feat(desktop): run programs with the same beats as the extension`.

### Task 3: The thread that clicks

**Files:** Create `desktop/engine/src/runner.rs`, `desktop/engine/tests/runner.rs`.

**Interfaces — produces:**

```rust
pub trait Clock: Send + Sync + 'static { fn now(&self) -> f64; }                     // ms, goes on while the computer sleeps
pub trait Hand {
    fn click(&mut self, target: &Target, order: &Order) -> Outcome;
    fn look(&mut self, target: &Target, order: &Order) -> Found;
    fn resumed(&mut self, targets: &[Target]);                                       // what the windows look like now is right
}
pub enum Event { Changed(Status), Notice(Notice, Status) }
impl<H: Hand + 'static> Runner<H> {
    pub fn new(clock: impl Clock, make: impl FnOnce() -> H + Send + 'static, tell: impl Fn(Event) + Send + 'static) -> Runner<H>;
    pub fn start(&self, profile: &Profile) -> Result<(), Fault>;                     // Busy during a run or a job
    pub fn pause(&self); pub fn resume(&self); pub fn stop(&self); pub fn reset(&self);
    pub fn status(&self) -> Status;                                                  // phase "idle" before the first run
    pub fn with<T: Send + 'static>(&self, job: impl FnOnce(&mut H) -> T + Send + 'static) -> Result<T, Fault>;
}
```

The lock is never held while the hand works. The thread waits on a condition variable until 20 ms before the beat and sleeps the rest, because Windows wakes the former only every 15 ms. It never waits longer than a second at a time, so that a sleeping computer is noticed. A panic in the hand ends the run as `Failed`, and the thread goes on.

- [ ] **Step 1: Failing tests** with a hand that writes down its orders: `keeps_the_pace` (real clock, 100 a second for one second: 99 to 101 clicks), `stop_counts_at_once_while_a_click_hangs` (the hand blocks on a channel; `stop()` returns within 50 ms and the phase is `Ended(Person)`), `no_click_after_stop`, `one_run_at_a_time` (`Busy`), `jobs_and_runs_exclude_each_other`, `a_panic_ends_the_run_and_not_the_thread`, `tells_changes_without_holding_the_lock` (`tell` calls `status()`).
- [ ] **Step 2: Implement**, run, see them pass twenty times in a row (`for i in $(seq 20)`).
- [ ] **Step 3: Commit** `feat(desktop): drive a run from its own thread`.

## Part 2: clicks

### Task 4: Windows and clicks on a point

**Files:** Create `desktop/engine/src/rules.rs`, `desktop/engine/tests/rules.rs`, `desktop/clicks/{Cargo.toml,src/lib.rs,src/windows.rs,src/point.rs,src/page.rs}`, `desktop/clicks/examples/{hand,person}.rs`, `desktop/check/{run.mjs,game.html,plain.ps1}`, `.github/workflows/desktop.yml`.

**Interfaces — produces:**

```rust
// engine::rules
pub enum Method { Press, Point }
pub enum Host { Page, Firefox, Other }
pub enum Advice { Free, Edge, Part, Point }
pub fn host(window: &WindowSpec) -> Host;                // inner Chrome_RenderWidgetHostHWND, kind MozillaWindowClass, the rest
pub fn kind_of(class: &str) -> String;                   // HwndWrapper[…] → HwndWrapper, WindowsForms10.Window.8.app.0.… → WindowsForms10.Window.8.app
pub fn method(place: &Place, way: Way, button: Button) -> Method;
pub fn advice(place: &Place, method: Method) -> Advice;
pub fn hold(interval_ms: f64) -> f64;                    // a third of the interval, from 1 to 30 ms
// clicks
pub enum Refusal { Own, Shell, Administrator, Nothing }
pub struct Aim { pub place: Place, /* the window, its child, the page */ }
impl Desk { pub fn new() -> Desk; pub fn at(&mut self, x: i32, y: i32) -> Result<Aim, Refusal>; pub fn bind(&mut self, id: &str, aim: Aim); pub fn bound(&self, id: &str) -> bool; pub fn keep(&mut self, ids: &[&str]); }
impl Hand for Desk
```

One function decides before each click whether everything is right, and `look` calls the same one. In this order: the window exists (`Closed`), its own thread answers `WM_NULL` within 3 s (`Silent`), size and scaling are the ones that were bound (`Resized`, not asked while minimized), it is in sight as its host needs (`Sight`), and the page has the same address up to the `#` (`Gone`). In sight means: `Page`, the child window is visible; `Firefox`, the tab that held the page is selected, where a tab is a `TabItem` with no `Document` above it; `Other`, not minimized, not cloaked, unlocked and `WindowFromPoint` at the point belongs to the window. If the child window is gone, the one at the same point takes its place, if it has the same class.

The click: `WM_MOUSEMOVE`, down, `hold`, up; a double click adds `WM_LBUTTONDBLCLK`, `hold`, up. Coordinates are those of the child window, multiplied by its scaling and divided by that of its screen. An error of the first message is `Blocked(Silent)`, or `Failed` if it is access denied. The program is the file name behind the window; for `ApplicationFrameHost.exe` it is the process of the child window `Windows.UI.Core.CoreWindow`. A process whose token cannot be read, or is elevated while ours is not, gives `Administrator`. The taskbar (`Shell_TrayWnd`, `Shell_SecondaryTrayWnd`), the desktop (`Progman`, `WorkerW`), and windows of `StartMenuExperienceHost.exe`, `SearchHost.exe` and `ShellExperienceHost.exe` give `Shell`.

- [ ] **Step 1: Failing tests for the rules**, one table for each function. `method`: left on a button → `Press`; right on a button → `Point`; left on a group of 60 % of the window → `Point`, of 20 % → `Press`; way `Point` → `Point`; no control → `Point`. `advice`: press in `msedge.exe` → `Edge`, press elsewhere → `Free`, point in Firefox → `Free`, in a page → `Part`, elsewhere → `Point`.
- [ ] **Step 2: Implement the rules** and see them pass.
- [ ] **Step 3: Write the check** `run.mjs <family>` with families `chrome`, `edge`, `firefox`, `electron-22`, `electron-30`, `electron-45`, `forms`, `wpf`. `game.html` counts clicks like Cookie Clicker and reports each to a loopback server. `person` finds, moves, covers, minimizes and closes windows, moves the pointer, types, locks, changes desktop, scaling and screen state, and stops a process for a while. `hand` binds the point under the pointer and runs a profile with the real `Runner`.
- [ ] **Step 4: Point scenes**, each with 20 clicks at 20 a second, expecting the count of the page, the pointer unmoved, the window not in front and the phase:

  | Scene                    | Page                          | Firefox                      | Other                                   |
  | ------------------------ | ----------------------------- | ---------------------------- | --------------------------------------- |
  | In sight, partly covered | 20                            | 20                           | 20 (WPF: 0 counted, as the design says) |
  | Covered                  | 0, `Sight`, 20 once uncovered | 20                           | 0, `Sight`, 20 once uncovered           |
  | Minimized                | 0, `Sight`                    | 20                           | 0, `Sight`                              |
  | Another tab in front     | 0 in both pages, `Sight`      | 0 in both pages, `Sight`     |                                         |
  | Screen turned off        | 0, `Sight`, 20 once it is on  | 20                           | 20                                      |
  | Page goes elsewhere      | 0 in the new page, `Gone`     | 0 in the new page, `Gone`    |                                         |
  | Moved                    | 20                            | 20                           | 20                                      |
  | Resized, 125 %           | `Resized`, 20 after resuming  | `Resized`, 20 after resuming | `Resized`, 20 after resuming            |

  Also: right, middle and double clicks (700 ms), 100 a second in sight, a window whose thread sleeps for 5 s (`Silent`, then all), the program closed (`Closed`), and the hand stopped for 12 s (`Slept`).

- [ ] **Step 5: Implement `clicks`**, push, read the runs, repeat until every family passes.
- [ ] **Step 6: Commit** in parts: `feat(desktop): decide how to click`, `test(desktop): check clicks on real desktops`, `feat(desktop): click a point of a window behind others`.

### Task 5: Press a control and find it again

**Files:** Create `desktop/clicks/src/control.rs`. Modify `desktop/engine/src/rules.rs`, `desktop/clicks/src/{lib,page}.rs`, `desktop/check/*`.

**Interfaces — produces:** `rules::steady(id: &str) -> &str` (empty for only digits or more than 256 characters), `rules::Seen { kind: i32, id: String, area: Area }`, `rules::same(control: &ControlSpec, seen: &[Seen]) -> Option<usize>`; `Aim.place.control` is filled.

What the probe taught and the code must keep:

- `CUIAutomation8` in a multithreaded apartment, `SetAutoSetFocus(false)`, `SetTransactionTimeout(3000)`.
- The first question repeats up to 8 times every 500 ms while no control answers and the program is a browser or built on one. Each round also asks the parents of the element up to the window, which wakes Electron 22 and 30.
- A control is the element at the point or one of its four closest ancestors that offers an action. Window, document and pane never count and end the climb.
- Actions in this order: `Invoke`, `Toggle`, `SelectionItem.Select`, `LegacyIAccessible.DoDefaultAction` when its name is not empty, and `IAccessible::accDoDefaultAction` of the same object, which Electron 13 to 30 need when nobody sees the window. `UIA_E_ELEMENTNOTENABLED` (0x80040200) means nothing was pressed, so the next one may try. The one that worked goes first the next time.
- Right before the press, `CurrentIsEnabled` tells a missing control (search again now, else `Blocked(Gone)`) and a disabled one from a good one. `Skipped` only if every action says that it is disabled. After that any other error is `Unsure`: `Silent` for a timeout, else `Gone`. Access denied is `Failed`.
- Gone is `UIA_E_ELEMENTNOTAVAILABLE`, 0x80004005, 0x800401FD and 0x80010108.
- The search looks inside the page with the same address, or inside the window if there is no page, for the same type and identifier, and takes the closest to the old place. Without an identifier, type, place and size have to agree within 2 pixels.
- In Edge, before a press whose child window is hidden, the signs of "What changed since the design" decide, at most once a second. If one is there: `Blocked(Edge)`.

- [ ] **Step 1: Failing tests** for `steady` and `same`: the closest of two equal identifiers; no identifier and 3 pixels off → `None`; another type → `None`.
- [ ] **Step 2: Press scenes** in all families with 20 clicks at 20 a second: in sight, partly covered, covered, minimized, another desktop, another tab, locked. All count 20 with the pointer unmoved, the window behind and the text typed meanwhile in another window intact. Edge counts 20 when covered and waits as `Edge` when minimized, behind another tab, on another desktop, locked and with the screen off, and goes on when it is back.
- [ ] **Step 3: More scenes:** the page loads again, draws its button again, hides it for 3 s, disables it for 1 s (left out, the rest counts); 5000 buttons with the same identifier (the closest one, within 3 s); a button that opens a dialog in Windows Forms (one press, then nothing until it closes); 100 a second.
- [ ] **Step 4: Implement**, push, repeat until every family passes. **Commit** `feat(desktop): press controls without the pointer`.

### Task 6: Choose a target

**Files:** Create `desktop/clicks/src/{choose,overlay}.rs`. Modify `desktop/clicks/examples/hand.rs`, `desktop/check/run.mjs`.

**Interfaces — produces:** `Desk::choose(&mut self, button: Button, way: Way, labels: &Labels, cancel: &AtomicBool) -> Option<Aim>`, `Desk::show(&mut self, aims: &[Aim], button: Button)`, `Desk::hide(&mut self)`, `pub struct Labels { pub hint: String, pub point: String, pub kinds: HashMap<i32, String>, pub refusals: [String; 4] }`.

A frame marks the control, a cross marks the point when `method` says so, and a label beside the pointer names the program and the kind of control, or says why it cannot be chosen. The three are small windows that let the mouse through, never take the focus and are drawn at the scaling of their screen. A mouse hook lives only while choosing and swallows only the click that chooses. Clicks on what cannot be chosen go through, so that another window can be brought forward. `RegisterHotKey` catches Enter, Esc and the arrows (1 pixel, 10 with Shift) for the same time, so no window loses the focus. The label is also the title of its window, for screen readers.

- [ ] **Step 1: Scenes** in `chrome` and `forms`: move to the button → the label says `Google Chrome · Button`; click → the place has the control and the page counted nothing; Esc → nothing chosen; three arrows and Shift + arrow move the pointer 3 and 10 pixels; Enter chooses; right button → a point; the taskbar and the desktop are refused and a click on the taskbar works; no hook and no hotkey is left afterwards.
- [ ] **Step 2: Implement**, push, repeat. **Commit** `feat(desktop): choose a target on the screen`.

## Part 3: program and panel

### Task 7: Share the parts of the extension's panel

**Files:** Create `src/ui/panel.ts`, `desktop/shared/{words.json,extension.sha256}`, `desktop/panel/{index.html,vite.config.ts,src/words.ts,tests/words.test.ts}`, `desktop/app/src/words.rs`. Modify `src/ui/{clicker,tracks}.ts`, `src/core/validate.ts`, `src/env.d.ts`, `wxt.config.ts`, `vitest.config.ts`, `.github/workflows/verify.yml`.

These changes keep both packages the same byte for byte (tried on a copy): the interface `Panel` as a file with types only; `Panel` instead of `Popup` in `speed`, `statPanel`, `patchStats`, `rateFields`, `row`, `paged` and `loopSettings`; `export` for the last four; and one build constant `__FASTEST__`, `1000` for the extension and `100` for Windows, in the limits of `validate.ts`, of the speed field, of its slider (`'300'` and `3`, or `'200'` and `2`) and of the field `edit-ms`. Taking code out of a function changes the bytes, so nothing else moves until the extension has a new version.

```ts
export interface Panel {
  readonly profile: { intervalMs: number; unit: Unit; button: Button };
  readonly status: {
    stats: Snapshot;
    tool: string;
    recorded: number;
    backgroundId: string | null;
  } | null;
  readonly statusKey: Key;
  readonly locale: Locale;
  readonly t: (key: Key) => string;
  edit(change: () => void, redraw?: boolean): boolean;
  number(input: HTMLInputElement, accept: (value: number) => void): HTMLInputElement;
  act(intent: { op: 'reset' }): void;
  draw(keep?: boolean): void;
  go(screen: 'targets' | 'stats'): void;
}
```

`words.json` is `{ key: [en, es, ca] }`, read by the panel and by Rust. A test checks that every key has three texts that are not empty and that every key used in code exists.

- [ ] **Step 1:** Add the comparison with `extension.sha256` to `verify.yml` and run it: passes before any change.
- [ ] **Step 2:** Make the changes. `pnpm verify`, `pnpm package`, compare: 237 tests and the same digests.
- [ ] **Step 3:** Failing tests for the words and for `fromCps(101)` with `__FASTEST__` 100, then the files. **Commit** `refactor(panel): share the parts that do not know the browser`.

### Task 8: The program: window, icon, shortcut, notices

**Files:** Create `desktop/{package.json,pnpm-lock.yaml,pnpm-workspace.yaml}`, `desktop/app/{Cargo.toml,build.rs,tauri.conf.json,capabilities/panel.json,icons/*,src/*.rs}`. Modify `desktop/check/run.mjs`, `.github/workflows/desktop.yml`.

**Interfaces — produces** the closed list of commands. Every argument is checked in Rust, and errors are the names of `Fault`:

```ts
load(): { library: Library | null; issue: 'damaged' | 'newer' | 'storage' | null; facts: Fact[]; system: string; version: string; taken: ('stop' | 'toggle')[] }
save({ library }): Fact[]              // keys and told are those of Rust
status(): Status                       // { phase, why, stats }
pick({ id, button, way }): Place | null   // hides the panel meanwhile
attempt({ id }): 'sent' | 'skipped' | 'sight' | 'edge' | 'gone' | 'silent' | 'closed' | 'failed'
act({ intent }): Status | Ask          // start, pause, resume, stop, reset
answer({ choice }): Status | Ask       // Task 12: yes, next, cancel
shortcut({ which, keys }): void        // Task 13
recover(): void
interface Fact { id: string; method: 'press' | 'point'; other: boolean; advice: 'free' | 'edge' | 'part' | 'point'; bound: boolean }
```

- Identifier `io.github.sirotter0.openclick`, product `OpenClick`, version 0.1.0, file `openclick.json` in `app_config_dir()`. Panel of 394 × 600 logical pixels, only the height changes, fitted to the work area. The content policy is `default-src 'self'; script-src 'self'; style-src 'self'; connect-src ipc: http://ipc.localhost; object-src 'none'; base-uri 'none'; form-action 'none'`. The capability lists only `allow-<command>`.
- Closing the panel destroys it. With a run it leaves the icon, and the first time a notice explains it (`told`). With nothing running it ends the program. After a run that ended while the panel was closed the icon stays until the person opens the panel or exits. A second start opens the panel, from a thread of its own.
- The icon has one picture and one text for each phase, and its menu has a line with the state and the count, Open, Pause or Resume, Stop with its shortcut, and Exit. While a run is active the text is renewed once a second.
- Stop is registered while the program is open. If another program has the keys, `taken` says so and the program goes on.
- Notices are silent and come from `Notice`. `ProcessPowerThrottling` is switched off for the process, because Windows may slow a program that has no window.

- [ ] **Step 1: Scenes** `app` in `run.mjs`, with the real program and the panel driven through UI Automation: start, close the panel during a run → the run goes on, no `msedgewebview2.exe` of ours after 2 s, memory and processor time written down; stop with the shortcut, the icon, the panel and by opening OpenClick again; close with nothing running → the program ends; a second start does not run twice; the shortcut taken by another program → `taken`; a run that ends by itself keeps the icon.
- [ ] **Step 2: Implement**, push, repeat. **Commit** in parts: `feat(desktop): add the program and its icon`, `test(desktop): check each way to stop`.

### Task 9: The panel: choose, try, start and stop

**Files:** Create `desktop/panel/src/{main,app,bridge,model,clicks}.ts`, `desktop/panel/src/style.css`, `desktop/panel/tests/{model.test.ts,fake.mjs,panel.mjs}`.

**Interfaces — consumes** the commands of Task 8 and the shared parts of Task 7. **Produces** `class App implements Panel` with `library`, `facts`, `status`, `screen`, `tried`, and the methods `modal`, `confirm`, `go`, `back`, `showError`; screens are functions `(app: App) => HTMLElement`.

The frame keeps what the extension learned (`src/ui/popup.ts`): the focus survives a redraw, a held Enter does not press again, Esc stops a run, a wrong number gets the focus instead of starting, and errors are announced. It asks for the status every 250 ms while something runs and every second otherwise.

If the file is damaged, the panel offers to start again and says that the old file is kept (`recover`). If it cannot be read, or comes from a newer version, it offers only to try again.

One line below the target, in this order: the reason of the present phase; the answer of Try; the advice. Above 40 clicks a second another line warns. IDs that the checks use: `primary`, `stop`, `try`, `another`, `pick`, `targets`, `line`, `speed`, `button`, `limit`.

| Key                        | English                                                                          |
| -------------------------- | -------------------------------------------------------------------------------- |
| `advice.free`              | You can cover or minimize the window.                                            |
| `advice.edge`              | You can cover the window, but do not minimize it.                                |
| `advice.part`              | Keep part of the window in sight.                                                |
| `advice.point`             | Keep the chosen point in sight.                                                  |
| `try`                      | Try                                                                              |
| `try.sent`                 | One click sent.                                                                  |
| `try.another`              | Nothing happened? Try another way                                                |
| `try.none`                 | This program does not respond while another one is in use.                       |
| `try.skipped`              | The button is disabled right now.                                                |
| `wait.sight`               | Waiting: the window or the page is out of sight.                                 |
| `wait.edge`                | Waiting: Edge puts pages to sleep that nobody can see. Cover the window instead. |
| `wait.gone`                | Waiting: the target is gone. Show the window for a moment.                       |
| `wait.silent`              | Waiting: the program does not answer.                                            |
| `pause.resized`            | Paused: the window has another size. Check the target and resume.                |
| `pause.slept`              | Paused: the computer was asleep.                                                 |
| `end.limit`, `end.done`    | Finished: the limit is reached. · Finished: the sequence is complete.            |
| `end.closed`, `end.failed` | Ended: the program was closed. · Ended: Windows refused the click.               |
| `fast`                     | Some games ignore clicks that come so fast.                                      |
| `closed`                   | OpenClick keeps clicking. Its icon is next to the clock. {keys} stops it.        |

- [ ] **Step 1: Failing tests.** `model.test.ts`: `newTarget` and `newProfile` have the keys of `library.json`; a double click raises 100 ms to 700 and leaves 900; the status of Rust becomes a `Snapshot`; which line wins. `panel.mjs` opens the built panel in Chromium with `fake.mjs` in place of Tauri: choose → name and advice; Try → `another` → the way changes and is sent again → `try.none`; Start → Pause and Stop; each reason; Esc; focus after a redraw; in three languages and both themes no overflow, no axe finding and a visible focus; forced colours; 394 × 480 pixels with `primary` in view; a failed `save` says so and keeps the old value.
- [ ] **Step 2: Implement**, run, see them pass. Look at a picture of each state.
- [ ] **Step 3: Scene** `journey` in `run.mjs` with the real program: choose the cookie, Try, Start, close the panel, 200 clicks behind another window, open again, Stop; no event 5156 to 5158 of the Windows Filtering Platform for `OpenClick.exe`. **Commit** `feat(desktop): choose, try, start and stop from the panel`.

## Part 4: the other screens

### Task 10: Several targets

**Files:** Create `desktop/panel/src/targets.ts`. Modify `desktop/panel/src/{app,clicks}.ts`, tests.

List with `paged` and `row`, add (`pick` with a new id), move, delete (its steps go too, as in the extension). The editor has choose again, the way (automatic, press the control, click the point), `rateFields`, the advice and Try. Several targets run in order.

- [ ] **Step 1:** Failing scenes in `panel.mjs`: add two, order, own speed and type, way by hand changes the advice, delete with a step. **Step 2:** Implement. **Step 3:** Scene in `run.mjs`: two programs in one run, 20 clicks each in turn; the second is minimized Electron and the run waits at it only when its control is gone. **Commit** `feat(desktop): run several targets in order`.

### Task 11: Sequences

**Files:** Create `desktop/panel/src/sequence.ts`. Modify `app.ts`, tests.

Steps with click and wait, repeat, own type and speed, move, delete, loops with `loopSettings`; the limits by number and time apply to clicks only, as in the extension.

- [ ] **Step 1:** Failing scenes: add click and wait, edit, move, delete with a held key, start without a click is not possible. **Step 2:** Implement. **Step 3:** Scene in `run.mjs`: click ×3, wait 500, click in another program, two loops → 6 and 2 counted, `Done`. **Commit** `feat(desktop): play sequences`.

### Task 12: Profiles, and what happens after a restart

**Files:** Create `desktop/engine/{src/round.rs,tests/round.rs}`, `desktop/panel/src/profiles.ts`. Modify `desktop/clicks/src/lib.rs`, `desktop/app/src/{commands,state}.rs`, `app.ts`.

**Interfaces — produces:** `Desk::find(&mut self, target: &Target) -> Vec<Aim>`; `Aim::window(&self) -> isize`; `Round::new(found: Vec<(String, Vec<isize>)>) -> Round`, `Round::ask(&self) -> Ask` with `Ask::Missing(String)`, `Ask::Show { window: isize, targets: Vec<String>, at: usize, of: usize }`, `Ask::Ready(Vec<(String, isize)>)`, and `Round::answer(&mut self, yes: bool)`.

Start with targets that are not bound looks for them: same program, same kind of window, and in it the same control, or for a point the same size, scaling and child window. One question for each window, with all its targets framed: "Is this your target?", and "1 of 3" when there are more windows. The window comes to the front once and the panel stays above it. No window: "Open {program}, or pick the target again." It never guesses. Resuming after `Resized` asks the same question.

- [ ] **Step 1:** Failing tests for `Round`: two targets in one window are one question; the second of three windows; no after the last window starts over at the first; one target nowhere → `Missing`. Scenes in `panel.mjs` for the question, create, rename, duplicate, delete, choose a profile. **Step 2:** Implement. **Step 3:** Scenes in `run.mjs`: restart OpenClick and then Chrome → asked once, then it runs; two windows with the game → 1 of 2, next, yes → only the second one counts; no window → the text. **Commit** `feat(desktop): find targets again after a restart`.

### Task 13: Settings, shortcuts and help

**Files:** Create `desktop/panel/src/{settings,help}.ts`. Modify `desktop/app/src/{commands,keys}.rs`, `app.ts`, `words.json`.

Language and theme (Windows until the person sets them, also for the title bar), delay, both shortcuts, help. A shortcut needs Control, Alt or Super and one more key. Stop cannot be empty. If the keys are taken, the old ones stay and the panel says so. Start with the shortcut opens the panel when there is something to ask.

Help says: a page cannot tell these clicks from yours, because Windows delivers them as it does for screen readers; many online games forbid autoclickers, and OpenClick does nothing to get around that; the counter shows clicks that the program accepted, and a game can still ignore them; pause before you type in the page of the game; give the game a window of its own, because browsers can put hidden pages to sleep; when the screen turns off, targets that need the window in sight wait; the panel is drawn by WebView2, which sends Microsoft the diagnostic data that Windows allows, and it is not running while the panel is closed; OpenClick itself makes no connections.

- [ ] **Step 1:** Failing scenes and unit tests (`keys.test.ts`: `Control+Shift+F9` from a key press, no plain letters, no lone modifiers). **Step 2:** Implement. **Step 3:** Scene in `run.mjs`: change Stop to another shortcut, the old one is free and the new one stops; the panel with the keyboard alone from choose to stop. **Commit** `feat(desktop): add settings, shortcuts and help`.

## Part 5: delivery

### Task 14: The installer

**Files:** Create `desktop/app/installer/Catalan.nsh`. Modify `tauri.conf.json`, `desktop.yml`, `run.mjs`.

NSIS for one person, without rights, in English, Spanish and Catalan (the 29 texts that `English.nsh` of tauri-bundler 2.11.1 defines), with `downloadBootstrapper`. Released files: `OpenClick-0.1.0-windows-x64-setup.exe` and `SHA256SUMS`. Flags `-C target-feature=+crt-static -C link-arg=/Brepro` and `--remap-path-prefix`, so that no path of the machine is inside.

- [ ] **Step 1:** Scene `install`: silent install, program and shortcut exist, no rights asked, start and choose, install again over it → the file of profiles is the same, uninstall → program gone and file kept, size below 10 MB, no path of the machine in the program. **Step 2:** Implement, push, repeat. **Commit** `feat(desktop): install in three languages`.

### Task 15: Documents, cleaning and the long check

**Files:** Create `docs/desktop/{USER_GUIDE,TEST_REPORT}.md`, `desktop/CHANGELOG.md`. Modify `README.md`, `README.es.md`, `README.ca.md`, `PRIVACY.md`, `SECURITY.md`, `AGENTS.md`, `docs/{ARCHITECTURE,DECISIONS,KNOWN_ISSUES,PROGRESS,ROADMAP,RELEASE_CHECKLIST}.md`, `.github/dependabot.yml`, `.github/ISSUE_TEMPLATE/*`. Delete `spikes/` and both `windows-*.yml` workflows.

- [ ] **Step 1:** `desktop.yml` audits the Rust packages, and Dependabot covers `/desktop` for cargo and npm.
- [ ] **Step 2:** The long check, started by `[long]` in a commit message: twenty minutes at 10 a second in the eight programs, covered and minimized (Edge only covered). Every click counted, pointer unmoved, typed text intact, speed within 1 %, memory and processor time written down.
- [ ] **Step 3:** The point that is chosen is the one that receives the click at 125, 150 and 175 %.
- [ ] **Step 4:** Documents, with what nobody tested in a list of its own: 200 % and a second screen, Windows 10 and 11 at home, laptops on battery, screen readers, apps from the Microsoft Store, games with their own engine, and the real Cookie Clicker until the owner has tried it.
- [ ] **Step 5:** Review the whole branch, `pnpm verify`, `desktop.yml` green. **Commit** in parts.

### Task 16: The prompt for the owner's computer

A short prompt in Spanish that Claude Code can follow there without this conversation: get the installer and the five files of the extension from the last green runs and compare their digests, try the program with the real Cookie Clicker together with the owner, and only if that works merge the branch, make the tags `v1.2.0` and `desktop-v0.1.0`, create both releases and check them from outside. If the game does not react, publish only the extension and report.

- [ ] **Step 1:** Write it, follow it here as far as this machine allows, correct it. **Step 2:** Deliver it with the closing message.

## Review Focus

The cases that the design does not name and that are most likely to bite, each with its test:

1. **The screen turns off while it works.** Pressed controls go on, points in a page wait, and in Edge the run waits → scene `dark` in Tasks 4 and 5.
2. **The click opens a dialog in the program.** One press, then nothing is pressed until the dialog closes → Task 5, step 3.
3. **The screen is small or scaled,** so the panel does not fit. Start and Stop stay in view → `panel.mjs` at 394 × 480 in Task 9.
4. **The file cannot be written,** because an antivirus or a full disk is in the way. The panel says so, and the old file stays whole → Tasks 1 and 9.
5. **An app from the Microsoft Store.** All of them share one host process; the name has to be that of the app → rule in Task 4, tried by the owner, listed as not tested until then.
