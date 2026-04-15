#!/bin/zsh
set -euo pipefail

CHECKER_LABEL="com.cbse.result-checker"
OLLAMA_LABEL="com.cbse.result-checker.ollama"

launchctl print "gui/$(id -u)/$CHECKER_LABEL"
echo
launchctl print "gui/$(id -u)/$OLLAMA_LABEL" || true
