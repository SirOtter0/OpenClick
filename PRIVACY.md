# OpenClick privacy policy

**Version 1.2.0 · 25 December 2026**

OpenClick is a local browser extension from SirOtter0 and OpenClick contributors. Its single purpose is to send user-configured synthetic mouse actions to a page the user authorizes. It has no account, ads, analytics, tracking identifiers, telemetry, subscription service, remote code or application server.

## What happens on your device

| Data                                                                                                                                                     | Purpose                                                                                       | Retention                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Profile and macro names you enter, selected profile, language, theme, click type, delays, limits and steps                                               | Restore your configuration                                                                    | Local extension storage until changed, reset, removed or cleared by the browser                        |
| Chosen points, tag names, child indexes and positions within elements                                                                                    | Find the intended targets and offer a visual review when the document changes                 | Local profile data, including any saved macros                                                         |
| Relative timing and eligible mouse clicks                                                                                                                | Build the macro you explicitly request                                                        | In the active document until Save or Cancel. Saved recordings become part of a profile                 |
| Last on-page pointer position, weak element references, current page location for navigation checks, session state, short-lived message IDs and counters | Execute, stop and display statistics                                                          | In memory only, scoped to the current document or extension context                                    |
| Tab number and random document and run identifiers for **Across tabs**                                                                                   | Locate the original tab for status and emergency stop even if the background component sleeps | Extension session storage, cleared on completion or stale-session cleanup and lost at browser shutdown |
| JSON you choose to import or export                                                                                                                      | Transfer a single profile                                                                     | Imported data stays in local storage. Exported files remain in the destination you choose              |

The file review tab reads the profile you choose locally. Only an explicit import sends its text to the extension’s own background component for a second validation. OpenClick does not store rejected files or filenames. Cancelling before approval discards the preview.

Opening the toolbar action or invoking a browser command grants temporary access under the browser's active-tab rules. A local script checks the DOM at selected positions. OpenClick saves no browsing history, page URL, page HTML, text content, CSS selector copied from page data, typed text, passwords, form values, screenshots or keystroke history. A key listener recognizes the emergency Escape command. The recorder accepts mouse input only while its indicator is present. It excludes form regions, editable fields, common input roles and marked private areas. A custom widget can look like an ordinary element. Avoid recording on sensitive pages.

A profile name or a pattern of positions and times can still reveal information about how you work. Avoid personal data in names. Keep exports private. Files are ordinary UTF-8 JSON with no encryption provided by OpenClick. Local storage is subject to your browser, device and backup policies. People with access to the browser profile or its exported files may be able to read those settings.

## Transmission and sharing

OpenClick does not transmit this information to the developer, a cloud service or any other recipient. It does not sell information, use it for advertising or share it for unrelated purposes. Access is limited to the requested local functionality. It uses no browser sync service. The extension's own network connections are disabled by its packaged content security policy, and the content script contains no network client.

The page you choose receives synthetic pointer and mouse events, including positions. A page may react by navigating, sending requests, modifying data or taking other actions under your existing session. These are effects of interacting with that page. Review targets and use the extension only on sites where you have permission. The browser may separately check for add-on updates, manage downloads or synchronize your files according to its own configuration.

## Your controls

- Stop at any time using the page bar, browser command, popup or Escape with the page focused. Cancel discards an unsaved recording.
- **Across tabs** requires confirmation for each run. You can stop from another tab through OpenClick or the browser stop command. The new tab needs no injected script. The session entry contains no URL or saved authorization.
- Use **Profiles** to inspect, export, reset or delete a profile. Reset the last remaining profile to remove its saved actions. Delete individual macros in **Macros**.
- Remove the extension or clear its local data through the browser to remove the library. Delete any downloads and backups separately. Refresh open documents after removal.
- Temporary Firefox installation is for testing. Back up profiles before restart or removal.

## Contact and changes

For a question about privacy, open an [issue](https://github.com/SirOtter0/OpenClick/issues). Issues are public. Include no credentials, sensitive page captures or unredacted profiles. For anything confidential use the private form in the [security policy](SECURITY.md). Any change to the data flow requires an updated policy and browser declarations before distribution. A store listing also needs its own support contact and policy address from the owner.
