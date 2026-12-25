# Changelog

OpenClick is not in a browser store. The dates below are those of the tested builds. See [the verification record](docs/TEST_REPORT.md), [performance](docs/PERFORMANCE.md) and [remaining limitations](docs/KNOWN_ISSUES.md).

## 1.2.0 · 2026-12-25

An audit of the whole extension in five browser versions. Permissions and the profile format are the same. Back up your profiles before you replace a temporary Firefox copy.

### Added

- Click, select and record inside components with an open shadow tree.
- The page controls stay above full-screen content and page dialogs, move aside when they cover a target and keep the keyboard focus.
- Clear messages for a page that is still loading or does not answer, with a **Stop** that never waits for the page.
- Community files for a public repository, dependency updates and stricter package checks.

### Fixed

- **Nothing is clicked on the way to the target.** With **Follow cursor**, a start or a resume in the panel waits until the pointer rests on the page.
- **A run ends when the page starts to leave.** A slow link in Chromium received the same click again and again and never opened. A link to `#` or to the current address no longer ends a run.
- A run survives a frame that navigates, new history entries and a page that blocks its own thread for a while.
- A page that does not answer can no longer freeze the panel. A command that waited too long expires. A late one never starts anything.
- A double click on the picker or on the page controls no longer reaches the page below them. **Enter** held on a control presses it once.
- Icons hidden from screen readers, transparent switches, pages deeper than 64 levels and unusual element names are valid targets.
- A click that cannot be replayed is left out of a recording with a notice. Before, it ended the recording.
- An SVG or XML document that is open on its own is refused from the beginning.
- A storage failure no longer offers to replace the saved profiles. Unreadable data can be saved to a file before a reset.
- Below 1 CPS the speed buttons move by one digit. Before, **−** went straight to one click a day.
- Every control is visible in high-contrast mode, and the panel keeps the keyboard position when it redraws.

### Security

- Seven advisories in development dependencies are resolved. None of them was part of the extension.
- The package inspection rejects more ways to reach the network, run code or insert markup.

### Compatibility

- Version 1.1.0 rejects a profile or a library with a target deeper than 64 levels or with an element name that it does not know. All others work in both directions.

## 1.1.0 · 2026-12-20

- Added **Across tabs** for one fixed point. Confirm each run on the original page. Ordinary starts still pause when the tab is hidden.
- Added a shared BG badge, live status and a stop control in other tabs. The browser stop command also stops the original point after background worker suspension.
- Bound each approved run to the original document and element. Navigation, loss of the element or a changed hit stops delivery. No new permissions or profile schema changes. The browser can slow or suspend hidden pages.

## 1.0.0 · 2026-12-20

### Added

- On-demand Chromium and Firefox Manifest V3 extensions with a per-document scheduler, count and time budgets, independent pause, resume, stop and emergency controls.
- Left, right, middle and double synthetic actions. Document points, last-pointer tracking and identity-checked elements with visual picking and explicit review.
- Multiple targets, editable click and wait steps, per-step timing, finite and unlimited loops, and an explicit mouse recorder.
- Local profiles, schema migration, a local JSON review tab with explicit approval and validated import and export, system/light/dark preferences and English, Spanish and Catalan UI.
- Live dispatch statistics, a local event lab, clock and protocol tests, installed-browser workflows, timing evidence and build artifacts.

### Changed during acceptance

- Long editors show ranges of up to 50 items, preserve edits across ranges and move keyboard focus with reordered rows. The shortcuts panel distinguishes Escape on the page from the assigned browser command.
- Browser-specific shortcut defaults avoid conflicts observed in Linux tests. Saved elements require a separate confirmation and manual start in a new document.
- Short waits use cancellable browser tasks where available. Longer delays use monotonic timer scheduling. Late slots are skipped.
- Concurrent profile changes reject stale starts and writes. Context invalidation releases listeners, including the old emergency-stop handler.
- Verified native file transfer, limited-run control placement, form exclusion, accessible metric names and visibility changes. Archive inspection includes manifests, bundled notices and reproducible sources.
