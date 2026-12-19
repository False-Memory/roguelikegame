#!/bin/sh
# Checks that the twin fight gives the same state in every language (no export needed):
#   GODOT=<the Godot 4.8 console program> sh trials/godot/speed/check_hashes.sh
# 1. JavaScript (Node): js/node_bench.cjs, object and packed-array versions;
# 2. GDScript straight from the project (Godot console program, headless): the packed-array version (soa) and the
#    fastest rewrite (o4b).
# Every run must print hashes=dc0e2515 with 1 hero and hashes=83f5cdbe with 4 heroes (1000 warm-up steps, then
# 10000 timed steps; the hash covers every timed step). The GDScript half takes a few minutes: the editor build is
# slower than an exported release. Timings printed here are not the trial's numbers (see docs/godot/speed.md).
# Godot exits with code 0 even after a script error, so the output is read, not the exit code.
# Last line: "TWIN HASHES MATCH" or "TWIN HASHES FAILED".
cd "$(dirname "$0")" || exit 1
G="${GODOT:?set GODOT to the Godot 4.8 console program}"
O=../out/speed/logs
mkdir -p "$O"
fail=0
want() { # file, kind, heroes, hash
  if grep -E "kind=$2 heroes=$3 .*hashes=$4( |$)" "$1" > /dev/null; then echo "ok   $2 heroes=$3 hashes=$4"
  else echo "FAIL $2 heroes=$3: expected hashes=$4"; fail=1; fi
}
node js/node_bench.cjs 1000 10000 1 > "$O/check_node.log" 2>&1
grep "^NODE rep" "$O/check_node.log"
for k in obj soa; do want "$O/check_node.log" $k 1 dc0e2515; want "$O/check_node.log" $k 4 83f5cdbe; done
"$G" --headless --path proj --import > "$O/check_import.log" 2>&1
"$G" --headless --path proj --script res://tools/run_bench.gd -- 1000 10000 1 soa,o4b > "$O/check_godot.log" 2>&1
grep "^EDITOR rep" "$O/check_godot.log"
for k in soa o4b; do want "$O/check_godot.log" $k 1 dc0e2515; want "$O/check_godot.log" $k 4 83f5cdbe; done
if grep -E "SCRIPT ERROR|Parse Error|^ERROR" "$O/check_import.log" "$O/check_godot.log"; then echo "FAIL Godot printed errors"; fail=1; fi
grep -q "ALL BENCH DONE" "$O/check_godot.log" || { echo "FAIL Godot did not finish"; fail=1; }
if [ $fail -eq 0 ]; then echo "TWIN HASHES MATCH"; else echo "TWIN HASHES FAILED"; exit 1; fi
