import {parseDirection} from './archive.js';
import {galactic,position,RedshiftCatalog,V1,projectPlate} from './astrometry.js';
import {tracks} from './ephemeris.js';
import {photos} from './observations.js';
import {catalog} from './catalog.js';

// Heliocentric light years. Keep the camera origin at double precision on CPU.
export const AU=1/63241.077, KM=1/9.46073047258e12;
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const mix=(x,y,t)=>x+(y-x)*t;
export const blend=(a,b,t)=>{const z=clamp((t-a)/(b-a));return z*z*(3-2*z)};
export const mag=p=>Math.hypot(p[0],p[1],p[2]);
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const scale=(p,n)=>p.map(x=>x*n);
export const norm=p=>scale(p,1/Math.max(1e-30,mag(p)));
export const asset=path=>globalThis.umbraMedia?.[path] || './assets/'+path;
export function format(v) {
  if(v>=1e12)return +(v/1e12).toPrecision(3)+' 万亿';
  if(v>=1e8)return +(v/1e8).toPrecision(3)+' 亿';
  if(v>=1e4)return +(v/1e4).toPrecision(3)+' 万';
  return Number(v.toPrecision(3)).toLocaleString('en-US',{maximumSignificantDigits:3});
}
export function unit(ly) {
  if(ly>=.1)return format(ly)+(ly>=1e4?'光年':' 光年');
  if(ly>=AU*.01)return format(ly/AU)+' AU';
  return format(ly/KM)+(ly/KM>=1e4?'公里':' 公里');
}
export function fold(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036F\s\-_·’'.,]+/g,'').replace(/(ngc|hip|hd|ic|m|hyg)0+(\d)/g,'$1$2');
}
export const CENTER=[-27000,0,0], ORIGIN=[0,0,0];
export const MW={
  id:'milky-way',name:'银河系',latin:'Milky Way',type:'棒旋星系',kind:'galaxy',pos:CENTER,
  size:100000,style:0,aliases:'银河 | 星系 | 银心 | galaxy | galaxy center | 银道面 | 银河全景',
  story:'我们身处银河系的盘面内部。这里展示从地球拍摄的全天拼接影像，中央是朝向银心的方向。横向拖动可沿银道浏览，亮星的标记依据星表坐标投影。'
};
export const SUN={
  id:'sun',name:'太阳',latin:'Sun',type:'G 型主序星',kind:'star',pos:ORIGIN,
  size:1392700*KM,ci:.65,spect:'G2V',aliases:'Sol | 太阳表面 | 太阳耀斑',temp:5772,
  story:'地球绕太阳公转。太阳发出的光抵达地球，平均需要约 8 分钟。'
};
export const VIEWS=[
  {id:'universe',name:'可观测宇宙',latin:'Observable Universe',type:'SDSS 深空巡天',span:6e10,size:9.3e10,pos:ORIGIN,aliases:'类星体 | 深空 | SDSS | DR16Q | 宇宙',
    story:'向外望去，青蓝色的点来自斯隆数字巡天的类星体光谱目录。巡天只覆盖了部分天区，空白处可能只是未观测。拉近看附近星系，或点选一个点查询它的天球位置和红移。'},
  {id:'supercluster',name:'本超星系团',latin:'Virgo Supercluster',type:'星系团与星系群',span:1.26e8,size:1.1e8,pos:CENTER,
    story:'银河系和仙女座星系属于本星系群。在更大的尺度上，室女座星系团是这一带醒目的密集区。每个星系光点都有天文目录记录。'},
  {id:'local',name:'本星系群',latin:'Local Group',type:'近邻星系',span:4.3e6,size:1e7,pos:[738000,-846000,-385000],
    story:'银河系、仙女座星系、三角座星系和许多更小的星系组成了本星系群。两座最大的星系之间，光也要走约 250 万年。'},
  {id:'satellites',name:'银河系近邻',latin:'Milky Way Satellites',type:'伴星系',span:540000,pos:CENTER,
    story:'银河系周围还有许多暗淡的矮星系。从南半球看去，大、小麦哲伦云像两片脱离银河的云。'},
  {id:'nearby',name:'近邻恒星',latin:'Solar Neighborhood',type:'太阳周围的恒星',span:57,pos:ORIGIN,aliases:'恒星 | stellar | 恒星区 | 星空',
    story:'转动视角，原来挨在一起的星星就会散开。位置采用 HYG 星表中的距离和方向，光点颜色按色指数编码。'},
  {id:'oort-cloud',name:'太阳系外围',latin:'Outer Solar Neighborhood',type:'星际空间',span:2.82,pos:ORIGIN,aliases:'奥尔特云 | Oort cloud',
    story:'太阳和最近的恒星之间隔着几光年的空间。天文学家推测这里分布着遥远的冰质天体。由于没有直接观测到奥尔特云的整体形状，星图保留这片留白。'},
  {id:'kuiper-belt',name:'柯伊伯带',latin:'Kuiper Belt',type:'太阳系外缘',span:139*AU,pos:ORIGIN,
    story:'海王星轨道外侧有大量冰质小天体。这里可查看冥王星在这一区域的轨道。只显示收录的天体。'},
  {id:'inner-system',name:'内太阳系',latin:'Inner Solar System',type:'行星系统',span:5.1*AU,pos:ORIGIN,aliases:'内行星 | 类地行星 | inner planets',
    story:'拉近太阳周围的轨道，分别查看水星、金星、地球和火星。坐标采用与太阳系全景相同的 JPL Horizons 星历。'},
  {id:'solar-system',name:'太阳系',latin:'Solar System',type:'行星系统',span:85*AU,pos:ORIGIN,aliases:'行星 | 八大行星 | 月球轨道',
    story:'星图采用 NASA 喷气推进实验室的 Horizons 星历。位置固定于 2026 年 12 月 27 日 00:00 TDB，连线取自约一个公转周期的星历采样，冥王星的轨道相对黄道面明显倾斜。'}
].map(v=>({...v,kind:'view'}));
export const view=id=>VIEWS.find(v=>v.id===id);
export const HOLES=catalog.map((h,index)=>({...h,
  kind:'hole',index,pos:[CENTER,[-3502388,14283162,52997402],position(299.590316,35.201606,7200)][index],
  // Navigation anchors only, never presented as angular image measurements.
  size:[.46,377,1.2e-6][index],
  aliases:['黑洞 | 银河系黑洞 | Sgr A* | 人马座 | 射手座 A* | Sagittarius','黑洞 | 室女座 | M87黑洞','黑洞 | Cyg X-1 | 天鹅座'][index]
}));
export function cycle(o,prec=2) {
  return o.period>0?Number(o.period.toFixed(prec))+' 天':o.frequency>0?Number(o.frequency.toFixed(3))+' 次/天':'周期未收录';
}
export const PLANETS=[
  ['mercury','水星',.387,4879,'离太阳最近的行星。水星表面遍布撞击坑，地表昼夜温差很大。'],
  ['venus','金星',.723,12104,'金星的云层遮住了表面。这里能看见大气中的云带。'],
  ['earth','地球',1,12756,'深空气候观测卫星在日地第一拉格朗日点附近，从向阳的一面拍摄地球。'],
  ['mars','火星',1.524,6792,'表面物质中的氧化铁赋予火星暖红色。极地的冰盖随季节发生变化。'],
  ['jupiter','木星',5.203,142984,'太阳系最大的行星。不同方向的高速气流让木星布满深浅交替的云带。','大红斑'],
  ['saturn','土星',9.537,120536,'土星环主要由大小不一的水冰颗粒组成。A 环与 B 环之间较暗的缝隙叫卡西尼环缝。','卡西尼 | 卡西尼环缝 | 土星环 | 星环 | Saturn rings'],
  ['uranus','天王星',19.19,51118,'天王星是一颗冰巨星。它的自转轴几乎贴着公转轨道平面。'],
  ['neptune','海王星',30.07,49528,'八大行星中离太阳最远的一颗。大气中的甲烷吸收了部分红光。'],
  ['pluto','冥王星',39.48,2377,'冥王星是一颗矮行星。2015 年，新视野号成为第一艘近距离飞掠它的探测器。','汤博区 | 汤博 | 汤博地区 | 斯普特尼克平原 | 冥王 | 冥星 | 冥线 | 冥线上 | 爱心 | 大爱心 | 心形 | 134340 | Tombaugh Regio | Sputnik Planitia | Pluto heart'],
  ['moon','月球',1,3475,'月球是地球唯一的天然卫星。月面大片深色月海是古老熔岩形成的平原。','月亮 | 太阴 | Luna | 月面']
].map(([id,name,au,km,story,aliases],i)=>{
  const data=tracks[id],earth=tracks.earth.path[0];
  const vector=data.path[data.epochIndex],lunar=id==='moon';
  const helper=v=>scale(galactic(lunar?add(v,earth):v),AU);
  const coords=lunar?add(earth,vector):vector;
  return {id,name,latin:id[0].toUpperCase()+id.slice(1),kind:'planet',
    type:i<4?'类地行星':i<6?'气态巨行星':i<8?'冰巨星':i===8?'矮行星':'天然卫星',
    index:i,au,km,size:km*KM,story,aliases,pos:helper(vector),range:mag(coords),parentDistance:mag(vector),track:data.path.map(helper)};
});

const CHINESE={
  'Proxima Centauri':'比邻星', 'Rigil Kentaurus':'南门二 A', Toliman:'南门二 B', "Barnard's Star":'巴纳德星',
  'Wolf 359':'沃尔夫 359','Ross 128':'罗斯 128','Ross 154':'罗斯 154','Lalande 21185':'拉兰德 21185',
  Sirius:'天狼星', Vega:'织女星', Altair:'牛郎星', Polaris:'北极星', Betelgeuse:'参宿四', Rigel:'参宿七',
  Deneb:'天津四', Antares:'心宿二', Arcturus:'大角星', Aldebaran:'毕宿五', Canopus:'老人星', Capella:'五车二',
  Procyon:'南河三', Pollux:'北河三', Castor:'北河二', Fomalhaut:'北落师门', Spica:'角宿一', Regulus:'轩辕十四',
  Achernar:'水委一', Bellatrix:'参宿五', Mintaka:'参宿三', Alnilam:'参宿二', Alnitak:'参宿一',
  Saiph:'参宿六', Algol:'大陵五', Mira:'蒭藁增二', Mirfak:'天船三', Dubhe:'天枢', Merak:'天璇', Phecda:'天玑',
  Megrez:'天权', Alioth:'玉衡', Mizar:'开阳', Alkaid:'摇光', Alcor:'辅星', Thuban:'右枢', Alcyone:'昴宿六',
  Acrux:'十字架二', Gacrux:'十字架一', Hadar:'马腹一', Albireo:'辇道增七', Hamal:'娄宿三', Denebola:'五帝座一',
  Elnath:'五车五', Markab:'室宿一', Achird:'王良三', "Van Maanen's Star":'范马南星'
};
const GALNAMES={
  31:['仙女座星系','Andromeda Galaxy'],33:['三角座星系','Triangulum Galaxy'],51:['涡状星系','Whirlpool Galaxy'],
  63:['向日葵星系','Sunflower Galaxy'],64:['黑眼星系','Black Eye Galaxy'],74:['幽灵星系','Phantom Galaxy'],
  81:['波德星系',"Bode’s Galaxy"],82:['雪茄星系','Cigar Galaxy'],83:['南风车星系','Southern Pinwheel'],
  87:['M87 星系','Messier 87'],101:['风车星系','Pinwheel Galaxy'],104:['草帽星系','Sombrero Galaxy'],
  LMC:['大麦哲伦云','Large Magellanic Cloud'],SMC:['小麦哲伦云','Small Magellanic Cloud'],
  Sculptor:['玉夫座矮星系','Sculptor Dwarf'],Fornax:['天炉座矮星系','Fornax Dwarf'],
  Sagittarius:['人马座矮星系','Sagittarius Dwarf'],Draco:['天龙座矮星系','Draco Dwarf'],
  'Leo I':['狮子座 I','Leo I'],'Leo II':['狮子座 II','Leo II'],'Ursa Minor':['小熊座矮星系','Ursa Minor']
};
export const sources={
  hyg:'https://github.com/astronexus/HYG-Database/tree/main/hyg',
  ngc:'https://github.com/mattiaverga/OpenNGC',
  lvdb:'https://github.com/apace7/local_volume_database',
  nasa:'https://science.nasa.gov/universe/galaxies/',
  solar:'https://science.nasa.gov/solar-system/planets/planet-sizes-and-locations-in-our-solar-system/',
  sun:'https://science.nasa.gov/sun/facts/',
  messier:'https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/',
  license:'https://creativecommons.org/licenses/by-sa/4.0/',
  repo:'https://github.com/Amorkriz/umbra-observatory'
};
export function temperature(ci){
  const v=.92*clamp(ci,-.38,2.3);
  return Math.round(4600*(1/(v+1.7)+1/(v+.62)));
}
const palette=[[.41,.63,1],[.64,.79,1],[.94,.95,1],[1,.84,.57],[1,.58,.27],[1,.33,.16],[1,.22,.12]];
export function starColor(bv){
  const t=clamp((bv+.38)*2.68,0,5.999), i=Math.floor(t);
  return palette[i].map((v,k)=>mix(v,palette[i+1][k],t-i));
}
const spectral=' OBAFGKMLTYWDC';
const extras={
  'NGC 253':['玉夫座星系','Sculptor Galaxy','Caldwell 65 | 银元星系',13],
  'NGC 5128':['半人马座 A','Centaurus A','Caldwell 77 | 半人马座A',11],
  'NGC 5866':['NGC 5866','Spindle Galaxy','M102 | Messier 102 | 纺锤星系',44],
  'NGC 1300':['NGC 1300','Barred Spiral Galaxy','棒旋星系']
};
function galaxy(row,i) {
  const [key,m,x,y,z,diam,klass,redshift,constellation]=row;
  const extra=extras[key],named=extra||GALNAMES[m>0?m:key];
  const id=m===87?'m87-galaxy':m>0?'m'+m:fold(key).replace(/[^a-z0-9]+/g,'')||'galaxy'+i;
  const style=key==='LMC'||key==='SMC'||m===82||/^I/.test(klass)?2:
    m===-1||/^(E|S0|cD|dE)/i.test(klass)?1:m===104?3:0;
  const type=extra?.[0]==='半人马座 A'?'特殊星系':!klass?'星系':
    ['旋涡星系',m===-1?'矮星系':klass.startsWith('S0')?'透镜状星系':'椭圆星系',m===82?'星暴星系':'不规则星系','盘状星系'][style];
  const size=diam||Math.hypot(x,y,z)*.0013;
  return {id,name:named?.[0]||(m>0?'M'+m:key),latin:named?.[1]||(m>0?key:'Galaxy'),
    aliases:key+' | '+(m>0?'Messier '+m+' | M'+m:'')+(m===51?' | 漩涡星系':'')+' | '+(extra?.[2]||''),
    kind:'galaxy',pos:[x,y,z],index:i,style,key,m,diam,klass,redshift,constellation,size,type,
    prominent:!!named,nearDistance:extra?.[3],dist:Math.hypot(x,y,z)};
}
export const PRESETS=['universe','local','milky-way','nearby','solar-system','sun'];
export const favorites = {
  all:['saturn','pluto','milky-way','m31','hubble-v1','earth','moon','solar-system','jupiter','m51','sgr','m87','sun','sirius','betelgeuse','m87-galaxy','nearby','proximacentauri','local','supercluster','universe'],
  view:['universe','supercluster','local','satellites','milky-way','nearby','oort-cloud','kuiper-belt','solar-system'],
  star:['sun','proximacentauri','sirius','hubble-v1','betelgeuse','vega','rigilkentaurus','toliman','polaris','antares','altair','fomalhaut','rigel','arcturus','barnardsstar','deneb','canopus'],
  galaxy:['milky-way','m31','m33','m87-galaxy','lmc','smc','m51','m101','m81','m82','m104','ngc1300','ngc5128','m64','m63','m74','m83'],
  planet:['solar-system',...PLANETS.map(p=>p.id)],
  hole:HOLES.map(h=>h.id),
  quasar:[]
};

export class Atlas {
  constructor() {
    this.objects=new Map();this.byName=new Map();this.named=new Map();this.stars=[];
    this.galaxies=[];this.prominent=[];this.regions={};this.variables=[];this.variableIds=new Map();
    this.n=0;this.add([...VIEWS,MW,SUN,...HOLES,...PLANETS]);
  }
  add(list) {
    for(const o of list) {
      if(this.objects.has(o.id))o.id+='-'+(o.index??0);
      this.objects.set(o.id,o);
      o.search=fold([o.id,o.name,o.latin,o.type,o.aliases||''].join('|'));
      for(const k of [o.id,o.name,o.latin,...(o.aliases||'').split('|')]) {
        if(k&&!this.byName.has(fold(k)))this.byName.set(fold(k),o);
      }
    }
  }
  async loadGalaxies(){
    const data=await this.fetch('galaxies.json'),gs=data.map(galaxy);
    this.galaxies=gs;this.add(gs);
    this.bindFields();
    HOLES[1].pos=this.objects.get('m87-galaxy').pos;
    this.prominent=[MW,...gs.filter(o=>o.prominent||o.m>0)];
    for(const g of gs)if(photos[g.id]&&!favorites.galaxy.includes(g.id))favorites.galaxy.push(g.id);
  }
  async loadVariables(){
    const data=await this.fetch('cepheids.json');
    const fields=['m31','m33','lmc','smc'];
    this.regions=Object.fromEntries(fields.map(k=>[k,[]]));
    for(const [sourceId,ra,dec,code,period,mode,gmag,frequency] of data){
      const v1=sourceId===V1;
      const name=v1?'哈勃变星 V1':'Gaia DR3 '+sourceId;
      const star={id:v1?'hubble-v1':'gaia'+sourceId,sourceId,kind:'star',name,ra,dec,period,mode,gmag,frequency,code,
        type:({DCEP:'经典造父变星',ACEP:'异常造父变星',T2CEP:'Ⅱ 型造父变星'})[code]||'造父变星',
        latin:v1?'Hubble V1':'Gaia DR3',aliases:v1?'Hubble V1 | V1 | 造父一 | V 1 | 仙女座变星 | 哈勃变星 | 造父变星 | Gaia DR3 '+V1:'Gaia DR3 '+sourceId};
      for(const key of fields){
        const w=photos[key].wcs,match=projectPlate(w,ra,dec);
        if(!match)continue;
        star.field=key;star.match=match;
        this.regions[key].push(star);break;
      }
      // Angular positions only. The host position serves solely as a camera
      // waypoint. Never put these stars in the 3D catalog without a distance.
      star.pos=ORIGIN;
      star.size=1;
      this.variables.push(star);this.variableIds.set(sourceId,star);
      if(v1)this.add([star]);
    }
    for(const list of Object.values(this.regions))list.sort((a,b)=>Number(b.sourceId===V1)-Number(a.sourceId===V1)||(a.gmag||99)-(b.gmag||99));
    this.bindFields();
  }
  bindFields(){
    for(const [key,stars] of Object.entries(this.regions)){
      const g=this.objects.get(key);if(!g)continue;
      for(const s of stars){s.host=g;s.pos=g.pos;s.size=g.size*(s.sourceId===V1?.009:.19)}
    }
  }
  async loadSurvey(name) {
    const data=await this.fetch(name==='qsos'?'dr16q.bin':'2mrs.bin');
    this[name]=new RedshiftCatalog(data,name==='qsos');
  }

  async fetch(path) {
    const res=await fetch(asset(path));
    if (!res.ok) throw new Error(path+' '+res.status);
    return path.endsWith('.bin')?res.arrayBuffer():res.json();
  }
  async loadStars() {
    const [buffer,names]=await Promise.all([this.fetch('stars.bin'),this.fetch('names.json')]);
    if(buffer.byteLength%28 || !buffer.byteLength) throw new Error('Incomplete star data');
    this.n=buffer.byteLength/28;
    this.f=new Float32Array(buffer);
    this.u=new Uint32Array(buffer);
    this.shorts=new Int16Array(buffer);
    this.bytes=new Int8Array(buffer);
    this.stars=[];
    for(const [i,name,spect] of names) {
      const star=this.star(i);
      star.id=fold(name).replace(/[^a-z0-9]+/g,'')||star.id;
      star.name=CHINESE[name]||name;
      star.latin=name;
      star.spect=spect||star.spect;
      star.aliases+=' | '+(name==='Proxima Centauri'?'半人马座 α C | 半人马座阿尔法星 C | Proxima':
        name==='Rigil Kentaurus'?'半人马座 α A | 半人马座阿尔法星 A | Alpha Centauri A | 三体':
        name==='Vega'?'织女一':name==='Altair'?'河鼓二':name==='Polaris'?'勾陈一':name==='Antares'?'大火':'');

      this.named.set(i,star);
      this.stars.push(star);
    }
    this.add(this.stars);
    this.stars.sort((a,b)=>a.dist-b.dist);
  }
  star(i) {
    if(this.named.has(i))return this.named.get(i);
    const a=7*i, b=4*a, u=this.u;
    const hyg=u[a],hip=u[a+1],hd=u[a+2];
    const name=hip?'HIP '+hip:hd?'HD '+hd:'HYG '+hyg;
    const pos=[this.f[a+3],this.f[a+4],this.f[a+5]],dist=mag(pos);
    const color=this.bytes[b+26],code=this.bytes[b+27]&255;
    const ci=color===-128?.65:color/40, temp=temperature(ci);
    const vmag=this.shorts[i*14+12]/100;
    // A star may be unresolved. Anchor the camera at a sky-field scale.
    const size=dist*(vmag<2?.008:vmag<5?.0055:.003);
    return {id:'hyg'+hyg,hyg,hip,hd,index:i,pos,name,dist,ci,temp,hasColor:color!==-128,
      spect:code?spectral[Math.floor(code/10)]+code%10:'',vmag,size,kind:'star',latin:'HYG '+hyg,type:'恒星',
      aliases:'HYG '+hyg+(hip?' | HIP '+hip:'')+(hd?' | HD '+hd:'')};
  }
  get(id) {
    if(typeof id==='object')return id;
    if(!id)return;
    if(this.objects.has(id))return this.objects.get(id);
    if(id.startsWith('sky~')||/^[0-9.+-].*[,， ]/.test(id)){
      const point=parseDirection(id);if(point)return point;
    }
    const normed=fold(id),obj=this.objects.get(id)||this.byName.get(normed);
    if(obj)return obj;
    if(normed==='m87')return this.objects.get('m87-galaxy');
    const code=normed.match(/^(hip|hyg|hd)(\d+)$/);
    if(code){
      const off={hip:1,hyg:0,hd:2}[code[1]],n=Number(code[2]);
      if(n>0) for(let i=0;i<this.n;i++)if(this.u[7*i+off]===n)return this.star(i);
    }
    const gaia=normed.match(/^(?:gaia(?:dr3)?)?(\d{15,20})$/);
    if(gaia)return this.variableIds.get(gaia[1]);
    if(/^sdss/i.test(id))return this.qsos?.lookup(id);
    if(/^2masx/i.test(id))return this.twomrs?.lookup(id);
  }
  search(q='',filter='all',limit=60) {
    const term=fold(q),exact=this.get(q),out=[],seen=new Set();
    const put=o=>{
      if(!o||seen.has(o.id)||out.length>=limit)return;
      if(filter!=='all'&&o.kind!==filter&&!(filter==='planet'&&o.id==='solar-system')&&!(filter==='view'&&o===MW))return;
      seen.add(o.id);out.push(o);
    };
    if(!term) {
      for(const id of favorites[filter]||[])put(this.get(id));
      if(filter==='star')for(const s of this.stars)put(s);
      if(filter==='galaxy')for(const g of this.galaxies) {put(g);if(out.length>=limit)break}
      if(filter==='quasar'&&this.qsos)for(let i=0;i<limit;i++)put(this.qsos.object(i));
      return out;
    }
    if(term==='m87')put(this.get('m87-galaxy'));
    put(exact);
    const others=[];
    for(const o of this.objects.values()) {
      if(out.length>=limit)break;
      if(!o.search.includes(term))continue;
      if(o.search.startsWith(term)||o.search.includes('|'+term))put(o);else others.push(o);
    }
    if(/^(gaia|[0-9]{9,}|造父|变星|经典造父|仙女座造父|大麦哲伦云造父|小麦哲伦云造父|三角座造父)/.test(term)){
      const digits=term.replace(/^gaia(?:dr3)?/,'');
      const list=/仙女座/.test(q)?this.regions.m31:/大麦/.test(q)?this.regions.lmc:/小麦/.test(q)?this.regions.smc:/三角座/.test(q)?this.regions.m33:this.variables;
      for(const s of list||[]){
        if(!/^[0-9]*$/.test(digits)||s.sourceId.startsWith(digits))put(s);
        if(out.length>=limit)break;
      }
    }
    for(const [re,tab] of [[/^(?:sdssj?|类星体|qso|dr16q)/,this.qsos],[/^(?:2masxj?|2mrs|2mass)/,this.twomrs]]){
      if(!tab||!re.test(term))continue;
      const prefix=term.replace(re,'');
      for(const [name,i] of tab.index) {
        if(name.startsWith(prefix)||fold(name).startsWith(prefix))put(tab.object(i));
        if(out.length>=limit)break;
      }
    }
    const parts=term.match(/^(hip|hd|hyg)?(\d+)$/);
    if(parts && (filter==='all'||filter==='star')){
      const off={hip:1,hd:2,hyg:0}[parts[1]||'hip'];
      for(let i=0;i<this.n && out.length<limit;i++){
        const n=this.u[i*7+off];
        if(n && String(n).startsWith(parts[2]))put(this.star(i));
      }
    }
    for(const o of others)put(o);
    return out;
  }
}
