# Builds probador.exe on Linux: needs rustup and the packages of mingw-w64.
# The result does not depend on the folder: no paths and no time are written into it.
set -e
cd "$(dirname "$0")"
cargo=${CARGO_HOME:-$HOME/.cargo}
rustup=${RUSTUP_HOME:-$HOME/.rustup}
export RUSTFLAGS="-C link-arg=-Wl,--no-insert-timestamp --remap-path-prefix=$cargo=/cargo --remap-path-prefix=$PWD=/probe --remap-path-prefix=$rustup=/rustup"
cargo build --release --locked --target x86_64-pc-windows-gnu
sha256sum "${CARGO_TARGET_DIR:-target}/x86_64-pc-windows-gnu/release/probador.exe"
