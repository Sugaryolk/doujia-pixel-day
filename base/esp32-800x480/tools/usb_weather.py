"""从电脑同步逐小时天气，设备无需 Wi-Fi。"""
import argparse
import json
import math
import time
from pathlib import Path
from urllib.request import urlopen
import serial
import setup


def fetch(location):
    pos = json.loads(Path(location).read_text(encoding="utf-8-sig"))
    lat = setup.coordinate(str(pos["latitude"]), 90) / 100
    lon = setup.coordinate(str(pos["longitude"]), 180) / 100
    url = (f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
           "&hourly=weather_code,temperature_2m,is_day&timeformat=unixtime"
           "&timezone=GMT&past_days=1&forecast_days=3")
    with urlopen(url, timeout=20) as response:
        data = json.loads(response.read(32768))["hourly"]
    hours = {k: data[k] for k in ("time", "weather_code", "temperature_2m", "is_day")}
    if not all(len(v) == 96 for v in hours.values()):
        raise ValueError("逐小时数据不完整")
    hours["time"].index(int(time.time()) // 3600 * 3600)
    return hours


def sync(name, hours):
    raw = json.dumps({"hourly": hours}, allow_nan=False, separators=(",", ":")).encode()
    packet = b"DJ1 WX " + raw + b"\n"
    if len(packet) > 4096:
        raise ValueError("天气数据过长")
    port = serial.Serial(None, 115200, timeout=.3, write_timeout=4)
    port.dtr = port.rts = False
    port.port = name
    with port:
        setup.identify(port)
        now = int(time.time())
        if setup.send(port, dict(op="time", offset=setup.zone(""), utc=now)):
            raise ValueError("意外重启")
        for start in range(0, len(packet), 256):
            port.write(packet[start:start+256])
            time.sleep(.01)
        port.flush()
        end = time.monotonic() + 6
        while time.monotonic() < end:
            line = port.readline().strip()
            if line.startswith(b"DJ1 WEATHER_OK "):
                i = hours["time"].index(now // 3600 * 3600)
                t = hours["temperature_2m"][i]
                expected = [96, hours["weather_code"][i], int(math.copysign(math.floor(abs(t)+.5), t))]
                if list(map(int, line.split()[2:])) != expected:
                    raise ValueError("设备回读与当前数据不一致")
                print(time.strftime("%Y-%m-%d %H:%M:%S"), line.decode(), "匹配成功", flush=True)
                return
            if line == b"DJ1 INVALID":
                break
        raise ValueError("天气未确认，请检查固件版本和串口")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--location", required=True, help="含 latitude 和 longitude 的 JSON 文件")
    cli.add_argument("--port", required=True)
    cli.add_argument("--loop", action="store_true", help="每半小时同步一次，Ctrl+C 结束")
    args = cli.parse_args()
    while True:
        try:
            sync(args.port, fetch(args.location))
        except (OSError, ValueError, KeyError, TypeError) as err:
            print("同步失败", type(err).__name__, flush=True)
            if not args.loop:
                raise SystemExit(1)
        if not args.loop:
            break
        time.sleep(1800)
