use embed_manifest::{embed_manifest, new_manifest};

fn main() {
    if std::env::var_os("CARGO_CFG_WINDOWS").is_some() {
        // Defaults: modern controls, per-monitor scaling and no request for elevation.
        embed_manifest(new_manifest("OpenClick.Probador")).expect("manifest");
    }
    println!("cargo:rerun-if-changed=build.rs");
}
