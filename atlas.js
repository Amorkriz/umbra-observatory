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
export function random(seed) {
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
}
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
  size:100000,seed:0,style:0,aliases:'银河 | 星系 | 银心 | galaxy | galaxy center',
  story:'太阳和我们仰望的绝大多数恒星都在这座星系里。沿着盘面转动视角，可以看到旋臂在侧面合成一道薄薄的光带。太阳系在离银河中心约 2.7 万光年的地方。'
};
export const SUN={
  id:'sun',name:'太阳',latin:'Sun',type:'G 型主序星',kind:'star',pos:ORIGIN,
  size:1392700*KM,ci:.65,spect:'G2V',aliases:'Sol | 太阳表面',temp:5772,
  story:'我们看到的阳光来自太阳的光球层。放大后能看到明暗相间的颗粒，它们来自翻涌的等离子体。光从太阳抵达地球大约要走 8 分钟。'
};
export const VIEWS=[
  {id:'universe',name:'可观测宇宙',latin:'Observable Universe',type:'宇宙网模拟',span:1.20e11,size:9.3e10,pos:ORIGIN,
    story:'放到最远，光点连成的纤维包围了大片空洞。这里用程序演示宇宙网的形态。圆形轮廓表示以我们为中心能够观测到的范围，并不代表宇宙的边界。'},
  {id:'supercluster',name:'本超星系团',latin:'Virgo Supercluster',type:'星系团与星系群',span:1.26e8,size:1.1e8,pos:CENTER,
    story:'把一颗颗光点看成星系。银河系和仙女座星系属于本星系群，在更大的尺度上，室女座星系团是这一带醒目的密集区。'},
  {id:'local',name:'本星系群',latin:'Local Group',type:'近邻星系',span:4.3e6,size:1e7,pos:[738000,-846000,-385000],
    story:'银河系、仙女座星系、三角座星系和许多更小的星系组成了本星系群。两座最大的星系之间，光也要走约 250 万年。'},
  {id:'satellites',name:'银河系近邻',latin:'Milky Way Satellites',type:'伴星系',span:540000,pos:CENTER,
    story:'银河系周围还有许多暗淡的矮星系。从南半球看去，大、小麦哲伦云像两片脱离银河的云。'},
  {id:'nearby',name:'近邻恒星',latin:'Solar Neighborhood',type:'太阳周围的恒星',span:57,pos:ORIGIN,aliases:'恒星 | stellar | 恒星区 | 星空',
    story:'把视角转到太阳背面，原来挨在一起的星星就会散开。恒星在这里按星表距离布置，光点的颜色反映了表面温度的差异。'},
  {id:'oort-cloud',name:'奥尔特云',latin:'Oort Cloud',type:'假说模型',span:2.82,pos:ORIGIN,
    story:'在太阳与近邻恒星之间，天文学家推测有一层由大量冰质小天体组成的球壳，长周期彗星可能来自那里。它的内外边界尚不确定，图中冰粒的分布和亮度只作示意。'},
  {id:'kuiper-belt',name:'柯伊伯带',latin:'Kuiper Belt',type:'太阳系外缘',span:139*AU,pos:ORIGIN,
    story:'海王星轨道外侧是一片冰质小天体聚集的区域。这里以约 30 至 50 个天文单位的环带表示它的主要部分。像冥王星这样的世界就在其中运行。'},
  {id:'solar-system',name:'太阳系',latin:'Solar System',type:'行星系统',span:64*AU,pos:ORIGIN,aliases:'行星 | 八大行星',
    story:'从水星到海王星，八颗行星绕着太阳运行。向太阳靠近，原先挤在一起的四颗岩石行星会逐一分开。轨道为简化的平均圆轨道，相位为示意。'}
].map(v=>({...v,kind:'view'}));
export const view=id=>VIEWS.find(v=>v.id===id);
export const HOLES=catalog.map((h,index)=>({...h,
  kind:'hole',index,pos:[CENTER,[-3502388,14283162,52997402],[-2301,-6812,385]][index],
  // Nominal shadow diameter ~ 3 sqrt(3) times the Schwarzschild radius.
  size:[4e6,6.5e9,21][index]*2.95325*3*Math.sqrt(3)*KM,
  aliases:['黑洞 | 银河系黑洞 | Sgr A* | 人马座 | 射手座 A* | Sagittarius','黑洞 | 室女座 | M87黑洞','黑洞 | Cyg X-1 | 天鹅座'][index]
}));
export const PLANETS=[
  ['mercury','水星',.387,4879,2.52,'离太阳最近的行星。水星表面遍布撞击坑，地表白昼和夜晚的温差很大。'],
  ['venus','金星',.723,12104,5.36,'厚厚的云层常年包裹着金星。它的自转方向与地球相反。'],
  ['earth','地球',1,12756,.48,'我们从这里仰望夜空。海洋、大气与不断移动的云让地球从太空看起来呈蓝白色。'],
  ['mars','火星',1.524,6792,3.46,'表面物质中的氧化铁赋予火星暖红色。极地的冰盖随季节发生变化。'],
  ['jupiter','木星',5.203,142984,3.86,'太阳系最大的行星。不同方向的高速气流让木星布满深浅交替的云带。'],
  ['saturn','土星',9.537,120536,.68,'倾斜的光环主要由水冰颗粒组成。转动视角，就能从侧面看见环系有多薄。'],
  ['uranus','天王星',19.19,51118,2.77,'天王星是一颗冰巨星。它的自转轴几乎贴着公转轨道平面，像一颗横躺的球。'],
  ['neptune','海王星',30.07,49528,5.6,'太阳系八大行星中离太阳最远的一颗。大气中的甲烷吸收了部分红光。']
].map(([id,name,au,km,phase,story],i)=>({
  id,name,latin:id[0].toUpperCase()+id.slice(1),kind:'planet',type:i<4?'类地行星':i<6?'气态巨行星':'冰巨星',
  index:i,au,km,size:km*KM,phase,story,pos:scale([Math.cos(phase),Math.sin(phase),0],au*AU)
}));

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
const fixedSizes={'Proxima Centauri':.154,'Rigil Kentaurus':1.22,Toliman:.86,Sirius:1.71,Vega:2.36,Betelgeuse:764,Rigel:79,Altair:1.8,Arcturus:25,Polaris:46};
function galaxy(row,i) {
  const [key,m,x,y,z,diam,klass,redshift,constellation]=row;
  const named=GALNAMES[m>0?m:key];
  const id=m===87?'m87-galaxy':m>0?'m'+m:fold(key).replace(/[^a-z0-9]+/g,'')||'galaxy'+i;
  const style=key==='LMC'||key==='SMC'||m===82||/^I/.test(klass)?2:
    m===-1||/^(E|S0|cD|dE)/i.test(klass)?1:m===104?3:0;
  const type=['旋涡星系',m===-1?'矮星系':klass.startsWith('S0')?'透镜状星系':'椭圆星系',m===82?'星暴星系':'不规则星系','盘状星系'][style];
  const size=clamp(diam||55000,600,410000);
  return {id,name:named?.[0]||(m>0?'M'+m:key),latin:named?.[1]||(m>0?key:'Galaxy'),
    aliases:key+' | '+(m>0?'Messier '+m+' | M'+m:'')+(m===51?' | 漩涡星系':''),
    kind:'galaxy',pos:[x,y,z],seed:i+1,style,key,m,diam,klass,redshift,constellation,size,type,
    prominent:!!named,dist:Math.hypot(x,y,z)};
}

export const PRESETS=['universe','local','milky-way','nearby','solar-system','sun'];
export const favorites = {
  all:['milky-way','sgr','solar-system','earth','nearby','m31','sun','m87-galaxy','m87','sirius','betelgeuse','saturn','local','m51','supercluster','universe'],
  view:['universe','supercluster','local','satellites','milky-way','nearby','oort-cloud','kuiper-belt','solar-system'],
  star:['sun','proximacentauri','sirius','vega','betelgeuse','rigel','altair','polaris','antares','arcturus','barnardsstar','deneb','rigilkentaurus','toliman','canopus'],
  galaxy:['milky-way','m31','m33','m87-galaxy','lmc','smc','m51','m101','m81','m82','m104','m64','m63','m74','m83'],
  planet:['solar-system',...PLANETS.map(p=>p.id)],
  hole:HOLES.map(h=>h.id)
};

export class Atlas {
  constructor() {
    this.objects = new Map();
    this.byName = new Map();
    this.named = new Map();
    this.galaxies=[];
    this.prominent=[];
    this.n=0;
    this.add([...VIEWS,MW,SUN,...HOLES,...PLANETS]);
  }
  add(list) {
    for(const o of list) {
      if (this.objects.has(o.id)) o.id+='-'+(o.index??o.seed??0);
      this.objects.set(o.id,o);
      o.search=fold([o.id,o.name,o.latin,o.type,o.aliases||''].join('|'));
      for(const k of [o.id,o.name,o.latin,...(o.aliases||'').split('|')]) {
        if (k && !this.byName.has(fold(k))) this.byName.set(fold(k),o);
      }
    }
  }
  async loadGalaxies() {
    const data=await this.fetch('galaxies.json');
    const gs=data.map(galaxy);
    this.galaxies=gs;
    this.add(gs);
    HOLES[1].pos=this.objects.get('m87-galaxy').pos;
    this.prominent=[MW,...gs.filter(o=>o.prominent||o.m>0)];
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
      if(fixedSizes[name]) star.size=fixedSizes[name]*SUN.size;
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
    const absolute=vmag-5*Math.log10(dist/32.6156);
    // Estimate a visual scale for the stellar shader, not a measured radius.
    const size=SUN.size*clamp(Math.pow(10,.2*(4.83-absolute))*Math.pow(5772/temp,2),.04,1100);
    return {id:'hyg'+hyg,hyg,hip,hd,index:i,pos,name,dist,ci,temp,hasColor:color!==-128,
      spect:code?spectral[Math.floor(code/10)]+code%10:'',vmag,size,kind:'star',latin:'HYG '+hyg,type:'恒星',
      aliases:'HYG '+hyg+(hip?' | HIP '+hip:'')+(hd?' | HD '+hd:'')};
  }
  get(id) {
    if(typeof id==='object')return id;
    if(!id)return;
    const obj=this.objects.get(id)||this.byName.get(fold(id));
    if(obj)return obj;
    const code=fold(id).match(/^(hip|hyg|hd)(\d+)$/);
    if(code){
      const off={hip:1,hyg:0,hd:2}[code[1]],n=Number(code[2]);
      if(n>0) for(let i=0;i<this.n;i++)if(this.u[7*i+off]===n)return this.star(i);
    }
  }
  search(q='',filter='all',limit=60) {
    const term=fold(q), exact=this.get(q), out=[], seen=new Set();
    const put=o=>{
      if(!o||seen.has(o.id)||out.length>=limit)return;
      if(filter!=='all' && o.kind!==filter && !(filter==='planet'&&o.id==='solar-system') && !(filter==='view'&&o===MW))return;
      seen.add(o.id);out.push(o);
    };
    if(!term) {
      for(const id of favorites[filter])put(this.get(id));
      if(filter==='star')for(const s of this.stars)put(s);
      if(filter==='galaxy')for(const g of this.galaxies)put(g);
      return out;
    }
    if(term==='m87') put(this.get('m87-galaxy'));
    put(exact);
    const others=[];
    for(const o of this.objects.values()) {
      if(out.length>=limit)break;
      if(!o.search.includes(term))continue;
      if(o.search.startsWith(term)||o.search.includes('|'+term))put(o);else others.push(o);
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
