# Parity yardstick

**What it is for.** The Godot port must play the same game as the JavaScript game. This folder is how that is
shown, in two ways:

1. **Byte for byte, on recorded fights.** A fixed bot plays a seeded fight and the recorder writes a JSON Lines file
   (format in `SPEC.md`) with the state every game second and a hash of the whole fight state. `golden/` holds 42
   such files from today's JavaScript game (7 heroes x stages 0 and 1 x seeds 1-3). Phase 0
   (`docs/port/phase0-determinism.md`) makes the JavaScript fight portable without changing these files; once it is
   done, the Godot port writes the same files from the same set-up and they must be identical.
2. **Statistically, through `accept.cjs`.** For changes that alter every random draw (and so can never be byte
   identical), 100 or more bot fights per hero are compared with the reference `ref-17dec.json` (120 fights each of
   heroes 0-2 on stage 0 from the game of 17 December 2026). It prints PASS or the numbers outside the band. Why and
   how well it works: `docs/studies/parity.md`.

Everything runs in Node from `tests/parity/`. The game is read from the folder `tests/lib/paths.cjs` finds;
`--game DIR` on `rec.cjs`, `rec2.cjs` and `scan.cjs` points at another copy. Output goes to `tests/out/`.

## The three commands

```sh
# 1. Play the 42 golden fights again (about 15 s with 18 at a time; measured) and compare them with golden/
node check.cjs                                            # must end "GOLDEN CHECK PASSED (42 of 42 ...)"
node check.cjs --record                                   # after a change to the rules that is meant: new golden/

# 2. Record a candidate: 100 fights for each hero the reference has (heroes 0-2, stage 0)
node batch.cjs --out ../out/parity/cand --heroes 0-2 --stages 0 --seeds 1-100

# 3. Judge the candidate statistically
node accept.cjs --ref ref-17dec.json ../out/parity/cand   # PASS, or the failing numbers; exit code 1 on FAIL
```

**Seeds.** The reference was built from seeds 1-120, and command 2 records seeds 1-100: the same fights. That is
right for its purpose, a different implementation or a change that alters every random draw. Run on the unchanged
JavaScript game it passes trivially, because the candidate is then a part of the reference; to see how often the
yardstick raises a false alarm, use `accept.cjs --selftest` or seeds the reference does not have (`--seeds 1001-1100`).

`check.cjs` is suite `golden` of `tests/all.cjs` and a step of the pull-request check. It fails when a fight
differs by one byte, when a fight was not recorded, and when its own test fight with foes 10% tougher is not told
apart from the golden file. By hand it is `batch.cjs` into a folder and `read.cjs --diff golden <folder>`.

`read.cjs --diff` names the first second where two recordings part and what differs. `read.cjs FILE` and
`read.cjs DIR` print summaries. `cmp` or any byte compare of the files is the strict form of command 1.

## Other files

| File | What it is |
|---|---|
| `SPEC.md` | The bot, the run set-up and the file format, precise enough to write the same files from another language. |
| `rec.cjs` | Records one fight: `node rec.cjs --hero 0 --stage 0 --seed 1 --out FILE`. `batch.cjs` runs many in parallel. |
| `rec2.cjs` | `rec.cjs` plus the phase-0 options: `--detmath` (portable maths from `tools/detmath/detmath.cjs`), `--sites FILE` (every maths and random call site), `--ranges FILE`, `--peril N`. Without them it writes the same files as `rec.cjs`. |
| `scan.cjs` | Lists the call sites of a pattern in the rules files: `node scan.cjs 'Math\.random' > ../out/parity/random.tsv`. |
| `accept.cjs` | Also `--make-ref OUT.json DIR...` (build a reference), `--table DIR` (spread table) and `--selftest DIR` (false-alarm rate). |
| `ref-17dec.json` | The reference used by command 3 (pass band and drift limit 1.75). |
| `spread-17dec.txt` | The same reference as a readable table (mean, sd, 5th-95th percentile per number). Not read by any tool. |

## When `golden/` and the reference may change

Only in a commit that says the results change on purpose (for example "Phase 0b: fight randomness split into its own
stream; golden files re-recorded"), and only after `accept.cjs` passed for that change. Re-record with command 1 into
`../out/parity/golden-new`, check it, then copy it over `golden/` in that same commit. A pure refactor (phase 0 steps
that "keep golden files") must leave all 42 files byte-identical; if one differs, the refactor is wrong, not the file.

When balance changes on purpose, the reference is rebuilt too: record 120 fights per hero with `batch.cjs`, then
`node accept.cjs --make-ref ref-<date>.json --dmax 1.75 <folder>`, and commit the new reference and its table under a
new date. The 360 recorded fights themselves are not committed.
