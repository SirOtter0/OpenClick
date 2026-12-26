# OpenClick engineering guide

Only the owner decides on visibility. Never publish packages, change visibility, enroll in a store, or sign a release without the owner's explicit instruction. Check the remote identity and visibility before pushing. Treat everything you commit as public: no credentials, personal data, private pages or local paths. Preserve history and existing edits. Use small descriptive commits.

Start by reading docs/ROADMAP.md, docs/PROGRESS.md, docs/DECISIONS.md, docs/KNOWN_ISSUES.md and the latest Git log. Update the progress and verification records after each phase. Record blockers separately from implementation work.

- Use strict TypeScript, WXT, HTML, CSS and pinned pnpm dependencies. Keep runtime code small and locally bundled.
- Inject only in a user-authorized active tab. Keep session clocks in the document. Never self-start after navigation, update or browser restart. Stop must be available independently of the popup.
- Treat page input, persisted data, messages and imports as untrusted. Never log page content, record form input, forge trust, bypass protections, collect analytics or execute imported code.
- Changes to scheduling, targeting, recording, storage and messaging need focused regression tests. Exercise real installs against loopback fixtures only. Do not change throttling, trust or security protections for benchmarks.
- Check keyboard use, focus, layouts, EN/ES/CA strings, contrast, light and dark themes. Keep the principal technical documentation in English.
- Use the locked install and project scripts. Verify formatting, lint, type checking, tests, both packages, manifest permissions and dependency audit before release. Document actual runs and unresolved platform gaps. Never label unmeasured rates, untested behaviors, CI or signing as verified.

## OpenClick for Windows

`desktop/` holds a program with rules of its own:

- Rust decides and clicks. The panel is TypeScript without WXT. Use exact versions, both lockfiles and `--locked`. Write `unsafe` only where Windows needs it, with the reason why each block is sound.
- Click only the target that the person chose or, if they turned that on, where their pointer is. Such a click brings its window to the front, as their own would. Never move the pointer, type, take the focus in any other way, read the texts or the picture of another program, get around a protection or start alone. The icon, the shortcut, the panel and a second start of OpenClick all have to offer Stop.
- Make no connections and write no log. Never store titles, addresses or folders.
- A change that is only for Windows must leave both packages of the extension the same byte for byte.
- Check every change in the clicks on real Windows desktops with `desktop/check`, and say what was not tested.
