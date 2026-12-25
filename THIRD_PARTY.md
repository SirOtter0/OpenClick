# Third-party notices

OpenClick's own source, product mark and interface icons are covered by the [MIT license](LICENSE). The following notices travel with both extension archives.

| Material                                                          | Origin                                                                             | License and included notice                                                       |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Browser API shim and entry point helpers bundled during the build | [WXT](https://github.com/wxt-dev/wxt) 0.21.5 and @wxt-dev/browser 0.3.10           | [MIT, Aaron](public/licenses/WXT.txt)                                             |
| Geist variable Latin normal, locally packaged WOFF2               | [Geist](https://github.com/vercel/geist-font) via @fontsource-variable/geist 5.3.1 | [SIL Open Font License 1.1, The Geist Project Authors](public/licenses/Geist.txt) |
| OpenClick code and artwork                                        | SirOtter0 and OpenClick contributors                                               | [MIT](public/licenses/OpenClick.txt)                                              |

The browser loads the packaged JavaScript, CSS, font, translations and PNGs. There is no runtime dependency installation or remote font request. The license of the font remains in force independently of the source license.

## Inventory

The exact resolutions and integrity values are in [pnpm-lock.yaml](pnpm-lock.yaml). All direct package-manager dependencies are development dependencies. Only the materials listed above are intended for inclusion in the extension itself. Build tooling, browser test drivers and test browsers do not ship to the user. The patch in `patches/` restores six exports of one of these tools, domutils, and stays under its BSD-2-Clause license.

After a frozen install, `pnpm inventory` writes `dist/dependencies.json` with the platform, lockfile SHA-256, direct dependency flags, package versions and declared license expressions reported by pnpm. `pnpm package` includes the inventory next to the unsigned archives. Native optional packages can differ on other platforms. Check upstream package notices before redistributing any tool itself.

The lab also uses an operating system, browsers, fonts, Xvfb, xdotool, ImageMagick, xwininfo and Tesseract installed on the test host. The optional icon generation step uses librsvg. None is needed by an installed copy of OpenClick.
