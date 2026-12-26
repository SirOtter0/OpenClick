# Third-party notices

OpenClick's own source, product mark and interface icons are covered by the [MIT license](LICENSE). The following notices travel with both extension archives.

| Material                                                          | Origin                                                                             | License and included notice                                                       |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Browser API shim and entry point helpers bundled during the build | [WXT](https://github.com/wxt-dev/wxt) 0.21.5 and @wxt-dev/browser 0.3.10           | [MIT, Aaron](public/licenses/WXT.txt)                                             |
| Geist variable Latin normal, locally packaged WOFF2               | [Geist](https://github.com/vercel/geist-font) via @fontsource-variable/geist 5.3.1 | [SIL Open Font License 1.1, The Geist Project Authors](public/licenses/Geist.txt) |
| OpenClick code and artwork                                        | SirOtter0 and OpenClick contributors                                               | [MIT](public/licenses/OpenClick.txt)                                              |

The browser loads the packaged JavaScript, CSS, font, translations and PNGs. There is no runtime dependency installation or remote font request. The license of the font remains in force independently of the source license.

## OpenClick for Windows

The installer of the Windows program puts `LICENSES.txt` next to it. It holds the license of OpenClick and the notices of everything that the program contains. [licenses.mjs](desktop/licenses.mjs) writes it from the packages that are really linked, and stops the build if one of them has no known text.

| Material                                                         | Origin                                                                                                                 | License                                                                     |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [Tauri](https://github.com/tauri-apps/tauri) and 180 more crates | crates.io, exact versions in [Cargo.lock](desktop/Cargo.lock)                                                          | MIT, Apache-2.0 and others that allow the same. All texts in `LICENSES.txt` |
| Rust standard library                                            | [Rust](https://www.rust-lang.org) 1.101.0                                                                              | MIT or Apache-2.0, with its own notices                                     |
| Loader of WebView2                                               | Microsoft, in the crate `webview2-com-sys`                                                                             | BSD-3-Clause                                                                |
| Familjen Grotesk variable Latin normal, locally packaged WOFF2   | [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk) via @fontsource-variable/familjen-grotesk 5.3.1 | SIL Open Font License 1.1, The Familjen Grotesk Project Authors             |
| Words and artwork                                                | As in the extension                                                                                                    | MIT                                                                         |

WebView2 itself is part of Windows and does not come with OpenClick. If it is missing, the installer gets it from Microsoft under the terms of Microsoft. The installer is made with NSIS.

## Inventory

The exact resolutions and integrity values are in [pnpm-lock.yaml](pnpm-lock.yaml). All direct package-manager dependencies are development dependencies. Only the materials listed above are intended for inclusion in the extension itself. Build tooling, browser test drivers and test browsers do not ship to the user. The patch in `patches/` restores six exports of one of these tools, domutils, and stays under its BSD-2-Clause license.

After a frozen install, `pnpm inventory` writes `dist/dependencies.json` with the platform, lockfile SHA-256, direct dependency flags, package versions and declared license expressions reported by pnpm. `pnpm package` includes the inventory next to the unsigned archives. Native optional packages can differ on other platforms. Check upstream package notices before redistributing any tool itself.

The lab also uses an operating system, browsers, fonts, Xvfb, xdotool, ImageMagick, xwininfo and Tesseract installed on the test host. The optional icon generation step uses librsvg. None is needed by an installed copy of OpenClick.
