#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$PROJECT_DIR"

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "Created .env from .env.example. Fill in your credentials before relying on the monitor."
fi

npm install

if ! command -v ollama >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then
    brew install --cask ollama
  else
    echo "Ollama is not installed and Homebrew is unavailable."
    exit 1
  fi
fi

"$SCRIPT_DIR/install-services.sh"

if ! ollama list | grep -q '^gemma4:latest'; then
  ollama pull gemma4
fi

"$SCRIPT_DIR/start-monitor.sh"
