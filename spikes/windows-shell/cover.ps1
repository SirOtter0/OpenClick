# A window that covers the page, with the border style that is asked for.
param([string]$Style, [int]$W)
Add-Type -AssemblyName System.Windows.Forms
$form = New-Object Windows.Forms.Form
$form.Text = 'OpenClick check cover'
$form.StartPosition = 'Manual'
$form.FormBorderStyle = $Style
$form.SetBounds(-10, 0, $W, 640)
[void]$form.ShowDialog()
