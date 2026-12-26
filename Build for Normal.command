#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if command -v node >/dev/null 2>&1; then
  exec node tools/build-poki.cjs --normal --open
fi
exec /usr/bin/python3 tools/build-poki.py --normal --open
