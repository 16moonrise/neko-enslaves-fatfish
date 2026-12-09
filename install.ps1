# Local installer for DeepSeek Harness (Google Antigravity Plugin)
# Usage (PowerShell):
#   .\install.ps1
#   .\install.ps1 -Uninstall
param(
  [switch]$Uninstall,
  [string]$InstallDir = (Join-Path $env:USERPROFILE ".gemini\config\plugins\antigravity-deepseek-harness")
)

$ErrorActionPreference = "Stop"
$SourceDir = $PSScriptRoot
$DataDir = Join-Path $env:USERPROFILE ".gemini\config\plugin_data\antigravity-deepseek-harness"

if ($Uninstall) {
  if (Test-Path $InstallDir) {
    Remove-Item -Recurse -Force $InstallDir
    Write-Host "Removed antigravity-deepseek-harness from $InstallDir" -ForegroundColor Green
  } else {
    Write-Host "Plugin is not installed at $InstallDir"
  }
  Write-Host "Your local config and history in $DataDir were preserved."
  exit 0
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "Node.js 20+ is required (https://nodejs.org)."
  exit 1
}

$nodeMajor = [int](node -p "parseInt(process.versions.node.split('.')[0], 10)")
if ($nodeMajor -lt 20) {
  Write-Error "Node.js 20+ is required (found $(node -v))."
  exit 1
}

$requiredFiles = @(
  "plugin.json",
  "mcp_config.json",
  "mcp\server.mjs",
  "sidecars\monitor\sidecar.json",
  "sidecars\monitor\main.mjs",
  "sidecars\monitor\ui\index.html",
  "skills\deepseek-worker\SKILL.md"
)

foreach ($rel in $requiredFiles) {
  if (-not (Test-Path (Join-Path $SourceDir $rel))) {
    Write-Error "Missing required plugin file: $rel"
    exit 1
  }
}

$parentDir = Split-Path -Parent $InstallDir
New-Item -ItemType Directory -Force -Path $parentDir | Out-Null
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null

if (-not (Test-Path $InstallDir)) {
  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
}

$copyFiles = @("plugin.json", "mcp_config.json", "hooks.json", "README.md", "README.zh-CN.md", "LICENSE")
foreach ($file in $copyFiles) {
  $src = Join-Path $SourceDir $file
  if (Test-Path $src) {
    Copy-Item -Path $src -Destination (Join-Path $InstallDir $file) -Force
  }
}

$copyDirs = @("assets", "mcp", "rules", "scripts", "sidecars", "skills")
foreach ($dir in $copyDirs) {
  $src = Join-Path $SourceDir $dir
  if (Test-Path $src) {
    $dstDir = Join-Path $InstallDir $dir
    New-Item -ItemType Directory -Force -Path $dstDir | Out-Null
    Copy-Item -Path (Join-Path $src "*") -Destination $dstDir -Recurse -Force
  }
}

Write-Host "Running syntax verification..."
node --check (Join-Path $InstallDir "mcp\dsh-locate.mjs")
node --check (Join-Path $InstallDir "mcp\state-store.mjs")
node --check (Join-Path $InstallDir "mcp\server.mjs")
node --check (Join-Path $InstallDir "sidecars\monitor\main.mjs")

# Check for potential standalone MCP name collision in ~/.gemini/config/mcp_config.json
$globalMcpPath = Join-Path $env:USERPROFILE ".gemini\config\mcp_config.json"
$collisionWarning = $false
if (Test-Path $globalMcpPath) {
  try {
    $globalMcp = Get-Content -Raw -Encoding UTF8 $globalMcpPath | ConvertFrom-Json
    if ($globalMcp.mcpServers -and $globalMcp.mcpServers."deepseek-harness") {
      $collisionWarning = $true
    }
  } catch {
    # ignore unparseable user config
  }
}

Write-Host ""
Write-Host "========================================================================" -ForegroundColor Cyan
Write-Host "DeepSeek Harness (猫猫奴役大肥鱼) installed successfully!" -ForegroundColor Green
Write-Host "  Install Dir : $InstallDir"
Write-Host "  Data Dir    : $DataDir"
Write-Host "========================================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps:"
Write-Host "  1. Open Antigravity -> Plugins and reload / enable 'antigravity-deepseek-harness' (restart if Sidecar doesn't appear immediately)."
Write-Host "  2. Open the '+' menu -> '大肥鱼打工监视器' to watch DeepSeek Harness in real time."
if ($collisionWarning) {
  Write-Host ""
  Write-Host "[Notice] Found an existing standalone 'deepseek-harness' entry in:" -ForegroundColor Yellow
  Write-Host "         $globalMcpPath" -ForegroundColor Yellow
  Write-Host "         To avoid duplicate MCP server names, remove the standalone entry once you've verified the plugin (or copy its DEEPSEEK_API_KEY into the Sidecar settings panel)." -ForegroundColor Yellow
}
