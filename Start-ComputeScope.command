#!/bin/bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo 'Install Node.js 24 LTS, then reopen this launcher.'
  read -r -p 'Press Return to close.'
  exit 1
fi
if [ ! -d node_modules ]; then npm ci; fi
if [ ! -f .env ]; then
  echo 'First run: open Terminal here and run npm run demo:setup.'
  echo 'Docker Desktop must be installed and running.'
  read -r -p 'Press Return to close.'
  exit 1
fi
echo 'Open http://127.0.0.1:3000 after the server is ready.'
npm start
