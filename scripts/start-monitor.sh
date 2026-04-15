#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
LAUNCH_AGENTS_DIR="$HOME/Library/LaunchAgents"
CHECKER_LABEL="com.cbse.result-checker"
OLLAMA_LABEL="com.cbse.result-checker.ollama"
CHECKER_PLIST="$LAUNCH_AGENTS_DIR/$CHECKER_LABEL.plist"
OLLAMA_PLIST="$LAUNCH_AGENTS_DIR/$OLLAMA_LABEL.plist"

"$SCRIPT_DIR/install-services.sh"

launchctl print "gui/$(id -u)/$OLLAMA_LABEL" >/dev/null 2>&1 && \
  launchctl bootout "gui/$(id -u)" "$OLLAMA_PLIST" >/dev/null 2>&1 || true
[[ -f "$OLLAMA_PLIST" ]] && launchctl bootstrap "gui/$(id -u)" "$OLLAMA_PLIST"

launchctl print "gui/$(id -u)/$CHECKER_LABEL" >/dev/null 2>&1 && \
  launchctl bootout "gui/$(id -u)" "$CHECKER_PLIST" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "$CHECKER_PLIST"

echo "CBSE checker started."
