#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
REPO_DIR="$SCRIPT_DIR"

if [ ! -x "$REPO_DIR/web/node_modules/.bin/vue-cli-service" ]; then
  echo "[*] Frontend dependencies not found. Installing..."
  npm --prefix "$REPO_DIR/web" ci --no-audit --no-fund || {
    echo "[!] Failed to install frontend dependencies"
    exit 1
  }
fi

echo "[*] Starting Mind Map backend..."
node "$REPO_DIR/backend.js" &
BACKEND_PID=$!

echo "[*] Starting share viewer (public, read-only)..."
node "$REPO_DIR/share/viewer-server.js" &
VIEWER_PID=$!

echo "[*] Starting Mind Map frontend..."
(cd "$REPO_DIR/web" && npm run serve) &
FRONTEND_PID=$!

cleanup() {
  echo ""
  echo "[*] Stopping..."
  kill $BACKEND_PID $VIEWER_PID $FRONTEND_PID 2>/dev/null
  exit 0
}
trap cleanup INT TERM

echo "[*] Backend PID: $BACKEND_PID | Viewer PID: $VIEWER_PID | Frontend PID: $FRONTEND_PID"
echo "[*] Press Ctrl+C to stop all"
wait
