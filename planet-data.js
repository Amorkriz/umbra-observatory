// Cartographic data and surface bookmarks. All longitudes here are east,
// including conversions from the west-positive IAU conventions. See SURFACES.md.
const trek='https://trek.nasa.gov/';
const opal='https://archive.stsci.edu/hlsp/opal';
const usgs='https://planetarymaps.usgs.gov/';
const cc='https://creativecommons.org/licenses/by/4.0/';
const opalCredit='NASA / ESA · Hubble WFC3 · A.A. Simon, M.H. Wong / OPAL · STScI / MAST';
const opalInfo='OPAL 使用哈勃不同滤镜的观测拼接云图。颜色由滤镜组合而来，时间以观测日期为准。黑暗缺口及网纹区没有可用影像。';
const globe=(instrument,mode,credit,page,note,date,fullCredit=credit,rights)=>({instrument,mode,credit,fullCredit,page,url:page,note,date,rights});
export const EOXcredit='Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)';
const surf=(instrument,mode,credit,page,note,year,fullCredit,rights)=>globe(instrument,mode,credit,page,note,year,fullCredit,rights);
const gsource=(date,note,ring=false)=>globe('哈勃 OPAL',ring?'多时相云图与环剖面':'多波段云图',
  ring?'NASA / ESA · OPAL 及旅行者 2 号':'NASA / ESA · OPAL · '+date.slice(0,4),
  opal,note+opalInfo,date,opalCredit+(ring?' · NASA PDS / Voyager 2 ISS & PPS':''),cc);
export const bodies={
 earth:{radius:6378.137,k:.99664719,graphic:true,center:[110,27,-12],limit:5000,sky:[.22,.52,1],extra:'clouds',
  source:globe('NASA 蓝色弹珠','地表与云图','NASA Earth Observatory · MODIS','https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/',
   '2004 年 8 月的 MODIS 地表拼图含地形明暗，深海采用统一制图颜色。全球视角叠加 NASA 2002 年版多日云图，随靠近渐隐。放大到陆地区域时按位置读取 Sentinel-2 多时相影像。','2004-08 · 云图 2002 版','NASA Earth Observatory · Reto Stöckli / Robert Simmon · MODIS'),
  spots:[['everest','珠穆朗玛峰',86.925,27.9881,115],['shanghai','长江口',121.79,31.405,130],['fuji','富士山',138.7274,35.3606,670],['sahara','撒哈拉之眼',-11.4,21.125,225],['nile','尼罗河三角洲',31.19,30.86,42],['grand-canyon','大峡谷',-112.112,36.106,250],['rio','里约热内卢',-43.1729,-22.93,310],['iceland','冰岛',-18.92,64.94,21],['sydney','悉尼港',151.24,-33.846,600]]},
 moon:{radius:1737.4,center:[2,4,5],limit:15500,
  source:globe('LRO · WAC','月面全景','NASA / GSFC / IM · ASU · PDS','https://data.lroc.im-ldi.com/lroc/view_rdr/WAC_GLOBAL/',
   '月球勘测轨道飞行器广角相机拍摄的灰度镶嵌图。保留极区低照度和月面投影。部分着陆区和第谷环形山可深入窄角相机图像。'),
  spots:[['apollo11','阿波罗 11 号',23.47314,.67416,6000],['tycho','第谷环形山',-11.22,-43.30,43],['tycho-peak','第谷中央峰',-11.34,-43.32,1600],['change4','嫦娥四号',177.5885,-45.4561,3200],['copernicus','哥白尼环形山',-20.08,9.62,41],['far-side','月球背面',179,0,1.05],['south','月球南极',0,-89,3.2]]},
 mars:{radius:3396.19,k:3376.2/3396.19,center:[-96,5,-10],limit:29000,sky:[.85,.38,.16],
  source:globe('海盗号 · MDIM 2.1','彩色合成','NASA / JPL · USGS · NASA Ames','https://astrogeology.usgs.gov/search/map/mars_viking_colorized_global_mosaic_232m',
   '火星轨道影像经几何校正、拼接和着色。深度放大后使用 CTX 灰度条带，杰泽罗部分区域还可进入 HiRISE 近景。不同任务的观测时间和亮度不同。'),
  spots:[['olympus','奥林匹斯山',-134,18.65,10],['marineris','水手谷',-59.2,-13.74,6],['jezero','杰泽罗陨石坑',77.4511,18.4447,240],['jezero-hirise','杰泽罗 · 岩层近景',77.4511,18.4447,7500],['gale','盖尔陨石坑',137.4,-5.4,46],['curiosity','好奇号探测区',137.442,-4.589,5700],['north','北极冰盖',-30,87,4.2]]},
 mercury:{radius:2439.7,center:[143,15,-4],limit:122,
  source:globe('信使号 · MDIS','水星灰度拼图','NASA / JHUAPL / ASU / CIW · USGS',trek+'mercury/','由信使号双成像系统多幅观测拼接。近景采用 NASA Mercury Trek 的受控底图。局部亮度差异源于太阳高度和拍摄角度。'),
  spots:[['caloris','卡洛里平原',161.98,31.65,4.4],['opposite','对跖半球',-18,-31,1.1],['north','水星北极',0,89,3]]},
 venus:{radius:6051.8,center:[-158,10,-13],limit:430,
  source:globe('麦哲伦号','雷达地貌','NASA / JPL · USGS','https://astrogeology.usgs.gov/search/map/venus_magellan_global_c3_mdir_mosaic_2025m',
   '金星表面被云层遮蔽。这里用雷达回波强度显示地貌。相邻观测条带的雷达照射方向可能不同，深色缺口没有有效回波。'),
  spots:[['maat','玛特山',-165.40,.50,25],['maxwell','麦克斯韦山脉',3.30,65.20,9],['equator','零度经线',0,0,1.12]]},
 pluto:{radius:1188.3,first:0,center:[169,23,-6],limit:76,sky:[.09,.17,.33],
  source:globe('新视野号','冥王星彩色拼图','NASA / JHUAPL / SwRI','https://science.nasa.gov/photojournal/pluto-color-map/',
   '亮色的心形区域是汤博区。新视野号接近半球的细节丰富，另一侧原始分辨率低。未被照亮的南部保持缺测。放大后可对比全色拼图及冰原局部实拍。','2015-07'),
  spots:[['heart','汤博区 · 心形地貌',183.22,7.62,2.25],['sputnik','斯普特尼克平原',178.69,19.51,8],['tenzing','丹增山脉',177.75,-14.327,29],['opposite','远侧半球',-11,23,1]]},
 jupiter:{radius:71492,k:66854/71492,first:0,graphic:true,center:[24,-7,-8],clip:[-79.4,83],limit:7.2,sky:[.26,.17,.12],
  source:gsource('2025-12-11 / 12','红斑位置取自本期拼图。'),
  spots:[['red-spot','大红斑',38.2,-22.7,4.75],['belt','赤道云带',101,3,2.7],['opposite','另一半球',-156,8,1.06],['north','北极视角',30,75,1.1]]},
 saturn:{radius:60268,k:54364/60268,first:0,graphic:true,center:[14,23,16],limit:6,rings:true,extra:'saturn-south',sky:[.29,.23,.10],
  source:gsource('2023-10 / 2026-09','南北半球分属两次观测，在重叠的赤道带衔接。星环用旅行者 2 号实测径向亮度和光学厚度绘制，方位对称，投影和阴影随视角变化。',true),
  spots:[['polar','俯瞰北极',1,86,1],['edge','星环侧面',66,1.3,1],['south','南半球',-55,-38,1],['bands','赤道云带',155,9,2.8]]},
 uranus:{radius:25559,k:24973/25559,first:0,graphic:true,center:[-122.5,36,28],limit:3.3,clip:[-29,90],sky:[.13,.28,.32],
  source:gsource('2014-11-08 / 09','天王星南部在这一期观测中覆盖不足，南纬 29° 以南隐藏。'),
  spots:[['cloud','北半球亮云',-122.5,34,2.5],['north','北极视角',0,88,1],['band','赤道云带',-85,13,2]]},
 neptune:{radius:24764,k:24341/24764,graphic:true,center:[-4,-29,-17],limit:3.3,clip:[-90,40],sky:[.10,.22,.43],
  source:gsource('2015-09-18 / 19','海王星北部在这一期观测中覆盖不足，北纬 40° 以北隐藏。'),
  spots:[['cloud','南半球亮云',-4,-41,2.1],['south','南极视角',0,-88,1]]}
};
for(const [id,o] of Object.entries(bodies)){
 o.id=id;
 o.k??=1;o.first??=-180;o.sky??=[0,0,0];
 o.offline=Math.min(o.limit,id==='saturn'?6:9);
 o.spots=o.spots.map(([id,name,lon,lat,zoom])=>({id,name,lon,lat,zoom}));
}
export function maxSurface(o,online=true){
 const def=bodies[o?.id];
 return def?(online?def.limit:def.offline):1;
}
export const closeups={
 arctic:surf('NOAA-20 · VIIRS','北极真彩色','NASA GIBS / ESDIS · NOAA-20','https://nasa-gibs.github.io/gibs-api-docs/',
  '极区卫星影像采用 EPSG 3413 投影。夏季观测保留当日云层和海冰，极点附近多轨影像可能有接缝。','2025-06-21'),
 antarctic:surf('NOAA-20 · VIIRS','南极真彩色','NASA GIBS / ESDIS · NOAA-20','https://nasa-gibs.github.io/gibs-api-docs/',
  '极区卫星影像采用 EPSG 3031 投影。影像中的云、积雪与冰面不一定与测绘高程的采集日期相同。','2025-12-21'),
 summit:surf('Sentinel-2A','珠峰 · 真彩色','ESA / Copernicus · 2024-12-17','https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_45RVL_20241217_0_L2A',
 '同一次过境的两幅地表反射率影像，以红、绿、蓝波段重投影，统一调整曝光。云、积雪和阴影会随拍摄时间而变化。','2024-12-17','Contains modified Copernicus Sentinel data 2024 · ESA · Sentinel-2A MSI L2A · 45RVL / 45RVM','https://www.copernicus.eu/en/access-data/copyright-and-licences'),
 earth:surf('Sentinel-2 cloudless','卫星拼图','EOX IT Services GmbH · ESA / Copernicus','https://s2maps.eu',
 'EOX 将不同日期的哨兵 2 号影像拼合以减少云遮挡。高纬度、海洋和部分陆地可能缺少资料，仍可看到 NASA 底图。','2016 / 2017',EOXcredit,cc),
 moon:surf('LRO · WAC','月面宽角影像','NASA / GSFC / IM · ASU · NASA Trek',trek+'moon/','宽角相机全球月面影像。高纬照度、分辨率和地貌对比度不均。'),
 ce2:surf('嫦娥二号','CCD 月面正射影像','CNSA / CLEP · GRAS · NASA Moon Trek',trek+'moon/','嫦娥二号 CCD 立体相机获取的正射拼图。不同月海和高地之间亮度差异明显。'),
 curiosity:surf('MRO · HiRISE','盖尔陨石坑近照','NASA / JPL / 亚利桑那大学 · NASA Trek',trek+'mars/','好奇号探测区的高分辨率地貌。标记代表着陆区域。'),
 nac:surf('LRO · NAC','月面窄角近照','NASA / GSFC / IM · ASU · NASA Trek',trek+'moon/','月球勘测轨道飞行器的局部窄角影像。地标标出着陆区域，配准与坐标可能有少量偏移。'),
 mars:bodies.mars.source,
 ctx:surf('MRO · CTX','火星灰度影像','NASA / JPL / MSSS · Murray Lab · Esri','https://murray-lab.caltech.edu/CTX/index.html','火星勘测轨道器的背景相机拼图，按原有灰度显示。各轨道之间可能有接缝和位置差异。'),
 hirise:surf('MRO · HiRISE','杰泽罗近照','NASA / JPL / 亚利桑那大学 · USGS',trek+'mars/','杰泽罗陨石坑着陆前拍摄的窄角影像，用于观察岩块、沙丘与冲积地貌。','2020'),
 pluto:surf('新视野号','全色影像','NASA / JHUAPL / SwRI · USGS / LPI',usgs,'按飞越时的原始分辨率拼合。灰度代表全色影像，远侧半球细节有限。','2015-07'),
 change4:surf('LRO · NAC','冯·卡门撞击坑','NASA / GSFC / ASU · UCL / MSSL','https://doi.org/10.3390/rs15102643','月背的真实窄角相机正射影像，标记为嫦娥四号着陆区。',null,'NASA / GSFC / ASU · Yu Tao and Jan-Peter Muller, Imaging Group, Mullard Space Science Laboratory, University College London'),
 tycho:surf('LRO · NAC','第谷环形山近照','NASA / GSFC / ASU · USGS / LMMP',trek+'moon/','由月球勘测轨道器的窄角影像拼接。'),
 mercury:bodies.mercury.source,venus:bodies.venus.source
};

// Searchable surface bookmarks share the same identifiers as the globe menu.
const aliases={
 everest:['珠峰','Mount Everest','Qomolangma'],fuji:['富士','Mount Fuji'],shanghai:['上海'],
 sahara:['撒哈拉之眼','Richat','Eye of the Sahara'],'grand-canyon':['科罗拉多大峡谷'],
 apollo11:['阿波罗十一号','静海'],change4:['嫦娥4号','冯卡门撞击坑'],'far-side':['月背','月亮背面'],
 'tycho-peak':['第谷峰'],jezero:['毅力号'],curiosity:['好奇号'],olympus:['Olympus Mons'],
 heart:['爱心','大爱心','心形','Tombaugh Regio'],sputnik:['Sputnik Planitia'],
 tenzing:['丹增','Tenzing Montes'],edge:['侧看星环','星环侧视'],'red-spot':['Great Red Spot']
};
const clean=q=>q.normalize('NFKC').toLowerCase().replace(/[·\s_.,'’\-]/g,'');
export function groundCoordinates(query,atlas){
 const s=query.normalize('NFKC').trim().replace(/−/g,'-');
 // Body + signed east longitude + signed north latitude. A body prefix
 // keeps celestial right ascension and declination queries unambiguous.
 const m=/^(地球|月球|月亮|火星|earth|moon|mars)\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))°?\s*([EeWw])?(?:\s*,\s*|\s+)([+-]?(?:\d+(?:\.\d*)?|\.\d+))°?\s*([NnSs])?$/i.exec(s);
 if(!m)return;
 const id=({'地球':'earth','月球':'moon','月亮':'moon','火星':'mars'})[m[1]]||m[1].toLowerCase();
 const o=atlas.get(id);
 let lon=+m[2],lat=+m[4];
 if(!o||Math.abs(lon)>360||Math.abs(lat)>90||m[3]&&lon<0||m[5]&&lat<0)return;
 if(m[3]?.toUpperCase()==='W')lon=-lon;
 if(m[5]?.toUpperCase()==='S')lat=-lat;
 lon=+(lon-Math.floor((lon+180)/360)*360).toFixed(7);
 const label=Math.abs(lon)+'°'+(lon<0?'W':'E')+'  '+Math.abs(+lat.toFixed(7))+'°'+(lat<0?'S':'N');
 const zoom={earth:1650,moon:740,mars:1530}[id];
 const spot={lon,lat,name:label,zoom,coordinates:true,id:'surface,'+lon+','+lat+','+zoom+',0'};
 return {body:o,spot,id,name:label,latin:o.name,key:'地表坐标',kind:o.kind,exact:true};
}
export function landmarksFor(query,atlas){
 const point=groundCoordinates(query,atlas);
 if(point)return [point];
 const term=clean(query);
 if(!term||/^\d+$/.test(term))return [];
 const hits=[];
 for(const b of Object.values(bodies)){
   const o=atlas.get(b.id);
   if(!o)continue;
   const prefix=[o.name,o.id].find(s=>term.startsWith(s));
   const q=prefix?term.slice(prefix.length).replace(/^的/,''):term;
   if(!q||q.length<2&&/^[a-z]$/.test(q))continue;
   for(const spot of b.spots){
     const names=[spot.name,spot.id,...(aliases[spot.id]||[])].map(clean);
     if(!names.some(s=>s.includes(q)))continue;
     hits.push({body:o,spot,id:o.id,name:spot.name,latin:o.name,key:'地标',kind:o.kind,exact:names.includes(q)});
   }
 }
 return hits.sort((a,b)=>Number(b.exact)-Number(a.exact));
}
