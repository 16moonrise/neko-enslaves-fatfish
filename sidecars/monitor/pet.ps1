param(
  [Parameter(Mandatory = $true)][string]$SpritesDir,
  [Parameter(Mandatory = $true)][string]$DataDir
)

$ErrorActionPreference = "Stop"
$logFile = Join-Path $DataDir "pet.log"
try {
  if (-not (Test-Path $DataDir)) { New-Item -ItemType Directory -Path $DataDir -Force | Out-Null }
  Set-Content -Path $logFile -Value ("Started at " + (Get-Date -Format o)) -Encoding UTF8
} catch {}

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

$pidFile = Join-Path $DataDir "pet.pid"
try {
  if (-not (Test-Path $DataDir)) { New-Item -ItemType Directory -Path $DataDir -Force | Out-Null }
  Set-Content -Path $pidFile -Value $PID -Encoding ASCII -Force
} catch {}

$metaPath = Join-Path $SpritesDir "anim-meta.json"
if (-not (Test-Path $metaPath)) {
  if (Test-Path $pidFile) { Remove-Item $pidFile -Force }
  exit 1
}
$meta = Get-Content $metaPath -Raw -Encoding UTF8 | ConvertFrom-Json

[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Neko &amp; FatFish Pet"
        Width="396" Height="232"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        Topmost="True"
        ShowInTaskbar="False"
        ResizeMode="NoResize">
  <Grid Margin="6">
    <Grid.RowDefinitions>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="*"/>
    </Grid.RowDefinitions>

    <Border x:Name="BubbleBorder"
            Grid.Row="0"
            HorizontalAlignment="Center"
            Margin="0,0,0,4"
            Padding="12,5"
            CornerRadius="12"
            Background="#DC14171D"
            BorderBrush="#55A78BFA"
            BorderThickness="1">
      <Border.Effect>
        <DropShadowEffect BlurRadius="8" ShadowDepth="2" Opacity="0.45" Color="#000000"/>
      </Border.Effect>
      <TextBlock x:Name="BubbleText"
                 Text="zzZ... 猫猫和大肥鱼睡觉中"
                 Foreground="#E6E9EF"
                 FontFamily="Microsoft YaHei UI, Segoe UI"
                 FontSize="12.5"
                 TextTrimming="CharacterEllipsis"
                 MaxWidth="360"/>
    </Border>

    <StackPanel Grid.Row="1" Orientation="Horizontal" HorizontalAlignment="Center">
      <Rectangle x:Name="CatRect" Width="216" Height="162" Margin="0,0,-32,0">
        <Rectangle.Effect>
          <DropShadowEffect BlurRadius="10" ShadowDepth="3" Opacity="0.38" Color="#000000"/>
        </Rectangle.Effect>
      </Rectangle>

      <Rectangle x:Name="FishRect" Width="216" Height="162" Margin="-32,0,0,0">
        <Rectangle.Effect>
          <DropShadowEffect BlurRadius="10" ShadowDepth="3" Opacity="0.38" Color="#000000"/>
        </Rectangle.Effect>
      </Rectangle>
    </StackPanel>
  </Grid>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader $xaml
$win = [Windows.Markup.XamlReader]::Load($reader)

$bubbleBorder = $win.FindName("BubbleBorder")
$bubbleText = $win.FindName("BubbleText")
$catRect = $win.FindName("CatRect")
$fishRect = $win.FindName("FishRect")

function Set-PetScale([double]$s) {
  $rw = [Math]::Round(144 * $s)
  $rh = [Math]::Round(108 * $s)
  $halfOverlap = [Math]::Round($rw * 0.15)
  $catRect.Width = $rw; $catRect.Height = $rh
  $fishRect.Width = $rw; $fishRect.Height = $rh
  $catRect.Margin = New-Object System.Windows.Thickness(0, 0, -$halfOverlap, 0)
  $fishRect.Margin = New-Object System.Windows.Thickness(-$halfOverlap, 0, 0, 0)
  $win.Width = ($rw * 2) - ($halfOverlap * 2) + 28
  $win.Height = $rh + 70
}

# Position near bottom-right above taskbar
$workArea = [System.Windows.SystemParameters]::WorkArea
$win.Left = [Math]::Max(20, $workArea.Right - $win.Width - 24)
$win.Top = [Math]::Max(20, $workArea.Bottom - $win.Height - 16)

# Drag anywhere with left mouse button
$win.Add_MouseLeftButtonDown({
  try { $win.DragMove() } catch {}
})

# Context menu on right click
$menu = New-Object System.Windows.Controls.ContextMenu
$miBubble = New-Object System.Windows.Controls.MenuItem
$miBubble.Header = "显示 / 隐藏状态气泡"
$miBubble.Add_Click({
  if ($bubbleBorder.Visibility -eq [System.Windows.Visibility]::Visible) {
    $bubbleBorder.Visibility = [System.Windows.Visibility]::Collapsed
  } else {
    $bubbleBorder.Visibility = [System.Windows.Visibility]::Visible
  }
})
$miReset = New-Object System.Windows.Controls.MenuItem
$miReset.Header = "回到右下角"
$miReset.Add_Click({
  $wa = [System.Windows.SystemParameters]::WorkArea
  $win.Left = [Math]::Max(20, $wa.Right - $win.Width - 24)
  $win.Top = [Math]::Max(20, $wa.Bottom - $win.Height - 16)
})
$miClose = New-Object System.Windows.Controls.MenuItem
$miClose.Header = "收起桌宠 (关闭)"
$miClose.Add_Click({ $win.Close() })

$miSize1 = New-Object System.Windows.Controls.MenuItem; $miSize1.Header = "体型：小 (1x)"
$miSize1.Add_Click({ Set-PetScale 1.0 })
$miSize2 = New-Object System.Windows.Controls.MenuItem; $miSize2.Header = "体型：中 (1.5x)"
$miSize2.Add_Click({ Set-PetScale 1.5 })
$miSize3 = New-Object System.Windows.Controls.MenuItem; $miSize3.Header = "体型：大 (2x)"
$miSize3.Add_Click({ Set-PetScale 2.0 })

[void]$menu.Items.Add($miBubble)
[void]$menu.Items.Add($miReset)
[void]$menu.Items.Add((New-Object System.Windows.Controls.Separator))
[void]$menu.Items.Add($miSize1)
[void]$menu.Items.Add($miSize2)
[void]$menu.Items.Add($miSize3)
[void]$menu.Items.Add((New-Object System.Windows.Controls.Separator))
[void]$menu.Items.Add($miClose)
$win.ContextMenu = $menu

# Lazy-loaded ImageBrushes for each spritesheet key
$script:sheets = @{}
function Get-SheetEntry([string]$key) {
  if ($script:sheets.ContainsKey($key)) { return $script:sheets[$key] }
  $m = $meta.$key
  if (-not $m) { return $null }
  $imgPath = Join-Path $SpritesDir ($key + ".webp")
  if (-not (Test-Path $imgPath)) { return $null }
  try {
    $stream = [System.IO.File]::OpenRead($imgPath)
    $decoder = [System.Windows.Media.Imaging.BitmapDecoder]::Create(
      $stream,
      [System.Windows.Media.Imaging.BitmapCreateOptions]::None,
      [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
    )
    $frame0 = $decoder.Frames[0]
    $stream.Dispose()
    $brush = New-Object System.Windows.Media.ImageBrush($frame0)
    $brush.Stretch = [System.Windows.Media.Stretch]::Fill
    $brush.ViewboxUnits = [System.Windows.Media.BrushMappingMode]::RelativeToBoundingBox
    $entry = @{
      Brush = $brush
      ImgW = [double]$frame0.PixelWidth
      ImgH = [double]$frame0.PixelHeight
      FW = [double]$m.frameWidth
      FH = [double]$m.frameHeight
      Cols = [int]$m.columns
      Count = [int]$m.frameCount
      LoopStart = if ($null -ne $m.loopStart) { [int]$m.loopStart } else { -1 }
      LoopEnd = if ($null -ne $m.loopEnd) { [int]$m.loopEnd } else { -1 }
    }
    $script:sheets[$key] = $entry
    return $entry
  } catch {
    return $null
  }
}

$script:curCatKey = ""
$script:curFishKey = ""
$script:catFrame = 0
$script:fishFrame = 0
$script:catDir = 1
$script:fishDir = 1

function Update-Slot([System.Windows.Shapes.Rectangle]$rect, [string]$key, [int]$frameIdx) {
  $e = Get-SheetEntry $key
  if (-not $e) { return }
  if (-not [object]::ReferenceEquals($rect.Fill, $e.Brush)) {
    $rect.Fill = $e.Brush
  }
  $col = $frameIdx % $e.Cols
  $row = [int][Math]::Floor($frameIdx / $e.Cols)
  $vx = ($col * $e.FW + 130.0) / $e.ImgW
  $vy = ($row * $e.FH + 30.0) / $e.ImgH
  $vw = 380.0 / $e.ImgW
  $vh = 285.0 / $e.ImgH
  $e.Brush.Viewbox = New-Object System.Windows.Rect($vx, $vy, $vw, $vh)
}

$script:curStatus = "idle"
function Apply-State {
  $st = "idle"
  $phase = ""
  $isWaking = $false
  $statePath = Join-Path $DataDir "monitor-state.json"
  if (Test-Path $statePath) {
    try {
      $raw = Get-Content $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($raw.status) { $st = [string]$raw.status }
      if ($raw.currentRun -and $raw.currentRun.phase) { $phase = [string]$raw.currentRun.phase }
      if ($st -eq "done" -or $st -eq "error") {
        $doneStr = if ($raw.currentRun -and $raw.currentRun.finishedAt) { [string]$raw.currentRun.finishedAt } elseif ($raw.updatedAt) { [string]$raw.updatedAt } else { "" }
        if ($doneStr) {
          $doneAge = ([DateTimeOffset]::UtcNow - [DateTimeOffset]::Parse($doneStr)).TotalSeconds
          if ($doneAge -gt 8) { $st = "idle" }
        }
      }
      if ($st -eq "running") {
        if ($phase -eq "connected") { $isWaking = $true }
        elseif ($raw.currentRun -and $raw.currentRun.startedAt) {
          $elapsed = ([DateTimeOffset]::UtcNow - [DateTimeOffset]::Parse([string]$raw.currentRun.startedAt)).TotalSeconds
          if ($elapsed -lt 4.5) { $isWaking = $true }
        }
      }
    } catch {}
  }

  $catWorking = $false
  $catPhase = "idle"
  $catStatePath = Join-Path $DataDir "cat-state.json"
  if (Test-Path $catStatePath) {
    try {
      $cRaw = Get-Content $catStatePath -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($cRaw.status -eq "working") {
        $age = if ($cRaw.updatedAt) { ([DateTimeOffset]::UtcNow - [DateTimeOffset]::Parse([string]$cRaw.updatedAt)).TotalSeconds } else { 0 }
        if ($age -lt 120) {
          $catWorking = $true
          if ($cRaw.phase) { $catPhase = [string]$cRaw.phase }
        }
      }
    } catch {}
  }

  $slot = [int]([Math]::Floor([DateTimeOffset]::UtcNow.ToUnixTimeSeconds() / 10)) % 3
  switch ($st) {
    "running" {
      if ($isWaking) {
        $catKey = "cat-wake"; $fishKey = "fish-wake"
        $msg = "喵？！来活了！快醒醒！"
      } else {
        $catPool = @("cat-watch", "cat-pace", "cat-token")
        $fishPool = if ($phase -eq "thinking") { @("fish-think", "fish-code", "fish-overtime") } else { @("fish-code", "fish-overtime", "fish-think") }
        $catKey = $catPool[$slot]; $fishKey = $fishPool[$slot]
        $msg = if ($phase -eq "thinking") { "大肥鱼思考中... 猫猫紧盯！" }
               elseif ($phase -eq "writing") { "奋笔疾书中！猫猫甩尾监工～" }
               else { "猫猫监工中 · 大肥鱼正在打工！" }
      }
    }
    "done" {
      $catKey = "cat-done"; $fishKey = "fish-done"
      $msg = "验收通过！本单已交差～"
    }
    "error" {
      $catKey = "cat-error"; $fishKey = "fish-error"
      $msg = "呜呜，大肥鱼翻车了！"
    }
    default {
      if ($catWorking) {
        $catWorkPool = @("cat-code", "cat-token", "cat-pace")
        $catKey = $catWorkPool[$slot]; $fishKey = "fish-sleep"
        $msg = if ($catPhase -eq "tool") { "猫猫正在干活中 · 鱼鱼继续睡～" } else { "猫猫思考中 · 鱼鱼呼呼大睡～" }
      } else {
        $catKey = "cat-idle"; $fishKey = "fish-sleep"
        $msg = "zzZ... 暂时没活，猫猫和大肥鱼睡觉中"
      }
    }
  }

  $script:curStatus = $st

  if ($script:curCatKey -ne $catKey) {
    $script:curCatKey = $catKey
    $ec0 = Get-SheetEntry $catKey
    $script:catFrame = if ($ec0 -and $ec0.LoopStart -ge 0) { $ec0.LoopStart } else { 0 }
    $script:catDir = 1
  }
  if ($script:curFishKey -ne $fishKey) {
    $script:curFishKey = $fishKey
    $ef0 = Get-SheetEntry $fishKey
    $script:fishFrame = if ($ef0 -and $ef0.LoopStart -ge 0) { $ef0.LoopStart } else { 0 }
    $script:fishDir = 1
  }
  $bubbleText.Text = $msg
}

Apply-State

$script:tickCount = 0
$animTimer = New-Object System.Windows.Threading.DispatcherTimer
$animTimer.Interval = [TimeSpan]::FromMilliseconds(83)
$animTimer.Add_Tick({
  $script:tickCount++
  if ($script:curCatKey) {
    $catSleep = ($script:curCatKey -eq "cat-idle")
    if (-not $catSleep -or ($script:tickCount % 2 -eq 0)) {
      $ec = Get-SheetEntry $script:curCatKey
      if ($ec) {
        Update-Slot $catRect $script:curCatKey $script:catFrame
        if ($ec.LoopStart -ge 0 -and $ec.LoopEnd -gt $ec.LoopStart) {
          $script:catFrame += $script:catDir
          if ($script:catFrame -ge $ec.LoopEnd) { $script:catFrame = $ec.LoopEnd; $script:catDir = -1 }
          elseif ($script:catFrame -le $ec.LoopStart) { $script:catFrame = $ec.LoopStart; $script:catDir = 1 }
        } else {
          $script:catFrame = ($script:catFrame + 1) % $ec.Count
        }
      }
    }
  }
  if ($script:curFishKey) {
    $fishSleep = ($script:curFishKey -eq "fish-sleep")
    if (-not $fishSleep -or ($script:tickCount % 2 -eq 0)) {
      $ef = Get-SheetEntry $script:curFishKey
      if ($ef) {
        Update-Slot $fishRect $script:curFishKey $script:fishFrame
        if ($ef.LoopStart -ge 0 -and $ef.LoopEnd -gt $ef.LoopStart) {
          $script:fishFrame += $script:fishDir
          if ($script:fishFrame -ge $ef.LoopEnd) { $script:fishFrame = $ef.LoopEnd; $script:fishDir = -1 }
          elseif ($script:fishFrame -le $ef.LoopStart) { $script:fishFrame = $ef.LoopStart; $script:fishDir = 1 }
        } else {
          $script:fishFrame = ($script:fishFrame + 1) % $ef.Count
        }
      }
    }
  }
})

$pollTimer = New-Object System.Windows.Threading.DispatcherTimer
$pollTimer.Interval = [TimeSpan]::FromMilliseconds(700)
$pollTimer.Add_Tick({ Apply-State })

$win.Add_Loaded({
  try { $win.Activate() } catch {}
})

$win.Add_Closed({
  $animTimer.Stop()
  $pollTimer.Stop()
  if (Test-Path $pidFile) { Remove-Item $pidFile -Force }
})

$animTimer.Start()
$pollTimer.Start()
try {
  [void]$win.ShowDialog()
} catch {
  try { Add-Content -Path $logFile -Value ("ShowDialog ERR: " + $_) -Encoding UTF8 } catch {}
  exit 1
}
