# 在线观测与数据来源

[打开观测站](https://cogniflux.me/universe/) · [韦布 M51](https://cogniflux.me/universe/#m51@auto,11) · [哈勃 M31](https://cogniflux.me/universe/#m31@hst,26) · [TRAPPIST-1 天区](https://cogniflux.me/universe/#sky~346.622369~-5.041399~0.048~TRAPPIST-1) · [离线影像与署名](OBSERVATIONS.md)

## 找到目标

1. 点选星图上的星系、恒星或类星体。对准名称或悬停提示向前滚动也可进入观测。手机可点目标后用双指缩放。
2. 也可以按 `/` 搜索。例如输入 `M42`、`NGC 346`、`TRAPPIST-1`、`Gaia DR3 1551988807528831232` 或十进制度数 `202.469625, 47.195167`。优先使用本地星表。点在线查询时，名称由 MAST 解析，Gaia 编号交给 VizieR。只有天球方向的目标不会在三维星图上获得假定距离。
3. 对有内置照片的目标，初次进入保留观测机构发布的画幅。继续放大会切到对应天区。选择“自动”也可立即进入。仅有目录坐标的天体进入时直接查天区。太阳系天体会移动，仍使用探测器和望远镜的专门影像。黑洞专题保留 EHT 和钱德拉的资料。
4. 在照片上方切换“韦布”“哈勃”“巡天”，点“观测档案”可选滤镜、查看机构发布页，以及用单次观测查看器缩放底片。返回“原图”可与内置的完整画幅比较。
5. 点“星源”检索所看天区。蓝圈表示目录坐标。点选后可继续放大。标注过密时按 `L` 隐藏。左下角的目标档案提供“复制链接”，会带上图层、倍率和移动后的取景中心。不同屏幕的边缘取景会有差异。

## 图层从哪里来

本版登记 54 个 HiPS 图层。它们是分区存储、可按需读取的图像集合。不同图层的天空覆盖和像素尺度不同。[surveys.js](surveys.js) 记录标识符、服务地址和署名。图层的元数据链接指向各自的 `properties` 文件。

| 资料 | 内容与提供方 |
|---|---|
| [ESA/Webb](https://esawebb.org/images/) · [ESA/Hubble](https://esahubble.org/images/) | NASA、ESA、CSA、STScI 和影像作者发布的多波段彩图，由 CDS 重新投影。观测档案尽量链接与目标重叠的发布页，详见 [Webb 条款](https://esawebb.org/copyright/) 与 [Hubble 条款](https://esahubble.org/copyright/)。 |
| [ESA Webb 档案](https://jwst.esac.esa.int/) | NIRCam、NIRISS 和 MIRI 影像。可按坐标查看近红外与中红外覆盖。 |
| [哈勃 PHAT](https://archive.stsci.edu/prepds/phat/) · [GOODS](https://archive.stsci.edu/prepds/goods/) | 仙女座星系部分星场的 PHAT 合成及六个滤镜图层，以及 GOODS 深场。感谢 PHAT、GOODS 团队及 NASA / ESA / STScI。 |
| [哈勃滤镜组示例](https://alasky.cds.unistra.fr/HST-hips/filter_I_hips/properties) · [韦布滤镜示例](https://alasky.cds.unistra.fr/JWST/CDS_P_JWST_F200W/properties) | Daniel Durand 整理、CDS 分发的哈勃与韦布档案拼图。哈勃部分图层合并了多个相近滤镜。不同项目的曝光、拉伸和背景会有差异。 |
| [DESI Legacy Imaging Surveys](https://www.legacysurvey.org/acknowledgment/) · [Pan-STARRS](https://archive.stsci.edu/panstarrs/) · [DECaPS](https://decaps.skymaps.info/) | 深空巡天和南天银盘的多波段合成图，由 CDS 提供 HiPS 图层。感谢 DESI Imaging Legacy Surveys、夏威夷大学与 PS1 科学合作组、DECam Plane Survey 和 NOIRLab。 |
| [NASA/IPAC IRSA](https://irsa.ipac.caltech.edu/data/hips/list) | DSS2 光学底片、2MASS 近红外、AllWISE 红外和 SDSS DR9 可见光巡天。DSS2 和 2MASS 可回到 CDS 镜像。感谢 STScI、UMass、IPAC/Caltech、NASA、NSF、UCLA、JPL 和 SDSS 合作组。 |
| [Gaia DR3](https://doi.org/10.26093/cds/vizier.1355) | ESA / Gaia / DPAC，Gaia Collaboration，VizieR 目录 I/355/gaiadr3。通过 CDS 在 Harvard CfA 的 VizieR 服务按编号或视场查询。 |

本站使用法国斯特拉斯堡天文数据中心 CDS 的 [MOCServer](https://alasky.cds.unistra.fr/MocServer/example)、[HiPS2FITS](https://alasky.cds.unistra.fr/hips-image-services/hips2fits) 和 [HiPS 服务](https://aladin.cds.unistra.fr/hips/)。CDS 的 HiPS 产品按其元数据保留 CNRS / Université de Strasbourg 的署名与 [ODbL 说明](https://opendatacommons.org/licenses/odbl/1-0/)。原始影像权利归各观测机构与作者，代码的 MIT 许可不替代这些条款。

## 如何判断画面

- 缩放停稳后，页面用 ICRS 赤经赤纬查询覆盖。自动模式优先选有有效像素的望远镜拼图，也会查看单波段图层。大视场、缺少覆盖或仪器影像暂时无法访问时，可先看到巡天图。画面左上角显示当前来源。拼图覆盖不全时，空白部分的暗色巡天底图单独署名。
- 采用 TAN 切平面、[HiPS](https://www.ivoa.net/documents/HiPS/) 的嵌套 HEALPix 索引和 WCS 取景。小块按需获取和重投影。宽幅图优先向 CDS 请求对应 WCS 的 PNG 以减少传输。预览和高清图使用同一取景边界。内置照片有标定信息时继承该坐标系，未标定照片则切回以目标方向为中心的天区。图层的采样间距不能用来推断望远镜的实际分辨能力。
- “星源”在外接查询半径不超过 0.25° 时，按 G 星等查最多 160 条附近的 Gaia DR3 记录。蓝圈按密度抽选。参考历元为 J2016.0。未将每个星源的自行传播到各拼图中的不同观测日期。一个圆圈可能标到过曝的亮星、很暗的光点或更远星系前方的天体。
- [MAST SIAv2](https://mast.stsci.edu/vo-sia/docs/getting_started.html) 按目标坐标分别查询 HST、JWST，半径 0.0001°，每个任务最多 48 条三级 JPEG 记录。排除缩略图与部分辅助文件，按文件去重。数字表示本次列出的影像产品数量，同一次观测可能有多个产品。不能据此判断完整观测次数。
- MAST 的档案图是发布方制作的预览。部分产品经 STScI 公共存储读取。只有匹配的 FITS 二维 SCI 扩展与 JPEG 像素尺寸相同、投影可识别且目标位于画幅内时，才绘制金圈。只读文件头的前 192 KiB。其余情况显示未加圈的档案图和原始下载链接。探测器间隙、饱和与噪声都会影响辨认。
- 望远镜拍摄于不同日期，页面按需调取历史资料。红外彩图常将各滤镜映射为可见颜色，灰度图保留数据提供方的显示处理。只显示当前来源可提供的细节，不补绘天体表面。

## 在其他站点运行

仓库根目录可作为静态站点直接发布。图块、覆盖查询和 Gaia 检索由浏览器直接访问公开服务。线上请求会将所查的天体名或方向、视场传给相应服务。没有使用个人 API 密钥。图块和检索结果按需加载。当前标签页会话中会短暂保留最近至多 36 个坐标对应的覆盖图层编号，有效期 15 分钟。图片像素不写入这个表。

MAST 的名称解析与档案目录需要同源中转。主站 `/universe/observations/` 提供两类固定的只读路径。官方 GitHub Pages 和备用站也使用该服务。其他域名默认请求相对路径 `./observations/`。本地调试可显式打开 `http://localhost:8000/?mast=public#m51@auto,11` 使用主站的公开查询入口。

部署独立服务时，将 [缓存与限流配置](tools/observations-cache.conf) 引入 Nginx 的 `http`，将 [查询路由](tools/observations-nginx.conf) 引入 HTTPS 的 `/universe/` 路径。按实际环境调整路径前缀、缓存目录、CA 证书路径和 `RESOLVER_IPV4`。使用系统 DNS 解析器，先检查配置再加载。上游固定为 `mast.stsci.edu`，启用 TLS 核验，不转发用户 Cookie 或任意查询参数。正常结果缓存六小时，上游超时可暂时使用已有缓存。此中转不存放观测图像。

直接打开 Release 离线包时不发起在线观测请求。使用内置的 77 张观测图和本地星表，另有全天图方向标记、星球底图、地球/月球/火星全球高程底图、43 幅区域图和 9 组局部高程。在线图层和单次观测需要在网站中查看。


## 星球影像服务

浏览器按视野中心、视距和覆盖范围访问公共地图。影像服务包括 `tiles.maps.eox.at`、`trek.nasa.gov`、`planetarymaps.usgs.gov`、`astro.arcgis.com` 和 `gibs.earthdata.nasa.gov`。地球的区域高程和航拍图来自 `tiles.mapterhorn.com`，极区和陆地瓦片空缺处的备用高程来自 `www.ngdc.noaa.gov`。

月球与火星的全球高程按文件字节范围从 `asc-pds-services.s3.us-west-2.amazonaws.com` 读取。靠近时在 `stac.astrogeology.usgs.gov` 查询视野所在的小范围，再向 `astrogeo-ard.s3-us-west-2.amazonaws.com` 请求候选产品的索引与局部数据。服务可能获知浏览器的网络地址和正在查看的地图区域。应用不读取设备的 GPS 位置，地表请求不经过 MAST。覆盖范围和许可见[星球影像与实测地形](SURFACES.md)。
