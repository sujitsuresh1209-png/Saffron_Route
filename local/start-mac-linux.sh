#!/bin/sh
# SaffronRoute local server for macOS / Linux: opens http://localhost:8080
cd "$(dirname "$0")"
if command -v node >/dev/null 2>&1; then exec node serve.js; fi
PORT=8080
( sleep 1; (open -a "Google Chrome" "http://localhost:$PORT/" 2>/dev/null || open "http://localhost:$PORT/" 2>/dev/null || xdg-open "http://localhost:$PORT/") ) &
echo "SaffronRoute is running at http://localhost:$PORT/  (Ctrl+C to stop)"
exec python3 -m http.server $PORT --bind 127.0.0.1
