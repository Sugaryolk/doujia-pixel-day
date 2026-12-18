# 验收与复现

在项目根目录使用 Python 3.9 或更新版本执行以下命令，不需要连接屏幕。

```sh
python -B tests/test_setup.py
python tests/assets.py
```

解析器与存储、网络分离。下面以带有 C 编译器的 POSIX 终端为例，使用已安装 ESP-IDF 的 cJSON 自测，不需要网络或真实位置。

```sh
JSON_DIR="$IDF_PATH/components/json/cJSON"
cc -std=gnu11 -Imain -I"$JSON_DIR" tests/core.c main/settings.c main/forecast.c "$JSON_DIR/cJSON.c" -lm -o /tmp/doujia-test
/tmp/doujia-test
```

本版在 Windows 使用 ESP-IDF 5.5.6 和已缓存的注册表依赖编译。主机实测使用 Zig 0.13 的 C 编译器。另用本地显示替身和 zlib 在主机执行原生渲染逻辑，检查十场、物件图块解码、拖动与自动回位、过期天气。预览图仅呈现原生像素缓冲，不代表液晶屏刷新或亮度。

## 上板后仍需核对

1. 断网首启的 DEMO 标记、串口校时、触摸区域和显示稳定性。
2. 网络设置保存、断电重启、校时成功后 DEMO 消失，换地点后天气正确更新。
3. 超时或错误响应不覆盖有效预报，断网超过三小时不显示过期天气。
4. off 保留联网校时，forget 移除本应用配置。检查普通日志不输出用户输入。
5. 长时间运行、快速拖动、亮屏温度和实际帧率。原版实测记录不能替代本版上板验收。
