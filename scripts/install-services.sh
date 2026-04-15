#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
LAUNCH_AGENTS_DIR="$HOME/Library/LaunchAgents"
CHECKER_LABEL="com.cbse.result-checker"
OLLAMA_LABEL="com.cbse.result-checker.ollama"
CHECKER_PLIST="$LAUNCH_AGENTS_DIR/$CHECKER_LABEL.plist"
OLLAMA_PLIST="$LAUNCH_AGENTS_DIR/$OLLAMA_LABEL.plist"
CHECKER_TEMPLATE="$PROJECT_DIR/launchd/com.cbse.result-checker.plist.template"
OLLAMA_TEMPLATE="$PROJECT_DIR/launchd/com.cbse.result-checker.ollama.plist.template"

mkdir -p "$LAUNCH_AGENTS_DIR" "$PROJECT_DIR/artifacts/logs"

OLLAMA_BIN="$(command -v ollama || true)"
if [[ -z "$OLLAMA_BIN" && -x /opt/homebrew/bin/ollama ]]; then
  OLLAMA_BIN="/opt/homebrew/bin/ollama"
fi
if [[ -z "$OLLAMA_BIN" ]]; then
  OLLAMA_BIN="/usr/local/bin/ollama"
fi

sed \
  -e "s|__CHECKER_LABEL__|$CHECKER_LABEL|g" \
  -e "s|__PROJECT_DIR__|$PROJECT_DIR|g" \
  "$CHECKER_TEMPLATE" > "$CHECKER_PLIST"

if [[ -x "$OLLAMA_BIN" ]]; then
  sed \
    -e "s|__OLLAMA_LABEL__|$OLLAMA_LABEL|g" \
    -e "s|__OLLAMA_BIN__|$OLLAMA_BIN|g" \
    -e "s|__PROJECT_DIR__|$PROJECT_DIR|g" \
    "$OLLAMA_TEMPLATE" > "$OLLAMA_PLIST"
fi

echo "LaunchAgents installed."
