# OpenClick for Windows: the mouse panel and clicks at the pointer

Status: on 26 December 2026 the owner chose this panel from two prototypes and asked for clicks at the pointer. The rest of the rules below are my calls, marked as such at the end. The [Spanish version](2026-12-26-mouse-panel-design.es.md) says the same in plain words. This adds to the [first design](2026-12-25-desktop-app-design.md) and replaces the parts of it that are listed below.

## What the owner asked for

1. "Prioritize buttons or drawings that represent functions instead of pure text." Two panels made of words had failed: a form like the one of the extension, and one that was a single sentence.
2. "The autoclicker should also be able to click with the cursor directly instead of a point, and be turned on and off with a key combination."

## The panel

### The ways to draw it

|                       | What it gives                                                                                                | What it costs                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| **1. A drawn mouse**  | The drawing is the control. A cable shows where the clicks go, and dots on it show that they go there. Calm. | Someone has to find out that the parts of the mouse can be used. |
| 2. A board of buttons | Every function has its picture and its word in sight. Nothing to find out.                                   | A full window.                                                   |
| 3. Text with controls | Exact, and the cheapest to build.                                                                            | What the owner had turned down twice.                            |

The owner picked the first one after touching both.

### What is on it

```
Galletas v            [mouse|steps] (gear)
   ______________________
  |                      |
 /x2\ L | R        +-----+------+
 |  \___|___|      | Chrome   x |
 |   10     |      |   (o)>     |
 | clicks/s |      +------------+
  \________/        [window|arrow]
 turtle ------o------------- hare
      You can cover the window.
   (try)      ( START )     (limit)
```

- **The mouse** chooses the click: its left button, its right one, the wheel, and "×2" for the double click. Its body shows the speed.
- **The cable** ends in the window that gets the clicks, with the name of its program. Without a target it hangs loose next to an empty frame. In the other mode it ends in a large pointer.
- **Two small switches.** One is for single clicks or a sequence, the other for a fixed place or the pointer.
- **The turtle and the hare** hold a slider between them and are buttons themselves.
- **Three round buttons**, each with one word below: try, start and limit. During a run they are pause, stop and details, and Stop stays where Start was, also while the run is paused.
- **The colour of the whole panel is the state.** White or navy at rest, blue while it clicks, amber while it waits or is paused.
- **A sequence** takes the place of the mouse: its steps hang on the cable as pictures with a number.
- **Settings, steps, targets and profiles** are lists of a picture, a name and a control.

Words stay where a picture would leave doubt: a name below each round button, one line of advice, and the questions. Each picture has a name for screen readers.

## Clicks at the pointer

### The ways to make them

|                                                             | What it gives                                                                                | What it costs                                                                                         |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **1. Mouse input of Windows** (`SendInput`)                 | Reaches what the person's own mouse reaches, also games that ignore the clicks for a target. | The window below the pointer comes to the front, as with any click. The person cannot type elsewhere. |
| 2. The two ways of a target, for whatever is at the pointer | The window can stay behind.                                                                  | The same programs ignore it, and only a covered window would profit, which has no pointer on it.      |

I chose the first one. The second gives nothing that a target does not already give.

### How it behaves

- **Where it clicks is part of the profile:** its targets or the pointer. With the pointer, all steps of a sequence go there too. The targets are kept and wait for the other mode.
- **A click is the button going down and up in one call.** Nothing can be dragged between the two, and a crash cannot leave a button down. OpenClick never moves the pointer.
- **It never clicks on OpenClick, on the taskbar, on the Start menu or on the desktop.** The panel, the icon and its menu can always be used to stop it. While the pointer is there the run waits, its time stands still, and the panel says where to go.
- **After that, the pointer has to rest** for 0.3 seconds before the clicks go on. So nothing is clicked on the way from the button Start to the game. This is the rule of the extension.
- **If the thing under the pointer goes away instead,** as the panel does when it is closed, nothing is clicked until the person has moved the pointer. What comes to light there could be anything, for example the button that closes the game. Only where the last click was do the clicks go on by themselves, as after a notice of Windows that came and went.
- **The person goes first.** While they hold a button of the mouse, nothing is clicked. When Ctrl, Shift, Alt or the Windows key goes down, the clicks stop for half a second, because the person may be on the way to a shortcut. A key that stays down after that belongs to the game, and the clicks go on with it.
- **Programs that run as administrator** do not take these clicks, and Windows does not say so. OpenClick waits and tells why.
- **When the screen is locked or Windows asks for permission,** the run is paused until the person resumes it.
- **No notice for an end by the limit.** The person is there and sees it.
- Speeds, limits, start delay and statistics are the same. There is no single click to try, because the pointer is on the panel then.

### On and off with the keyboard

- The second shortcut has keys from the start: **Ctrl + Shift + F7**. Stop keeps Ctrl + Shift + F8, which never starts anything. Both can be changed.
- **With the pointer** it turns the clicks on and off. Each time is a new run with its own limit. A run that is paused goes on.
- **With targets** it starts, pauses and resumes, as before.
- It begins to click when the keys of the shortcut are up again, or after two seconds if they stay down.
- **Closing the panel in this mode leaves OpenClick next to the clock,** because the shortcut would not work otherwise. A notice says so the first time, and **Exit** in the menu of the icon ends it. In the other mode closing the panel with nothing running still ends the program.

## What it replaces in the first design

- "Following the real pointer" is no longer left out. Goal 1 holds for targets.
- The second shortcut has keys from the start.
- Closing the panel with nothing running ends the program only while the profile clicks on targets.
- "The keyboard is never watched" becomes: OpenClick looks whether Ctrl, Shift, Alt, the Windows key or a button of the mouse is down, only while it clicks at the pointer, and keeps nothing of it.
- The pictures and the layout of the panel.

## How it is checked

The rules about resting, keys and waiting live in the engine and are tested without Windows. On real Windows desktops, a second program plays the person: it moves the pointer, holds keys and buttons, and presses the shortcuts. Pages and programs count what arrives in Chrome, Edge, Firefox, Electron, Windows Forms and WPF.

Not checked: games with an engine of their own, games in full screen, touch and pen.

## What the owner decided, and what I did

The owner: the panel with the mouse, pictures and buttons before text, clicks at the pointer as an option, and one key combination to turn it on and off.

My calls: Ctrl + Shift + F7, a new run each time, waiting over OpenClick and the taskbar, the rest of 0.3 seconds, the half second for keys, staying next to the clock in this mode, and the pause after a locked screen.
