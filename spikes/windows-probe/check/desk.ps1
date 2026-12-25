# Hands and eyes for the checks: reads one JSON order per line and answers with one JSON line.
$ErrorActionPreference = 'Stop'
$utf8 = New-Object Text.UTF8Encoding $false
[Console]::InputEncoding = $utf8
[Console]::OutputEncoding = $utf8
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class Desk {
  public struct Area { public int Left, Top, Right, Bottom; }
  public struct Spot { public int X, Y; }
  delegate bool Each(IntPtr window, IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr data);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr window);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Area area);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr window, int id);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out Spot spot);
  [DllImport("user32.dll")] static extern void mouse_event(uint flags, int x, int y, uint data, UIntPtr extra);
  [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr window, uint message, IntPtr w, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageW(IntPtr window, uint message, IntPtr w, StringBuilder l);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, int name, out int value, int size);

  public static string Text(IntPtr window) {
    StringBuilder text = new StringBuilder(4096);
    SendMessageW(window, 0x000D, (IntPtr)text.Capacity, text);
    return text.ToString();
  }
  public static long Find(string part) {
    long found = 0;
    EnumWindows(delegate(IntPtr window, IntPtr data) {
      if (IsWindowVisible(window) && Text(window).Contains(part)) { found = (long)window; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static string[] All() {
    List<string> all = new List<string>();
    EnumWindows(delegate(IntPtr window, IntPtr data) {
      Area a;
      GetWindowRect(window, out a);
      if (IsWindowVisible(window) && a.Right > a.Left)
        all.Add(a.Left + "," + a.Top + "," + a.Right + "," + a.Bottom + " " + Text(window));
      return true;
    }, IntPtr.Zero);
    return all.ToArray();
  }
  public static void Place(long window, int x, int y, int w, int h) {
    ShowWindow((IntPtr)window, 4);
    SetWindowPos((IntPtr)window, IntPtr.Zero, x, y, w, h, 0x0050);
  }
  public static int[] Where(long window, int id) {
    Area a;
    GetWindowRect(id == 0 ? (IntPtr)window : GetDlgItem((IntPtr)window, id), out a);
    return new int[] { a.Left, a.Top, a.Right, a.Bottom };
  }
  public static bool Enabled(long window, int id) { return IsWindowEnabled(GetDlgItem((IntPtr)window, id)); }
  public static string Part(long window, int id) { return Text(GetDlgItem((IntPtr)window, id)); }
  public static string Front() { return Text(GetForegroundWindow()); }
  public static void Move(int x, int y) { SetCursorPos(x, y); }
  public static int[] Cursor() { Spot s; GetCursorPos(out s); return new int[] { s.X, s.Y }; }
  public static int[] Screen() { return new int[] { GetSystemMetrics(0), GetSystemMetrics(1) }; }
  public static void Press(int x, int y) {
    SetCursorPos(x, y);
    Thread.Sleep(60);
    mouse_event(2, 0, 0, 0, UIntPtr.Zero);
    Thread.Sleep(40);
    mouse_event(4, 0, 0, 0, UIntPtr.Zero);
    Thread.Sleep(150);
  }
  // A person who writes and moves the mouse inside another window.
  public static void Work(int left, int top, string text, int milliseconds) {
    DateTime end = DateTime.UtcNow.AddMilliseconds(milliseconds);
    int step = 0;
    int pause = Math.Max(20, milliseconds / Math.Max(1, text.Length) - 12);
    foreach (char letter in text) {
      byte key = (byte)char.ToUpperInvariant(letter);
      keybd_event(key, 0, 0, UIntPtr.Zero);
      Thread.Sleep(10);
      keybd_event(key, 0, 2, UIntPtr.Zero);
      step++;
      SetCursorPos(left + 40 + (step * 17) % 160, top + 60 + (step * 11) % 90);
      Thread.Sleep(pause);
    }
    while (DateTime.UtcNow < end) Thread.Sleep(20);
  }
  public static void Keys(int[] keys) {
    foreach (int key in keys) { keybd_event((byte)key, 0, 0, UIntPtr.Zero); Thread.Sleep(30); }
    Array.Reverse(keys);
    foreach (int key in keys) { keybd_event((byte)key, 0, 2, UIntPtr.Zero); Thread.Sleep(30); }
  }
  // Not zero when Windows does not draw the window, as on another desktop.
  public static int Cloaked(long window) {
    int value;
    DwmGetWindowAttribute((IntPtr)window, 14, out value, 4);
    return value;
  }
  // The screen turns off, as after some minutes without a person.
  public static void Dark() { PostMessageW((IntPtr)0xffff, 0x0112, (IntPtr)0xF170, (IntPtr)2); }
  public static void Close(long window) { PostMessageW((IntPtr)window, 0x0010, IntPtr.Zero, IntPtr.Zero); }
  public static void Shot(int x, int y, int w, int h, string file) {
    using (Bitmap picture = new Bitmap(w, h, PixelFormat.Format24bppRgb))
    using (Graphics graphics = Graphics.FromImage(picture)) {
      graphics.CopyFromScreen(x, y, 0, 0, new Size(w, h));
      picture.Save(file, ImageFormat.Png);
    }
  }
}
'@
[Console]::Out.WriteLine('{"ok":true}')
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $order = $line | ConvertFrom-Json
  try {
    $value = switch ($order.do) {
      'find' { [Desk]::Find($order.title) }
      'all' { , [Desk]::All() }
      'place' { [Desk]::Place($order.window, $order.x, $order.y, $order.w, $order.h) }
      'where' { , [Desk]::Where($order.window, $order.id) }
      'enabled' { [Desk]::Enabled($order.window, $order.id) }
      'part' { [Desk]::Part($order.window, $order.id) }
      'front' { [Desk]::Front() }
      'move' { [Desk]::Move($order.x, $order.y) }
      'cursor' { , [Desk]::Cursor() }
      'screen' { , [Desk]::Screen() }
      'press' { [Desk]::Press($order.x, $order.y) }
      'work' { [Desk]::Work($order.x, $order.y, $order.text, $order.ms) }
      'shot' { [Desk]::Shot($order.x, $order.y, $order.w, $order.h, $order.file) }
      'close' { [Desk]::Close($order.window) }
      'dark' { [Desk]::Dark() }
      'keys' { [Desk]::Keys([int[]]$order.keys) }
      'cloaked' { [Desk]::Cloaked($order.window) }
      'load' {
        $all = Get-Process $order.name
        , @(($all | Measure-Object CPU -Sum).Sum, (($all | Measure-Object WorkingSet64 -Sum).Sum / 1MB))
      }
      'clear' { (New-Object -ComObject Shell.Application).MinimizeAll() }
      'clipboard' { Get-Clipboard -Raw }
      default { throw "unknown order $($order.do)" }
    }
    $answer = @{ ok = $true; value = $value }
  } catch {
    $answer = @{ ok = $false; error = "$_" }
  }
  [Console]::Out.WriteLine(($answer | ConvertTo-Json -Compress -Depth 4))
}
