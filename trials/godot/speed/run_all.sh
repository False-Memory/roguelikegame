#!/bin/sh
# Full measurement series, one after another (never two at once). Logs in ../out/speed/logs/.
cd "$(dirname "$0")"   # trials/godot/speed
O=../out/speed   # exports and logs (trials/godot/out/, not committed)
mkdir -p $O/logs $O/win $O/web
G="${GODOT:?set GODOT to the Godot 4.8 console program}"
K=obj,soa,soa_fast,soa_untyped
node js/node_bench.cjs 1000 10000 2 > $O/logs/node.log 2>&1
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?warm=1000&n=10000&reps=2" node ../tools/webrun.cjs jsweb 120 > $O/logs/edgejs.log 2>&1
"$G" --headless --path proj --script res://tools/run_bench.gd -- 1000 10000 1 $K > $O/logs/editor.log 2>&1
$O/win/game.console.exe --headless -- mode=bench warm=1000 n=10000 kinds=$K heroes=1,4 > $O/logs/native.log 2>&1
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?mode=bench&warm=1000&n=10000&kinds=$K&heroes=1,4" node ../tools/webrun.cjs $O/web 1500 > $O/logs/web.log 2>&1
# repeat of the deciding numbers (soa), same session
$O/win/game.console.exe --headless -- mode=bench warm=1000 n=10000 kinds=soa heroes=1,4 > $O/logs/native_rep2.log 2>&1
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?mode=bench&warm=1000&n=10000&kinds=soa&heroes=1,4" node ../tools/webrun.cjs $O/web 600 > $O/logs/web_rep2.log 2>&1
node js/node_bench.cjs 1000 10000 1 > $O/logs/node_rep3.log 2>&1
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?warm=1000&n=10000&reps=1" node ../tools/webrun.cjs jsweb 120 > $O/logs/edgejs_rep3.log 2>&1
echo SERIES DONE > $O/logs/done.txt
