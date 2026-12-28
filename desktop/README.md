# OpenClick for Windows

An autoclicker that you leave in one program while you work in another. The [user guide](../docs/desktop/USER_GUIDE.md) says how to use it, and it comes from the [Microsoft Store](https://apps.microsoft.com/detail/9NFZPKCSZ7P6).

| Folder    | What it holds                                                                                                                                  |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine/` | When to click, what to do when it cannot, what is remembered and what is said. Rust without a call to Windows.                                 |
| `clicks/` | The only part that talks to other programs: choosing, finding again, looking and clicking. Rust.                                               |
| `app/`    | The program: panel, icon next to the clock, shortcuts, notices and installer. Rust with [Tauri](https://tauri.app).                            |
| `panel/`  | What the person sees. TypeScript, with the words and values of the extension from `src/`.                                                      |
| `shared/` | What several parts have to agree on: words, names of programs, test cases and the digests of the packages of the extension.                    |
| `store/`  | The package for the Microsoft Store: its manifest, its pictures and the script that puts it together. See [its kit](../docs/desktop/STORE.md). |
| `check/`  | A person made of code that uses the program on a real Windows desktop, in browsers, Electron, Windows Forms and WPF.                           |

The [design](../docs/superpowers/specs/2026-12-25-desktop-app-design.md) says what it does and why, and the [architecture](../docs/ARCHITECTURE.md#openclick-for-windows) how the parts work together.

## Test on any system

```bash
pnpm install --frozen-lockfile
pnpm --dir desktop install --frozen-lockfile
pnpm prepare:types
node node_modules/vitest/vitest.mjs run --config desktop/panel/vite.config.ts
node node_modules/vite/bin/vite.js build --config desktop/panel/vite.config.ts
node desktop/panel/tests/panel.mjs
cd desktop
cargo test --package engine --locked
```

`panel.mjs` opens the panel in a browser. Set `CHROMIUM_BIN` to a Chromium, or `CHECK_BROWSER=msedge` on Windows.

## Build and check on Windows

It needs Node.js 24.22.3, pnpm 11.25.0, [Rust](https://rustup.rs) and the C++ build tools of Visual Studio. Build the panel first, because the program contains it.

```bash
cd desktop
cargo build --locked --release --package openclick
cargo build --locked --release --package clicks --examples
node installer.mjs
```

The program is `target/release/OpenClick.exe`, and the installer lies in `dist/`. `node store/package.mjs target/release/OpenClick.exe` puts the package for the Microsoft Store in `store/dist/`. It needs the Windows SDK. For a file like the one of a release, use the flags in [desktop.yml](../.github/workflows/desktop.yml), which also shows how the checks run.

The checks move the pointer, press keys and change settings of Windows. All of them except `run.mjs` and `several.mjs` also delete the profiles of OpenClick. Run them on a machine that you can throw away, never on your own.
