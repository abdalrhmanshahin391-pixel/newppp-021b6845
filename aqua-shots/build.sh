#!/bin/sh
# usage: SITE=/path/to/all-things-recreated ./build.sh
set -e
cd "$(dirname "$0")"
printf '@import "%s/src/styles.css";\n@source "%s/src";\n' "$SITE" "$SITE" > styles-entry.css
node "$SITE/node_modules/vite/bin/vite.js" build --config vite.config.mjs
