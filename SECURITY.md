# Security policy

## Supported scope

| Version               | Security fixes                 |
| --------------------- | ------------------------------ |
| 1.2.x and `main`      | Yes                            |
| 1.1.x, 1.0.x or older | No. Update to the latest build |

Reports are evaluated against the latest revision of `main`. OpenClick is not in a browser store. A copy from another source may be modified and is outside this policy.

## Report privately

Use [Security → Report a vulnerability](https://github.com/SirOtter0/OpenClick/security/advisories/new). Only you and the maintainer can read that report. If GitHub does not offer the form, open an issue that asks for a private channel and says nothing else. Never describe the problem in a public issue or share an unredacted export.

Include the version or commit, operating system, browser build, expected behavior, actual impact and minimal steps using an isolated local page. A redacted test profile or a small self-contained fixture can help. Do not send passwords, account tokens, personal browsing data or production screenshots. No automated testing against other people's sites is authorized.

An inability to stop, unrequested playback, execution on the wrong page, exposure of recorded data or an unexpected permission change should block distribution until assessed. Stop the run, close the affected tab if necessary and disable the extension while investigating.

## Maintainer response

1. Reproduce in a disposable profile on loopback and assess scope and severity.
2. Keep the report and the fix private while the issue is open. Only the owner publishes an advisory or an update.
3. Add a regression test, review adjacent trust boundaries, rebuild both packages and verify the resulting hashes. Repeat the affected native-browser checks.
4. Answer in the private report. Publish the resolution and the remaining limits with the fixed version. Credit the reporter only with their consent.

OpenClick is maintained in free time. There is no fixed response time and no reward program.

See the [technical review](docs/SECURITY.md), [privacy policy](PRIVACY.md) and [release gates](docs/RELEASE_CHECKLIST.md).
