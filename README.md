# Mind Map

Web mind map app with local file management. Based on [simple-mind-map](https://github.com/wanglin2/mind-map).

---

## Requirements

- Node.js 16+

---

## Quick start

```bash
cd web && npm install && cd ..
./start-mindmap.sh
```

Open `http://localhost:9173`. Press `Ctrl+C` to stop both backend and frontend.

---

## Install as systemd service (auto-start on boot)

```bash
sudo ./install-service.sh
```

Manage the service:

```bash
systemctl status mind-map
systemctl restart mind-map
systemctl stop mind-map
journalctl -u mind-map -f    # live logs
```

---

## Project structure

```
Mind-Map/
├── backend.js          # Node.js backend (port 3001)
├── web/                # Vue 2 frontend
├── start-mindmap.sh    # Start backend + frontend
└── install-service.sh  # Install as systemd service
```

---

## Data

Mind map files are stored on the server filesystem. To set the save directory: open the app → click **Directory** → choose a folder.

---

## Share a mind map via the internet (ngrok)

You can publish a **single mind map** as a public, read-only, expiring link.
Only the small viewer server (port `3002`) is ever exposed to the internet —
the owner backend (`3001`) and the editor UI (`9173`) stay private.

### 1. Configure ngrok once

```bash
cp .env.example .env      # if you don't have a .env yet
# edit .env and set:
#   NGROK_AUTHTOKEN=<your token>     from https://dashboard.ngrok.com/get-started/your-authtoken
#   NGROK_DOMAIN=...                 (optional, static domain on your ngrok plan)
```

The token is read from `.env` at runtime and passed to ngrok via its
environment — it is never hardcoded or logged.

### 2. Share a mind map

- In the editor, click **Share** in the toolbar (currently open map), or the
  share icon next to any file in the file tree.
- Pick an expiry: **1h / 6h / 24h**, then **Create new link**.
- Copy the link and send it. **Stop** revokes it immediately.
- Creating a new link for the same file rotates the token, so the old link
  dies at once. Expired links return `410 Gone` instantly.

### 3. What link holders can (and cannot) do

- No login required — but the link only ever shows that one mind map,
  fullscreen, with zoom/pan.
- Strictly read-only: no editing, no creating/deleting nodes, no file access.
- Dashboard, file tree, owner APIs and every other path return `404/405`.

### Ports

| Service                 | Port   | Exposed via ngrok |
| ----------------------- | ------ | ----------------- |
| Owner API (`backend.js`)| 3001   | no                |
| Public viewer           | 3002   | **yes**           |
| Vue dev server          | 9173   | no                |

Share records live in `~/.mind-map-shares.json` (mode `0600`). Tokens are
256-bit random values (`base64url`), compared in constant time.
