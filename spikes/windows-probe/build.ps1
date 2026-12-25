# Builds probador.exe with the Microsoft tools. The program needs no other files.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$cargo = if ($env:CARGO_HOME) { $env:CARGO_HOME } else { "$HOME\.cargo" }
$env:RUSTFLAGS = '-C target-feature=+crt-static -C link-arg=/Brepro ' +
  "--remap-path-prefix=$cargo=/cargo --remap-path-prefix=$PWD=/probe"
cargo build --release --locked --target x86_64-pc-windows-msvc
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$program = Resolve-Path target/x86_64-pc-windows-msvc/release/probador.exe
"$((Get-FileHash $program).Hash.ToLower())  probador.exe"
# The same file as text, so that the log alone is enough to get what the checks measured.
$packed = New-Object IO.MemoryStream
$zip = New-Object IO.Compression.GZipStream $packed, ([IO.Compression.CompressionLevel]::Optimal)
$bytes = [IO.File]::ReadAllBytes($program)
$zip.Write($bytes, 0, $bytes.Length)
$zip.Dispose()
$text = [Convert]::ToBase64String($packed.ToArray())
'::group::probador.exe.gz as text'
for ($i = 0; $i -lt $text.Length; $i += 4000) {
  'FILE probador.exe ' + $text.Substring($i, [Math]::Min(4000, $text.Length - $i))
}
'::endgroup::'
