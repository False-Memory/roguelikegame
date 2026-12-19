#!/bin/sh
cd "$(dirname "$0")"   # trials/godot/speed
O=../out/speed   # exports and logs (trials/godot/out/, not committed)
mkdir -p $O/logs $O/win $O/web
W=$O/win/game.console.exe
WR="node ../tools/webrun.cjs"
$W --headless -- jobs=idle:1,rigid:1,rigid:4,kin:1,kin:4,soa:1,soa:4,native:1,native:4 warm=1000 n=10000 reps=2 > $O/logs/A_win.log 2>&1
$W --headless -- jobs=rigid:1,rigid:4 iters=4 bias=0.3 warm=1000 n=10000 reps=2 > $O/logs/A_win_tuned.log 2>&1
$W --headless -- jobs=rigid:1,kin:1 warm=200 n=1000 dump=1 steps=100 > $O/logs/det_win_steps100.log 2>&1
$W --headless -- jobs=rigid:1,kin:1 warm=200 n=1000 dump=1 steps=1 tps=60 > $O/logs/det_win_realtime.log 2>&1
$W --headless -- jobs=rigid:1,kin:1 warm=200 n=1000 dump=1 steps=100 > $O/logs/det_win_steps100_b.log 2>&1
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?jobs=rigid:1,kin:1&warm=200&n=1000&dump=1" $WR $O/web 300 > $O/logs/det_web.log 2>&1
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?jobs=idle:1,rigid:1,rigid:4,kin:1,kin:4,soa:1,soa:4&warm=1000&n=10000&reps=2" $WR $O/web 1700 > $O/logs/A_web.log 2>&1
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?jobs=rigid:1,rigid:4&iters=4&bias=0.3&warm=1000&n=10000&reps=2" $WR $O/web 600 > $O/logs/A_web_tuned.log 2>&1
echo ALLC DONE > $O/logs/C_done.txt
