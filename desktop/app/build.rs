/// All that the panel can ask for.
const COMMANDS: &[&str] = &[
    "load", "save", "status", "pick", "attempt", "answer", "act", "listen", "shortcut", "recover",
];

fn main() {
    let commands = tauri_build::AppManifest::new().commands(COMMANDS);
    let attributes = tauri_build::Attributes::new().app_manifest(commands);
    tauri_build::try_build(attributes).expect("the settings of Tauri are right");
}
