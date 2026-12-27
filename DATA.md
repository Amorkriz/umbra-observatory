# 星表、模拟与素材

## 数据来源

| 数据 | 取用和改动 | 来源与许可 |
| --- | --- | --- |
| `assets/stars.bin`、`assets/names.json` | 保留 109,399 条有可用距离的记录。选取位置、星等、色指数、光谱与名称，转换坐标和单位，量化并压缩字段。太阳和天鹅座 X-1 独立处理，排除类星体 3C 273。 | David Nash / Astronexus，[HYG 4.1](https://github.com/astronexus/HYG-Database/tree/c7f7f883fe678cc7680169a50ccd7dcc49b060ce/hyg)，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/galaxies.json` | 9,822 个 OpenNGC 星系，转换赤经、赤纬，选取分类、角直径、红移及标识。约 0.003 到 0.15 红移区间使用低红移近似。另为梅西耶星系指定近似距离。 | Mattia Verga，[OpenNGC](https://github.com/mattiaverga/OpenNGC/tree/d839b002484f4de9b3c3ead060df2bf12bc1e072)，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 同一星系文件中的近邻矮星系 | 235 条 LVDB 记录。按名称去重，保留已确认星系及距离，使用投影半光半径的四倍作为绘制尺度。 | Andrew B. Pace (2025)，[Local Volume Database](https://github.com/apace7/local_volume_database/tree/bf062cd32c926241e64ec98e15a84917f2ae1493)，[论文与方法](https://doi.org/10.33232/001c.144859)，原数据 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

本项目中上述三个经过筛选、合并和转换的星表文件均以 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 共享。重新分发时请保留原作者、来源、许可链接和改动说明，并按相同许可分享改编数据。原始 CC0 数据的使用不受影响。

## 可复现的转换

运行 `python3 tools/build_catalog.py` 可下载固定版本并重新生成数据。也可以把三个原始 CSV 文件分别命名为 `hyg.csv`、`ngc.csv` 和 `dwarf.csv`，执行 `python3 tools/build_catalog.py /path/to/csv-directory`。脚本核验内容，默认把输入缓存在被 Git 忽略的 `tools/catalog-input/`。运行 `node tools/check.mjs` 可核对输出条数和主要天体的位置。

- 坐标原点位于太阳，长度单位为光年。先由赤道坐标转到银道坐标，再一起反转 X 和 Y 轴。+Z 朝北银极，银河中心近似取 (−27000, 0, 0)。图中不同星系的局部盘面倾角为展示参数。
- 恒星文件每条为 28 字节小端记录，对应 Python `struct` 格式 `<IIIfffhbB`。前三个无符号整数是 HYG、HIP、HD 编号，三个浮点数是位置。随后存视星等乘 100、B−V 色指数乘 40 和简化光谱编码。缺失色指数记为 −128。名称文件按恒星记录的零基下标关联。
- 星系文件每行依次为名称、梅西耶编号、三维位置、显示直径、形态分类、红移、星座缩写。梅西耶编号为 −1 表示 LVDB，0 表示其他 NGC / IC。一般星系用 `cz / H₀` 估距，H₀ 取 70 km/s/Mpc。未校正本动与宇宙学效应，近距及红移较大时误差尤其明显。字母 M 对应的 39 个星系参考 [NASA 哈勃梅西耶星表](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/)，M87 采用 [ESO 的 EHT 介绍](https://www.eso.org/public/news/eso1907/) 中的约数。
- 温度按 [Ballesteros 的 B−V 近似](https://arxiv.org/abs/1201.1809) 估算。亮度、光色、表面纹理、放大到可点击的星点和恒星半径为示意。缺少色指数时用中性暖色。
- 共用一个简化的轨道平面。行星采用平均轨道半径、示意相位及近似尺寸。可参见 NASA 的[行星资料](https://science.nasa.gov/solar-system/planets/planet-sizes-and-locations-in-our-solar-system/)、[太阳资料](https://science.nasa.gov/sun/facts/)、[柯伊伯带](https://science.nasa.gov/solar-system/kuiper-belt/facts/)和[奥尔特云](https://science.nasa.gov/solar-system/oort-cloud/facts/)。奥尔特云仍为推测中的结构。
- 远处星系的恒星、背景星野、星团和[大尺度宇宙网](https://science.nasa.gov/universe/galaxies/large-scale-structures/)由程序绘制。星系外观和宇宙网不对应观测照片或完整巡天。视野读数是焦点平面上的垂直跨度。
- 黑洞按非旋转史瓦西模型绘制，未求解磁流体或辐射输运。质量和距离参考 [ESO 人马座 A*](https://www.eso.org/public/news/eso2208/)、[ESO M87*](https://www.eso.org/public/news/eso1907/) 和 [Miller-Jones 等关于天鹅座 X-1 的研究](https://arxiv.org/abs/2102.09091)。

## 美术、声音与字体

- 地球表面为 NASA Scientific Visualization Studio / Eric Sokolowsky 的 [Blue Marble 地球镶嵌图](https://science.nasa.gov/svs/blue-marble-a-seamless-image-mosaic-of-the-earth-wms/)，从 2048 × 1024 PNG 转为 WebP。云层与大气由着色器生成。复用 NASA 素材请参阅 [NASA 媒体使用说明](https://www.nasa.gov/nasa-brand-center/images-and-media/)。本站与 NASA 无隶属关系。
- Space Grotesk 采用 SIL Open Font License 1.1，完整许可随附于 [space-grotesk-license.txt](assets/space-grotesk-license.txt)。
- 银河密度图和星空背景使用图像生成工具制作。星盘的体积、尘埃、单独星点、表面发光和黑洞光路均在本地计算。吸积盘流场由 `tools/plasma.mjs` 生成。封面、缩略图和黑洞预览取自渲染器。站点所附环境音由 Sound 生成并处理为无缝循环，默认关闭。
- 原创软件和文档按 [MIT](LICENSE) 许可提供。上述第三方数据、字体和 NASA 图像保留各自适用条款。其他随站的生成素材可以与项目一起运行和分发。
