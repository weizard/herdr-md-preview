#!/bin/sh
# Copy the mod into the Herdr app home and check it. Herdr adds it to the layout's
# link_handlers the first time it sees the mod's link rules.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
node --test "$here"/tests/*.test.mjs
mkdir -p "$home/mods/md-preview"
cp "$here"/mods/md-preview/*.js "$here/mods/md-preview/mod.json" "$home/mods/md-preview/"
herdr-app check "$home/mods/md-preview"
echo "Installed. Cmd-click a .md path in a terminal, or \"Markdown preview\" in the command palette."
