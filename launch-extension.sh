#!/bin/bash
# Launch VS Code with extension loaded

EXTENSION_PATH="$(cd "$(dirname "$0")" && pwd)"

echo "Extension path: $EXTENSION_PATH"
echo "Launching VS Code with extension..."

# Check if code command is available
if ! command -v code &> /dev/null; then
    echo "Error: 'code' command not found"
    echo "Install VS Code and ensure 'code' command is available"
    exit 1
fi

# Launch VS Code with extension
code --extensionDevelopmentPath="$EXTENSION_PATH" "$@"
