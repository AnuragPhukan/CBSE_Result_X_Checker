#!/bin/zsh
set -euo pipefail

LAUNCH_AGENTS_DIR="$HOME/Library/LaunchAgents"
CHECKER_LABEL="com.cbse.result-checker"
OLLAMA_LABEL="com.cbse.result-checker.ollama"
CHECKER_PLIST="$LAUNCH_AGENTS_DIR/$CHECKER_LABEL.plist"
OLLAMA_PLIST="$LAUNCH_AGENTS_DIR/$OLLAMA_LABEL.plist"

launchctl print "gui/$(id -u)/$CHECKER_LABEL" >/dev/null 2>&1 && \
  launchctl bootout "gui/$(id -u)" "$CHECKER_PLIST" || true

launchctl print "gui/$(id -u)/$OLLAMA_LABEL" >/dev/null 2>&1 && \
  launchctl bootout "gui/$(id -u)" "$OLLAMA_PLIST" || true

echo "CBSE checker stopped."
