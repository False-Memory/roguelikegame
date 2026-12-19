#!/bin/sh
cd "$(dirname "$0")"   # trials/godot/speed
O=../out/speed   # exports and logs (trials/godot/out/, not committed)
mkdir -p $O/logs $O/win $O/web
G="${GODOT:?set GODOT to the Godot 4.8 console program}"
"$G" --headless --path proj -- jobs=idle:1,rigid:1,rigid:4,kin:1,kin:4,soa:1,soa:4,soaov:1,soaov:4 warm=1000 n=10000 reps=2 > $O/logs/A_editor.log 2>&1
"$G" --headless --path proj -- jobs=rigid:1,rigid:4 iters=4 bias=0.3 warm=1000 n=10000 reps=2 > $O/logs/A_editor_tuned.log 2>&1
echo DONE >> $O/logs/A_editor_tuned.log
