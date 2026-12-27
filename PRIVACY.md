# OpenClick privacy policy

**Extension 1.2.0 and OpenClick for Windows 0.1.0 · 27 December 2026**

OpenClick comes from SirOtter0 and OpenClick contributors. It is a browser extension and a program for Windows. Neither of them has an account, ads, analytics, tracking identifiers, telemetry, a subscription service, remote code or an application server. The first sections are about the extension. [OpenClick for Windows](#openclick-for-windows) has its own.

The single purpose of the extension is to send user-configured synthetic mouse actions to a page the user authorizes.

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

## OpenClick for Windows

OpenClick for Windows clicks a button or a point that you choose in another program or, if you turn that on, wherever your pointer is. It works only on your computer.

| Data                                                                                                                                                  | Purpose                                                     | Retention                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Names of profiles, speeds, limits, steps, language, theme and shortcuts                                                                               | Restore your configuration                                  | One file in your Windows account until you change it or remove it with the program |
| For each target: file name of the program such as `chrome.exe`, kind and size of the window, the point, and type, identifier and place of the control | Find the target again                                       | In the same file                                                                   |
| Address of the page in a browser, up to the `#`                                                                                                       | Notice that the page has changed, and then wait             | In memory only while the target is in use. It is never shown or saved              |
| Place of the pointer, the window under it, and whether a mouse button or Ctrl, Alt, Shift or Win is held, while the clicks follow the pointer         | Click there, and wait while you use the mouse or a shortcut | In memory, until the run ends                                                      |
| Place of the pointer and the keys Enter, Esc and arrows while you choose a target                                                                     | Mark what you would choose                                  | In memory, until you have chosen or cancelled                                      |

It asks other programs only for the type, identifier, place and size of controls and whether they can be used. It does not read texts or window titles, takes no pictures of the screen, never types and does not listen to what you write. Windows tells it only when somebody presses the shortcuts of OpenClick. It keeps no history and writes no log.

**Connections.** The program makes none, and nothing about you reaches the developer. These parts belong to Microsoft:

- The panel is drawn by WebView2, a part of Windows. It can send Microsoft the diagnostic data that your Windows settings allow, as in any other program that uses it. The panel shows only files of OpenClick, and with the panel closed WebView2 does not run. Its working files are in a folder of OpenClick in your account.
- If WebView2 is missing, the installer downloads it from Microsoft.
- With OpenClick from the Microsoft Store, the store installs and updates it. Microsoft shows its developer how many people have installed it and, from computers whose owner allows optional diagnostic data, reports about crashes. OpenClick itself adds nothing to that. The [privacy statement of Microsoft](https://privacy.microsoft.com/privacystatement) applies to the store.

The program that you choose receives the clicks and can react to them as to yours, for example by sending something over the internet. Use OpenClick only where you may.

To remove everything, uninstall OpenClick. If you installed it with the file from the releases, also tick **Delete the application data**. Without that, your profiles stay in `%APPDATA%\io.github.sirotter0.openclick`. With the version from the Microsoft Store, Windows always removes them together with the program.

## Contact and changes

For a question about privacy, open an [issue](https://github.com/SirOtter0/OpenClick/issues). Issues are public. Include no credentials, sensitive page captures or unredacted profiles. For anything confidential use the private form in the [security policy](SECURITY.md). Any change to the data flow requires an updated policy and browser declarations before distribution. A store listing also needs its own support contact and policy address from the owner.
