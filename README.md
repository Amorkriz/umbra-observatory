# UMBRA · 宇宙观测站

[地球低飞](https://cogniflux.me/universe/?v=4.4.0#earth@fly,7.82,45.98,1320,12,78) · [月球环形山](https://cogniflux.me/universe/?v=4.4.0#moon@fly,-20.08,9.62,2200,230,75) · [火星峡谷](https://cogniflux.me/universe/?v=4.4.0#mars@fly,-59.53,-13.45,2000,37,76) · [从星系群出发](https://cogniflux.me/universe/?v=4.4.0#local) · [开始观测](https://cogniflux.me/universe/) · [GitHub Pages](https://amorkriz.github.io/umbra-observatory/) · [下载离线版](https://github.com/Amorkriz/umbra-observatory/releases/latest) · [在线观测](SKY.md) · [离线影像](OBSERVATIONS.md) · [数据与许可](DATA.md)

![ESO 从地球拍摄的银河全景，摄影 S. Brunier](assets/galaxy-cover.jpg)

[ESO / S. Brunier · GigaGalaxy Zoom 全天照片](https://www.eso.org/public/images/eso0932a/) · [使用条款](https://www.eso.org/public/copyright/)

沿星表从类星体和星系群放大到一颗恒星。选择目标后继续放大，观测站会按取景坐标调取韦布、哈勃或巡天影像。左上角显示当前画面的仪器和波段，点“观测档案”可对照滤镜与 NASA / STScI 的 MAST 档案。按需访问的在线图层不受本地照片数量限制。

## 自选起点贴地飞行

在[地球](https://cogniflux.me/universe/#earth)、[月球](https://cogniflux.me/universe/#moon)或[火星](https://cogniflux.me/universe/#mars)上随意选一点。**在球面上点右键，或把指针停在那里按 `V`**，镜头就会靠近并沿地表飞行。也可以一直放大，达到俯视上限后再向前滚动。手机上把目标拖到中央，点「贴地飞行」。

| 想做什么 | 操作 |
|---|---|
| 改变航向和俯仰角 | 按住左键拖动，手机用单指拖动 |
| 前后左右移动 | 按住 `W A S D`、方向键或屏幕方向按钮。按住 `Shift` 加速 |
| 调整离地高度 | 滚轮、双指缩放，或按 `Q` 下降、`E` 上升 |
| 巡航或停住 | 按空格或点巡航按钮。点倍速切换 0.25× 至 8× |
| 回到当前位置上空 | 按 `Esc`、`V`，或点「返回俯视」。按 `R` 重看整颗星球 |

按 `/` 搜索 `火星 137.487, -4.568`，也可以在「地标」里输入坐标。先经度后纬度，东经和北纬为正。直接打开[盖尔陨石坑低空视角](https://cogniflux.me/universe/?v=4.4.0#mars@fly,137.487,-4.568,166,189,78)后按空格开始巡航。分享链接的五个数依次为经度、纬度、离地米数、由北顺时针的航向和从垂直向下起算的视角，角度单位为度。打开分享链接时会停在原处。

左上角显示脚下地表的高程、当前网格间距和测绘来源。下方「离地」是相机相对地面的高度。沿途自动挑选有实测覆盖的图块，有些区域有米级测绘，有些只有较粗的全球拼图。网格间距不等于测量精度。飞行画面由历史影像和测绘数据生成，光照和大气效果用于展示。

## 环绕星球与斜看地形

在[地球](https://cogniflux.me/universe/#earth)上按住鼠标左键拖动，或用一根手指滑动。把指针放在想看的位置，用滚轮继续靠近。手机上用双指放大。反向缩放回到全球视角，再往外可以退回星图。

- 试试[土星侧面](https://cogniflux.me/universe/#saturn@edge)，上下拖动，观察光环如何挡住另一侧的云层。也可以绕到[冥王星的心形地貌](https://cogniflux.me/universe/#pluto@heart)，或者找[木星大红斑](https://cogniflux.me/universe/#jupiter@red-spot)。
- 点击「地标」或按 `/` 搜索「珠峰」「月背」「嫦娥四号」。搜索地标会先飞向所属星球，再绕至目标。点「实拍」可对照原始观测照片。
- 放大后按 `T` 或点「斜看地形」。左右拖动环绕当前地点，上下拖动改变俯角。再按 `T` 回到俯视，按 `R` 回到整颗星球。按 `O` 可自动环绕。
- 直接打开[富士山](https://cogniflux.me/universe/#earth@fuji,3d)、[第谷中央峰](https://cogniflux.me/universe/#moon@tycho-peak,3d)、[火星杰泽罗岩层](https://cogniflux.me/universe/#mars@jezero-hirise,3d)或[冥王星丹增山脉](https://cogniflux.me/universe/#pluto@tenzing,3d)。停稳后复制链接，可保留经纬度、倍率、画面方向和倾角。

八大行星、月球和冥王星均可环绕。球面由制图影像投影而成，照明可切换。四颗巨行星显示云层，金星显示雷达地貌。在线版按覆盖区域调取更细的地图，缺测区域不补画。离线版包含地球、月球和火星的全球高程底图，另存 43 幅区域图和 9 组局部高程。倾斜地形需要支持 WebGL 2 和 gzip 解压的浏览器。详见[影像来源与覆盖](SURFACES.md)。

## 指向星点，自由飞行

把鼠标移到星点或它的名称上，向上滚动飞近。反向滚动可以在途中掉头，也可以在抵达后退回原视角。放大过照片时，先缩回全图，再向外滚动。手机上对准目标张开双指，捏合返回。

- 从[本星系群](https://cogniflux.me/universe/?v=4.4.0#local)进入仙女座星系，再放大标出的哈勃变星 V1。连续退两层，试试另一侧的银河系。
- 在[太阳系](https://cogniflux.me/universe/?v=4.4.0#solar-system)选择土星或冥王星。对准「内太阳系」放大，水星、金星、地球和火星的轨道会分开。
- 从[近邻恒星](https://cogniflux.me/universe/?v=4.4.0#nearby)或[深空巡天](https://cogniflux.me/universe/?v=4.4.0#universe)出发。无标签的星表光点也能选取，悬停时可查看匹配名称。
- 在[银河全景](https://cogniflux.me/universe/)里选择一颗星。在线版放大到约 2.2 倍后，对准未匹配的位置再次滚动，就会按全天照片的估计方向打开巡天图。星表中没有对应目标时只标天区。
- 在空白处滚动可围绕指针缩放。星点密集时，按住 `Shift` 滚动可只调视野，按住 `Shift` 拖动可平移星图。`Backspace` 或「返回」可退回上一层。开启系统「减少动态效果」会直接到达选中的目标。

## 可选的地球导览

打开[连续飞行](https://cogniflux.me/universe/?v=4.4.0#journey)，用约 26 秒从可观测宇宙的巡天分布穿过本星系群和银河系，经过太阳附近的恒星，沿太阳系轨道接近地球。想自己掌握节奏，可以从[宇宙远景](https://cogniflux.me/universe/#universe)开始，滚动、双指缩放或拖动底部刻度。

- 点击「地球导览」从当前位置出发。按 `G` 暂停或继续，按 `Esc` 停在当前尺度。点击倍速可选 0.5×、1×、1.5×、2×。
- 缩放或拖动可随时接管镜头。自由选择新目标后，地址栏改为该目标的链接。到达地球后，点击「飞回宇宙」沿原路返回。
- 从其他天体出发，可点「宇宙飞行」先回到远景再开始全程。系统开启「减少动态效果」时，打开飞行链接会停在起点，按 `G` 主动出发。

镜头沿星表和 JPL 星历构建的三维坐标移动。银河使用 [ESO / S. Brunier 在地球上拍摄的全天拼图](https://www.eso.org/public/images/eso0932a/)，地球球面使用 NASA 蓝色弹珠和 MODIS 云图。选择「实拍」可看到 [DSCOVR 卫星 EPIC 相机的观测](https://science.nasa.gov/earth/earth-observatory/an-epic-new-view-of-earth-86257/)。视角与速度为导航设计。各幅观测的日期、观测点与分辨率各不相同。

## 试试在线观测

- [M51 · 韦布的旋臂](https://cogniflux.me/universe/#m51@auto,11)　用滚轮继续放大，或切换到[哈勃 Hα 波段](https://cogniflux.me/universe/#m51@h_Halpha,11)观察发光的气体。
- [M31 · 哈勃 PHAT 星场](https://cogniflux.me/universe/#m31@hst,26)　点蓝圈查看星表中的造父变星。在其他天区，打开“星源”可从 Gaia DR3 检索附近目标。
- [M74 · 韦布 F200W](https://cogniflux.me/universe/#m74@w_F200W,9)　对比同一方向的[红外合成图](https://cogniflux.me/universe/#m74@auto,9)。
- [TRAPPIST-1 所在天区](https://cogniflux.me/universe/#sky~346.622369~-5.041399~0.048~TRAPPIST-1)　查阅附近的哈勃影像和单次观测。标记给出检索方向，目标可能太暗或因自行而偏离标记。

## 从这几处开始

| 位置 | 可以观察什么 |
|---|---|
| [土星](https://cogniflux.me/universe/#saturn) | 转动哈勃 OPAL 云图和旅行者 2 号实测环剖面。切换到[卡西尼号实拍](https://cogniflux.me/universe/#saturn@photo)，查看环内的[细分环带](https://cogniflux.me/universe/#saturn-division)。 |
| [冥王星](https://cogniflux.me/universe/#pluto) | 找到浅色心形的汤博区，对照自然色、增强色和[冰原边缘的近照](https://cogniflux.me/universe/#pluto-ice)。 |
| [仙女座星系](https://cogniflux.me/universe/#m31) | 在真实星场里识别 Gaia 造父变星，进入哈勃拍摄的 [V1 星场](https://cogniflux.me/universe/#hubble-v1)。 |
| [近邻恒星](https://cogniflux.me/universe/#nearby) | 比较太阳和近邻恒星在三维星图中的位置，搜索 `HIP 32349` 观察天狼星双星系统。 |
| [太阳系](https://cogniflux.me/universe/#solar-system) | 查看 JPL Horizons 在 2026 年 12 月 27 日 00:00 TDB 的星历位置。点击行星或月球进入球面视角。 |
| [黑洞观测站](https://cogniflux.me/universe/blackhole.html#sgr) | 对照人马座 A*、M87* 的 EHT 毫米波重建图和偏振图，查看钱德拉观测到的天鹅座 X-1。 |
| [深空巡天](https://cogniflux.me/universe/#universe) | 点击 SDSS DR16Q 目录中的类星体，查看光谱红移、估算的共动距离和对应天区。 |

## 操作

- 滚轮、双指捏合或拖动底部的刻度缩放。拖动星图可旋转，拖动照片可平移，双击放大。星图显示焦点平面的视野，影像显示相对初始画幅的放大倍率。
- 点击标注或光点前往目标。点击左下角天体名查看档案和来源。照片上方可切换同一目标的不同观测。
- 按 `/` 搜索中文名、地貌、HIP、HD、HYG、M、NGC、IC、Gaia DR3、2MASX 或 SDSS 编号。试试“爱心”“大红斑”“仙女座造父”。
- 按 `R` 复位、`L` 开关标注、`I` 查看档案、`S` 保存带署名的图片、`F` 切换沉浸模式。空格键播放或暂停精选影像，`M` 切换环境音。

## 资料覆盖

除了球面、地表与高程资料，还内置 77 张有来源的观测照片和 232,585 条目录记录。HYG 4.1 提供 109,399 条恒星记录，Gaia DR3 提供 15,021 条造父变星记录。OpenNGC 与 LVDB 提供 10,060 条星系记录，另含 35,573 条 2MRS 红移记录和 62,532 条 SDSS DR16Q 类星体记录。跨目录可能存在重复，目录本身也有覆盖范围和亮度限制。

在线版可查询 54 个图层，包括韦布 NIRCam、NIRISS 和 MIRI，哈勃 PHAT、GOODS 与多种滤镜组，DESI Legacy DR11、Pan-STARRS1、DECaPS2，以及 NASA/IPAC 提供的 DSS2、2MASS、AllWISE 和 SDSS 巡天。图层覆盖和最高采样级别因天区而异。详见[观测服务与实现](SKY.md)。

搜索可用中文名、星表编号和十进制赤经赤纬，例如 `202.469625, 47.195167`。未收录的名称可通过 MAST 查找。点“复制链接”分享正在看的目标、图层和取景位置。

站内使用历史观测，包含可见光照片、多波段合成、灰度和射电干涉重建图。星图光点的大小与颜色用于导航，部分距离由红移估算。没有可用的望远镜拼图时，自动模式会尝试其他巡天，已有清晰近照的亮星可保留近照。网络不可用时，会回到内置星场、独立照片或全天图方向标记。没有人造恒星表面或虚构的远景细节。

## 离线使用

在 [Releases](https://github.com/Amorkriz/umbra-observatory/releases/latest) 中下载 **UMBRA-Observations-v4.4.0.zip**，解压后打开 `UMBRA/index.html`。保留同目录下的 `media.js`。直接在图上选取天体，用滚轮或双指往返。点击底部「宇宙」后按 `G`，也可离线观看地球导览。黑洞专题可直接打开 `blackhole.html`。离线包内置图像、星表与地形数据，不会发起在线观测查询。三颗天体都可以任意选点飞行。离线版大多数地区使用较粗的全球底图，适合提高飞行高度。要按位置调取高清影像和高程，请打开[在线版](https://cogniflux.me/universe/)。

## 本地运行

星图、内置照片和按需加载的 HiPS 图层支持静态发布。MAST 目录及名称解析另有两个只读查询路由，详见[部署说明](SKY.md#在其他站点运行)。用 WebGL 2 绘制三维星图，缺少 WebGL 2 时自动使用 Canvas。

```sh
python3 -m http.server 8000
```

访问[本地页面](http://localhost:8000/)，或[在本地使用主站公开的 MAST 查询入口](http://localhost:8000/?mast=public#m51@auto,11)。线上源码包含 ES 模块，直接双击仓库里的 HTML 会受浏览器的本地文件权限限制。需要直接双击时请使用离线版。

使用 Node.js 20 或更新版本可以离线验证目录、图像校验值、观测标定、导航路径、球面投影、飞行控制、图块寻址及地形解码。

```sh
npm test
```

制作可双击打开的离线文件夹需要 esbuild。运行下列命令后即可压缩整个 `build/UMBRA` 目录。

```sh
npm install
npm run offline
```

星表下载、筛选和坐标变换见 [DATA.md](DATA.md)。[OBSERVATIONS.md](OBSERVATIONS.md) 列出实拍图片来源。[SURFACES.md](SURFACES.md) 记录球面、环剖面、地图与高程的原始数据和处理方法。原创代码采用 [MIT 许可](LICENSE)。观测资料、星表、字体与其他素材保留各自的署名和许可。
