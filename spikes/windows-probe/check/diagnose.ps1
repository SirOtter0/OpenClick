# Temporary: finds out why the probe ends before it writes a result.
param([string]$Probe)
$here = Split-Path $MyInvocation.MyCommand.Path
$notes = Start-Process powershell.exe -PassThru -ArgumentList '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', "$here/window.ps1", '-Kind', 'winforms', '-Title', 'target', '-Out', "$env:TEMP/target.txt", '-X', 0, '-Y', 0, '-W', 520, '-H', 560
Start-Sleep 5
function Try-Probe([string]$name, [string]$program, [string[]]$more) {
  $out = "$env:TEMP/$name.json"
  Remove-Item $out -ErrorAction SilentlyContinue
  $run = Start-Process $program -PassThru -Wait -NoNewWindow -ArgumentList (@('--cli', '--at', 260, 400, '--out', $out) + $more)
  Write-Output ("{0}: exit {1:x}" -f $name, $run.ExitCode)
  if (Test-Path $out) { Get-Content $out }
}
Try-Probe 'gnu-describe' $Probe @()
Push-Location "$here/.."
rustup toolchain install 1.101.0 --profile minimal --target x86_64-pc-windows-msvc 2>&1 | Select-Object -Last 1
$env:RUSTFLAGS = '-C target-feature=+crt-static'
cargo build --release --locked --target x86_64-pc-windows-msvc 2>&1 | Select-Object -Last 2
Pop-Location
$other = Resolve-Path "$here/../target/x86_64-pc-windows-msvc/release/probador.exe"
Try-Probe 'msvc-describe' $other @()
Try-Probe 'msvc-clicks' $other @('--method', 'a', '--count', 5, '--every', 100)
Get-Content "$env:TEMP/target.txt"
$debugger = 'C:\Program Files (x86)\Windows Kits\10\Debuggers\x64\cdb.exe'
Write-Output "debugger: $(Test-Path $debugger)"
if (Test-Path $debugger) {
  & $debugger -g -G -c 'r; u @rip L3; kb 30; lm; q' $Probe --cli --at 260 400 --out "$env:TEMP/debug.json" 2>&1 | Select-Object -Last 90
}
Stop-Process $notes
