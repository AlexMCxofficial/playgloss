#!/bin/sh
set -eu

source_dir=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
data_dir=${XDG_DATA_HOME:-"$HOME/.local/share"}
install -Dm644 "$source_dir/linux/playgloss-web.desktop" "$data_dir/applications/playgloss-web.desktop"
install -Dm644 "$source_dir/web/logo.svg" "$data_dir/icons/hicolor/scalable/apps/playgloss-web.svg"
printf '%s\n' 'Installed PlayGloss (Browser) in your application menu.'
