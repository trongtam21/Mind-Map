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
