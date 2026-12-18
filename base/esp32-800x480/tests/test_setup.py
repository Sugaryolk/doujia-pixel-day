import importlib.util
import unittest
from pathlib import Path
from unittest.mock import patch
from contextlib import redirect_stdout
from io import StringIO
import json

spec = importlib.util.spec_from_file_location("setup", Path(__file__).resolve().parents[1]/"tools/setup.py")
setup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(setup)


class Port:
    def __init__(self):
        self.lines = []
    def reset_input_buffer(self):
        pass
    def write(self, line):
        self.lines.append(line)
    def flush(self):
        pass
    def readline(self):
        if self.lines[-1] == b"DJ1 HELLO\n":
            return b"DJ1 DOUJIA-ESP32\r\n"
        return b"DJ1 RESTART\n"


class TestSetup(unittest.TestCase):
    def test_zone(self):
        for text, minutes in [("-12:00",-720),("+14",840),("+05:45",345),("-00:30",-30)]:
            self.assertEqual(setup.zone(text), minutes)
        for text in ["-12:15","+14:01","0:90","nan","++2"]:
            self.assertRaises(ValueError, setup.zone, text)

    def test_location(self):
        self.assertEqual(setup.coordinate("-0.015",90),-2)
        for text in ["-180.001","nan","inf",""]:
            self.assertRaises(ValueError,setup.coordinate,text,180)
        port=Port()
        with patch("builtins.input",side_effect=["0","0","+02:00"]),redirect_stdout(StringIO()):
            setup.configure(port,"location")
        self.assertEqual(json.loads(port.lines[-1][4:]),dict(op="location",lat_e2=0,lon_e2=0,offset=120))

    def test_wifi(self):
        port=Port()
        log=StringIO()
        with patch("builtins.input",side_effect=["无线测试","0"]),patch("getpass.getpass",return_value="example-only"),redirect_stdout(log):
            setup.configure(port,"wifi")
        self.assertNotIn("example-only",log.getvalue())
        self.assertEqual(json.loads(port.lines[-1][4:])["ssid"],"无线测试")
        self.assertRaises(ValueError,setup.make_wifi,"猫"*11,"example-only",0)

    def test_wrong_device(self):
        port=Port()
        with patch("time.monotonic",side_effect=range(30)):
            self.assertRaises(ValueError,setup.configure,port,"wifi")
        self.assertEqual(set(port.lines),{b"DJ1 HELLO\n"})


if __name__ == "__main__":
    unittest.main()

