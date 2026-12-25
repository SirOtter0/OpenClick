# Windows probe (throwaway)

This folder answers one question before a desktop version of OpenClick is designed: does a Windows program react to clicks that are sent to its window while the person works somewhere else?

It is not part of OpenClick, it is not published, and it is removed when the question is answered. Nothing in the extension depends on it.

## What it does

`probador.exe` has a small Spanish panel. The person points at a place in a program, and the probe sends ten clicks at a time to that place in three situations (in plain sight, covered by another window, minimized) and in two ways:

- **A, messages:** mouse messages addressed to that window only.
- **B, accessibility:** the default action of the control, as a screen reader would call it.

It never moves the pointer, asks for no elevation, installs nothing, uses no network and does not try to pass as hardware input. The report that it copies has the name of the program file and no window titles.

## Build and check

`build.ps1` builds it with the Microsoft tools. `check/run.mjs` measures it on a Windows desktop against pages served by the same computer and small test windows. The workflow `windows-probe.yml` does both.

A build on Linux with GNU ld 2.41 starts under Wine but not on Windows: the linker writes base relocations for offsets of thread-local data, so every load at another address breaks the program. Do not use it.
