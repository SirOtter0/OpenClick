# Verification record

Initial environment inspection on 2026-12-18 found Debian 13 amd64, Node 24.22.3, pnpm 11.25.0, Git 2.56.1, Chromium 156.0.8078.79, 2 CPU quota and 8 GiB cgroup memory. Firefox needs a local test install. No product tests had run at planning time.

Phase 0: frozen install, formatting, ESLint, TypeScript, 3 localization checks, both WXT builds, manifest inspection and strict Mozilla lint passed. pnpm audit returned zero findings after dev tool overrides. These checks cover scaffolding only.

Phase 1: strict compilation and ESLint passed. 49 tests passed in 3 files. Core line coverage at this checkpoint was 95%. Cases include early and late callbacks, cancellation, reentrancy, duplicate starts, invalid numbers, fractional conversion, bounded runtime, independent counter reset and cursor waiting.

Session checkpoint: the 9 protocol and lifecycle tests passed, including duplicate commands, stale documents, hidden tabs, disabled targets, missing indicators and synthetic input rejection.

Popup checkpoint: 70 tests, both manifests and builds, type checking, lint and strict web-ext passed locally before the real browser pass. The bundled lab opened with both temporary installations. Native Alt+Shift+O opened the action in both engines. The managed system Chromium instance did not expose a test endpoint. The dedicated Playwright distribution worked with its browser sandbox intact.

Phase 3: 77 tests in 6 files, no failures. The new sequence tests used a simulated monotonic clock and checked exact action times and identities. Initial browser shortcut enumeration found empty Chrome bindings for Alt+Shift+A and Alt+Shift+T. Replacement defaults need runtime verification.

Phase 4: five recorder tests passed with no simulated trust flags. Timeline tests feed coordinates directly. A separate DOM case confirmed that a real synthetic MouseEvent is ignored. Native keyboard and pointer checks in the controlled lab produced seven received click events in each browser in a short pilot. Firefox did not stop on the proposed Alt+Shift+S combination in that pilot. Track the replacement separately.

Phase 5: 92 tests passed across 8 files. Local transaction concurrency, corrupted stores, revision conflict, migration, import size and format, storage errors, locale detection and string parity were exercised. Native picker, start and stop were retested successfully on both Linux browsers using the revised defaults.

The timing baseline on 9f35876 used the unsigned XPI and unpacked Chromium build, but ran the primitive comparison in the fixture without dispatching events. Each strategy ran for at least 2.2 seconds per rate and repetition. Each browser yielded 36 samples with CPU and RSS observations. All time offsets are relative to the first callback, in microseconds in the gzip streams. The terminal smoke tests used the actual extension, including trusted keyboard shortcuts, the visual picker, the rate field, untrusted DOM events, Escape and the browser stop command.

Two regression tests now remove an error bar and hide an active toolbar. Both leave no scheduled actions or maintenance interval. All 11 session/protocol tests passed. A first Firefox uninstall stopped playback immediately but left a nonfunctional bar in page DOM. The follow-up used a browser-owned expiry on the shadow layer and confirmed a cleared visual state and no more events. Chromium also stopped and removed the layer on runtime reload. Chromium's unpacked reload requires Developer mode in the temporary profile. Manual restart succeeded with that setting.

The original popup layout passed core interactions but clipped the limited-run target controls. The adjusted version passed both installed UI paths. Real file transfer through native GTK choosers used a new temporary directory for each run. Both imports replayed point A at approximately 23 CPS. The initial tests checked labels in visual captures. An automated color check needed the image's virtual-canvas offset reset before reading a pixel.

In Chromium the browser worker disappeared from the target list without interrupting the active tab. The stop shortcut woke the coordinator. Firefox continued through a 36-second idle period and stopped by shortcut. Its event page was not instrumented. Both engines paused on a real visibility change, remained paused on return and stopped on pushState, hash changes, navigation and refresh. Tests use direct CDP for native Chromium focus because Playwright normally forces an active document. Firefox uses WebDriver BiDi and native input.

96 tests passed before the hybrid scheduler pilot, including new checks for timer cancellation and a sub-millisecond remainder. The pilot recorded 14 rates across the two engines. Delivered CPS varied at the high end. Escape always preceded or coincided with the observed teardown and the lab received no further events.

The first 90 Chromium UI scans identified 30 occurrences of one accessible-name mismatch on the statistics button. The button now exposes its visible metric labels and values. The footer and speed-card artwork remain inside their boxes. A second 90-scan run passed at 394px. Gradient contrast still needs review where automated checks return incomplete. An attempted viewport-relative root narrowed the actual Chromium action despite the fixed viewport checks. The change was reverted. Real popup checks complement the DOM tests.

The coordinator and UI integration pass ran 112 tests in 10 files. V8 coverage was 85.61% statements, 78.55% branches, 83.43% functions and 87.67% lines. Core line coverage was 100%. The simulated WebExtension transport runs real validation, coordinator and library code. jsdom tests supply the missing native dialog open/close methods. Real modal presentation and file dialogs are checked separately in installed browsers. The three long sequence pilots per browser completed full cycles with the correct alternating order. Actions 50402241925 passed on 41015ae.
