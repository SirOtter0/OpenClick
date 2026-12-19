# Security policy

## Supported scope

Report issues affecting the current OpenClick 1.0.x line and unreleased main. The owner evaluates reports against the latest private build. Store approval and permanent Firefox signing have separate processes.

## Report privately

Use the repository's **Security → Report a vulnerability** option if GitHub makes it available to you. Otherwise contact **SirOtter0** privately through the channel used to arrange repository access. Do not post a public issue or share an unredacted export.

Include the version or commit, operating system, browser build, expected behavior, actual impact and minimal steps using an isolated local page. A redacted test profile or a small self-contained fixture can help. Do not send passwords, account tokens, personal browsing data or production screenshots. No automated testing against other people's sites is authorized.

An inability to stop, unrequested playback, execution on the wrong page, exposure of recorded data or an unexpected permission change should block distribution until assessed. Stop the run, close the affected tab if necessary and disable the extension while investigating.

## Maintainer response

1. Reproduce in a disposable profile on loopback and assess scope and severity.
2. Keep the report and fixes private while the issue is open. Do not publish a security advisory or ship an update without owner authorization.
3. Add a regression test, review adjacent trust boundaries, rebuild both packages and verify the resulting hashes. Repeat the affected native-browser checks.
4. Inform the reporter privately through an authorized channel. Record the resolution and remaining limitations without identifying the reporter.

See the [technical review](docs/SECURITY.md), [privacy policy](PRIVACY.md) and [release gates](docs/RELEASE_CHECKLIST.md).
