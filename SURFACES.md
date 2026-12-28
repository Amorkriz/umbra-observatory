# 星球影像与实测地形

[环绕土星](https://cogniflux.me/universe/#saturn) · [珠穆朗玛峰](https://cogniflux.me/universe/#earth@everest,3d) · [月球背面](https://cogniflux.me/universe/#moon@far-side) · [杰泽罗近景](https://cogniflux.me/universe/#mars@jezero-hirise,3d) · [冥王星的心](https://cogniflux.me/universe/#pluto@heart)

## 画面能说明什么

「球面」把带经纬度的历史观测地图投到球体或参考椭球上。相机、光照、边缘辉光、投影和星环遮挡随操作计算。它们用于看清形状，不能据此判断观测当天的太阳方位、天气或天体姿态。点光照图标可改用均匀照明。要看某次观测的画面，请切换到[实拍](OBSERVATIONS.md)。

- 拖动时跟踪指针下的地表点，允许越过两极和经度接缝。滚轮或双指缩放围绕光标或两指中点进行。坐标统一显示东西经和南北纬，比例尺指中心附近的水平距离。
- 可环绕八大行星、月球和冥王星。四颗巨行星显示云层，金星显示雷达反射。靠近时只在有对应资料的区域加载更高分辨率影像。倍率表示相对全球视角的缩放量，不直接等于地面分辨率。
- 使用不同日期、仪器和波段的地图，可能看到亮度接缝、地标偏差、云雪、阴影及轨道条带。高纬、未照亮区域和原始拼图空洞有缺测。深色、透明或网纹区域不能解释为真实地貌。放大不会生成观测中不存在的建筑、岩石或地形。
- 地球、月球、火星的「斜看地形」和「贴地飞行」支持自选坐标。地形网格在相机周围展开，按当地水平距离与实际高差等比绘制，并计入球面曲率。相机跟随脚下地形，地表坐标用指针射线与地形求交。冥王星的倾斜视角限于局部实测窗口。正射影像无法恢复被遮住的垂直崖壁，画面仅供浏览。

## 影像来源与署名

| 天体 | 底图与近景 |
|---|---|
| 地球 | [NASA Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/) 的 2004 年 8 月地形版，含制图明暗。远景叠加 2002 年版 MODIS 多日云图，接近地面时渐隐。NASA Earth Observatory · Reto Stöckli / Robert Simmon。地标菜单可关掉云层。 |
| 地球近景 | [EOX Sentinel-2 cloudless](https://s2maps.eu) 多时相拼图。珠峰特写使用 [45RVL](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_45RVL_20241217_0_L2A) 和 [45RVM](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_45RVM_20241217_0_L2A) 同一次过境资料，ESA Sentinel-2A MSI L2A，2024 年 12 月 17 日，B04、B03、B02 地表反射率重投影和统一拉伸，原始采样约 10 米。 |
| 月球 | [LRO WAC](https://data.lroc.im-ldi.com/lroc/view_rdr_product/WAC_GLOBAL_E000N0000_032P) 全球拼图，NASA / GSFC / Intuitive Machines · LROC / Arizona State University · NASA PDS。[NASA Moon Trek](https://trek.nasa.gov/moon/) 提供更细 WAC、嫦娥二号 CCD 正射图（CNSA / CLEP · GRAS）及局部 LRO NAC。第谷拼图另署 USGS / Lunar Mapping and Modeling Project。冯·卡门影像另署 [Yu Tao and Jan-Peter Muller, Imaging Group, Mullard Space Science Laboratory, University College London](https://doi.org/10.3390/rs15102643)。 |
| 火星 | [海盗号 MDIM 2.1 彩色合成](https://www.planetary.org/space-images/color-map-of-mars-viking-mdim-2-1)，NASA / JPL / USGS · NASA Ames。在线中尺度灰度图为 [MRO CTX V01](https://murray-lab.caltech.edu/CTX/index.html)，NASA / JPL / MSSS / The Murray Lab · Esri。CTX 地图服务限在线浏览。杰泽罗、好奇号探测区近照由 [NASA Mars Trek](https://trek.nasa.gov/mars/) 提供，HiRISE · NASA / JPL / University of Arizona，杰泽罗另署 USGS。 |
| 水星 | [信使号 MDIS](https://astrogeology.usgs.gov/search/map/mercury_messenger_mdis_global_basemap_bdr_166m)，USGS 与 [NASA Mercury Trek](https://trek.nasa.gov/mercury/)。NASA / MESSENGER Team · Arizona State University · Johns Hopkins University Applied Physics Laboratory · Carnegie Science / USGS Astrogeology。 |
| 金星 | [麦哲伦号 C3](https://astrogeology.usgs.gov/search/map/venus_magellan_global_c3_mdir_mosaic_2025m) 与 USGS 左视和右视雷达拼图。NASA / JPL Magellan Mission · USGS · PDS Geosciences Node。 |
| 冥王星 | [新视野号 PIA11707](https://science.nasa.gov/photojournal/pluto-color-map/) 与 [USGS 全色拼图](https://planetarymaps.usgs.gov/)。NASA / JHUAPL / SwRI · LPI · USGS。2015 年飞越半球最清晰，远侧分辨率低，南部有缺测。 |
| 木星、土星、天王星、海王星 | [哈勃 OPAL](https://archive.stsci.edu/hlsp/opal)，HST WFC3/UVIS 多滤镜云层拼图。NASA / ESA · A. A. Simon, M. H. Wong · STScI / MAST · [DOI 10.17909/T9G593](https://doi.org/10.17909/T9G593) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。木星采用 2025 年 12 月资料，天王星 2014 年 11 月，海王星 2015 年 9 月。土星将 2023 年 10 月北部和 2026 年 9 月南部在赤道重合带衔接。 |

EOX 署名与改动说明

> Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)

[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [EOX 地图服务](https://maps.eox.at/)。将地图按地标裁切、拼接、转为 WebP，并按视角重投影。珠峰另用独立过境资料。Contains modified Copernicus Sentinel data 2024.

哈勃 OPAL 致谢

> "This work used data acquired from the NASA/ESA HST Space Telescope, associated with OPAL program (PI: Simon, GO13937), and archived by the Space Telescope Science Institute, which is operated by the Association of Universities for Research in Astronomy, Inc., under NASA contract NAS 5-26555. All maps are available at http://dx.doi.org/10.17909/T9G593."

## 土星环

[旅行者 2 号 ISS](https://pds-rings.seti.org/voyager/iss/derived.html) 的反射亮度与 [PPS 掩星](https://pds-rings.seti.org/voyager/pps/profiles.html) 的法向光学深度来自 NASA PDS Ring-Moon Systems Node。原表为 `IS2_P0001_V01_KM002.TAB` 第二列与 `PS1P01.TAB` 第四列。截取距中心 74,000 至 138,700 千米的共同范围，分别按半径汇总到 4,096 个区间并绕赤道展开。颜色参考[卡西尼号 PIA11142](https://science.nasa.gov/photojournal/a-full-sweep-of-saturns-rings/)（NASA / JPL / Space Science Institute）。该展示保留径向结构，不能还原所有方位的辐条、螺旋波或瞬时变化。可对照[卡西尼号照片](https://cogniflux.me/universe/#saturn@photo)与[环缝特写](https://cogniflux.me/universe/#saturn-division)。

## 由坐标选择高程和正射影像

在星球上右键选点或按 `V`。也可以直接打开[阿尔卑斯山](https://cogniflux.me/universe/#earth@fly,7.82,45.98,1320,12,78)、[哥白尼环形山](https://cogniflux.me/universe/#moon@fly,-20.08,9.62,2200,230,75)、[水手谷](https://cogniflux.me/universe/#mars@fly,-59.53,-13.45,2000,37,76)和[盖尔陨石坑](https://cogniflux.me/universe/#mars@fly,137.487,-4.568,166,189,78)。分享视角从暂停状态开始，空格可巡航。相机朝向与航速用于浏览。左上角「高程」是当前取样的地表高度，下方「离地」是镜头相对于该地面的距离。读数可随分辨率和参考基准的变化而变动。

| 天体 | 连续底图和在线近景 | 有覆盖时使用的测绘资料 |
|---|---|---|
| 地球 | [NOAA NCEI ETOPO 2022 Surface](https://doi.org/10.25921/fd45-gt74) 全球预览取自 60 角秒产品。绝对纬度超过 84.5° 时或落点的陆地瓦片缺失时，按位置读取 15 角秒 GeoTIFF 的表面高程。为避免把海底显示在海面上，ETOPO 负值置零，这也会抹平低于海平面的陆地。 | [Mapterhorn](https://mapterhorn.com/attribution/) 的 Terrarium 高程瓦片，含 Copernicus DEM 和地方测绘。按画面范围选层，同时加载较远山脊，近地时按区域索引继续检查更细的图块。图像层用 Sentinel-2，瑞士部分区域还可读取 SWISSIMAGE。 |
| 月球 | [NASA / GSFC LRO LOLA Science Team](https://pds-geosciences.wustl.edu/missions/lro/lola.htm) 的 LDEM_16 为全球预览。在线用 [USGS LOLA](https://astrogeology.usgs.gov/search/map/moon_lro_lola_dem_118m) 约 118 米网格，中低纬近景用 [SLDEM2015](https://pgda.gsfc.nasa.gov/products/54) 约 59 米网格。后者来自 NASA LOLA 与 JAXA SELENE / Kaguya Terrain Camera，范围限南北纬 60° 之间。[Barker 等，2016](https://doi.org/10.1016/j.icarus.2015.07.039)。 | [USGS 辉夜号 TC 地形 v2](https://stac.astrogeology.usgs.gov/docs/data/moon/kaguyatc_dtms/) 和同区正射图。JAXA / SELENE，DARTS，[J. R. Laura，2026](https://doi.org/10.5066/P16KFCUX)，CC0。高程相对半径 1,737.4 公里的参考球。 |
| 火星 | [NASA / GSFC MGS MOLA Science Team](https://pds-geosciences.wustl.edu/missions/mgs/megdr.html) 的 MEGDR 16 像素/度地形用作全球预览。在线按需读取 [USGS HRSC + MOLA v2](https://astrogeology.usgs.gov/search/map/mars_mgs_mola_mex_hrsc_blended_dem_global_200m) 的概览金字塔。母图标称 200 米，浏览器选用的最细概览约 400 米。 | [USGS CTX](https://stac.astrogeology.usgs.gov/docs/data/mars/ctxdtms/) 地形与 [USGS HiRISE](https://stac.astrogeology.usgs.gov/docs/data/mars/hirise_dtms/) 地形和正射图。NASA / JPL / MSSS / University of Arizona / USGS Astrogeology。[Laura 等，2023](https://doi.org/10.5066/P9JKVWR3)。部分地区可见约 20 米 CTX 或 1–2 米 HiRISE 网格。高程相对火星重力等势面。 |

- 地球正射图与地形署名为 © Mapterhorn，SWISSIMAGE © Federal Office of Topography swisstopo，Contains modified Copernicus Sentinel data，NASA Blue Marble。采样后按当前投影绘制，完整提供者和各地许可见 [Mapterhorn 署名清单](https://mapterhorn.com/attribution/)。分级目录只限定搜索范围，实际细节以返回的有效瓦片为准。近地网格间距可能比原始测量间距更小。
- 地球高纬真彩色影像取自 [NASA GIBS / ESDIS](https://nasa-gibs.github.io/gibs-api-docs/) 的 NOAA-20 VIIRS Corrected Reflectance。北侧采用 2025 年 6 月 21 日 EPSG:3413 影像，南侧采用 2025 年 12 月 21 日 EPSG:3031 影像。按极地立体投影重采样。云层、浮冰和观测空洞会影响地表可见度。
- 火星混合地形由 R. L. Fergason、T. M. Hare 和 J. Laura（2018）发布，USGS Astrogeology PDS Annex。NASA / GSFC MOLA 为 [CC0](https://creativecommons.org/publicdomain/zero/1.0/)，ESA / DLR / FU Berlin Mars Express HRSC 为 [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/)。HRSC 部分用于重采样和三维展示，相关改编沿用该许可。USGS 在上述三组立体产品的说明中列出 CC0 和引用方式。浏览器按需读取这些在线产品，离线包不含这些远程图集。

### 加载与校验

[ground-sources.js](ground-sources.js) 根据经纬度和视距计算所需网格。[ground-stream.js](ground-stream.js) 优先请求镜头下方和前方的小块，跨经度接缝时按同一地理位置复用。离开视野的请求可取消。失去网络时，已解码的局部数据可以继续显示。移动到未缓存地点则回落到已读底图。清除缓存或关闭页面后，网页本身未必能离线重开。

月球和火星的[局部产品检索](survey-detail.js)使用 USGS Astrogeology STAC。每次按照小范围包围框取最多 14 个候选记录，再检查覆盖多边形、[GeoTIFF 坐标参数](survey-cog.js)、分块地址和落点实际像素。只读取所需字节，拒收错误长度、不认识的投影与无效样本。正射图采用灰度拉伸，空值处保留原拼图。目录检索有数量、格式和响应时间限制，不能保证找全在某一点拍过的所有资料。

[地形渲染器](ground-gl.js)按邻近样本插值并在相邻层之间渐变。网格约值取当前显示层在视点附近的采样间距，不能据此推断影像像素尺寸、实际精度或原始激光测点密度。不同时间和不同高程基准的数据接合时可能出现台阶或位置偏差。相机、空气散射和展示光照由程序计算。

## 额外保存的九组局部高程

| 位置 | 地形来源 |
|---|---|
| [珠峰](https://cogniflux.me/universe/#earth@everest,3d)、[富士山](https://cogniflux.me/universe/#earth@fuji,3d)、[大峡谷](https://cogniflux.me/universe/#earth@grand-canyon,3d)、[撒哈拉之眼](https://cogniflux.me/universe/#earth@sahara,3d) | [Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/) 数字表面模型。原始采样为一角秒，约 30 米，包含树冠和人工物等表面信息。 |
| [阿波罗 11 号着陆区](https://cogniflux.me/universe/#moon@apollo11,3d)、[第谷中央峰](https://cogniflux.me/universe/#moon@tycho-peak,3d) | LROC NAC 立体测量产品 [APOLLO11](https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO11) 和 [TYCHOPK](https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_TYCHOPK)，NASA / GSFC / Intuitive Machines · ASU · NASA PDS。 |
| [杰泽罗](https://cogniflux.me/universe/#mars@jezero,3d)、[杰泽罗岩层](https://cogniflux.me/universe/#mars@jezero-hirise,3d) | [MRO CTX 20 米拼图](https://astrogeology.usgs.gov/search/map/mars_2020_science_investigation_ctx_dem_mosaic)和 [HiRISE 1 米地形拼图](https://astrogeology.usgs.gov/search/map/mars_2020_terrain_relative_navigation_hirise_dtm_mosaic)。两组覆盖同一区域的不同尺度。NASA / JPL / MSSS / University of Arizona · USGS Astrogeology。 |
| [丹增山脉](https://cogniflux.me/universe/#pluto@tenzing,3d) | [新视野号 LORRI / MVIC 300 米高程](https://astrogeology.usgs.gov/search/map/pluto_new_horizons_lorri_mvic_global_dem_300m)。NASA / JHUAPL / SwRI · LPI · P. Schenk et al. · USGS。 |

[Copernicus DEM 使用与署名](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

高程源与光学图的时间、间距和水平配准可以不同。上表为源数据的标称间距，站内另做重采样。显示采用原始高程差与水平距离等比的局部坐标。球面和贴图可在软件渲染下使用。实测斜视需要 WebGL 2 和浏览器 gzip 解压支持。

## 数据、校验与复现

[全球高程索引](assets/ground/atlas.json)记录源文件地址、SHA-256、派生图块及在线文件头的校验值。每个天体保存一张每度 2 个样本的快速底图和 4 × 2 张每度 8 个样本的细一级底图。原始高程按覆盖面积平均为米数，按行差分后以小端有符号 16 位整数和 gzip 保存。后一级的南北间距约为地球 13.9 公里、月球 3.8 公里、火星 7.4 公里。另有两份月球在线文件的分块长度表，表内无高程值。

用 Python 3.11 或更新版本、NumPy、Rasterio 与 curl 重建。第一个参数是仓库外的下载缓存目录。生成的目录依赖远程数据版本，更新时检查变化。

```sh
python3 tools/global-relief.py ../mission/global
python3 tools/mapterhorn-index.py
npm test
```

[全球高程脚本](tools/global-relief.py)还支持在目录之后指定 `earth`、`moon`、`mars` 的任意组合。[Mapterhorn 索引脚本](tools/mapterhorn-index.py)可传含 `dlist.json` 和 `ilist.json` 的本地目录，省略目录时读取公开的分区清单。它只保存分区上限。离线测试 [check-ground.mjs](tools/check-ground.mjs) 同时校验文件、瓦片寻址、解码、日期变更线、极区投影和飞行控制。

- [planet-sources.json](tools/planet-sources.json) 列出底图、环剖面、立体测量产品和珠峰三波段输入，以及 83 个发布文件的 SHA-256。对只按窗口读取的大型 GeoTIFF，清单保留完整源文件地址，不标注整份文件的哈希。
- [region-sources.json](tools/region-sources.json) 列出另外 42 个区域拼图的逐块来源与校验值。加上单独制作的珠峰影像，共 43 幅局部图。在线选层和 URL 见 [planet-tiles.js](planet-tiles.js)，范围和离线选择见 [planet-regions.js](planet-regions.js)。浏览时只请求可见范围附近的图块，分层渐入。服务失败会保留已读影像。
- [terrain-index.js](terrain-index.js) 记录各窗口的范围、尺寸、量化间距和校验值。[terrain.py](tools/terrain.py) 用源栅格的坐标系重投影，保留空值，按行差分后 gzip 压缩。解码与窗口边界约束见 [terrain.js](terrain.js)。
- 打开斜视链接时，在线版优先取同一地标的 576 像素宽影像和低分辨率高程。每 4 × 4 个有效高程样本组成一个均值，有缺测的块继续标为缺测。完整影像和高程到达后在当前相机位置过渡。首屏用的 18 个派生小文件与原图使用相同的署名。离线包直接读取完整数据。
- 在仓库根目录执行 `npm test` 即可离线校验发布数据。可选重建需要 Node.js、sharp、NumPy、Rasterio、pyproj 和 curl。将原始文件按 `inputs` 的相对路径保存到仓库外，例如 `../mission`。最后一步按清单使用 NASA Trek、USGS 和 EOX 的固定地标范围。来源随时间或服务更新可能发生变化，重建时应核对输出差异。

```sh
python3 tools/everest.py ../mission/terrain/sentinel
node tools/planet-assets.mjs ../mission
python3 tools/terrain.py ../mission/terrain
node tools/planet-regions.mjs ../mission/cache
node tools/planet-first-pass.mjs
```

原创代码使用 [MIT](LICENSE)。影像、地图、模型和资料按各自的使用条款与署名要求提供。另见 [NASA 图像指南](https://www.nasa.gov/nasa-brand-center/images-and-media/)、[JPL 图像政策](https://www.jpl.nasa.gov/jpl-image-use-policy/)、[LROC 使用条款](https://www.lroc.im-ldi.com/about/terms)、[星表与数据](DATA.md)及[实拍索引](OBSERVATIONS.md)。
