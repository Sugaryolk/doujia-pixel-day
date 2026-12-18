"""豆荚 USB 设置助手。只在串口确认设备后发送，不读取或输出已保存的密码。"""
import argparse
import getpass
import json
import time
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import warnings


def coordinate(text, limit):
    try:
        value = Decimal(text.strip())
        if value.is_finite() and -limit <= value <= limit:
            return int((value * 100).to_integral_value(rounding=ROUND_HALF_UP))
    except InvalidOperation:
        pass
    raise ValueError("经纬度越界或格式不正确")


def zone(text):
    if not text.strip():
        return int(datetime.now().astimezone().utcoffset().total_seconds() // 60)
    sign = -1 if text.startswith("-") else 1
    hours, sep, minutes = text.removeprefix("+").removeprefix("-").partition(":")
    if text.startswith("+-") or not hours.isdigit() or (sep and
            (not minutes.isdigit() or len(minutes) != 2 or int(minutes) >= 60)):
        raise ValueError("请使用 +08:00 这样的时区偏移")
    value = sign * (int(hours) * 60 + int(minutes or "0"))
    if not -720 <= value <= 840:
        raise ValueError("时区偏移超出范围")
    return value


def make_wifi(name, password, offset):
    if not 1 <= len(name.encode()) <= 32 or not 8 <= len(password.encode()) <= 63:
        raise ValueError("网络名需为 1–32 字节，密码需为 8–63 字节")
    if any(ord(c) < 32 for c in name + password):
        raise ValueError("网络名和密码不能含控制字符")
    return dict(op="wifi", ssid=name, password=password, offset=offset)


def send(port, data):
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    if len(payload) > 505:
        raise ValueError("配置过长")
    port.write(b"DJ1 " + payload + b"\n")
    port.flush()
    end = time.monotonic() + 5
    while time.monotonic() < end:
        line = port.readline().strip()
        if line in (b"DJ1 OK", b"DJ1 RESTART"):
            return line == b"DJ1 RESTART"
        if line == b"DJ1 INVALID":
            raise ValueError("设置被拒绝。请核对参数，设置地点前需先配置 Wi-Fi")
        if line in (b"DJ1 STORE_ERROR", b"DJ1 TIME_ERROR"):
            raise ValueError("设备未能保存设置或校时")
    raise ValueError("设备未确认，请检查连接后重试")


def identify(port):
    port.reset_input_buffer()
    for _ in range(12):
        port.write(b"DJ1 HELLO\n")
        port.flush()
        deadline = time.monotonic() + 0.7
        while time.monotonic() < deadline:
            if port.readline().strip() == b"DJ1 DOUJIA-ESP32":
                return
    raise ValueError("没有识别到豆荚独立版，未发送设置")


def configure(port, action):
    identify(port)
    request = {"op": action}
    if action == "wifi":
        name = input("2.4 GHz Wi-Fi 名称：")
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            password = getpass.getpass("密码（输入时隐藏）：")
        request = make_wifi(name, password, zone(input("UTC 偏移（回车用电脑当前偏移）：")))
    elif action == "location":
        print("启用天气将通过 HTTPS 向 Open-Meteo 发送约到小数点后两位的地点。建议填城市中心。")
        request.update(lat_e2=coordinate(input("纬度（北正南负）："), 90),
                       lon_e2=coordinate(input("经度（东正西负）："), 180),
                       offset=zone(input("显示时间的 UTC 偏移（回车用电脑当前偏移）：")))
    elif action == "time":
        request.update(offset=zone(input("UTC 偏移（回车用电脑当前偏移）：")), utc=int(time.time()))
    elif action == "forget" and input("移除本应用的网络、地点及时区设置？输入 YES 继续：") != "YES":
        print("已取消")
        return
    # The board may have restarted while the user was typing.
    identify(port)
    if send(port, request):
        print("设备已保存，将自动重启。")
    else:
        print("校时成功。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", help="已接入豆荚的 USB 串口")
    parser.add_argument("action", choices=["time", "wifi", "location", "off", "forget"])
    args = parser.parse_args()
    try:
        import serial
    except ImportError:
        parser.error("请在已激活的 ESP-IDF Python 环境运行，需要 pyserial")
    try:
        with serial.Serial(port=None, baudrate=115200, timeout=.2, write_timeout=3) as port:
            port.dtr = False
            port.rts = False
            port.port = args.port
            port.open()
            configure(port, args.action)
    except (OSError, serial.SerialException):
        parser.error("串口无法访问，请关闭占用串口的监视器并检查端口号")
    except (EOFError, KeyboardInterrupt, getpass.GetPassWarning):
        parser.error("已取消或当前终端无法隐藏密码")
    except ValueError as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()

