#!/bin/sh
# exports + Windows export runs (way A and way B), one after another
cd "$(dirname "$0")"   # trials/godot/speed
O=../out/speed   # exports and logs (trials/godot/out/, not committed)
mkdir -p $O/logs $O/win $O/web
G="${GODOT:?set GODOT to the Godot 4.8 console program}"
"$G" --headless --path proj --import > $O/logs/import2.log 2>&1
mkdir -p $O/win $O/web
"$G" --headless --path proj --export-release "Windows" ../$O/win/game.exe > $O/logs/export_win.log 2>&1
"$G" --headless --path proj --export-release "Web" ../$O/web/index.html > $O/logs/export_web.log 2>&1
ls -la $O/win $O/web > $O/logs/export_ls.log
echo EXPORTS DONE
