#!/bin/bash
set -e

REPO_DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
SERVICE_NAME="mind-map"
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"

if [ "$EUID" -ne 0 ]; then
  echo "[!] Run as root: sudo $0"
  exit 1
fi

echo "[*] Writing $SERVICE_FILE..."
cat > "$SERVICE_FILE" <<EOF
[Unit]
Description=Mind Map
After=network.target

[Service]
Type=simple
WorkingDirectory=${REPO_DIR}
ExecStart=${REPO_DIR}/start-mindmap.sh
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable "$SERVICE_NAME"
systemctl restart "$SERVICE_NAME"

echo ""
echo "[+] Service installed and started."
echo "    Status : systemctl status $SERVICE_NAME"
echo "    Logs   : journalctl -u $SERVICE_NAME -f"
echo "    Stop   : systemctl stop $SERVICE_NAME"
echo "    URL    : http://$(hostname -I | awk '{print $1}'):8080"
