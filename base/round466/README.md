# 豆荚的一天 · 466 圆屏独立版 0.1.0-rc1

将原版十幕和场景钟直接画在微雪 1.75 英寸圆屏上。只做本地像素动画，无语音助手、唤醒、录放音、Wi-Fi、云端、账户、看板或素材下载。固件启动后保持功放关闭。独立版尚未刷机验证。

## 先认板和备份

目标是 [Waveshare ESP32-S3-Touch-AMOLED-1.75](https://docs.waveshare.com/ESP32-S3-Touch-AMOLED-1.75)，ESP32-S3、16 MB Flash、8 MB 八线 PSRAM、466 × 466 CO5300 屏幕、CST9217 触摸、PCF85063 实时时钟。仅按此板引脚和时序编译。不要用于 4.3 英寸横屏或仅分辨率相同的其他板。

**这是一套独立启动的固件，会取代原系统。** 原语音系统的分区与启动方式不同，不能在原系统内把这个应用当作首页补丁。用空白同型开发板最合适。若要改已有设备，先确认板型、闪存容量、分区、安全启动和加密状态，保留同机原引导、分区表、应用和数据的完整备份并确认可恢复。原系统仍要保留或备份不可恢复时，请先不要写入。不要执行擦除整片闪存的命令。

## 编译

使用已激活的 [ESP-IDF 5.5.6](https://docs.espressif.com/projects/esp-idf/en/v5.5.6/esp32s3/get-started/index.html) 终端。已指定 esp32s3。只用 ESP-IDF 自带组件。无需另装 LVGL、语音库、整板 BSP 或在线拉取场景。解压后在含 CMakeLists.txt 的目录执行。

**Windows PowerShell 推荐入口**

```powershell
.\build.ps1
```

脚本仅编译，碰到中文或空格路径时临时映射一个空闲盘符，结束时解除。系统不允许脚本时使用短英文路径下的标准入口。移动工程后请从全新解压目录重新编译。

**标准入口**（短英文路径）

```sh
idf.py build
```

## 写入仅限已确认的目标板

编译与写入分开执行。必须使用本次构建的完整三件套。下列命令中的 PORT 换成当前实际端口，不能沿用其他设备的端口号。关闭串口监视器。连接板载 USB 数据口，必要时按板厂说明进入下载模式。在同一 ESP-IDF 终端，从源码根目录进入 build。若使用独立烧录包，直接在解压后含 flash_args 的目录执行第二行。

```sh
cd build
python -m esptool --chip esp32s3 --port PORT --baud 460800 write_flash @flash_args
```

在 Windows PowerShell 中请给参数文件加引号，写成 `write_flash "@flash_args"`。也可在短英文路径的 IDF 工程根目录直接用 `idf.py -p PORT flash`，二者任选其一。写入结束后等待自动复位或按 RESET。

| 偏移 | 构建文件 | 用途 |
|---|---|---|
| 0x0000 | bootloader/bootloader.bin | 二级引导 |
| 0x8000 | partition_table/partition-table.bin | 此版单应用分区表 |
| 0x10000 | doujia_round466.bin | 已嵌入两份动画数据的完整应用，分区上限 4 MiB |

保留 0x9000 的 24 KiB NVS 和 0xF000 的 4 KiB PHY 位置，应用不读写 NVS。已有系统布局可能完全不同，上述偏移不保证保留原系统内容。无双槽回退。回退需按同板原始备份和原布局恢复。**绝不能把 main/resource/day466.bin 或 lunch466.bin 当固件写入。** 也不要把应用镜像单独写到 0x0。

## 动作与时钟

- 从板载 RTC 按本地 24 小时读取时分秒，随后按单调计时器走时。没有网络校时。RTC 停走、时间无效、采用 12 小时制或未读到时，先显示午餐和 --:--。
- 左滑下一幕，右滑上一幕。试玩时钟表示该幕的示例时间，16 秒后回到实际时段。长按约 0.75 秒后松开，立即返回。轻点触发一轮 6.4 秒互动。
- 无人操作时保持原圆屏节奏，午餐连续播放，其他场景约每 180 秒切入一次物件动作，深夜间隔 280 秒。触摸不可用时仍可看自动动画或用 USB 操作。

| 编号 | 时段 | 场景 |
|---|---|---|
| 0 | 07:00–08:15 | 清晨公寓 |
| 1 | 08:15–09:30 | 早地铁 |
| 2 | 09:30–12:00 | 上午办公 |
| 3 | 12:00–14:00 | 午餐小馆 |
| 4 | 14:00–15:00 | 下午画稿 |
| 5 | 15:00–17:00 | 下午审稿 |
| 6 | 17:00–18:30 | 傍晚收工 |
| 7 | 18:30–20:30 | 晚地铁 |
| 8 | 20:30–22:45 | 夜公寓 |
| 9 | 22:45–次日 07:00 | 深夜蜷睡 |

用电脑当前时间校时，在已运行独立版的 USB Serial/JTAG 串口上执行。工具用 ESP-IDF 环境的 Python 和 pyserial，先握手再发命令。只设当前会话时间，不改板载 RTC、时区或持久存储。掉电后重读 RTC，必要时再次校时。以下在含 tools 的目录执行。

```sh
python tools/clock.py PORT sync
python tools/clock.py PORT 3
python tools/clock.py PORT play
python tools/clock.py PORT live
```

数字 0–9 对应上表。四行依次为校时、预览午餐、播放动作和返回实时时间，按需任选。

## 离线回归

在源码根目录运行，主机测试使用 Zig 0.13 的 C 编译器。帧检查使用原 local04 的逐帧 CRC。程序画面为 466 × 466 RGB565，参考帧间隔 40 毫秒，不保证实机帧率。

```powershell
zig cc -O2 -std=c11 -Imain/resource tests/test.c main/resource/day466.c main/resource/lunch466.c -o frames.exe
.\frames.exe
zig cc -O2 -std=c11 -Imain/resource -Imain tests/player_test.c main/player.c main/resource/day466.c main/resource/lunch466.c -o player.exe
.\player.exe
```

十幕数据和解码来自圆屏 local04，午餐沿用 local03。新写独立显示、触摸、校时和播放控制层。驱动参考与修改见 NOTICE.txt。自有代码采用 MIT，原创美术与动画采用 CC BY-NC 4.0。详见 LICENSE 和 ART-LICENSE.md。板级改编保留 Apache-2.0 条款。
