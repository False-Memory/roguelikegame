#!/bin/sh
# Series 1: exports, then phase profiles and micro-benchmarks, one at a time.
cd "$(dirname "$0")"   # trials/godot/speed
O=../out/speed   # exports and logs (trials/godot/out/, not committed)
mkdir -p $O/logs $O/win $O/web
G="${GODOT:?set GODOT to the Godot 4.8 console program}"
"$G" --headless --path proj --export-release "Windows" ../$O/win/game.exe > $O/logs/export_win2.log 2>&1
"$G" --headless --path proj --export-release "Web" ../$O/web/index.html > $O/logs/export_web2.log 2>&1
$O/win/game.console.exe --headless -- mode=prof warm=1000 n=10000 heroes=1,4 reps=2 > $O/logs/native_prof.log 2>&1
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?mode=prof&warm=1000&n=10000&heroes=1,4&reps=2" node ../tools/webrun.cjs $O/web 900 > $O/logs/web_prof.log 2>&1
$O/win/game.console.exe --headless -- mode=micro reps=2 > $O/logs/native_micro.log 2>&1
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?mode=micro&reps=2" node ../tools/webrun.cjs $O/web 600 > $O/logs/web_micro.log 2>&1
for r in 1 2; do for h in 1 4; do node js/jsprof.cjs node $h >> $O/logs/js_prof_node.log 2>&1; node js/jsprof.cjs edge $h >> $O/logs/js_prof_edge.log 2>&1; done; done
node js/micro.js > $O/logs/node_micro.log 2>&1; node js/micro.js >> $O/logs/node_micro.log 2>&1
WEBRUN_UNTIL="ALL MICRO DONE" node ../tools/webrun.cjs jsmicro 120 > $O/logs/edge_micro.log 2>&1
echo SERIES1 DONE
