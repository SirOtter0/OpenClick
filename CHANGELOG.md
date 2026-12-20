# Changelog

## 1.1.0 · 2026-12-20 · Private build

- Added **Across tabs** for one fixed point. Confirm each run on the original page. Ordinary starts still pause when the tab is hidden.
- Added a shared BG badge, live status and a stop control in other tabs. The browser stop command also stops the original point after background worker suspension.
- Bound each approved run to the original document and element. Navigation, loss of the element or a changed hit stops delivery. No new permissions or profile schema changes. The browser can slow or suspend hidden pages.

## 1.0.0 · 2026-12-20 · Private build

### Added

- On-demand Chromium and Firefox Manifest V3 extensions with a per-document scheduler, count and time budgets, independent pause, resume, stop and emergency controls.
- Left, right, middle and double synthetic actions. Document points, last-pointer tracking and identity-checked elements with visual picking and explicit review.
- Multiple targets, editable click and wait steps, per-step timing, finite and unlimited loops, and an explicit mouse recorder.
- Local profiles, schema migration, a local JSON review tab with explicit approval and validated import and export, system/light/dark preferences and English, Spanish and Catalan UI.
- Live dispatch statistics, a local event lab, clock and protocol tests, installed-browser workflows, timing evidence and private build artifacts.

### Changed during acceptance

- Long editors show ranges of up to 50 items, preserve edits across ranges and move keyboard focus with reordered rows. The shortcuts panel distinguishes Escape on the page from the assigned browser command.
- Browser-specific shortcut defaults avoid conflicts observed in Linux tests. Saved elements require a separate confirmation and manual start in a new document.
- Short waits use cancellable browser tasks where available. Longer delays use monotonic timer scheduling. Late slots are skipped.
- Concurrent profile changes reject stale starts and writes. Context invalidation releases listeners, including the old emergency-stop handler.
- Verified native file transfer, limited-run control placement, form exclusion, accessible metric names and visibility changes. Archive inspection includes manifests, bundled notices and reproducible sources.

No public release or store submission. See [the verification record](docs/TEST_REPORT.md), [performance](docs/PERFORMANCE.md) and [remaining limitations](docs/KNOWN_ISSUES.md).
