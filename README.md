# 豆荚的一天 · Doujia Pixel Day

我把家里的猫豆荚做成了像素桌宠。它早上在地铁上扶耳机，中午捧着饭团，晚上窝在家里翻书。十个小场景跟着时间走。

![豆荚在晴天敲键盘、雨天伸懒腰，雪夜在地铁上遇到一只小兔子](day.gif)

上午敲着键盘，屏幕上冒出一只小猫。傍晚窗外下起雨，豆荚闭上眼睛，伸了个懒腰。晚班地铁到站时，注意看右边的车窗。

上图是横屏设备的动画预览，天气采用示例数据。三个时段分别取自上午办公、傍晚收工和晚地铁。

## 下载源码和换猫工具

[Windows 桌宠](https://raw.githubusercontent.com/Sugaryolk/doujia-pixel-day/5568f08d8c7aa3fa981cf193a0f64a5111f10ab3/Doujia-Windows-v0.1.0-rc.1.zip) · [VIEWE 800×480 横屏](https://raw.githubusercontent.com/Sugaryolk/doujia-pixel-day/5568f08d8c7aa3fa981cf193a0f64a5111f10ab3/Doujia-VIEWE-800x480-v0.1.0-rc.1.zip) · [Waveshare 466×466 圆屏](https://raw.githubusercontent.com/Sugaryolk/doujia-pixel-day/5568f08d8c7aa3fa981cf193a0f64a5111f10ab3/Doujia-Waveshare-466-v0.1.0-rc.1.zip) · [SHA256 校验](https://raw.githubusercontent.com/Sugaryolk/doujia-pixel-day/5568f08d8c7aa3fa981cf193a0f64a5111f10ab3/SHA256SUMS.txt)

v0.1.0-rc.1 提供三个独立 ZIP。只下载与你的平台相符的一份即可。想同时修改三端，可直接克隆本仓库。

## 选一个版本

三个版本都提供源码、十幕动画数据和本地换猫工具。设备版各用一只猫，默认是豆荚。单端源码包只含所选平台和制作工具需要的文件。

| 工程 | 适用环境 | 玩法 |
|---|---|---|
| [windows](base/windows/README.md) | Windows x64 · .NET Framework 4.8 / 4.8.1 与 WebView2 Runtime | 气泡桌宠、右键试玩互动和五只预设猫 |
| [esp32-800x480](base/esp32-800x480/README.md) | VIEWE UEDX80480043E-WB-A V1.3 · 800 × 480 | 触摸时间轴、场景钟、可选 Wi-Fi 或 USB 天气 |
| [round466](base/round466/README.md) | Waveshare ESP32-S3-Touch-AMOLED-1.75 · 466 × 466 | 满圆十幕、场景钟、点按和滑动，无语音 |

两个 ESP32-S3 版是独立系统，均未刷机验证。请按对应板型的说明编译并事先备份原系统。资源 .bin 不能直接烧录。

## 先看一段动作

打开 base/windows，在 PowerShell 中执行以下命令。首次编译需要 NuGet 或本地 SDK 缓存。

~~~powershell
.\build.ps1
.\bin\DoujiaDay.exe
~~~

右键选「试玩场景 → 午餐小馆」，在「试玩互动」里试试物件互动。选「切换猫咪」即可在豆荚、橘猫、布偶、德文和奶牛猫之间切换。选「回到本机时间」恢复自动换场。右键或托盘菜单可退出。

## 换成自己的猫

读 [照片换猫教程](CAT-GUIDE.md)，把提示词和有权使用的照片交给能看图的 Codex。它根据猫的脸、毛色和斑纹制作配方。工具沿用现有像素骨架、场景时间和道具遮挡。应用内不提供照片上传。

也可以用 Node.js 24 在解压目录先试示例，无需安装 npm 包。

~~~sh
node studio.mjs preview example.json look01
~~~

打开 `output/look01/preview/index.html` 拖动检查午餐动作。满意后运行以下命令生成独立源码副本，原工程保留在 `base`。

~~~sh
node studio.mjs build example.json look01
~~~

结果在 `output/look01/projects`。再试一次请换一个新编号。Windows 定制版在五个预设后追加自己的猫，可随时切回豆荚。设备端换猫后需要重新编译。更多细节见 [动画制作与素材说明](SOURCES.md)。

## 来源与许可

角色以自家猫和像素设计为基础，部分美术设计使用生成式工具辅助。未附原始照片、设计母图、个人配置、编译好的程序或固件。

自有代码和工具采用 [MIT](LICENSE)。原创美术与动画采用 [CC BY-NC 4.0](ART-LICENSE.md)，只允许非商业使用。第三方组件按各自许可使用。请保留各端 README、NOTICE 和随附许可证。
