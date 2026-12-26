# Windows for the checks. "desk" has the text that the person writes and a window that covers
# others. "forms" and "wpf" are programs with a button that counts its clicks in a file.
param([string]$Kind, [string]$Title, [string]$Out)
$ErrorActionPreference = 'Stop'
$script:count = @{ clicks = 0; right = 0; middle = 0; double = 0; x = 0; y = 0 }
function Save([string]$name, [string]$text) {
  [IO.File]::WriteAllText("$Out.$name", $text)
}
function Count([string]$what) {
  if ($what) { $script:count[$what]++ }
  Save 'json' ($script:count | ConvertTo-Json -Compress)
}

if ($Kind -eq 'wpf') {
  Add-Type -AssemblyName PresentationFramework
  $window = New-Object Windows.Window -Property @{ Title = $Title; Width = 800; Height = 600 }
  $button = New-Object Windows.Controls.Button -Property @{
    Width = 300; Height = 300; Content = 'Cookie'; Name = 'cookie'
    HorizontalAlignment = 'Left'; VerticalAlignment = 'Top'; Margin = '40'
  }
  $button.Add_Click({ Count 'clicks' })
  $button.Add_MouseRightButtonUp({ Count 'right' })
  $button.Add_PreviewMouseDown({
      param($from, $mouse)
      if ($mouse.ChangedButton -eq 'Middle') { Count 'middle' }
      if ($mouse.ClickCount -eq 2) { Count 'double' }
    })
  $nap = New-Object Windows.Controls.Button -Property @{
    Width = 200; Height = 100; Content = 'Nap'; Name = 'nap'
    HorizontalAlignment = 'Left'; VerticalAlignment = 'Top'; Margin = '400,160,0,0'
  }
  $timer = New-Object Windows.Threading.DispatcherTimer -Property @{ Interval = '0:0:1' }
  $timer.Add_Tick({ $timer.Stop(); $button.IsEnabled = $true })
  $nap.Add_Click({ $button.IsEnabled = $false; $timer.Start() })
  $all = New-Object Windows.Controls.Grid
  [void]$all.Children.Add($button)
  [void]$all.Children.Add($nap)
  $window.Content = $all
  $window.Add_ContentRendered({ Count })
  [void]$window.ShowDialog()
  return
}

Add-Type -AssemblyName System.Windows.Forms
function New-Form([string]$title) {
  New-Object Windows.Forms.Form -Property @{ Text = $title; Width = 800; Height = 600 }
}
if ($Kind -eq 'forms') {
  $form = New-Form $Title
  $button = New-Object Windows.Forms.Button -Property @{
    Text = 'Cookie'; Name = 'cookie'; Left = 40; Top = 40; Width = 300; Height = 300
  }
  $button.Add_Click({ Count 'clicks' })
  $button.Add_MouseDown({
      param($from, $mouse)
      $script:count.x = $mouse.X
      $script:count.y = $mouse.Y
      switch ($mouse.Button) {
        'Right' { Count 'right' }
        'Middle' { Count 'middle' }
      }
      if ($mouse.Clicks -eq 2) { Count 'double' }
    })
  # Opens a window that stays in front until somebody closes it.
  $ask = New-Object Windows.Forms.Button -Property @{
    Text = 'Ask'; Name = 'ask'; Left = 400; Top = 40; Width = 200; Height = 100
  }
  $ask.Add_Click({
      Count 'clicks'
      $dialog = New-Form "$Title question"
      $dialog.Width = 300
      $dialog.Height = 200
      [void]$dialog.ShowDialog($form)
    })
  # Switches the first button off for a second.
  $nap = New-Object Windows.Forms.Button -Property @{
    Text = 'Nap'; Name = 'nap'; Left = 400; Top = 160; Width = 200; Height = 100
  }
  $timer = New-Object Windows.Forms.Timer -Property @{ Interval = 1000 }
  $timer.Add_Tick({ $timer.Stop(); $button.Enabled = $true })
  $nap.Add_Click({ $button.Enabled = $false; $timer.Start() })
  $form.Controls.AddRange(@($button, $ask, $nap))
  $form.Add_Shown({ Count })
  [Windows.Forms.Application]::Run($form)
  return
}

$cover = New-Form 'OpenClick cover'
$notes = New-Form 'OpenClick notes'
$text = New-Object Windows.Forms.TextBox -Property @{ Multiline = $true; Dock = 'Fill' }
$text.Add_TextChanged({ Save 'txt' $text.Text })
# A click in the text only brings the window to the front.
$text.Add_MouseUp({ $text.Select($text.TextLength, 0) })
$notes.Controls.Add($text)
$notes.Add_Shown({ Save 'txt' ''; $cover.Show() })
[Windows.Forms.Application]::Run($notes)
