# 观测数据与使用说明

图上的星点来自星表和星历。星图坐标、相机过渡、点的亮度和屏幕尺寸用于导航。内置独立影像采用观测机构发布的完整画幅，切换到照片后显示相对初始取景的放大倍率。不同照片具有各自的观测日期、视角和角分辨率。放大不会增加仪器原本没有记录到的细节。

## 星表

| 数据 | 取用和改动 | 来源与许可 |
| --- | --- | --- |
| `assets/stars.bin`、`assets/names.json` | 保留 109,399 条有可用距离的记录。选取位置、星等、色指数、光谱与名称，转换坐标和单位，量化并压缩字段。太阳和天鹅座 X-1 独立处理，排除类星体 3C 273。 | David Nash / Astronexus，[HYG 4.1](https://github.com/astronexus/HYG-Database/tree/c7f7f883fe678cc7680169a50ccd7dcc49b060ce/hyg)，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/galaxies.json` | 9,825 个 OpenNGC 星系，转换赤经、赤纬，选取分类、角直径、红移及标识。约 0.003 到 0.15 红移区间使用低红移近似。另为梅西耶星系指定近似距离。 | Mattia Verga，[OpenNGC](https://github.com/mattiaverga/OpenNGC/tree/d839b002484f4de9b3c3ead060df2bf12bc1e072)，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 同一星系文件中的近邻矮星系 | 235 条 LVDB 记录。按名称去重，保留已确认星系及距离，使用投影半光半径的四倍辅助取景。 | Andrew B. Pace (2025)，[Local Volume Database](https://github.com/apace7/local_volume_database/tree/bf062cd32c926241e64ec98e15a84917f2ae1493)，[论文与方法](https://doi.org/10.33232/001c.144859)，原数据 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

本项目中上述三个经过筛选、合并和转换的星表文件均以 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 共享。重新分发时请保留原作者、来源、许可链接和改动说明，并按相同许可分享改编数据。原始 CC0 数据的使用不受影响。

| 扩展星表 | 数据文件 | 收录方法 |
|---|---|---|
| [Gaia DR3 造父变星](https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=I/358/vcep) | `assets/cepheids.json` | 15,021 条。保留原始 Source ID 字符串、ICRS 位置、分类、变光周期、模式、G 波段平均星等及第一频率。采用 PF，有缺失时取 P1O。34 条两者均缺的记录保留空值，展示目录给出的第一频率。|
| [2MASS Redshift Survey](https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=J/ApJS/199/26/table3) | `assets/2mrs.bin` | 从 44,599 条中取 cz ≥ 1,000 km/s 的记录，剔除与主星系表方向相差小于约 1 角分的点，得到 35,573 条。角距筛选会漏掉一些投影靠近但实为不同的天体。|
| [SDSS DR16Q](https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=VII/289/dr16q) | `assets/dr16q.bin` | 从 750,414 条光谱类星体记录按名称排序，每 12 行取一行并保留 0.04 ≤ z ≤ 7.5，得到 62,532 条。颜色按红移编码，空白方向可能缺乏覆盖。|

232,585 是上述目录记录数之和。跨表可能存在同一天体，取样与观测窗口均不完整。不要据此推断整个宇宙的天体总数或真实密度。太阳系天体和三个黑洞观测目标单独列出。

### 坐标和距离

- 原点位于太阳，距离以光年表示。由 ICRS 转到银道坐标后同时反转 X 和 Y 轴。+Z 朝北银极，银心导航锚点约为 (−27000, 0, 0)。星图的视野是焦点平面上的垂直跨度。远于近景裁剪范围的星野使用相机所在位置的视线方向投影。
- 恒星文件每行 28 字节，小端格式 `<IIIfffhbB`。字段依次为 HYG、HIP、HD 编号，三维位置，视星等乘 100，B−V 色指数乘 40，简化光谱编码。缺失色指数以 −128 标识，显示中性颜色。以 [Ballesteros 近似](https://arxiv.org/abs/1201.1809) 估算温度，未测颜色的对象不显示估算温度。星点色彩与亮度用于帮助辨认。
- 主星系表依次记录名称、梅西耶编号、三维位置、用于取景的直径、形态分类、红移和星座缩写。编号 −1 指 LVDB，0 指其他 NGC / IC。大部分星系按低红移近似 cz/H₀ 估距，H₀ 取 70 km/s/Mpc。近邻星系的本动以及较高红移的宇宙学效应都会带来偏差。
- 39 个梅西耶星系的距离采用 [NASA 哈勃梅西耶星表](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/)等发布的约数。M87 采用 [ESO 的 EHT 资料](https://www.eso.org/public/news/eso1907/)给出的约 5,500 万光年。另单列 [NGC 253](https://www.eso.org/public/images/eso1025a/)、[NGC 5128](https://science.nasa.gov/image-article/apod-2015-november-19-centaurus-a/) 和 [NGC 5866](https://science.nasa.gov/photojournal/nasas-spitzer-spots-a-perfectly-sideways-galaxy/) 的近似距离。M102 是 NGC 5866 的常用候选对应体，可用两种编号搜索。
- 两个红移目录每行 20 字节，小端 `<iiIii`。赤经和赤纬按微度保存，第三列为 2MRS 的 cz（km/s）或 DR16Q 的 z 乘 10⁶。最后两列保存目录名的数字，赤纬数字绝对值加 1 以保留负零方向。使用 [Planck 2018](https://arxiv.org/abs/1807.06209) 的平直 ΛCDM 参数 H₀ = 67.4 km/s/Mpc、Ωₘ = 0.315，对 1/E(z) 积分得到近似径向共动距离。未校正本动、辐射贡献与参考系差异。光行时间和共动距离是不同量。

### 星场标定

- [ESO 全天银河图](https://www.eso.org/public/images/eso0932a/)由地面观测拼接。使用 3,618 个 HYG 亮星匹配点拟合刚体旋转和等距圆柱投影的零点。6000 × 3000 像素图上的内点拟合残差约为每轴 1 像素。它适合浏览和方向定位，亮斑混合与拼接误差会限制精度。
- 仙女座星系、三角座星系、大麦哲伦云、小麦哲伦云的画幅分别覆盖 322、185、4,227、4,552 个 Gaia 目录坐标。采用原图 AVM 的天球投影参数，再校正局部残差。系统只显示部分圆圈，缩放后可以选择更多对象。坐标是 ICRS，Gaia 参考历元为 J2016.0，未对不同观测时刻做逐星自行改正。
- 方向重合不能单独证明星系成员身份，也不保证每一颗变星能在该图中分辨。没有把变星撒入假定的三维星系盘面。用星系中心作导航锚点，在照片上按照记录的赤经和赤纬投影。仙女座的 [V1 星场](https://esahubble.org/images/ann1110a/)可对照 [NASA 方位与比例尺图](https://science.nasa.gov/asset/hubble/compass-and-scale-image-of-cepheid-variable-v1-in-m31/) 与 Gaia DR3 381169658804170880。
- 在线版按 ICRS 坐标和视场大小匹配 54 个 HiPS 图层。优先加载有覆盖的韦布和哈勃观测，另有 NASA/IPAC 巡天。点“观测档案”可检查滤镜、局部覆盖与 MAST 产品。“星源”按当前视场检索 Gaia DR3。详见[在线观测与署名](SKY.md)。
- MAST 经固定查询路径返回名称解析和公开影像目录，图块、WCS 裁切和底片按需读取。星源识别及底片金圈提供方向参考。只在二维 SCI 标头、尺寸与 TAN 投影均通过检查时标注底片。外部天区数据不打入离线包。

## 太阳系与黑洞

- 八大行星及冥王星采用相对太阳的几何位置，月球相对地球计算后放入同一坐标系。数据来自 [NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/manual.html) 的 ICRF 矢量表，单位 AU，时刻为 2026 年 12 月 27 日 00:00 TDB。每条轨迹连起约一个公转周期的 241 个星历点，未强制首尾相接。月球轨迹平移到该时刻的地心位置。这里显示星历给出的几何位置，不能用于实时观测、导航或预报。
- 直径和平均轨道尺度参考 [NASA 行星资料](https://science.nasa.gov/solar-system/planets/planet-sizes-and-locations-in-our-solar-system/)、[冥王星](https://science.nasa.gov/dwarf-planets/pluto/facts/)、[月球](https://science.nasa.gov/moon/facts/) 与[太阳](https://science.nasa.gov/sun/facts/)。未直接观测到的[奥尔特云](https://science.nasa.gov/solar-system/oort-cloud/facts/)没有加入虚构粒子。
- [人马座 A*](https://www.eso.org/public/news/eso2208/) 和 [M87*](https://www.eso.org/public/news/eso1907/) 使用 EHT 的毫米波干涉重建图和偏振图。亮度和线条分别代表辐射强度与偏振方向。[天鹅座 X-1](https://arxiv.org/abs/2102.09091) 使用钱德拉 X 射线影像，不能分辨黑洞阴影。

## 自由飞行与观测方向

- 星点的位置由显示星图的同一个相机投影计算。行星沿用 JPL 星历。恒星使用三维目录位置或远场方向投影，星系与类星体使用目录坐标。一个光点可能与其他目标重叠，先按住 `Shift` 放大或转动星图可将它们分开。
- 自由飞行保存起点的相机位置、旋转角、视野和照片取景。焦点平面以光年为单位，规模跨越多个数量级时采用对数插值。反向滚动改变同一次飞行的方向。摄影底图上的目标依据天球方向过渡，单有方向的记录不赋予推测距离。
- 银河全天拼图的标定使用星表参照星。反向变换可估计鼠标所在的天区中心，用于请求在线影像。自动选择的空白天区中心保留到 0.01 度，取景坐标精度受原拼图配准和畸变限制。此时标注的是取景方向，不能据此认定某个像素属于某颗恒星。
- 仙女座星系底图与哈勃 V1 星场有独立的天球坐标标定。镜头使用两张底图的视场宽度、朝向和 V1 的投影位置对齐星点。不同波段、仪器和历元的照片仍会有差异。在线图层覆盖见 [SKY.md](SKY.md)。
- `npm test` 调用 `tools/check-explore.mjs`，校验星点拾取、预览与完整目录的坐标匹配、全天图反算、指针落点、途中掉头和原视角恢复。

## 连续飞行与视野尺度

- 渲染器以光年为长度单位，沿视野跨度的常用对数移动。可选的地球导览经过本星系群、银心方向和太阳邻域，最后跟随星历中的地球位置。相机速度在银河、行星轨道和地球附近放慢。画面时间不代表天体的运动时间。
- 网页首次载入远景时，`assets/flight.bin` 先显示 15,947 个星表点，分别取自 SDSS DR16Q、2MRS、星系表和 HYG。它们已计入各自星表。文件保留渲染缓冲区中坐标的三个 Float32 分量，颜色、亮度与点径经过量化。完整数据到达后渐变接替。
- 在仓库根目录运行 `node tools/flight-fields.mjs --check` 可以逐字节校验这份子集。更新上游星表后，运行 `node tools/flight-fields.mjs` 可重新生成。运行 `node tools/check-flight.mjs` 可检查相机往返路径、暂停、屏幕旋转与手动接管。
- [ESO 全天照片](https://www.eso.org/public/images/eso0932a/)的中心对齐银河中心方向。照片呈现的是地球观察者的视角。地球球面使用 NASA 蓝色弹珠与 MODIS 云图，在线近景包括 Sentinel-2、极区 VIIRS 和局部航拍数据。地球、月球和火星可以自选飞行起点，按位置加载高程与影像。各星球的底图、地图服务、环剖面、高程数据和许可另见[星球影像与实测地形](SURFACES.md)。地球「实拍」模式来自 [NASA / DSCOVR EPIC](https://science.nasa.gov/earth/earth-observatory/an-epic-new-view-of-earth-86257/)。星表点的大小和不同尺度之间的视觉衔接服务于导航，不能据此测量天体直径或推断飞船的真实航迹。

## 复现

1. 执行 `python3 tools/build_catalog.py` 下载并按固定提交和 SHA-256 核验三个基础目录。可传入本地原始 CSV 文件夹。
2. 执行 `python3 tools/surveys.py` 经 VizieR 下载扩展星表。脚本中保留表名、字段与筛选规则。也可传入存放同名 TSV 文件的目录。
3. 执行 `python3 tools/horizons.py` 串行请求 [Horizons API](https://ssd-api.jpl.nasa.gov/doc/horizons.html)。星历服务日后更新可能改变末位数字。以上工具默认在 `tools/catalog-input/` 下缓存原始响应。
4. 执行 `node tools/check.mjs` 离线验证坐标、星表、星历、别名、相机路径、图像文件及署名。影像来源和保留的 WCS 参数见 [observations.js](observations.js)。[校验清单](tools/images.json) 保存了原始下载文件和 WebP 转码文件的 SHA-256。可将原始文件按影像标识符命名，再用 `node tools/observations.mjs --source-dir 文件夹` 核验。

## 致谢与许可

- 影像及缩略图的作者、原图、观测资料和使用条款见 [OBSERVATIONS.md](OBSERVATIONS.md)。保留原始色彩处理，允许按屏幕缩放和裁切取景。ESO 与 ESA/Hubble 的材料按各资料页及其许可说明使用，NASA 与合作机构作品按各自政策署名。本站与这些机构无隶属或背书关系。
- Gaia 数据由欧洲空间局 [Gaia 任务](https://www.cosmos.esa.int/gaia)提供并由 [DPAC](https://www.cosmos.esa.int/web/gaia/dpac/consortium) 处理。各国机构通过 Gaia 多边协议支持 DPAC。参见 [Gaia 致谢说明](https://www.cosmos.esa.int/web/gaia-users/credits)、[Gaia DR3 造父变星研究](https://arxiv.org/abs/2206.06212)及[字段定义](https://gea.esac.esa.int/archive/documentation/GDR3/Gaia_archive/chap_datamodel/sec_dm_variability_tables/ssec_dm_vari_cepheid.html)。
- [2MASS](https://irsa.ipac.caltech.edu/Missions/2mass.html) 由马萨诸塞大学和加州理工学院 IPAC 联合开展，NASA 与 NSF 提供经费。[2MRS](https://arxiv.org/abs/1108.0669) 见 Huchra 等人的目录。HiPS 图层由 CNRS / Université de Strasbourg（CDS）制作，适用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。
- [SDSS DR16Q](https://arxiv.org/abs/2007.09001) 见 Lyke 等人的光谱目录。感谢 Sloan Digital Sky Survey 及其参与机构，详见 [SDSS 数据及图像使用说明](https://www.sdss.org/collaboration/image-use-policy/)。本项目使用了法国斯特拉斯堡 CDS 的 [VizieR 目录服务](https://vizier.cds.unistra.fr/)。
- Space Grotesk 依 [SIL Open Font License 1.1](assets/space-grotesk-license.txt) 提供。可选的环境音由 Sound 生成并制作成循环，默认关闭，属于配乐，并非天文观测信号。
- 原创软件和文档按 [MIT](LICENSE) 开源。代码许可不替代上述资料和第三方素材各自的许可。
