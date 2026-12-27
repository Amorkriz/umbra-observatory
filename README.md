# UMBRA · 宇宙观测站

[开始观测](https://cogniflux.me/universe/) · [GitHub Pages](https://amorkriz.github.io/umbra-observatory/) · [下载离线版](https://github.com/Amorkriz/umbra-observatory/releases/latest) · [影像索引](OBSERVATIONS.md) · [数据与许可](DATA.md)

![ESO 从地球拍摄的银河全景，摄影 S. Brunier](assets/galaxy-cover.jpg)

[ESO / S. Brunier · GigaGalaxy Zoom 全天照片](https://www.eso.org/public/images/eso0932a/) · [使用条款](https://www.eso.org/public/copyright/)

用鼠标滚轮或双指，从数万颗类星体的红移分布一路放大到太阳系。点开天体，查看探测器、地面天文台和空间望远镜的观测影像。每幅图都能回到原始发布页，核对拍摄设备、波段、色彩处理和署名。

## 从这几处开始

| 位置 | 可以观察什么 |
|---|---|
| [土星](https://cogniflux.me/universe/#saturn) | 卡西尼号拍摄的完整星环与行星投影。点选卡西尼环缝，查看环内的[细分环带](https://cogniflux.me/universe/#saturn-division)。 |
| [冥王星](https://cogniflux.me/universe/#pluto) | 找到浅色心形的汤博区，对照自然色、增强色和[冰原边缘的近照](https://cogniflux.me/universe/#pluto-ice)。 |
| [仙女座星系](https://cogniflux.me/universe/#m31) | 在真实星场里识别 Gaia 造父变星，进入哈勃拍摄的 [V1 星场](https://cogniflux.me/universe/#hubble-v1)。 |
| [近邻恒星](https://cogniflux.me/universe/#nearby) | 比较太阳和近邻恒星在三维星图中的位置，搜索 `HIP 32349` 观察天狼星双星系统。 |
| [太阳系](https://cogniflux.me/universe/#solar-system) | 查看 JPL Horizons 在 2026 年 12 月 27 日 00:00 TDB 的星历位置。点击行星或月球切换到仪器影像。 |
| [黑洞观测站](https://cogniflux.me/universe/blackhole.html#sgr) | 对照人马座 A*、M87* 的 EHT 毫米波重建图和偏振图，查看钱德拉观测到的天鹅座 X-1。 |
| [深空巡天](https://cogniflux.me/universe/#universe) | 点击 SDSS DR16Q 目录中的类星体，查看光谱红移、估算的共动距离和对应天区。 |

## 操作

- 滚轮、双指捏合或拖动底部的刻度缩放。拖动星图可旋转，拖动照片可平移，双击放大。星图显示焦点平面的视野，影像显示相对初始画幅的放大倍率。
- 点击标注或光点前往目标。点击左下角天体名查看档案和来源。照片上方可切换同一目标的不同观测。
- 按 `/` 搜索中文名、地貌、HIP、HD、HYG、M、NGC、IC、Gaia DR3、2MASX 或 SDSS 编号。试试“爱心”“大红斑”“仙女座造父”。
- 按 `R` 复位、`L` 开关标注、`I` 查看档案、`S` 保存带署名的图片、`F` 切换沉浸模式。空格键播放或暂停精选影像，`M` 切换环境音。

## 资料覆盖

内置 77 张有来源的观测影像和 232,585 条目录记录。HYG 4.1 提供 109,399 条恒星记录，Gaia DR3 提供 15,021 条造父变星记录。OpenNGC 与 LVDB 提供 10,060 条星系记录，另含 35,573 条 2MRS 红移记录和 62,532 条 SDSS DR16Q 类星体记录。跨目录可能存在重复，目录本身也有覆盖范围和亮度限制。

第 3 版移除了程序生成的星系外观、星球表面、随机星野和宇宙网。银河采用地球视角的全景照片。星图光点大小、颜色是可视化编码，部分距离由红移估算。图片来自不同时间和波段，部分为增强色、伪彩色或射电干涉重建，均在界面中说明。

没有独立照片的天体可按坐标查询 2MASS 或 SDSS 的真实天区。未分辨的天体可能只有一个光点，也可能太暗而无法辨认。网络请求失败或离线时，会显示已收录的星场或只标出全天图方向。观测站不显示实时天象。

## 离线使用

在 [Releases](https://github.com/Amorkriz/umbra-observatory/releases/latest) 中下载 **UMBRA-Observations-v3.0.0.zip**，解压后打开 `UMBRA/index.html`。保留同目录下的 `media.js`。黑洞专题可直接打开 `blackhole.html`。离线版的内置图和星表不需要网络，查阅外部资料和动态巡天视场需要联网。

## 本地运行

仓库内的静态页面可直接部署到子目录，无需服务端程序或密钥。用 WebGL 2 绘制三维星图，缺少 WebGL 2 时自动使用 Canvas。

```sh
python3 -m http.server 8000
```

访问 [本地页面](http://localhost:8000/)。线上源码包含 ES 模块，直接双击仓库里的 HTML 会受浏览器的本地文件权限限制。需要直接双击时请使用离线版。

使用 Node.js 20 或更新版本可以离线验证目录、图像校验值、观测标定和导航路径。

```sh
node tools/check.mjs
```

制作可双击打开的离线文件夹需要 esbuild。运行下列命令后即可压缩整个 `build/UMBRA` 目录。

```sh
npm install
npm run offline
```

星表下载、筛选和坐标变换见 [DATA.md](DATA.md)。[OBSERVATIONS.md](OBSERVATIONS.md) 列出全部图片来源。原创代码采用 [MIT 许可](LICENSE)。观测资料、星表、字体与其他素材保留各自的署名和许可。
