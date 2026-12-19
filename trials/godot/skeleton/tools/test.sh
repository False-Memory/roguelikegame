#!/usr/bin/env bash
# The slice's ONE test command (Git Bash on Windows, or any bash):
#   bash tools/test.sh            (from the slice folder, or give its path: bash <slice>/tools/test.sh)
# It (1) imports the project, (2) runs every GDScript test (tests/run_all.gd), (3) runs the main scene for
# 300 frames without a window in demo mode. Every part's log is checked for error and warning lines, because
# Godot does not always give a non-zero exit code for a script error. Logs are kept in trials/godot/out/skeleton-logs/
# (outside the project; not committed).
# Last line: "ALL SLICE TESTS PASSED", or "SLICE TESTS FAILED" after a list of what failed.
# The Godot 4.8 console program: set GODOT (or G) to it; without either, "godot" on the PATH is used.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
G="${GODOT:-${G:-godot}}"
if ! command -v "$G" > /dev/null 2>&1 && [ ! -x "$G" ]; then
  echo "Godot program not found: '$G'. Set GODOT to the Godot 4.8 console program."; echo "SLICE TESTS FAILED"; exit 1
fi
LOGS="$HERE/../out/skeleton-logs"
mkdir -p "$LOGS"
FAILED=()

# Lines that mean trouble. Godot prints "ERROR:", "SCRIPT ERROR:", "WARNING:", "Parse Error" and
# "USER ERROR/WARNING" (push_error / push_warning).
bad_lines() { grep -nE 'ERROR|WARNING|Parse Error|Failed to load|Cannot|Invalid' "$1" ; }

run_part() { # name, log file, required final text, command...
  local name="$1" log="$2" need="$3"; shift 3
  "$@" > "$log" 2>&1
  local code=$?
  echo "--- $name (exit $code) ---"
  grep -vE '^\s*$' "$log" | grep -vE '^Godot Engine v|^OpenGL API|^Vulkan|^$' | tail -n 40
  if [ -n "$need" ] && ! grep -qF "$need" "$log"; then FAILED+=("$name: missing line '$need'"); fi
  if bad_lines "$log" > "$log.bad"; then FAILED+=("$name: $(wc -l < "$log.bad") error/warning lines (first 20 above)"); head -n 20 "$log.bad"; fi
  if [ "$code" -ne 0 ]; then FAILED+=("$name: exit code $code"); fi
}

run_part "import" "$LOGS/import.log" "" "$G" --headless --path "$HERE" --import
run_part "gdscript tests" "$LOGS/tests.log" "GDSCRIPT TESTS PASSED" "$G" --headless --path "$HERE" --script res://tests/run_all.gd
run_part "main scene 300 frames" "$LOGS/main.log" "SLICE main exit frames=300" "$G" --headless --path "$HERE" --quit-after 300 -- --demo

echo
if [ ${#FAILED[@]} -eq 0 ]; then
  echo "ALL SLICE TESTS PASSED"
  exit 0
fi
for f in "${FAILED[@]}"; do echo "FAILED: $f"; done
echo "SLICE TESTS FAILED"
exit 1
