//! Throwaway probe. It answers one question: does a program react to clicks that are sent
//! to its window while the user works somewhere else? It installs nothing, needs no
//! elevation, uses no network and never moves the pointer.
#![windows_subsystem = "windows"]

mod cli;
mod engine;
mod panel;
mod stage;
mod words;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().is_some_and(|first| first == "--cli") {
        std::process::exit(cli::run(&args[1..]));
    }
    panel::run();
}
