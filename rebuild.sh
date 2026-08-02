#!/bin/bash
set -e

cd "$(dirname "$0")/web"
npm run build

sed -i 's|"https://www\.google-analytics\.com/collect"|""|g' ../dist/js/*.js

cd ..
docker build -t mind-map .

sudo systemctl restart mind-map
sudo systemctl restart mind-map-backend
echo "Done. Running at http://localhost:1337"
