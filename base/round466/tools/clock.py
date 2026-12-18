"""Use a named USB serial port only after a DJ466 standalone handshake."""
import argparse
from datetime import datetime
import time

def send(port, command, expected):
    port.write((command + "\n").encode("ascii"))
    deadline = time.monotonic() + 1.2
    while time.monotonic() < deadline:
        answer = port.readline().strip()
        if answer == expected:
            return True
    return False

def run(port, action):
    for _ in range(4):
        if send(port, "DJ466?", b"DJ466 STANDALONE 1"):
            break
    else:
        raise RuntimeError("No DJ466 standalone handshake. No time or scene command sent.")
    if action == "sync":
        payload = "TIME " + datetime.now().strftime("%H:%M:%S")
    elif action in ("live", "play"):
        payload = action.upper()
    else:
        payload = "SCENE " + action
    if not send(port, "DJ466 " + payload, b"DJ466 OK"):
        raise RuntimeError("Device did not acknowledge command")
    print("OK", payload)

if __name__ == "__main__":
    import serial
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", help="USB Serial/JTAG port of a board already running this project")
    parser.add_argument("action", choices=["sync","live","play"]+list("0123456789"))
    args = parser.parse_args()
    with serial.Serial(port=None, baudrate=115200, timeout=0.2, write_timeout=1) as device:
        device.dtr = device.rts = False
        device.port = args.port
        device.open()
        run(device, args.action)
