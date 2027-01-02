#!/usr/bin/env python3
"""Encodes temporary PCM16 SFX rendered by godot/tools/bake_sfx.gd into a single QOA archive (baked.sfx).

Implements the QOA ("Quite OK Audio", Dominic Szablewski, MIT) format specification cleanly in pure Python 3
with zero external dependencies so both Windows dev machines and GitHub Actions runners produce identical,
Godot-native AudioStreamWAV (FORMAT_QOA) streams.

Archive layout ("SFXQ"):
  4B  magic "SFXQ"
  4B  sample_rate (uint32 LE)
  4B  entry_count (uint32 LE)
  4B  index_len (uint32 LE)
  NB  UTF-8 JSON object: { "<name>#<v>": [offset, length, loop_01, num_samples], ... }
  ..  concatenated standard QOA ("qoaf") payloads (offsets relative to start of file)
"""

import array
import concurrent.futures
import json
import math
import os
import struct
import sys
import time

QOA_SLICE_LEN = 20
QOA_SLICES_PER_FRAME = 256
QOA_FRAME_LEN = QOA_SLICES_PER_FRAME * QOA_SLICE_LEN

# Official QOA specification tables (MIT, https://qoaformat.org/)
QOA_QUANT_TAB = (
    7, 7, 7, 5, 5, 3, 3, 1,
    0,
    0, 2, 2, 4, 4, 6, 6, 6,
)

QOA_SCALETAB = (
    1, 7, 21, 45, 84, 138, 211, 304, 421, 562, 731, 928, 1157, 1419, 1715, 2048,
)

QOA_RECIP_TAB = (
    65536, 9363, 3121, 1457, 781, 475, 311, 216, 156, 117, 90, 71, 57, 47, 39, 32,
)

QOA_DEQUANT_TAB = tuple(
    tuple(
        int(sf * m + 0.5) if m > 0 else -int(sf * (-m) + 0.5)
        for m in (0.75, -0.75, 2.5, -2.5, 4.5, -4.5, 7.0, -7.0)
    )
    for sf in QOA_SCALETAB
)


def _qoa_div(v: int, recip: int) -> int:
    # Matches C reference qoa_div: n = (v * recip + (1 << 15)) >> 16; n += (v>0)-(v<0) - ((n>0)-(n<0))
    n = (v * recip + 32768) >> 16
    v_sgn = 1 if v > 0 else (-1 if v < 0 else 0)
    n_sgn = 1 if n > 0 else (-1 if n < 0 else 0)
    return n + v_sgn - n_sgn


def encode_qoa_mono(samples: array.array, sample_rate: int) -> tuple[bytes, float]:
    """Encode 16-bit signed mono PCM array into a standard 'qoaf' QOA byte buffer. Returns (bytes, mse)."""
    n_total = len(samples)
    if n_total == 0:
        # Guarantee at least 1 silent sample so Godot's FORMAT_QOA decoder always sees a valid frame header
        samples = array.array("h", [0])
        n_total = 1
    out = bytearray()
    # 8-byte file header: "qoaf" + total samples per channel (uint32 BE)
    out.extend(struct.pack(">4sI", b"qoaf", n_total))

    # LMS state (4-tap predictor initialized per QOA spec)
    h0 = h1 = h2 = h3 = 0
    w0 = w1 = 0
    w2 = -8192
    w3 = 16384

    quant_tab = QOA_QUANT_TAB
    recip_tab = QOA_RECIP_TAB
    dequant_tab = QOA_DEQUANT_TAB
    prev_sf = 0
    sq_err_sum = 0

    pos = 0
    while pos < n_total:
        frame_len = min(QOA_FRAME_LEN, n_total - pos)
        n_slices = (frame_len + QOA_SLICE_LEN - 1) // QOA_SLICE_LEN
        frame_size = 8 + 16 + n_slices * 8

        # 8-byte frame header: channels(8) | sr(24) | fsamples(16) | fsize(16)
        hdr_hi = (1 << 24) | (sample_rate & 0xFFFFFF)
        out.extend(struct.pack(">IHH", hdr_hi, frame_len, frame_size))
        # 16-byte LMS state: 4x int16 history + 4x int16 weights (big-endian)
        cw0 = -32768 if w0 < -32768 else (32767 if w0 > 32767 else w0)
        cw1 = -32768 if w1 < -32768 else (32767 if w1 > 32767 else w1)
        cw2 = -32768 if w2 < -32768 else (32767 if w2 > 32767 else w2)
        cw3 = -32768 if w3 < -32768 else (32767 if w3 > 32767 else w3)
        w0, w1, w2, w3 = cw0, cw1, cw2, cw3
        out.extend(struct.pack(">4h4h", h0, h1, h2, h3, w0, w1, w2, w3))

        frame_end = pos + frame_len
        s_pos = pos
        while s_pos < frame_end:
            s_end = min(s_pos + QOA_SLICE_LEN, frame_end)
            chunk = samples[s_pos:s_end]

            best_rank = 1 << 62
            best_err = 0
            best_slice = 0
            best_sf = prev_sf
            best_state = (h0, h1, h2, h3, w0, w1, w2, w3)

            # Search all 16 scale factors starting from prev_sf for optimal quality
            for sfi in range(16):
                sf = (prev_sf + sfi) & 15
                recip = recip_tab[sf]
                dq = dequant_tab[sf]
                th0, th1, th2, th3 = h0, h1, h2, h3
                tw0, tw1, tw2, tw3 = w0, w1, w2, w3
                sl = sf
                cur_rank = 0
                cur_err = 0

                for sample in chunk:
                    predicted = (th0 * tw0 + th1 * tw1 + th2 * tw2 + th3 * tw3) >> 13
                    residual = sample - predicted
                    scaled = _qoa_div(residual, recip)
                    clamped = -8 if scaled < -8 else (8 if scaled > 8 else scaled)
                    quantized = quant_tab[clamped + 8]
                    deq = dq[quantized]
                    reconstructed = predicted + deq
                    if reconstructed < -32768:
                        reconstructed = -32768
                    elif reconstructed > 32767:
                        reconstructed = 32767

                    # Penalty for weight explosion (matches official QOA reference encoder: 0x8FF threshold)
                    ws = (tw0 * tw0 + tw1 * tw1 + tw2 * tw2 + tw3 * tw3) >> 18
                    if ws > 0x8FF:
                        w_pen = (ws - 0x8FF)
                        w_pen = w_pen * w_pen
                    else:
                        w_pen = 0

                    err = sample - reconstructed
                    e2 = err * err
                    cur_err += e2
                    cur_rank += e2 + w_pen
                    if cur_rank > best_rank:
                        break

                    # Update LMS weights and history (QOA spec: delta = dequantized_residual >> 4)
                    delta = deq >> 4
                    if th0 < 0:
                        tw0 -= delta
                    else:
                        tw0 += delta
                    if th1 < 0:
                        tw1 -= delta
                    else:
                        tw1 += delta
                    if th2 < 0:
                        tw2 -= delta
                    else:
                        tw2 += delta
                    if th3 < 0:
                        tw3 -= delta
                    else:
                        tw3 += delta
                    th0, th1, th2, th3 = th1, th2, th3, reconstructed
                    sl = (sl << 3) | quantized
                else:
                    if cur_rank < best_rank:
                        best_rank = cur_rank
                        best_err = cur_err
                        best_slice = sl
                        best_sf = sf
                        best_state = (th0, th1, th2, th3, tw0, tw1, tw2, tw3)

            prev_sf = best_sf
            h0, h1, h2, h3, w0, w1, w2, w3 = best_state
            sq_err_sum += best_err

            pad = QOA_SLICE_LEN - len(chunk)
            if pad > 0:
                best_slice <<= pad * 3
            out.extend(struct.pack(">Q", best_slice))
            s_pos = s_end

        pos = frame_end

    mse = sq_err_sum / max(1, n_total)
    return bytes(out), mse


def _worker(task: tuple[str, int, int, bytes, int]) -> tuple[str, int, int, bytes, float]:
    key, loop, n_samples, pcm_bytes, sr = task
    samples = array.array("h")
    samples.frombytes(pcm_bytes)
    if sys.byteorder != "little":
        samples.byteswap()
    qoa, mse = encode_qoa_mono(samples, sr)
    return key, loop, n_samples, qoa, mse


def main() -> int:
    if len(sys.argv) != 3:
        print("Usage: qoa_pack.py <in_sfx_pcm.tmp> <out_baked.sfx>", file=sys.stderr)
        return 2
    in_path, out_path = sys.argv[1], sys.argv[2]
    t0 = time.perf_counter()

    with open(in_path, "rb") as f:
        hdr = f.read(12)
        if len(hdr) != 12:
            raise ValueError(f"Truncated header in {in_path}")
        magic, sr, count = struct.unpack("<4sII", hdr)
        if magic != b"SFXP":
            raise ValueError(f"Bad magic {magic!r} in {in_path}")
        tasks = []
        raw_total = 0
        for _ in range(count):
            klb = f.read(2)
            if len(klb) != 2:
                raise ValueError(f"Truncated key length in {in_path}")
            klen = struct.unpack("<H", klb)[0]
            kb = f.read(klen)
            if len(kb) != klen:
                raise ValueError(f"Truncated key in {in_path}")
            key = kb.decode("utf-8")
            meta = f.read(5)
            if len(meta) != 5:
                raise ValueError(f"Truncated entry header for {key} in {in_path}")
            loop, n_samples = struct.unpack("<BI", meta)
            pcm_bytes = f.read(n_samples * 2)
            if len(pcm_bytes) != n_samples * 2:
                raise ValueError(f"Truncated PCM payload for {key} in {in_path}")
            raw_total += len(pcm_bytes)
            tasks.append((key, loop, n_samples, pcm_bytes, sr))

    workers = max(1, min(os.cpu_count() or 1, 16))
    with concurrent.futures.ProcessPoolExecutor(max_workers=workers) as ex:
        results = list(ex.map(_worker, tasks, chunksize=4))

    # Build archive: deterministic JSON index + concatenated QOA payloads
    # Compute header size iteratively since JSON offset digits depend on payload start
    prelim_index = {key: [0, len(qoa), loop, n_samples] for key, loop, n_samples, qoa, _ in results}
    base_off = 16 + len(json.dumps(prelim_index, separators=(",", ":")).encode("utf-8"))
    for _ in range(8):
        off = base_off
        index = {}
        for key, loop, n_samples, qoa, _ in results:
            index[key] = [off, len(qoa), loop, n_samples]
            off += len(qoa)
        idx_bytes = json.dumps(index, separators=(",", ":")).encode("utf-8")
        new_base = 16 + len(idx_bytes)
        if new_base <= base_off:
            break
        base_off = new_base

    # Pad index JSON with trailing spaces if needed (safe JSON whitespace) to guarantee exact offset match
    if 16 + len(idx_bytes) < base_off:
        idx_bytes += b" " * (base_off - 16 - len(idx_bytes))
    assert 16 + len(idx_bytes) == base_off, "SFXQ index offset mismatch"

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<4sIII", b"SFXQ", sr, len(results), len(idx_bytes)))
        f.write(idx_bytes)
        for _, _, _, qoa, _ in results:
            f.write(qoa)

    out_size = os.path.getsize(out_path)
    total_samples = sum(r[2] for r in results)
    avg_mse = sum(r[4] * r[2] for r in results) / max(1, total_samples)
    psnr = 10.0 * math.log10((32767.0 ** 2) / max(avg_mse, 1e-9))
    dt = time.perf_counter() - t0
    pct = (out_size / raw_total * 100.0) if raw_total > 0 else 0.0
    print(
        f"qoa_pack: {len(results)} sounds | PCM16 {raw_total / 1e6:.2f} MB -> QOA {out_size / 1e6:.2f} MB "
        f"({pct:.1f}%) | PSNR {psnr:.1f} dB | {dt:.1f}s ({workers} workers)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
