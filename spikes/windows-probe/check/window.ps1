# One window for the checks: a text box where "the user" works, or a program with a button.
param([string]$Kind, [string]$Title, [string]$Out, [int]$X, [int]$Y, [int]$W, [int]$H)
$ErrorActionPreference = 'Stop'
$script:clicks = 0
function Save([string]$text) { [IO.File]::WriteAllText($Out, $text) }
if ($Kind -eq 'wpf') {
  Add-Type -AssemblyName PresentationFramework
  $window = New-Object Windows.Window
  $window.Title = $Title
  $window.WindowStartupLocation = 'Manual'
  $window.Left = $X; $window.Top = $Y; $window.Width = $W; $window.Height = $H
  $button = New-Object Windows.Controls.Button
  $button.Content = '0'
  $button.Add_Click({ $script:clicks++; $button.Content = "$script:clicks"; Save "$script:clicks" })
  $window.Content = $button
  $window.Add_ContentRendered({ Save '0' })
  [void]$window.ShowDialog()
  return
}
Add-Type -AssemblyName System.Windows.Forms
$form = New-Object Windows.Forms.Form
$form.Text = $Title
$form.StartPosition = 'Manual'
$form.SetBounds($X, $Y, $W, $H)
if ($Kind -eq 'notes') {
  $part = New-Object Windows.Forms.TextBox
  $part.Multiline = $true
  $part.Add_TextChanged({ Save $part.Text })
  $part.Add_MouseUp({ $part.Select($part.TextLength, 0) })
} else {
  $part = New-Object Windows.Forms.Button
  $part.Text = '0'
  $part.Add_Click({ $script:clicks++; $part.Text = "$script:clicks"; Save "$script:clicks" })
}
$part.Dock = 'Fill'
$form.Controls.Add($part)
$form.Add_Shown({ if ($Kind -eq 'notes') { Save '' } else { Save '0' } })
[void]$form.ShowDialog()
