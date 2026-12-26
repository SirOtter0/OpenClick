OpenClick for Windows clicks a button or a point in one program while you work in another. Your mouse and your keyboard stay free, and the window that gets the clicks can lie behind others. It can also click wherever your pointer is. It runs entirely on your computer: no account, no analytics and no connections.

This is the first version. It needs Windows 11 or Windows 10 (22H2), 64 bit. [Guía en español](https://github.com/SirOtter0/OpenClick/blob/desktop-v0.1.0/README.es.md#openclick-para-windows) · [Guia en català](https://github.com/SirOtter0/OpenClick/blob/desktop-v0.1.0/README.ca.md#openclick-per-al-windows)

## Install

1. Download `OpenClick-0.1.0-windows-x64-setup.exe` and open it. It installs only for you and asks for no administrator rights.
2. The file has no signature, so Windows can show a warning. In PowerShell compare `Get-FileHash .\OpenClick-0.1.0-windows-x64-setup.exe` with `SHA256SUMS`. If both are the same, choose **More info → Run anyway**. If your antivirus blocks it, leave the antivirus on and open an [issue](https://github.com/SirOtter0/OpenClick/issues). Smart App Control, a protection that some computers with Windows 11 have on, blocks programs without a signature. [OpenClick cannot run there](https://github.com/SirOtter0/OpenClick/blob/desktop-v0.1.0/docs/desktop/USER_GUIDE.md#install).
3. Open your game in a window of its own. In OpenClick select **Choose where**, click the button of the game and test it with **Try**. Then select **Start** and close the panel.

Stop it in any program with **Ctrl + Shift + F8**, or with the icon next to the clock.

To click where your pointer is, change the switch below the drawn window. **Ctrl + Shift + F7** then turns the clicks on and off.

The [user guide](https://github.com/SirOtter0/OpenClick/blob/desktop-v0.1.0/docs/desktop/USER_GUIDE.md) explains every function, and the [changelog](https://github.com/SirOtter0/OpenClick/blob/desktop-v0.1.0/desktop/CHANGELOG.md) what this version has. The [browser extension](https://github.com/SirOtter0/OpenClick/releases/tag/v1.2.0) is a separate download.

## Good to know

- Use it only where you are allowed to. Many online games forbid autoclickers. Games that read the real mouse do not react to clicks on a fixed place.
- The panel says whether you can cover or minimize your target. In Edge a strip of the page has to stay in sight.
- It never starts by itself and does not update itself.
- It was [tested on Windows machines](https://github.com/SirOtter0/OpenClick/blob/desktop-v0.1.0/docs/desktop/TEST_REPORT.md) in Chrome, Edge, Firefox, Electron, Windows Forms and WPF. The report also lists what nobody has tested yet.
- Read the [known limits](https://github.com/SirOtter0/OpenClick/blob/desktop-v0.1.0/docs/KNOWN_ISSUES.md#openclick-for-windows) before you report a problem.
