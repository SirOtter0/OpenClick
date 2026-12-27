# Using OpenClick for Windows

OpenClick for Windows clicks a button or a point in one program while you work in another. Your mouse and your keyboard stay free, and the window that gets the clicks can lie behind others. It can also click wherever your pointer is, and a shortcut turns that on and off.

It is a program of its own. The [browser extension](../USER_GUIDE.md) works without it, and each of them keeps its own profiles.

- [Install](#install) · [The panel](#the-panel) · [Leave it on a game](#leave-it-on-a-game) · [Click where the pointer is](#click-where-the-pointer-is) · [Stop](#stop)
- [What to do with the window](#what-to-do-with-the-window) · [When it waits or pauses](#when-it-waits-or-pauses) · [After a restart](#after-a-restart)
- [Speed and limits](#speed-and-limits) · [Several targets and sequences](#several-targets-and-sequences) · [Profiles, settings and shortcuts](#profiles-settings-and-shortcuts)
- [Good to know](#good-to-know) · [Remove it](#remove-it)

## Install

You need Windows 11 or Windows 10 (22H2), 64 bit.

1. Download `OpenClick-0.1.0-windows-x64-setup.exe` from the [releases](https://github.com/SirOtter0/OpenClick/releases). To check the file, compare the result of `Get-FileHash .\OpenClick-0.1.0-windows-x64-setup.exe` in PowerShell with `SHA256SUMS`.
2. Open it. The file has no signature, so Windows can show a warning. If the file comes from the releases of this project and its hash is right, choose **More info → Run anyway**. If your antivirus blocks it, do not turn the antivirus off. Tell us in an [issue](https://github.com/SirOtter0/OpenClick/issues).
   On some computers with Windows 11 **Smart App Control** blocks programs without a signature and offers no **Run anyway**. Windows allows no exception for a single program, so this file cannot run there while that protection is on ([what Microsoft says about it](https://support.microsoft.com/windows/smart-app-control-faq-285ea03d-fa88-4d56-882e-6698afdb7003)).
3. Follow the steps. It installs only for you and asks for no administrator rights. The panel needs Microsoft WebView2, which is part of Windows 11. If it is missing, the installer downloads it from Microsoft.

To update, open the installer of the new version. It closes OpenClick, which also ends a run, and keeps your profiles.

## The panel

The panel is a mouse that is plugged into the window that gets its clicks. The parts of the drawing are the controls:

| Part                      | What it does                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| Buttons and wheel         | Choose the left, the right or the middle click. **×2** makes it a double click               |
| Number on its back        | The speed. Select it to type another one, or move the slider between the turtle and the hare |
| Window at the other end   | Where it clicks. Select it to choose another place                                           |
| Switch below the window   | **On a fixed place** or **Where the pointer is**                                             |
| Three buttons at the foot | **Try**, **Start** and **No limit**, which sets when it stops                                |
| At the top                | The profile, once you have more than one, clicks or a sequence, and **Settings**             |

Rest the pointer on a picture to read what it is for. While OpenClick clicks, the panel is blue and shows the count. When something keeps it from clicking, it is yellow and says why.

## Leave it on a game

1. Open the game in a window of its own and open OpenClick.
2. Select **Choose where**. The panel hides, and a blue frame shows what would be clicked. A label names it, for example **Google Chrome · Button**. Click it, and the panel comes back. The game does not notice that click. **Esc** cancels. With the keyboard, move the pointer with the arrows, or faster with **Shift**, and choose with **Enter**.
3. Select **Try**. OpenClick sends one click. If nothing happens in the game, select **Nothing happened?** below **Did the click count?** and OpenClick tries another way.
4. Set the click, the speed and when it stops, and select **Start**.
5. Close the panel. OpenClick keeps clicking, and its icon stays next to the clock. Windows may keep that icon behind the arrow **^**. Now cover the game with other windows and go on with your work.

Open the panel again by clicking the icon or by opening OpenClick once more. It shows the clicks and the time, and **Details** has the real speed.

## Click where the pointer is

1. Below the window, change to **Where the pointer is**. There is nothing to choose, and the drawing shows a pointer instead of the window.
2. Take the pointer to where you want to click and press **Ctrl + Shift + F7**. Press the same keys again to turn it off. **Shortcut** changes them.

You can also select **Start** in the panel and take the pointer there. The first click comes once the pointer has rested for a moment, so nothing is clicked on the way.

- **These are clicks of your real mouse**, in any program and wherever the pointer goes. A click brings a window to the front, as your own would, so in this mode you cannot work in another window. For that, choose a fixed place.
- **It never clicks** on OpenClick itself, the taskbar, the Start menu or the desktop. It waits there, and goes on when the pointer leaves.
- **Close the panel** and OpenClick waits next to the clock for its shortcut. **Exit** in the menu of the icon ends it.
- It pauses when the screen is locked. In a program that runs as administrator it cannot click, and says so.
- **Ctrl + Shift + F8** stops it here too.

## Stop

| Where                  | How                                                                |
| ---------------------- | ------------------------------------------------------------------ |
| In any program         | Press **Ctrl + Shift + F8**. You can choose other keys in Settings |
| Icon next to the clock | Right-click it and choose **Stop**. **Pause** is there too         |
| Panel                  | Select **Stop** or press **Esc**                                   |
| Start menu or desktop  | Open OpenClick again. The panel comes to the front with **Stop**   |

A click that is already on its way can still arrive. **Exit** in the menu of the icon stops and closes everything.

OpenClick never starts a run by itself: not with Windows, not after an update and not after a crash. If you close the panel while nothing runs, the program ends. Only where the clicks follow the pointer does it stay next to the clock, so that its shortcut works.

## What to do with the window

On a fixed place there are two ways to click. OpenClick chooses one, and a line in the panel says what it means for the window.

- **Press the control.** OpenClick asks Windows to press the button, as a screen reader does. It works in windows that nobody can see, except in Edge. It always presses the middle of the button, and only as a left click.
- **Click on the point.** OpenClick sends the click to an exact point of the window. Drawn games, right clicks, middle clicks and double clicks need this way.

| The panel says                        | When                                                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| You can cover or minimize the window. | It presses a control, or clicks a point in Firefox                                                                 |
| Keep part of the window in sight.     | It clicks a point in Chrome, Edge or a program made with them, as on Steam. In Edge also when it presses a control |
| Keep the chosen point in sight.       | It clicks a point in any other program                                                                             |

To change the way by hand, open **Settings → Targets**, select the target and use **How to click**.

Edge puts a page to sleep that nobody can see, also when other windows cover it completely. A strip of the game at the side is enough to keep it awake. Chrome can do the same while the computer saves energy on battery.

If you press the button of a game in a browser, give the game a window of its own. A tab behind another one works in Chrome and Firefox, but browsers can put such pages to sleep to save energy.

## When it waits or pauses

While it waits or is paused, the clock stops too. Clicks that were not sent are never made up for. If this lasts more than ten seconds, a silent notice says why.

| What happens                                               | What OpenClick does                                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| The window has to be in sight and is not                   | Waits, and goes on when you show it                                                                           |
| Nobody can see the page in Edge                            | Waits, and goes on some seconds after a part of it is in sight again                                          |
| The game loads again or hides the button                   | Waits and looks for the button. Some browsers show it again only when you look at the window for a moment     |
| The button is disabled                                     | Leaves that click out. When a game enables and disables its button often, a click can get lost at each change |
| The program hangs                                          | Waits until it answers                                                                                        |
| The window gets another size, and OpenClick clicks a point | Pauses. Select **Resume**. OpenClick marks the place in the new window and asks whether it is right           |
| The computer slept                                         | Pauses until you select **Resume**                                                                            |
| The pointer is on OpenClick, the taskbar or the desktop    | Waits until the pointer is somewhere else. Only where the clicks follow the pointer                           |
| The screen is locked, or Windows asks for permission       | Pauses until you select **Resume**. Only where the clicks follow the pointer                                  |
| You close the program                                      | Ends                                                                                                          |

## After a restart

OpenClick remembers the program, the kind of window and the button, but never the title or the address of a page. After you restart it, the game or the computer, the first **Start** shows the game with a frame around the target and asks **Is this your target?** Nothing is clicked before you select **Yes**. If the same game is open twice, **Another window** shows the next one.

If OpenClick says that it cannot find the target, show the window of the game and select **Start** again, or choose the target once more.

## Speed and limits

- Move the slider, or select the number on the mouse and type the clicks per second or the seconds between two clicks, from one click a day up to 100 a second. It starts with 10. Above 40 the panel reminds you that some games ignore clicks that come so fast.
- **No limit** sets when it stops: when you stop it, after a number of clicks or after some minutes.
- **Settings → Wait at the start** waits some seconds before the first click.
- A double click needs time. When you choose it, OpenClick slows down to one a second. You can make it faster again, but then some programs see one long chain of clicks.
- If the computer is too busy, a late click is left out. OpenClick never sends several at once to catch up.

## Several targets and sequences

**Settings → Targets → Add another** adds a target, also in another program. OpenClick clicks them in the order of the list. Each one can have a type of click and a speed of its own, and **Try** tests it alone. If one target has to wait, all of them wait.

The switch at the top changes from clicks to a **Sequence**. **Steps** joins clicks and waits, and they run once, several times or until you stop them. A sequence can also click where the pointer is.

## Profiles, settings and shortcuts

- **Profiles** keeps several configurations. You can create, choose, rename, duplicate and delete them. A profile of the extension does not work here, because its targets are parts of web pages.
- **Settings** has the language (English, Spanish or Catalan), the colors and the wait at the start. Without a choice, language and colors follow Windows.
- The first two rows of **Settings** change the keys for **Stop**, at first Ctrl + Shift + F8, and for **Start and pause**, at first Ctrl + Shift + F7. Where the clicks follow the pointer, the second ones turn it on and off. They work in every program while OpenClick is open. If another program already uses the keys, the panel says so. Keys that many programs need, such as Ctrl + C, are not accepted.

## Good to know

- **Online games.** Many of them forbid autoclickers and can close your account. OpenClick does nothing to get around that. Games that read the real mouse do not react to clicks on a fixed place. Those where the pointer is can work there, but some games refuse them too.
- **Typing in the game.** Pause before you type in the page of the game itself. Each click takes the cursor away from the text. In other windows and other tabs you can type as usual.
- **Sound.** A game can play a sound for every click, also while you do not see it. Turn it down in the game.
- **The counter** shows the clicks that the program has accepted from Windows. The game can still ignore them.
- **A page takes** a pressed control for a click of its user, as with a screen reader. That is how Windows works, not a trick. It can still see that the clicks come at an even pace and that no pointer moves.
- **Programs that run as administrator** cannot be chosen, because OpenClick has only your rights.
- **Pages with thousands of parts.** While OpenClick is used, a browser keeps a list of its controls up to date, which costs some processor time on very large pages.

More in the [known limits](../KNOWN_ISSUES.md#openclick-for-windows), the [test report](TEST_REPORT.md) and the [privacy policy](../../PRIVACY.md#openclick-for-windows).

## Remove it

Open **Settings → Apps → Installed apps** in Windows, find OpenClick and choose **Uninstall**. Your profiles and settings stay on the computer unless you tick **Delete the application data**. With the version from the Microsoft Store, Windows always deletes them too.
