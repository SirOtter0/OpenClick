# OpenClick for Windows

An autoclicker that you leave in one program while you work in another. It is under construction: the [design](../docs/superpowers/specs/2026-12-25-desktop-app-design.md) says what it will do and the [plan](../docs/superpowers/plans/2026-12-25-desktop-app.md) how it is built.

| Folder    | What it holds                                                           |
| --------- | ----------------------------------------------------------------------- |
| `engine/` | When to click, what to do when it cannot, and what is remembered. Rust. |
| `shared/` | What the engine and the panel have to agree on.                         |

```bash
cd desktop
cargo test -p engine --locked
```
