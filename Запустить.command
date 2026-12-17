#!/bin/zsh
set -e
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1
url='http://127.0.0.1:3100'
ready() {
  curl -fsS --max-time 2 "$url/" 2>/dev/null | grep -q 'AI Мастер-план Эксперт VG'
}
if ready; then
  open "$url/data-ai"
  exit 0
fi
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo 'Установите Node.js 22.15 или новее с nodejs.org, затем повторите запуск.'
  read -r '?Нажмите Enter для закрытия.'
  exit 1
fi
if [ ! -x node_modules/.bin/next ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  npm install --cache "${TMPDIR:-/private/tmp}/master-plan-npm-cache"
fi
npm run db:setup
if [ ! -f .next/BUILD_ID ] || [ -n "$(find app lib prisma/schema.prisma scripts next.config.ts package-lock.json -newer .next/BUILD_ID -print -quit)" ]; then
  npm run build
fi
echo "Откройте $url/data-ai в браузере. Остановка через Ctrl+C."
(
  for attempt in {1..45}; do
    if ready; then open "$url/data-ai"; break; fi
    sleep 1
  done
) &
npm start
