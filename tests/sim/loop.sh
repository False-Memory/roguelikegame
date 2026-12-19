#!/bin/sh
# Re-runs fight.cjs, adding each missing global as a page stand-in, until it runs. Prints the list it needed.
cd "$(dirname "$0")"
S=""
for i in $(seq 1 60); do
  out=$(STUBS="$S" timeout 200 node fight.cjs "$@" 2>&1)
  m=$(echo "$out" | grep -o '^MISSING [A-Za-z0-9_$]*' | head -1 | cut -d' ' -f2)
  if [ -z "$m" ]; then echo "$out" | head -60; echo "EXTRA STUBS: $S"; exit 0; fi
  S="$S${S:+,}$m"
done
echo "gave up: $S"
