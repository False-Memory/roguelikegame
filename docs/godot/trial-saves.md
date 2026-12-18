# Godot trial: do saves carry over? (17 Dec 2026)

Yes. Players' saves carry over to Godot, and all four pass marks pass. My GDScript port of the save reader gives exactly the gold result for all 8 fixtures (101 of 101 checks, run twice). It also matches today's game byte for byte on 600 damaged or unusual saves. Saves written by Godot load in today's game with 0 differences. future.json is left untouched. A Godot web build served from the game's own address read and wrote the existing localStorage save for 9 of 9 fixtures, and today's game accepted the result. The catch: Godot's own JSON tools are not safe for saves. Godot read about 12% of full-precision numbers one bit off, sorted keys, cut digits, and once wrote text today's game cannot read. A small hand-written reader and writer (about 620 lines) fixes all of this.

## Report

ANSWER
Players' saves can carry over to a Godot version, in the browser and in a Windows program. All four pass marks pass. There is one condition: Godot's built-in JSON functions must not be used for saves as they are. They change numbers and key order, and once they wrote a save today's game could not read at all. I wrote a small replacement reader and writer, and with it nothing is lost or changed.

WHAT I BUILT (all in C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/godot/trial/save/)
- proj/save/meta_port.gd: the save reader of today's game in typed GDScript. It ports from meta.js metaUp, metaSteps[0] (a save without a version gets the 12 kept arts), metaVer and metaRestore, with metaFresh, metaInt, metaObj, metaCounts, metaHero, metaItem, metaBag, metaDaily and metaRankRefund. It also ports the five feature cleaners: arsenal (arts.js), renown (ranks.js), vows (vows.js, with vowTrim), ascent (ascent.js) and sav (saves.js).
- proj/save/save_json.gd: the safe reader and writer. The reader is strict (it refuses what JavaScript's JSON.parse refuses) and reads numbers exactly. The writer writes text exactly as JavaScript's JSON.stringify does.
- proj/save/exact_num.gd: exact conversion between decimal text and numbers, using small big-number arithmetic.
- proj/save/save_store.gd: ports metaLoad, metaWrite, metaKeepOld, the holds ('newer' and 'stale') and savOnWrite. Storage can be memory, files under user://, or the browser's localStorage through JavaScriptBridge.
- proj/web_main.gd and proj/main.tscn: the web build. Exports: web/A and web/B (31 MB) and win/ (savetrial.exe 104.5 MB plus a 35 KB data file).
- Tests: proj/tools/test_saves.gd, stress.gd, import.gd, fmt.gd and nums2.gd; jsvm.cjs (today's JS in a Node vm), stress.cjs and webtest.cjs (Playwright).
- snap/ holds copies of the game's JS files taken at the start, because other agents are editing meta.js. They give the same values as the frozen gold for all 8 fixtures.

1. FIXTURES (measured)
All 8 have the same values as the gold files, and all 8 are byte-identical to today's JS output, key order included. Restoring a result a second time changes nothing, and the input is never changed. Through the store, the load writes only the .v0 copy, plus the old-ranks write-back for old-v1 and old-v2, exactly as meta.js does.
- 101 of 101 checks passed, run twice.
- A deliberately broken copy of the port gave 15 failures, so the test catches mistakes.
- Stress test: 600 generated saves (wrong types, damaged items, unknown keys, Unicode, number-like keys, full-precision decimals). 600 of 600 came out byte-identical to today's JS, over two runs with different seeds. This found and fixed two real problems:
  - A float written in GDScript source can be read wrong: 9007199254740991.0 becomes ...990.
  - JavaScript always lists number-like keys such as "7" first. Godot keeps the order they were added in.
- Differences from the gold: none.

2. JSON TRAPS IN GODOT 4.8 (all measured)
- Every number comes back as a decimal number (float). JSON.stringify then writes 5 as "5.0", and 1797529479998 as "1797529479998.0".
- JSON.stringify sorts keys by default.
- By default it also cuts digits: 0.30000000000000004 becomes 0.3, 2/3 becomes 0.666666666666667, and 1e-300 becomes "-0.0".
- It writes control characters inside text unescaped. Today's game then cannot read the whole save ("Bad control character"), so it would set the save aside and start a fresh account.
- It writes INF as 1e99999 (JavaScript writes null).
- The reader accepts {"a":1,} (JavaScript refuses it) and refuses a lone "\ud83d" (JavaScript accepts it).
- Reading numbers is not exact. Of 17,000 test numbers, Godot read 14,870 right:
  - 1,596 of 10,000 random numbers between 0 and 2 were one or more steps off (up to 109 steps for small numbers), and 534 of 5,000 between 0 and a million;
  - whole numbers and two-decimal values were all exact.
  This matters because today's save keeps daily.stats.seconds as raw run time (game.js runTrack), a full-precision decimal. String.to_float and decimal numbers typed in GDScript code have the same fault (1.9999999999999998 reads as 2.0).
- Godot's full-precision writing was not the shortest form in 5 of 17,000 cases.
- My reader and writer: 17,000 of 17,000 read exactly, and 0 of 17,000 written differently from JavaScript.
- Large whole numbers up to 2^53 are exact. Empty [] and {} stay apart. null and Unicode (CJK, emoji) round-trip.
- Godot's RegEx "^...$" accepts a text ending in a newline; JavaScript does not. So I check save ids by hand.

The safe pattern: never use JSON.parse_string or JSON.stringify on a save. Use save_json.gd parse() and write(), and convert every value through the typed helpers in meta_port.gd (int_of, obj, truthy). truthy is needed because Godot treats an empty list as false and JavaScript treats it as true.

Round trip (measured): 9 files written by Godot loaded in today's JS with 0 differences, nothing written at load, and save() byte-identical. For comparison, Godot's plain JSON.stringify version of the same changed save could not be loaded at all. With the control character removed, it still changed one value (0.3333333333333333 to 0.333333333333333) and the key order.

3. FUTURE SAVE (measured)
future.json (v:99) is held as 'newer'. save() is refused, the stored file stays byte-identical, nothing is written to any key and no other file appears. In memory the reader gives the same result as today's JS (today-future.json). A save file or save code with v:99 is refused the way saves.js savCheck refuses it.

4. WEB
- What user:// is in a web build (measured): an IndexedDB database named "/userfs" at the site's address (Godot reports /userfs/godot/app_userdata/<name>).
- Does it survive an update (measured): yes. Build B at the same address read the file build A had written, in the same browser profile. Like localStorage, it belongs to the address (scheme, host and port), not to the game's files.
- How long it lasts (cited, not measured): until the player clears site data or the browser evicts it. Safari can delete it after 7 days without a visit.
- Can it read today's save (measured, the deciding question): yes. Today's game and the Godot export were served from one address (game at "/", Godot at "/godot/"). Godot read "mistbound.survival.v1" through JavaScriptBridge, cleaned it, kept the .v0 copy and wrote it back. Today's game then opened the same address and loaded it with no hold. Final run: 77 ok, 0 fail.
- The first full run had 6 failures. All came from my harness: old-v1/v2 are stamped during the old-ranks write-back, and today's game itself clears the refund notice and deals bounties. A control run without Godot ends the same, and I fixed the harness.
- Precondition: the Godot build must be served from the same scheme, host and port as today's game. A different domain cannot see the save.

5. WINDOWS
- Where the save lives (measured): with config/use_custom_user_dir it is %APPDATA%\<name>; my test build used C:/Users/Daniel Tian/AppData/Roaming/MistboundSaveTrial, which I deleted afterwards. Without that setting it is %APPDATA%\Godot\app_userdata\<project> (cited).
- Bringing a browser save over (measured): import.gd ports savUncode and the deciding parts of savCheck. Both an exported save file and a "W1" save code (base64url of gzip, decoded with Marshalls.base64_to_raw and decompress_dynamic with COMPRESSION_GZIP) gave accounts byte-identical to today's JS for "now" and "old-v2". The player would press "export save file" or copy the save code in the browser, then load the file or paste the code in the Windows program.
- Not ported: savSafe's markup and size checks.

6. A SERVER-HELD SAVE LATER
- The server's copy becomes the truth; localStorage, user:// and the Windows file become a cache only.
- Moving from browser to Windows to phone becomes "log in", not file or code import.
- The version steps and the cleaner run once, on the server, in one language: the GDScript port then only reads the server's text.
- The 'newer' and 'stale' holds become server version checks, which work across devices.
- The JSON traps stay as long as Godot reads or writes save text, so save_json.gd is still needed.

WHAT I DID NOT CHECK
- The 'broken' hold cannot be ported as it is: GDScript has no try/catch, so a cleaner bug cannot be caught the way meta.js does it.
- 'stale' between a Godot tab and a JS tab open at the same time.
- Browsers other than Edge, and storage limits or eviction.
- Very tiny numbers below about 2.2e-308 read as 0 in my reader; saves never hold them.
- The live meta.js (I tested my snapshot, which matches the gold).

LEFT OVER: a mistake of mine (an unset shell variable) wrote 600 test files to E:\Git\proj\stress. Deleting it was blocked by a safety check, so the folder needs to be removed by hand.

## Pass marks

| Mark | Result | Number |
|---|---|---|
| (1) all eight fixtures give exactly the gold result | pass | Measured. 8 of 8 have the same values as the gold files (gold plus v:1, plus the 12 kept arts for the 6 old saves), and 8 of 8 are byte-identical to today's JS metaRestore output. tools/test_saves.gd: 101 passed, 0 failed, run twice (282 ms and 291 ms on the last two runs). A deliberately broken copy of the port gave 15 failures, so the test does catch errors. Stress test: 600 of 600 varied saves byte-identical (two seeds). |
| (2) the round trip Godot to JavaScript loses nothing | pass | Measured. 9 files written by Godot (8 fixtures plus one changed in play, with Unicode, a control character, full-precision decimals and a 13-digit number) were loaded by the snapshot meta.js in a Node vm: 0 differences, nothing written at load, and save() gave byte-identical text. In the real game page, 7 of 9 loaded with 0 differences. For old-v1 and old-v2 the game's own lobby then cleared the refund notice (and dealt the daily bounties for old-v1); a control run on the original files without Godot ends the same. |
| (3) future.json is left untouched | pass | Measured. Godot holds it as 'newer' (version 99) and save() returns false, also after a change in memory. The file stays byte-identical (4567 bytes), nothing is written to any key, and no other file appears. In the web build the localStorage text was also byte-identical, and today's game also held 'newer'. |
| (4) the Godot web build reads and writes the existing browser save from the same address | pass | Measured. Headless Edge, today's game and the Godot export on one origin (127.0.0.1:18765). All 9 fixtures were read through JavaScriptBridge and written back; the restored text matched today's JS output (byte-identical for 7, equal apart from the save stamp for old-v1/v2). webtest.cjs: 77 ok, 0 fail on the final full run. 2.3 to 6.2 s from opening the page to the result. |

## Time lost to Godot itself

| What | Cause | Kind | Minutes |
|---|---|---|---|
| A script error in _init() meant quit() was never reached, and the headless process ran forever with no output until I killed it | With --script, a runtime error does not end the program; it keeps running with no main loop work and still exits 0 once a timeout kills it | misleading error or exit code | 5 |
| My first JSON probe failed to parse | GDScript processes \" and \u escapes inside its own string literals, so the JSON text in the script was not what I meant (partly my own slip) | other | 3 |
| Godot reads about 1 in 8 full-precision numbers one or more steps off (up to 109 for small numbers); 1.9999999999999998 becomes 2.0; the float literal 9007199254740991.0 in GDScript source becomes ...990 | The number reader in JSON, String.to_float and the GDScript tokenizer is not exactly rounded; the docs do not mention it. I had to write exact_num.gd | other | 30 |
| JSON.stringify sorts keys by default, cuts digits unless full_precision is set, writes control characters raw (text JavaScript cannot read), writes INF as 1e99999, and is not always shortest even with full precision | Defaults and behaviour of Godot's JSON class differ from JavaScript; I had to write my own writer | documentation | 12 |
| The JSON parser accepts trailing commas and refuses a lone \ud83d, both unlike JavaScript | Godot's JSON parser is more lenient in one place and stricter in another; I had to write a strict parser | other | 10 |
| The RegEx ^[a-z0-9]{1,24}$ matches 'abc\n' | Godot's RegEx (PCRE2) lets $ match before a final newline, unlike JavaScript | other | 2 |
| The exported Windows .console.exe under --headless kept running behind a pipe until the tool timed out | A main scene that never calls quit runs forever headless; the console wrapper and the pipe hid the output; --quit-after 30 fixed it | no-window limit | 4 |
