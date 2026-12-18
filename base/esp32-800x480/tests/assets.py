"""Validate the device's two RGB565 archives with only the Python standard library."""
from pathlib import Path
from struct import unpack_from
from hashlib import sha256
import zlib

ROOT = Path(__file__).resolve().parents[1] / "main"


def validate(name, blocks, expected):
    data = (ROOT/name).read_bytes()
    assert sha256(data).hexdigest() == expected, name
    header = blocks * 10 * 16
    ranges = set()
    for i in range(blocks * 10):
        x, y, w, h, offset, length = unpack_from("<4H2I", data, i * 16)
        assert 0 < w <= 512-x and 0 < h <= 192-y and 0 < length
        ranges.add((offset, length))
        buf = data[header+offset:header+offset+length]
        assert len(buf) == length
        tiled = blocks == 21 and i % blocks < 20
        if tiled:
            size, = unpack_from("<I", buf)
            buf = buf[4:]
        decoder = zlib.decompressobj()
        raw = decoder.decompress(buf)
        assert decoder.eof and not decoder.unused_data
        if tiled:
            assert size == len(raw) <= 96*1024 and not (w % 8 or h % 8)
            ids = w*h//64*16
            payload = size-ids*2
            assert payload >= 128 and payload % 128 == 0
            assert max(unpack_from("<%dH" % ids, raw)) < payload//128
        else:
            assert len(raw) == w*h*2
    end = 0
    for offset, length in sorted(ranges):
        assert offset == end
        end += length
    assert header+end+(720 if blocks == 69 else 0) == len(data)


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run without -O")
    validate("maru_frames.bin", 69, "eac015ef848bf541ca35b0efbe073873a72c6c8f729821b923de8e3278c0acef")
    validate("maru_motion.bin", 21, "3a7a534e511678049df0aa8e3a1ae2ecf964261822d05b99642e3ecf60312574")
    print("PASS 10 scenes / 690 base layers / 3200 action samples + 10 resting poses")

