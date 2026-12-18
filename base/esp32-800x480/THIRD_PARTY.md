# 来源与许可范围

自有代码采用 MIT，原创美术与动画采用 CC BY-NC 4.0。详见 LICENSE 和 ART-LICENSE.md。上游组件保留各自条款。

## 内容

《豆荚的一天》的像素场景、生命事件、角色和时钟来自原项目的 maru39 资源。角色以饲主提供的猫照为参考，部分设计稿使用生成式工具辅助。工程包含运行用的压缩像素层，不含个人照片、参考截图、音频或完整设计源稿。资源格式见测试脚本。

## 构建依赖

本源码目录不附带下列依赖的实现、字体文件或已链接的固件。版本见 dependencies.lock。提供固件前，按实际链接清单保留许可证、版权声明、适用的 NOTICE、修改说明和其他要求。

| 项目 | 来源及核对事项 |
| --- | --- |
| ESP-IDF v5.5.6 | 乐鑫原始代码主要为 Apache-2.0，附带组件条款各异，见[官方许可清单](https://docs.espressif.com/projects/esp-idf/en/v5.5.6/esp32s3/COPYRIGHT.html) |
| VIEWE BSP 1.0.0 | [组件注册表](https://components.espressif.com/components/viewesmart/bsp_uedx80480043_wb_a/versions/1.0.0/readme)，Apache-2.0 |
| LVGL 9.6.0~1 | [MIT 许可](https://github.com/lvgl/lvgl/blob/v9.6.0/LICENCE.txt)，保留 LVGL Kft 署名。构建默认字体含 Montserrat，需随实际固件核对字体及符号的许可 |
| 其余锁定组件 | 触摸、图形适配等乐鑫组件分别见组件目录中的许可证。特别核对 libpng、zlib、QOI、FreeType、限乐鑫产品使用的 esp_new_jpeg，锁定依赖不代表全部实现均被链接 |
| Python 串口工具 | 通过本地环境调用 pyserial 3.5（BSD-3-Clause），不随项目复制安装包 |

## 天气数据

天气由 [Open-Meteo](https://open-meteo.com/) 提供，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名。程序将小时天气码映射为像素图标、窗景和提示，气温四舍五入到整数。本工程不附带预报数据集。免费服务受[非商业使用及调用限制](https://open-meteo.com/en/terms)约束。涉及商业用途请另行确认服务方案。
