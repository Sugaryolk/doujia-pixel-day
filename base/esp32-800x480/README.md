# 豆荚的一天 · 800 × 480 横屏

此目录是 **0.1.0-rc2 独立源码**，沿用 maru39 的两份原动画数据和十个场景，主角是豆荚。不带个人看板、品牌页面、原配置或五猫选择菜单。未附带设备镜像。本轮未刷机验证。

## 先认板

仅面向 VIEWE UEDX80480043E-WB-A V1.3 202407，4.3 英寸 800 × 480 RGB 并行屏、GT911 电容触摸，ESP32-S3-WROOM-1 MCN16R8，16 MB 闪存，8 MB 八线 PSRAM。使用 [VIEWE 板级支持包（BSP）1.0.0](https://components.espressif.com/components/viewesmart/bsp_uedx80480043_wb_a/versions/1.0.0/readme) 与 LVGL 9.6.0~1。即使分辨率相同也要核对丝印、引脚、触摸和内存。圆屏不可用。

## 检查和构建

完整解压到短英文路径。打开 [ESP-IDF 5.5.6](https://docs.espressif.com/projects/esp-idf/en/v5.5.6/esp32s3/get-started/index.html) 终端，在本目录运行。首次构建需取得锁定的组件，或有相同版本的组件缓存。

```sh
python -B tests/assets.py
python -B tests/test_setup.py
idf.py set-target esp32s3
idf.py build
```

`main/maru_frames.bin` 是场景和角色图层，`main/maru_motion.bin` 是动作数据。CMake 构建时将二者嵌入应用。**这两份文件都不能直接烧录。** 构建的应用为 `build/doujia_day.bin`，它单独不包含引导程序和分区表。

## 安装与回退边界

此版分区表在 0x8000，非易失存储（NVS）从 0x9000 起，射频数据从 0xF000 起，唯一应用槽从 0x10000 起，大小 4 MiB。没有双槽自动回退。请先核对板型、实际分区、加密/安全启动状态，保留原设备可恢复的整套备份及厂商恢复步骤。无法确认可恢复时止于编译。

仅在匹配的测试板、确认允许覆盖原引导程序、分区表和应用后，连接标记 UART 的口，在同一构建目录的项目根执行 `idf.py -p PORT flash`，把 PORT 换成实际端口。不要擦除整片闪存。回退需按原板恢复说明用事先核验的同机备份及其原始偏移恢复，不能靠重新烧动画文件还原。备份可能含个人设置，请离线私存。

## 离线使用

未配置网络时从演示时间开始，设备不主动连 Wi-Fi。关闭串口监视器后用 `python tools/setup.py PORT time` 校时。串口工具需要 Python 3.9+ 与 pyserial。网络和地点由用户自选，按 `tools/setup.py` 的 wifi、location 交互提示输入。USB 天气使用外部配置文件，`python tools/usb_weather.py --help` 可看参数，仓库不含地点。启用天气会向 Open-Meteo 发送坐标。见 [隐私说明](docs/PRIVACY.md)、[主机测试](docs/TESTING.md) 和 [来源与第三方条款](THIRD_PARTY.md)。自有代码采用 MIT，原创美术与动画采用 CC BY-NC 4.0。详见 LICENSE 和 ART-LICENSE.md。
