#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
REPO_DIR="$SCRIPT_DIR"

echo "[*] Starting Mind Map backend..."
node "$REPO_DIR/backend.js" &
BACKEND_PID=$!

echo "[*] Starting Mind Map frontend..."
cd "$REPO_DIR/web" && npm run serve &
FRONTEND_PID=$!

cleanup() {
  echo ""
  echo "[*] Stopping..."
  kill $BACKEND_PID $FRONTEND_PID 2>/dev/null
  exit 0
}
trap cleanup INT TERM

echo "[*] Backend PID: $BACKEND_PID | Frontend PID: $FRONTEND_PID"
echo "[*] Press Ctrl+C to stop all"
wait
