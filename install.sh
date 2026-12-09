#!/usr/bin/env bash
# Local installer for DeepSeek Harness (Google Antigravity Plugin)
# Usage:
#   bash install.sh
#   bash install.sh --uninstall
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALL_DIR="${DEEPSEEK_HARNESS_PLUGIN_DIR:-$HOME/.gemini/config/plugins/antigravity-deepseek-harness}"
DATA_DIR="${DEEPSEEK_HARNESS_DATA_DIR:-$HOME/.gemini/config/plugin_data/antigravity-deepseek-harness}"
UNINSTALL=0

for arg in "$@"; do
  case "$arg" in
    --uninstall|-u) UNINSTALL=1 ;;
    --dir=*) INSTALL_DIR="${arg#*=}" ;;
  esac
done

if [ "$UNINSTALL" -eq 1 ]; then
  if [ -d "$INSTALL_DIR" ]; then
    rm -rf "$INSTALL_DIR"
    echo "Removed antigravity-deepseek-harness from $INSTALL_DIR"
  else
    echo "Plugin is not installed at $INSTALL_DIR"
  fi
  echo "Your local config and history in $DATA_DIR were preserved."
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 20+ is required (https://nodejs.org)." >&2
  exit 1
fi

NODE_MAJOR=$(node -p "parseInt(process.versions.node.split('.')[0], 10)")
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Error: Node.js 20+ is required (found $(node -v))." >&2
  exit 1
fi

for rel in \
  "plugin.json" \
  "mcp_config.json" \
  "mcp/server.mjs" \
  "sidecars/monitor/sidecar.json" \
  "sidecars/monitor/main.mjs" \
  "sidecars/monitor/ui/index.html" \
  "skills/deepseek-worker/SKILL.md"; do
  if [ ! -f "$SOURCE_DIR/$rel" ]; then
    echo "Error: Missing required plugin file: $rel" >&2
    exit 1
  fi
done

mkdir -p "$(dirname "$INSTALL_DIR")" "$DATA_DIR"
rm -rf "$INSTALL_DIR"
mkdir -p "$INSTALL_DIR"

for file in plugin.json mcp_config.json hooks.json README.md README.zh-CN.md LICENSE; do
  if [ -f "$SOURCE_DIR/$file" ]; then
    cp "$SOURCE_DIR/$file" "$INSTALL_DIR/$file"
  fi
done

for dir in assets mcp rules scripts sidecars skills; do
  if [ -d "$SOURCE_DIR/$dir" ]; then
    cp -R "$SOURCE_DIR/$dir" "$INSTALL_DIR/$dir"
  fi
done

echo "Running syntax verification..."
node --check "$INSTALL_DIR/mcp/dsh-locate.mjs"
node --check "$INSTALL_DIR/mcp/state-store.mjs"
node --check "$INSTALL_DIR/mcp/server.mjs"
node --check "$INSTALL_DIR/sidecars/monitor/main.mjs"

echo ""
echo "========================================================================"
echo "DeepSeek Harness (猫猫奴役大肥鱼) installed successfully!"
echo "  Install Dir : $INSTALL_DIR"
echo "  Data Dir    : $DATA_DIR"
echo "========================================================================"
echo ""
echo "Next steps:"
echo "  1. Open Antigravity -> Plugins and reload / enable 'antigravity-deepseek-harness' (restart if Sidecar doesn't appear immediately)."
echo "  2. Open the '+' menu -> '大肥鱼打工监视器' to watch DeepSeek Harness in real time."
