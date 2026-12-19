#!/bin/sh
# Series 3: everything that is compared, in one session, one program at a time, 2 rounds.
cd "$(dirname "$0")"   # trials/godot/speed
O=../out/speed   # exports and logs (trials/godot/out/, not committed)
mkdir -p $O/logs $O/win $O/web
G="${GODOT:?set GODOT to the Godot 4.8 console program}"
"$G" --headless --path proj --import > $O/logs/import4.log 2>&1
"$G" --headless --path proj --export-release "Windows" ../$O/win/game.exe > $O/logs/export_win4.log 2>&1
"$G" --headless --path proj --export-release "Web" ../$O/web/index.html > $O/logs/export_web4.log 2>&1
for r in 1 2; do
 node js/node_bench.cjs 1000 10000 1 > $O/logs/s3_node_r$r.log 2>&1
 node js/twin_grid.js 1 > $O/logs/s3_nodegrid_r$r.log 2>&1
 WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?warm=1000&n=10000&reps=1" node ../tools/webrun.cjs jsweb 120 > $O/logs/s3_edgejs_r$r.log 2>&1
 $O/win/game.console.exe --headless -- mode=bench warm=1000 n=10000 kinds=soa,o3,o4a,o4b heroes=1,4 reps=1 > $O/logs/s3_native_r$r.log 2>&1
 $O/win/game.console.exe --headless -- mode=bench warm=1000 n=10000 kinds=obj heroes=1 reps=1 > $O/logs/s3_native_obj_r$r.log 2>&1
 WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?mode=bench&warm=1000&n=10000&kinds=soa,o3,o4a,o4b&heroes=1,4&reps=1" node ../tools/webrun.cjs $O/web 1500 > $O/logs/s3_web_r$r.log 2>&1
 WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?mode=bench&warm=1000&n=10000&kinds=obj&heroes=1&reps=1" node ../tools/webrun.cjs $O/web 900 > $O/logs/s3_web_obj_r$r.log 2>&1
 $O/win/game.console.exe --headless -- mode=prof pk=o4b_prof warm=1000 n=10000 heroes=1,4 reps=1 > $O/logs/s3_native_prof_o4b_r$r.log 2>&1
 WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?mode=prof&pk=o4b_prof&warm=1000&n=10000&heroes=1,4&reps=1" node ../tools/webrun.cjs $O/web 900 > $O/logs/s3_web_prof_o4b_r$r.log 2>&1
done
echo SERIES3 DONE > $O/logs/series3.done
