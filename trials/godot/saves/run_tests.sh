#!/bin/sh
# Every headless check of the save trial, from the repository:
#   GODOT=<the Godot 4.8 console program> sh trials/godot/saves/run_tests.sh
# 1. jsvm.cjs ref: today's JS save code (the snapshot in snap/) against the frozen gold files (fixtures/gold-*.json).
# 2. stress.cjs: 300 varied saves and today's JS output for each, written to trials/godot/out/saves/stress/.
# 3. Godot (headless, straight from proj/): test_saves.gd (101 checks), stress.gd (300 saves byte for byte),
#    import.gd (save file and save code), nums2.gd (17,000 numbers), fmt.gd (writer against JS).
# 4. jsvm.cjs accept: today's JS loads every save Godot wrote (trials/godot/out/saves/godot-written/) unchanged.
# Godot exits with code 0 even after a script error, so each part is judged by the line it must print.
# nums2.gd must read and write all 17,000 numbers exactly; fmt.gd must differ from JS only in the recorded 5e-324 case.
# Last line: "SAVE TRIAL CHECKS PASSED" or "SAVE TRIAL CHECKS FAILED".
cd "$(dirname "$0")" || exit 1
G="${GODOT:?set GODOT to the Godot 4.8 console program}"
O=../out/saves
mkdir -p "$O/logs"
fail=0
part() { # name, log, required text, command...
  n="$1"; log="$O/logs/$2"; need="$3"; shift 3
  "$@" > "$log" 2>&1
  grep -vE '^\s*$|^Godot Engine v|^\[|^.\[' "$log" | tail -n 3 | sed "s/^/  $n: /"
  if ! grep -qF "$need" "$log"; then echo "FAIL $n: missing '$need'"; fail=1; fi
  if grep -E "SCRIPT ERROR|Parse Error|^ERROR" "$log"; then echo "FAIL $n: Godot printed errors"; fail=1; fi
}
part "jsvm ref" ref.log "REF OK" node jsvm.cjs ref "$O/refjs"
part "stress.cjs" stress_js.log "wrote 300 cases" node stress.cjs "$O/stress"
part "import" import.log "" "$G" --headless --path proj --import
part "test_saves" test_saves.log "ALL SAVE CHECKS PASSED" "$G" --headless --path proj --script res://tools/test_saves.gd
part "stress.gd" stress_gd.log "stress: 300 byte-identical, 0 different" "$G" --headless --path proj --script res://tools/stress.gd
part "import.gd" import_gd.log "IMPORT CHECKS PASSED" "$G" --headless --path proj --script res://tools/import.gd
part "nums2.gd" nums2.log "NUMS2 DONE" "$G" --headless --path proj --script res://tools/nums2.gd
grep -qF "writer differs from JS on 0/17000" "$O/logs/nums2.log" && grep -qF "parser exact: 17000/17000" "$O/logs/nums2.log" || { echo "FAIL nums2.gd: the reader or writer is not exact"; fail=1; }
part "fmt.gd" fmt.log "FMT DONE" "$G" --headless --path proj --script res://tools/fmt.gd
# Recorded on 17 Dec 2026: the only difference is 5e-324 (numbers below about 2.2e-308 read as 0; saves never hold them).
grep -qF "differs at item 11: JS 5e-324  mine 0" "$O/logs/fmt.log" && [ "$(grep -c "differs at item" "$O/logs/fmt.log")" -eq 1 ] || { echo "FAIL fmt.gd: differences other than the recorded 5e-324"; fail=1; }
part "jsvm accept" accept.log "ACCEPT OK" sh -c "node jsvm.cjs accept $O/godot-written/*.json"
if [ $fail -eq 0 ]; then echo "SAVE TRIAL CHECKS PASSED"; else echo "SAVE TRIAL CHECKS FAILED"; exit 1; fi
