param(
  [ValidateSet("status", "toggle", "on", "off")]
  [string]$Action = "status"
)

$ErrorActionPreference = "Stop"

Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

public static class TopmostWin {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("user32.dll")]
  public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll")]
  public static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowTextLength(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);

  [DllImport("user32.dll", EntryPoint = "GetWindowLong")]
  private static extern int GetWindowLong32(IntPtr hWnd, int nIndex);

  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtr")]
  private static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int nIndex);

  [DllImport("user32.dll")]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

  public static long GetExStyle(IntPtr hWnd) {
    if (IntPtr.Size == 8) return GetWindowLongPtr64(hWnd, -20).ToInt64();
    return GetWindowLong32(hWnd, -20);
  }

  public static List<IntPtr> FindAntigravityWindows() {
    var pids = new HashSet<uint>();
    foreach (var p in Process.GetProcessesByName("Antigravity")) {
      pids.Add((uint)p.Id);
    }
    var list = new List<IntPtr>();
    if (pids.Count == 0) return list;

    EnumWindows((hWnd, lParam) => {
      if (!IsWindowVisible(hWnd)) return true;
      if (GetWindowTextLength(hWnd) <= 0) return true;
      uint pid;
      GetWindowThreadProcessId(hWnd, out pid);
      if (pids.Contains(pid)) list.Add(hWnd);
      return true;
    }, IntPtr.Zero);
    return list;
  }

  public static bool IsAnyTopmost(List<IntPtr> windows) {
    foreach (var h in windows) {
      if ((GetExStyle(h) & 0x00000008L) != 0) return true;
    }
    return false;
  }

  public static void SetAllTopmost(List<IntPtr> windows, bool topmost) {
    IntPtr insertAfter = new IntPtr(topmost ? -1 : -2);
    foreach (var h in windows) {
      SetWindowPos(h, insertAfter, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
    }
  }
}
"@

$wins = [TopmostWin]::FindAntigravityWindows()
$cur = [TopmostWin]::IsAnyTopmost($wins)

if ($Action -eq "status") {
  Write-Output (@{ ok = $true; supported = $true; topmost = $cur; count = $wins.Count } | ConvertTo-Json -Compress)
  exit 0
}

$target = switch ($Action) {
  "on" { $true }
  "off" { $false }
  default { -not $cur }
}

if ($wins.Count -gt 0) {
  [TopmostWin]::SetAllTopmost($wins, $target)
}
$after = [TopmostWin]::IsAnyTopmost($wins)
Write-Output (@{ ok = ($wins.Count -gt 0); supported = $true; topmost = $after; count = $wins.Count } | ConvertTo-Json -Compress)
