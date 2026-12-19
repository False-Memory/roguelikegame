#!/bin/sh
# Series 2: optimised variants o1..o3 against soa, same session, native release then web release; JS grid twin.
cd "$(dirname "$0")"   # trials/godot/speed
O=../out/speed   # exports and logs (trials/godot/out/, not committed)
mkdir -p $O/logs $O/win $O/web
G="${GODOT:?set GODOT to the Godot 4.8 console program}"
K=${K:-soa,o1,o2,o3}
"$G" --headless --path proj --import > $O/logs/import3.log 2>&1
"$G" --headless --path proj --export-release "Windows" ../$O/win/game.exe > $O/logs/export_win3.log 2>&1
"$G" --headless --path proj --export-release "Web" ../$O/web/index.html > $O/logs/export_web3.log 2>&1
$O/win/game.console.exe --headless -- mode=bench warm=1000 n=10000 kinds=$K heroes=1,4 reps=2 > $O/logs/native_opt.log 2>&1
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?mode=bench&warm=1000&n=10000&kinds=$K&heroes=1,4&reps=2" node ../tools/webrun.cjs $O/web 1800 > $O/logs/web_opt.log 2>&1
node js/twin_grid.js 2 > $O/logs/node_grid.log 2>&1
echo SERIES2 DONE
