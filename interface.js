import {landmarksFor} from './planet-data.js';
import {labelKm,labelLocation} from './planet-math.js';
import {EARTH} from './passage.js';
import {gaiaLink} from './sources.js';
import {SkyUI} from './sky-ui.js';
import {formatAngle} from './hips.js';
import {isSky} from './archive.js';
import {cycle,format,unit,clamp,blend,mag,sub,MW,AU,KM,SUN,HOLES,PLANETS,view,sources} from './atlas.js';
import {picksFor} from './engine.js';
import {pickAt,asAction} from './picking.js';
import {coords,plateKey,externalField} from './astrometry.js';
import {thumbs} from './thumbnails.js';
import {variants} from './plates.js';
export const $=id=>document.getElementById(id);
const el=(name,cls,content)=>{
  const q=document.createElement(name);
  if(cls)q.className=cls;
  if(content!==undefined)q.textContent=content;
  return q;
};
export const icon=name=>{
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use=document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','#i-'+name);svg.append(use);return svg;
};
export function setButton(button,name,iconName){
  button.setAttribute('aria-label',name);
  if(iconName)button.querySelector('use').setAttribute('href','#i-'+iconName);
}
export const pressed=(button,value)=>button.setAttribute('aria-pressed',String(value));
let toastTimer;
export function message(text,duration=2450){
  $('toast').textContent=text;$('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').classList.remove('show'),duration);
}
export const link=(name,url)=>{
  const a=el('a','source',name);
  a.href=url;a.rel='noopener noreferrer';a.target='_blank';a.append(icon('open'));return a;
};

export const holesOnly=document.body.hasAttribute('data-holes');
const jc='https://ssd.jpl.nasa.gov/horizons/';
const doc=sources.repo+'/blob/main/';
const gaia='https://vizier.cds.unistra.fr/viz-bin/VizieR-5?-source=I/358/vcep&Source=';
const ephem=['JPL · Horizons 星历',jc];
const objectPath=o=>o.kind==='quasar'?['SDSS · DR16Q','https://vizier.cds.unistra.fr/viz-bin/VizieR-5?-source=VII/289/dr16q&SDSS='+encodeURIComponent(o.key.slice(6))]:['2MRS · 近红外红移巡天','https://vizier.cds.unistra.fr/viz-bin/VizieR-5?-source=J/ApJS/199/26/table3&ID='+encodeURIComponent(o.key.slice(7))];
export function subtitle(o) {
  if(o.kind==='field')return o.gaia?'星源坐标 · J2016.0':'按天球方向定位';
  if(o===MW)return '从地球看银河';
  if(o.kind==='hole')return '距地球 '+o.distance+' 光年';
  if(o.kind==='view')return ({
    'inner-system':'JPL · 2026-12-27','solar-system':'JPL · 2026-12-27','kuiper-belt':'冥王星轨道','oort-cloud':'太阳与近邻恒星之间',nearby:'HYG 4.1',universe:'DR16Q 光谱目录',
    supercluster:'星系红移巡天',local:'约 1,000 万光年',satellites:'LVDB 星表'
  })[o.id];
  if(o===SUN)return '距地球约 1 AU';
  if(o.sourceId)return (o.period?'周期 ':'频率 ')+cycle(o,3);
  if(o.catalog)return '红移 z = '+Number(o.redshift.toFixed(5));
  if(o.id==='moon')return '距地球 '+unit(o.parentDistance*AU);
  if(o.kind==='planet')return '距太阳 '+Number(o.range.toFixed(3))+' AU';
  if(o.kind==='galaxy'&&o.m===0&&!o.nearDistance)return '估算约 '+unit(o.dist);
  return '距太阳约 '+unit(o.dist);
}
function shortcutsFor(o) {
  if(holesOnly)return ['sgr','m87','cyg'];
  if(o.kind==='hole')return o.id==='m87'?['m87-galaxy','sgr','cyg']:['sgr','m87','cyg'];
  if(o.kind==='planet'||o.id==='inner-system'||o.id==='solar-system'||o===SUN){
    if(o.id==='saturn')return ['jupiter','pluto','earth'];
    if(o.id==='pluto')return ['saturn','moon','earth'];
    if(o.id==='earth')return ['moon','saturn','pluto'];
    return ['saturn','pluto','earth'];
  }
  if(o.sourceId)return [o.field||'m31','sirius','sun'];
  if(o.id==='m31')return ['hubble-v1','m33','m51'];
  if(o.m===87)return ['m87','m31','m51'];
  if(o.kind==='galaxy'&&o!==MW||o.kind==='quasar'||o.kind==='field')return ['m31','m51','m87-galaxy'];
  if(o.kind==='star'||o.id==='nearby')return ['sirius','betelgeuse','sun'];
  if(o.kind==='view'&&o.span>100000)return ['milky-way','m31','m87-galaxy'];
  return ['saturn','pluto','sgr'];
}
function sprite(o) {
  const url=thumbs[plateKey(o)]||thumbs[o.field];
  if(url) {
    const img=el('img');img.alt='';img.src=url;img.draggable=false;return img;
  }
  const t=el('span','catalog-icon');t.append(icon(o.kind==='view'?'orbit':'labels'));return t;
}
function metadata(o) {
  const rows=[['分类',o.type]];
  let note='',story=o.story,source=['NASA · 星系',sources.nasa];
  if(o.kind==='field'){
    source=['MAST · 档案入口','https://mast.stsci.edu/portal/Mashup/Clients/Mast/Portal.html'];
    rows.push(['定位方式',o.gaia?'Gaia DR3 · J2016.0':o.resolver?o.resolver+' · MAST':'ICRS 坐标']);
    if(o.gaia){
      source=['VizieR · Gaia DR3',gaiaLink(o.gaia)];
      rows.push(['星源编号',o.gaia]);
      if(Number.isFinite(o.gmag))rows.push(['G 星等',o.gmag.toFixed(3)]);
      if(Number.isFinite(o.pmRa))rows.push(['自行 (α*，δ)',o.pmRa.toFixed(2)+'，'+o.pmDec.toFixed(2)+' mas/年']);
      story='蓝圈基于 Gaia DR3 目录。它只标出天球方向，前景源也会与更远的星系重合。不同观测日期、仪器和波段会影响辨认。';
    }
    note='此处只记录天球方向。没有独立距离时，目标不会被放到三维星图中的假定位置。';
  }else if(o.kind==='hole'){
    rows.push(['质量',o.mass+' 个太阳'],['距地球',o.distance+' 光年'],['位置',o.location]);
    note=o.id==='cyg'?'X 射线观测揭示了双星系统中高温物质的辐射。':'EHT 组合多座射电望远镜的干涉测量，重建出目标的亮度分布。颜色用于区分信号强弱。';
    source=[o.source,o.url];
  }else if(o===MW) {
    rows.push(['盘面直径','约 10 万光年'],['太阳到银心','约 2.7 万光年'],['中心黑洞','人马座 A*']);
    note='这幅全天图由地面照片拼接，方向用 HYG 亮星校准。银心标记给出观测方向，黑洞本身无法在可见光全景中分辨。';
  }else if(o.catalog) {
    rows.push(['红移 z',Number(o.redshift.toFixed(6))],['共动距离',unit(o.dist)+'（估算）']);
    if(o.cz!==null)rows.push(['星表 cz',o.cz.toLocaleString('en-US')+' km/s']);
    source=objectPath(o);story=o.kind==='quasar'?'类星体的中心是正在吸积物质的超大质量黑洞。在遥远的距离上，星系核的光往往盖过了周围的恒星。':'2MRS 以近红外巡天中的星系为目标收集红移。光谱给出视向信息，结合天球坐标可以研究星系在三维空间中的分布。';
    note='按平直 ΛCDM 宇宙学估算共动距离。H₀ 取 67.4 km/s/Mpc，Ωₘ 取 0.315。没有扣除天体的本动速度。';
  }else if(o.kind==='galaxy'){
    rows.push(['距太阳',unit(o.dist)+(o.m===0&&!o.nearDistance?'（估算）':' 左右')],['星表',o.key]);
    if(o.m===-1) {
      source=['Pace · LVDB',sources.lvdb];
      note='位置和距离来自邻近矮星系数据库。星图定位使用表中的半光半径作为取景参考。';
    }else if(o.m>0) {
      rows.push(['梅西耶编号','M'+o.m]);
      source=['OpenNGC · '+o.key,sources.ngc];
      story=({
        31:'仙女座星系发出的光跨越约 250 万年才抵达地球。点击画面中的哈勃变星 V1 可以查看这颗造父变星所在的细小星场。',
        33:'三角座星系与银河系、仙女座星系同属本星系群。星系盘面上散布着明亮的恒星形成区。',
        87:'这座巨型椭圆星系位于室女座星系团。选择核心标记可以查看事件视界望远镜发布的 M87* 影像。',
        51:'涡状星系的两条旋臂绕着明亮的星系核展开。邻近伴星系的引力影响着它的形态。',
        104:'从地球望去，它的中央隆起像帽顶，尘埃带勾勒出宽大的帽檐。'
      })[o.m];
      note='天球位置来自 OpenNGC。距离取自 '+(o.m===87?'ESO':'NASA')+' 发布的近似值。';
    }else{
      if(o.redshift)rows.push(['红移 z',String(o.redshift)]);
      source=['Verga · OpenNGC',sources.ngc];
      note=o.nearDistance?'方向来自 OpenNGC，距离采用观测机构公布的近似值。':'按 OpenNGC 的红移与 cz / H₀ 估算距离，H₀ 取 70 km/s/Mpc。未校正本动和宇宙学效应。';
    }
  }else if(o.kind==='planet'){
    rows.push([o.index>=8?'平均直径':'赤道直径',o.km.toLocaleString('en-US')+' 公里'],['日心距离',Number(o.range.toFixed(6))+' AU']);
    if(o.id==='moon')rows.push(['地心距离',Math.round(o.parentDistance*AU/KM).toLocaleString('en-US')+' 公里']);
    else rows.push(['平均轨道半径',o.au+' AU']);
    rows.push(['星历时刻','2026-12-27 00:00 TDB']);
    note='距离来自 JPL Horizons 的几何位置。照片保留原观测时刻的角度、光照和地形。';source=ephem;
  }else if(o.sourceId){
    rows.push(['Gaia DR3',o.sourceId],['变光周期',o.period?o.period+' 天':'未收录'],['脉动模式',({F:'基频','1O':'第一泛频',MULTI:'多模',NA:'不适用'})[o.mode]||'未确定']);
    if(o.frequency>0)rows.push(['光变第一频率',o.frequency+' 次/天']);
    if(o.gmag!=null)rows.push(['G 波段均值',o.gmag+' 等']);
    if(o.field)rows.push(['重叠天区',o.host?.name||o.field]);
    story=o.id==='hubble-v1'?'哈勃在仙女座星系的星场中认出这颗周期变光的恒星。他借助造父变星的周期与光度关系测算距离，为仙女座星系位于银河系外提供了关键证据。':'造父变星的亮度会周期性变化。记录它的周期和亮度，可以帮助天文学家测量距离。';
    note='按 Gaia DR3 的天球位置标注。投影只表示方向重合，单个亮斑可能含多颗星。这里没有给这颗星另设三维距离。';
    source=['ESA Gaia · 变星记录',gaia+o.sourceId];
  }else if(o.kind==='star'){
    rows.push(['光谱型',o.spect||'未记录'],[o===SUN?'有效温度':'温度估算',o.hasColor===false?'未记录':'约 '+format(o.temp)+' K']);
    if(o!==SUN){
      rows.push(['距太阳',unit(o.dist)],['视星等',o.vmag.toFixed(2)],['星表编号','HYG '+o.hyg]);
      if(o.hip)rows.push(['Hipparcos','HIP '+o.hip]);if(o.hd)rows.push(['Henry Draper','HD '+o.hd]);
      source=['Nash · HYG 4.1',sources.hyg];
      note='位置和视星等来自 HYG。温度由 B−V 色指数粗略估算。大部分恒星在望远镜里仅呈现为光点。';
    }else{
      rows.push(['直径','约 139 万公里']);source=['NASA · 太阳',sources.sun];
    }
  }else {
    rows.push(['默认视野',unit(o.span)]);
    source=o.id==='inner-system'||o.id==='solar-system'||o.id==='kuiper-belt'?ephem:o.id==='oort-cloud'?['NASA · 奥尔特云','https://science.nasa.gov/solar-system/oort-cloud/facts/']:o.id==='nearby'?['Nash · HYG 4.1',sources.hyg]:['星表和筛选方法',doc+'DATA.md'];
    note='视野指焦点平面的垂直跨度。光点大小与颜色用于辨认天体，空白区域可能没有巡天覆盖。';
  }
  if(isSky(o)){
    const {ra,dec}=coords(o);rows.push(['赤经 · 赤纬',ra.toFixed(5)+'°  '+(dec>0?'+':'')+dec.toFixed(5)+'°']);
  }
  return {rows,note,story,source};
}
function chartKey(f){
  if(f.scope>8.9)return ['SDSS · DR16Q 类星体巡天','62,532 条光谱记录 · 蓝紫色对应更高红移，空白区域含未覆盖天区。','https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=VII/289/dr16q'];
  if(f.scope>7)return ['2MRS · OpenNGC · LVDB','星系位置来自天文目录，部分距离由光谱红移估算。',doc+'DATA.md'];
  if(f.scope>5)return ['LVDB · OpenNGC 邻近星系','光点表示已编目的星系，位置由方向和距离换算。',sources.lvdb];
  if(f.scope<-.83&&f.host===MW&&mag(f.pos)<.02)return ['NASA / JPL · Horizons 星历','2026-12-27 00:00 TDB · 轨道由星历采样点连成。',jc];
  if(f.host!==MW||f.inner.kind==='hole'||f.inner.sourceId)return ['星表定位 · UMBRA','光点表示观测目标的位置，大小为便于点选而放大。',doc+'DATA.md'];
  return ['HYG 4.1 · 恒星位置','星点按 B−V 色指数着色，远处星野按方向投影。',sources.hyg];
}
export class Panels {
  constructor(atlas,navigate,copy,plates){this.plates=plates;
    this.atlas=atlas;this.navigate=navigate;this.copy=copy;
    this.filter='all';this.index=0;this.sky=new SkyUI(this);
    document.querySelectorAll('dialog').forEach(d=>{
      d.addEventListener('click',ev=>{
        if(ev.target===d){
          const b=d.getBoundingClientRect();
          if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)d.close();
        }
      });
      d.querySelector('[data-close]').onclick=()=>d.close();
    });
    document.querySelectorAll('#filters button').forEach(btn=>btn.onclick=()=>{
      this.filter=btn.dataset.kind;this.results();
    });
    $('find').onclick=()=>this.search();
    $('help').onclick=()=>$('guide').showModal();
    $('q').oninput=()=>this.results();
    $('q').onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();$('search').close();return}
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault();if(!this.list.length)return;
        this.highlight((this.index+(e.key==='ArrowDown'?1:-1)+this.list.length)%this.list.length,true);
      }
    };
    $('queryForm').onsubmit=e=>{
      e.preventDefault();
      if(this.sky.canFind&&(!this.list.length||this.index===0&&/^(M|NGC|IC|Kepler|TRAPPIST|HIP|HD|WR|Abell)\s*[- ]?\d/i.test($('q').value.trim())))this.sky.lookup();
      else if(this.list[this.index])this.navigate(this.list[this.index]);
    };
  }
  close() {document.querySelectorAll('dialog[open]').forEach(d=>d.close())}
  search(filter='all'){
    this.close();
    this.filter=filter;$('q').value='';
    $('search').showModal();this.results();$('q').focus({preventScroll:true});
  }
  highlight(i,scroll=false){
    const entries=$('results').children;
    entries[this.index]?.classList.remove('chosen');
    this.index=i;entries[i]?.classList.add('chosen');
    if(scroll)entries[i]?.scrollIntoView({block:'nearest'});
  }
  results(){
    for(const btn of document.querySelectorAll('#filters button'))pressed(btn,btn.dataset.kind===this.filter);
    const term=$('q').value.trim();
    document.querySelector('[data-kind=all]').textContent=term?'全部':'精选';
    this.list=this.atlas.search(term,this.filter);
    const sites=term&&(this.filter==='planet'||this.filter==='all')?landmarksFor(term,this.atlas):[];
    if(sites.length){
      const obj=this.atlas.get(term);
      const keep=obj&&this.list[0]===obj&&(!sites[0].exact||obj!==sites[0].body);
      this.list.splice(keep?1:0,0,...sites);
    }
    this.sky.search(term,this.filter,sites.length>0||!!this.atlas.get(term));
    const fragment=new DocumentFragment();
    if(!this.list.length)fragment.append(el('p','none',this.sky.canFind?'本地星表没有匹配。按回车或点击上方按钮，从 MAST 查询该名称。':'没有匹配的天体。试试“天狼星”、M31 或 HIP 32349。'));
    this.list.forEach((o,i)=>{
      const row=el('button','entry'),title=el('div');
      const alias=o.kind==='star'&&o.hip?'HIP '+o.hip:o.m>0?'M'+o.m:o.key;
      const line=[o.latin!==o.name?o.latin:null,alias!==o.name?alias:null].filter(Boolean);
      title.append(el('strong','',o.name),el('small','',line.join(' · ')||o.type));
      row.title=o.name;row.dataset.id=o.id+(o.spot?'@'+o.spot.id:'');row.append(sprite(o.body||o),title,el('em','',o.spot?.coordinates?'飞往坐标':o.spot?'飞往地标':o.kind==='view'||o.kind==='field'?o.type:o===MW?'棒旋星系':o.sourceId?cycle(o):o.catalog?'z '+Number(o.redshift.toFixed(4)):o.kind==='planet'?Number(o.range.toFixed(2))+' AU':o.kind==='hole'?o.distance+' 光年':o===SUN?'恒星':unit(o.dist)),icon('go'));
      row.onclick=()=>this.navigate(o);
      row.onpointermove=()=>this.highlight(i);
      fragment.append(row);
    });
    $('results').replaceChildren(fragment);$('results').scrollTop=0;this.highlight(0);
    this.stats();
  }
  stats(){
    const {n,galaxies,twomrs,qsos,variables}=this.atlas;
    const total=n+galaxies.length+(twomrs?.n||0)+(qsos?.n||0)+variables.length;
    $('total').textContent=total?total.toLocaleString('en-US')+' 条星表记录':'正在载入星表…';
  }
  archive(o){
    const {rows,note,story,source}=metadata(o);
    const plate=this.plates.last?.o===o?this.plates.last:null;
    const media=plate?plate.source:this.plates.selected(o);
    const match=this.atlas.regions[o.id]?.length;
    if(match)rows.push(['天区内 Gaia 造父变星',match.toLocaleString('en-US')+' 条']);
    if(media&&media.date)rows.push(['影像观测日期',media.date]);
    if(media&&media.wcs)rows.push(['原始画幅视场',Number(media.wcs.fovX.toPrecision(4))+'° × '+Number(media.wcs.fovY.toPrecision(4))+'°']);
    if(media?.fov)rows.push(['天区视场',formatAngle(media.fov)]);
    if(plate?.surface){
      const g=plate.surface;
      const flying=g.flyingLow;
      rows.push([flying?'飞行位置':'视野中心',labelLocation(...g.center,5)],
        [flying?'离地高度':g.terrain?'视点斜距':'视点高度',labelKm(flying?g.terrain.agl/1000:g.height*g.def.radius)]);
      if(Number.isFinite(g.elevation))rows.push(['地表高程',Math.round(g.elevation).toLocaleString('zh-CN')+' 米']);
      if(g.field?.step)rows.push(['高程网格间距',labelKm(g.field.step/1000)]);
      if(g.field?.source?.datum)rows.push(['高程基准',g.field.source.datum]);
      if(g.terrain)rows.push(['距垂直方向',Math.round(g.terrain.angle*180/Math.PI)+'°']);
      if(flying)rows.push(['航向',+(360-g.roll*180/Math.PI).toFixed(2)%360+'°'],['本次航程',labelKm(flying.distance/1000)]);
      if(g.ortho&&g.live===g.ortho.g.group){
        const layer=g.ortho.g;
        const meters=layer.proj?.step??2*Math.PI*g.def.radius*1000*Math.cos(g.center[1]*Math.PI/180)/layer.w;
        rows.push(['影像像素间距',labelKm(meters/1000)]);
      }
    }
    if(media?.live){
      rows.push(['显示采样间距',Number(media.sampling.toPrecision(3))+'″/像素'],['HiPS 图层',media.layerName],
        ['当前取景中心',media.eye.ra.toFixed(6)+'°  '+media.eye.dec.toFixed(6)+'°']);
    }
    const archive=$('archive'),record=$('record'),dl=el('dl'),title=el('h2','',o.name);
    title.id='archiveName';
    for(const [name,value] of rows){
      const item=el('div');
      if(String(value).length>=18)item.classList.add('wide');
      item.append(el('dt','',name),el('dd','',value));dl.append(item);
    }
    const actions=el('div','actionRow');
    const share=el('button','glass','复制链接');share.append(icon('link'));
    share.onclick=async()=>{
      const ok=await this.copy(o);
      if(ok){
        share.textContent='已复制';share.append(icon('check'));
      }else{
        const input=el('input');input.readOnly=true;input.value=location.href;
        record.append(input);input.select();
      }
    };

    const jump=el('button','primary','定位天体');
    let next=o;
    if(o===MW)next=HOLES[0];
    else if(o.m===87)next=HOLES[1];
    else if(o.m===31)next=this.atlas.get('hubble-v1');
    else if(o.kind==='view')next=this.atlas.get(({universe:'supercluster',supercluster:'local',local:'milky-way',satellites:'lmc',nearby:'proximacentauri','oort-cloud':'kuiper-belt','kuiper-belt':'pluto','solar-system':'saturn','inner-system':'earth'})[o.id]);
    else if(o.kind==='star'||o.kind==='planet'){
      next=o.kind==='planet'||o===SUN?view('solar-system'):o.host||view('nearby');
    }else if(o.kind==='quasar'||o.kind==='field')next=view('universe');
    if(o.kind==='hole'){
      const a=el('a','primary',holesOnly?'返回宇宙星图':'黑洞观测站');a.href=(holesOnly?'./index.html#':'./blackhole.html#')+o.id;a.append(icon('open'));actions.append(a);
    }else{
      jump.textContent=next&&next!==o?'前往'+next.name:'定位天体';jump.append(icon('go'));jump.onclick=()=>this.navigate(next||o);actions.append(jump);
    }
    actions.append(share);
    record.replaceChildren(el('div','kicker',o.latin),title);
    if(media){
      const data=el('section','mediaData');
      data.append(el('strong','',media.instrument+' · '+media.mode));
      if(plate?.locating)data.append(el('p','','当前用 ESO 全天图标出目标方向。天体细节可能无法分辨。'));
      else data.append(el('p','',media.note));
      data.append(el('p','credit',media.fullCredit||media.credit),link(media.live?'Aladin 同天区':media.remote?'巡天原始视场':'观测机构原页',media.page));
      if(media.url!==media.page)data.append(link(media.live?'图层资料':'查看原图',media.url));
      if(plate?.scope){
        const open=el('button','archiveSwitch','望远镜与 MAST 档案');open.onclick=()=>{archive.close();this.sky.open()};data.append(open);
      }
      if(media.rights)data.append(link('使用条款',media.rights));
      record.append(data);
    }
    if(plate?.surface?.field?.source||plate?.surface?.terrain){
      const z=plate.surface.field?.source||plate.surface.terrain.z;
      const data=el('section','mediaData');
      data.append(el('strong','','三维地形 · '+z.source),el('p','','垂直比例为 1∶1。高程相对于数据源的参考面，离地高度相对于镜头下的地面。网格间距与测量精度不同，地表会随实测数据抵达逐步细化。前方远景、立体影像空洞和离线区域会使用较粗的实测底图。'),
        el('p','credit',z.credit),link('高程资料',z.link));
      if(z.catalog)data.append(link('查看该位置的测绘记录',z.catalog));
      if(plate.surface.field)data.append(el('p','note','地表采用卫星或探测器影像。大气颜色、透视与光照用于显示地形，不代表拍摄时的天空或当前天气。'));
      record.append(data);
    }
    if(plate?.surface)record.append(el('p','note','观测图投影到参考椭球。光照用于辨认球面轮廓，不代表当前时刻。网纹表示影像缺失，未添加推测地貌。'));
    else if(story)record.append(el('p','',story));
    record.append(dl);
    if(match)record.append(el('p','note','圆圈表示 Gaia DR3 造父变星的天球坐标，屏幕上只绘出一部分。星场拥挤、观测波段和分辨率都会影响辨认。方向重叠本身无法确认星系成员身份。'));
    if(note)record.append(el('p','note',note));
    record.append(link(...source));
    if(isSky(o))record.append(link('Aladin 天区',externalField(o)));
    record.append(actions);
    archive.showModal();archive.scrollTop=0;
  }
  update(f){
    const p=f.plate;
    const show=p&&(p.alpha>.49||p.state==='error')&&(!f.flying||f.travelling);
    const chart=show||f.flying&&!f.travelling?null:chartKey(f);
    const key=show?[p.o.id,p.key,p.state,p.m.key,p.scope?.revision,p.scope?.sources.status,!!p.view,p.scope?.working,p.surface?.live?.id||'',!!p.surface,this.atlas.regions[p.o.id]?.length||0].join(':'):chart?.[0]||'';
    if(this.last===key)return;
    this.last=key;
    this.sky.switchUI(p,show);
    const group=$('origin'),sources=$('origins'),tabs=$('variants'),note=$('observed');
    group.hidden=!show&&!chart;
    $('observatory').dataset.photo=show?p.key:'';
    $('observatory').dataset.imageState=show?p.state:'';
    const coarse=matchMedia('(pointer: coarse)').matches;
    $('zoomHint').textContent=show?(coarse?'双指缩放':p.surface?'滚轮靠近':'滚轮缩放'):coarse?(holesOnly?'双指缩放':'对准双指放大'):(holesOnly?'滚轮缩放':'指向星点，滚动飞入');
    $('dragHint').textContent=show?p.surface?'拖动环绕':'拖动平移':'拖动旋转';
    $('clickHint').textContent=show?'双击放大':'点击飞近';
    if(!show){
      if(chart){
        sources.replaceChildren(link(chart[0],chart[2]),el('small','byline',chart[1]));
        tabs.replaceChildren();tabs.hidden=true;note.hidden=true;
      }
      return;
    }
    const {o,m,source,state}=p;
    const text=source.instrument+' · '+source.mode;
    const label=link(text,source.page);label.title='查看观测来源';
    sources.replaceChildren(label,el('small','byline',source.credit));
    tabs.replaceChildren();tabs.hidden=true;
    const options=variants[o.id];
    if(options&&!p.surface){
      for(const [id,name] of options){
        const b=el('button','',name);b.dataset.media=id;
        pressed(b,id===m.key);
        b.onclick=()=>this.plates.select(o,id);
        tabs.append(b);
      }
      tabs.hidden=false;
    }
    note.replaceChildren();note.hidden=false;
    if(p.scope&&(p.view||p.locating)&&!this.atlas.regions[o.id]?.length){
      note.hidden=true;
    }else if(p.locating||state==='error'){
      const status=state==='loading'?'正在调取巡天图，暂以全天图定位':state==='offline'?'离线定位 · 仅标出天球方向':p.locating?'巡天图暂不可用 · 仅标出方向':'影像载入失败';
      note.append(el('span','',status));
      if(state!=='loading'&&location.protocol!=='file:'){
        const retry=el('button','','重试');
        retry.onclick=()=>this.plates.retry(m);note.append(retry);
      }
    }else if(state==='loading'&&!p.scope)note.append(el('span','','载入高清影像…'));
    else if(this.atlas.regions[o.id]?.length){
      const b=el('button','sky-list','Gaia DR3 · '+this.atlas.regions[o.id].length.toLocaleString('en-US')+' 颗造父变星');
      b.title='查看天区里的造父变星';
      b.onclick=()=>{this.search('star');$('q').value=o.name.replace('星系','')+'造父';this.results()};
      note.append(b);
    }else if(o.sourceId){
      const b=el('button','sky-list','Gaia DR3 · '+o.sourceId);
      b.onclick=()=>this.archive(o);note.append(b);
    }else if(m.remote)note.append(el('span','','中心对应目录坐标，目标可能不可见'));
    else if(source.key==='saturn-division'||source.key==='pluto-ice'){
      note.append(el('span','',source.key==='saturn-division'?'2010-09-03 · 原图约 2 公里 / 像素':'2015-07-14 · 原始近摄约 77–85 米 / 像素'));
    }else note.hidden=true;
  }
}

export class Ruler {
  constructor(cam,atlas) {
    this.cam=cam;this.atlas=atlas;
    this.steps=[...document.querySelectorAll('#levels button')];
    $('ruler').addEventListener('pointerdown',()=>{this.grabbed=true});
    const release=()=>{this.grabbed=false};
    for(const name of ['pointerup','pointercancel','lostpointercapture'])$('ruler').addEventListener(name,release);
    for(let i=0;i<=75;i++)$('ticks').append(el('b'));
    $('ruler').oninput=()=>this.onScale(this.toLog(+$('ruler').value/10000));
    $('out').onclick=()=>this.onDelta(.42);
    $('in').onclick=()=>this.onDelta(-.42);
    this.steps.forEach((b,i)=>b.addEventListener('click',e=>{
      if(!this.special)return;
      e.stopPropagation();
      if(!i&&!holesOnly){this.onUniverse();return}
      if(i===1&&this.world){this.onSystem();return}
      this.onScale(this.stops()[i],true);
    }));
  }
  stops(){
    const {cam}=this,end=cam.homePath?cam.fit(EARTH):cam.min,max=cam.max;
    if(holesOnly)return Array.from({length:6},(_,i)=>max+(end-max)*i/5);
    if(this.world){
      const global=cam.fit(this.world),span=global-cam.min;
      return [max,cam.fit(this.atlas.get('solar-system')),global,global-span/3,global-2*span/3,cam.min];
    }
    if(this.special){
      const plate=cam.fit(cam.target),span=max-plate;
      return [max,max-span*.29,max-span*.6,max-span*.89,plate,end];
    }
    const levels=[max,...['local','milky-way','nearby','solar-system'].map(id=>cam.fit(this.atlas.get(id))),end];
    for(let i=4;i>0;i--)levels[i]=Math.max(levels[i],levels[i+1]+.48);
    return levels;
  }
  toLog(t,steps=this.stops()){
    // Monotone Hermite interpolation keeps the speed continuous as a pointer
    // crosses a labelled tick. Adjacent intervals span different decades.
    const f=clamp(t)*5,i=Math.min(4,Math.floor(f)),u=f-i;
    const d=steps[i+1]-steps[i];
    const mean=(a,b)=>a*b>0?2*a*b/(a+b):0;
    const a=i?mean(d,steps[i]-steps[i-1]):d;
    const b=i<4?mean(d,steps[i+2]-steps[i+1]):d;
    return steps[i]+u*(a+u*((3*d-2*a-b)+u*(a+b-2*d)));
  }
  position(L,steps){
    if(L>=steps[0])return 0;
    if(L<=steps[5])return 1;
    let a=0,b=1;
    for(let i=0;i<17;i++){
      const mid=(a+b)*.5;
      if(this.toLog(mid,steps)>L)a=mid;else b=mid;
    }
    return (a+b)*.5;
  }
  update(f) {
    const o=f.current,c=this.cam;
    if(o!==this.last){
      this.last=o;$('title').textContent=o.name;
      $('title').className=o.name.length>=10?'longer':o.name.length>=6?'long':'';
      $('latin').textContent=o.latin;$('category').textContent=o.type;
      $('distance').textContent=subtitle(o);
      $('details').title=o.name+' · 天体档案';
      $('inspect').hidden=o.kind!=='hole';
      if(o.kind==='hole')$('inspect').href=(holesOnly?'./index.html#':'./blackhole.html#')+o.id;
      document.title=o.name+' · UMBRA '+(holesOnly?'黑洞观测站':'宇宙观测站');
    }
    const items=shortcutsFor(o).map(id=>this.atlas.get(id)).filter(Boolean);
    const newSet=items.map(t=>t.id).join();
    if(newSet!==this.set) {
      this.set=newSet;
      $('shortcuts').replaceChildren(...items.map(t=>{
        const b=el('button');
        b.dataset.go=t.id;b.append(sprite(t),el('span','',t.id==='hubble-v1'?'变星 V1':t.name));return b;
      }));
    }
    for(const b of $('shortcuts').children)b.classList.toggle('chosen',b.dataset.go===o.id);
    if($('back').hidden!==(c.history.length===0))$('back').hidden=c.history.length===0;
    const g=f.plate?.surface;
    // Keep the scale fixed for the full duration of a ruler drag.
    const world=this.grabbed?this.world:g&&!f.flying&&g.zoom>(this.world?.54:.82)?g.o:null;
    const special=!!world||holesOnly||isSky(c.target)||c.min>c.fit(view('solar-system'))-.42;
    if(special!==this.special||this.home!==c.homePath||world!==this.world||world&&this.end!==c.min){
      this.world=world;this.end=c.min;
      this.home=c.homePath;
      this.special=special;
      const names=world?['宇宙','太阳系','全球',...this.stops().slice(3).map(l=>{
        const z=10**(c.fit(world)-l);
        return Number(z.toFixed(z>=10?0:1))+'×';
      })]:holesOnly?this.stops().map(l=>Number((10**(c.fit(o)-l)).toFixed(1))+'×'):special?
        ['宇宙','远景','周边','天区','影像','细节']:['宇宙','星系群','银河','恒星','太阳系',c.homePath?'地球':'近景'];
      this.steps.forEach((b,i)=>{b.textContent=names[i];if(special)b.removeAttribute('data-go');else b.dataset.go=['universe','local','milky-way','nearby','solar-system',c.homePath?'earth':'sun'][i]});
    }
    const steps=this.stops(),percent=this.position(f.L,steps)*100;
    if(Math.abs((this.lastPercent??-1)-percent)>.001){
      this.lastPercent=percent;
      $('track').style.setProperty('--travel',percent.toFixed(3)+'%');
      const index=Math.round(percent/20);
      this.steps.forEach((b,j)=>b.classList.toggle('on',j===index));
    }
    if(!this.grabbed&&$('ruler').valueAsNumber!==Math.round(percent*100))
      $('ruler').value=Math.round(percent*100);
    const p=f.plate?.alpha>.49?f.plate:null;
    const measured=p&&(!p.limb||p.zoom>=.49);
    const globe=p?.surface;
    const heading=globe?globe.flyingLow?'离地高度':globe.terrain?'视点斜距':'视点高度':measured?(p.locating?'定位图倍率':p.sky?'全景倍率':'影像倍率'):'视野';
    const label=globe?labelKm(globe.flyingLow?globe.terrain.agl/1000:globe.height*globe.def.radius):measured?p.zoom.toFixed(p.zoom>=10?1:2)+'×':unit(f.span);
    if(this.currentLabel!==heading+label){
      this.currentLabel=heading+label;
      $('ruler').setAttribute('aria-valuetext',heading+' '+label);
      if($('measure').firstElementChild.textContent!==heading)$('measure').firstElementChild.textContent=heading;
      $('distanceNow').textContent=label;
    }
    const span=!!(globe||p?.dynamic);
    if($('spanNow').hidden===span)$('spanNow').hidden=!span;
    if(globe)$('spanNow').textContent=globe.zoom.toFixed(globe.zoom<10?2:0)+'×';
    else if(p?.dynamic)$('spanNow').textContent='视场 '+formatAngle(p.view.span);
    const atMin=c.logSpan<=c.min+.0001,atMax=c.logSpan>=c.max-.0001;
    if($('in').disabled!==atMin)$('in').disabled=atMin;
    if($('out').disabled!==atMax)$('out').disabled=atMax;
  }
}
function drawOrbitLines(f,ctx) {
  if(f.L>-1.4||f.L<-8.6||mag(f.pos)>AU*70)return;
  const a=blend(-1.4,-2.68,f.L)*blend(-8.28,-6.77,f.L)*(1-blend(.09,.63,f.plate?.zoom||0));
  for(const p of PLANETS) {
    const apparent=AU*(p.id==='moon'?p.parentDistance:p.au)*f.zoom;
    if(apparent<2.5||apparent>f.h*25)continue;
    const exposure=a*blend(2.5,19,apparent)*blend(f.h*25,f.h*7,apparent);
    ctx.lineWidth=p===f.inner?1.28:.95;
    ctx.strokeStyle='rgba(164,200,245,'+exposure*(p===f.inner?.76:.41)+')';
    ctx.beginPath();let line=false;
    for(const pos of p.track) {
      const s=f.project(pos,12);
      if(!s){line=false;continue}
      if(!line)ctx.moveTo(s.x,s.y);else ctx.lineTo(s.x,s.y);
      line=true;
    }
    ctx.stroke();
  }
}
const offsetSet=[[1,-1],[-1,-1],[1,1],[-1,1],[1,0],[-1,0]];
const angleType=(o,L)=>{
  if(o.id==='sgr')return [-1,-1];
  if(o.id==='cyg')return [1,1];
  if(o.id==='solar-system'||o.id==='inner-system')return [1,-1];
  if(o.id==='milky-way')return [-1,-1];
  return offsetSet[(o.index||0)%4];
};
export class Overlays {
  constructor(atlas,go,info,detail) {this.info=info;this.detail=detail;
    this.atlas=atlas;this.go=go;
    this.pins=[];this.targets=[];this.visible=true;
    this.guide=$('guideStar');this.ctx=$('orbits').getContext('2d');
  }
  size(w,h){
    const r=Math.min(devicePixelRatio,2);
    $('orbits').width=w*r;$('orbits').height=h*r;
    this.ctx.setTransform(r,0,0,r,0,0);
  }
  marker(i){
    if(this.pins[i])return this.pins[i];
    const node=el('button','pin'),caption=el('span','caption'),dot=el('span','dot'),line=el('span','leader');
    node.append(line,dot,caption);
    const entry={node,caption,dot,line};
    node.onclick=e=>{e.stopPropagation();entry.detail?this.detail(entry.item):entry.info?this.info(entry.item):this.onEnter?this.onEnter(entry.hit):this.go(entry.item)};
    $('markers').append(node);this.pins.push(entry);
    return entry;
  }

  guideStar(f,visible){
    const el=this.guide;
    if(!el)return;
    let o,k=0;
    const L=f.scope;
    if(visible&&f.free){
      o=f.free.link.subject;k=blend(.003,.085,f.free.part)*blend(.92,.55,f.free.q);
    }else if(visible&&f.travelling){
      if(L>5.67){
        o=MW;k=blend(8.4,7.32,L)*blend(5.67,6.1,L);
      }else if(L>-3.64){
        o=SUN;k=blend(3.92,3.06,L)*blend(-3.64,-2.71,L);
      }else{
        o=f.inner;
        k=blend(-3.65,-4.37,L)*blend(-7.84,-7.22,L);
      }
    }
    const p=k>.002?(f.free?f.aim:o===MW&&f.plate?.sky?f.plate:f.project(o.pos)):null;
    if(!p){if(!el.hidden)el.hidden=true;return}
    const x=p.x??p.cx,y=p.y??p.cy;
    const opacity=k*blend(12,36,Math.min(x,f.w-x))*blend(72,146,y)*
      blend(f.h-106,f.h-193,y);
    if(opacity<.002){el.hidden=true;return}
    if(this.guideBody!==o){
      this.guideBody=o;
      el.lastElementChild.textContent=o===MW?'银河系':o===SUN?'太阳':o===EARTH?'地球':o.name;
      el.classList.toggle('blue',o!==MW&&o!==SUN);
    }
    if(el.hidden)el.hidden=false;
    el.style.opacity=opacity.toFixed(3);
    el.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)';
  }
  update(f,immersive){
    const {w,h,scope:L}=f,small=w<=680||h<541;
    const show=this.visible&&!immersive;
    this.guideStar(f,show);
    const orbitVisible=show&&f.L<=-1.4&&f.L>=-8.6&&mag(f.pos)<=AU*70;
    if(this.drew) this.ctx.clearRect(0,0,w,h);
    this.drew=!!(orbitVisible||show&&f.plate?.dots?.length);
    if(orbitVisible)drawOrbitLines(f,this.ctx);
    let n=0;this.targets=[];this.marks=[];
    const rects=[],upper=(small?60:85);
    const bottom=h-(h<=540?90:w<=680&&f.plate?h<731?225:262:w<=860?209:147);
    const photo=f.plate?.alpha>.49?f.plate:null;
    if(show&&!f.flying&&!f.inertia){
      const hint=$('instructions').getBoundingClientRect();
      if(hint.height)rects.push({l:hint.left+12,r:hint.right-12,top:hint.top-2,b:hint.bottom+2,px:-100,py:-100});
    }
    if(show&&!f.flying&&!f.inertia){
      const rect=$('origin').getBoundingClientRect();
      if(rect.width)rects.push({l:rect.left,r:rect.right,top:rect.top,b:rect.bottom,px:-100,py:-100});
    }
    const maxCount=photo?(small?3:5):small?6:9;
    if(!f.flying&&!f.inertia){
      if(photo&&show){
        const {dots}=photo;
        this.marks=photo.sky?dots:[];
        if(!photo.sky&&dots.length){
          const ctx=this.ctx;
          ctx.strokeStyle='rgba(127,225,255,.77)';ctx.lineWidth=1.1;ctx.beginPath();
          const count=Math.min(dots.length,small?42:115);
          const bins=new Set();
          for(let j=0,k=0;j<dots.length&&k<count;j++){
            const p=dots[j].p,cell=Math.floor(p.x/22)+'-'+Math.floor(p.y/22);
            if(bins.has(cell))continue;
            bins.add(cell);this.marks.push(dots[j]);
            const r=photo.zoom<2?3:4;
            ctx.moveTo(p.x+r,p.y);ctx.arc(p.x,p.y,r,0,Math.PI*2);k++;
          }
          ctx.stroke();
        }
      }
      const marks=photo?photo.marks:picksFor(f,this.atlas).map(o=>({o,p:f.project(o.pos,4.9)}));
      for(const mark of marks) {
        const {o,p}=mark;
        if(!p||p.x<-12||p.x>w+12||p.y<-12||p.y>h+12)continue;
        if(!photo){
          if(o.kind==='planet'&&(o.id==='moon'?o.parentDistance:o.range)*AU*f.zoom<4)continue;
          if(o.kind==='star'&&o!==SUN&&f.host===MW&&mag(sub(o.pos,f.pos))>f.span*1.57)continue;
          if(o.kind==='galaxy'&&mag(sub(o.pos,f.pos))>f.span*1.44)continue;
          if(o===SUN&&L>5.25)continue;
        }
        if(!photo||show)this.targets.push(mark);
        if(!show||n>=maxCount||p.x<17||p.x>w-20||p.y<upper-7||p.y>bottom+10)continue;
        const feature=!!photo||L>3.55&&L<5.23&&f.host===MW;
        const prime=mark.prime??(feature||L>8.7||o===HOLES[1]||(o.kind==='galaxy'&&(o===MW||o.m===31))||o===SUN&&L>-1.4||o.kind==='view');
        const priority=prime||o.kind==='planet';
        if(!photo&&L>8.45&&n>=(small?1:3))continue;
        if(!photo&&L>=5.23&&L<7.48&&n>=(small?4:7))continue;
        if(!photo&&n>1&&L>5.4&&o.m===-1&&!o.prominent)continue;
        if(o.kind==='star'&&o!==SUN&&n>4&&!/[\u4e00-\u9fff]/.test(o.name))continue;
        const ox=p.x,oy=p.y;
        if(rects.some(b=>Math.hypot(ox-b.px,oy-b.py)<(small?(priority?10:44):(priority?27:59))))continue;
        if(rects.some(b=>ox>b.l-4&&ox<b.r+4&&oy>b.top-3&&oy<b.b+3))continue;
        const length=feature?(small?36:clamp(w*.059,55,100)):prime?(small?24:45):(small?13:24);
        const name=mark.label||(o.catalog?o.kind==='quasar'?'SDSS · z '+o.redshift.toFixed(2):'2MRS · z '+o.redshift.toFixed(3):o.name);
        const hot=o===SUN||o===HOLES[0]||o===view('solar-system')||o===MW||o.id==='hubble-v1'||o===view('supercluster')||mark.role==='info'||mark.role==='detail';
        const textWidth=(small?11:13)*[...name].reduce((v,x)=>v+(x.charCodeAt(0)>255?1.05:.65),0)+(prime?35:17);
        const choices=[angleType(o,L),...offsetSet];
        if(o.id==='neptune')choices.unshift([-1,-1.45],[1,-1.45]);
        if(o.id==='inner-system')choices.unshift([-1,-1.4],[.58,-1.5]);
        if(feature&&small&&o===HOLES[2])choices.unshift([-1,1]);
        if(feature&&o===HOLES[0])choices.unshift([-1,1]);
        if(feature&&mark.role==='info')choices.unshift([1,-1],[1,1]);
        if(feature&&o.id==='saturn'&&mark.role==='detail'){
          choices.unshift([-.32,-1.9],[-.7,-1.5]);
          if(small)choices.unshift([-.82,-2.62],[-1,-2.18]);
        }
        if(feature&&o.id==='pluto'&&mark.role==='detail'){
          choices.unshift([1.9,-1.6],[1.36,-1.42],[-.29,-2.25]);
          if(small)choices.unshift([-.84,-Math.min(6.4,h/134)],[-.76,-4.3]);
        }
        if(feature&&o.id==='hubble-v1')choices.unshift([1,1]);
        if(photo?.key==='pluto-ice')choices.unshift([-.44,-1.22]);
        let found;
        for(const [dx,dy] of choices){
          const px=dx*length*(dy===0?1.07:1),py=dy*length*(feature?.92:.8);
          const boundX=ox+px+(dx<0?-textWidth:0);
          const top=oy+py-(small?13:17);
          const rect={l:boundX,r:boundX+textWidth,top,b:top+(small?26:34),px:ox,py:oy};
          const limit=w-(photo&&w<=680&&h>540?7:oy+py>h*.24&&oy+py<h*.65?(small?50:96):9);
          if(rect.l<7||rect.r>limit||rect.top<upper||rect.b>bottom)continue;
          if(rects.some(b=>!(rect.l>b.r+5||rect.r<b.l-5||rect.top>b.b+5||rect.b<b.top-5)))continue;
          if(rects.some(b=>b.px>rect.l-12&&b.px<rect.r+12&&b.py>rect.top-10&&b.py<rect.b+10))continue;
          found={px,py,rect};break;
        }
        if(!found)continue;
        rects.push(found.rect);
        const entry=this.marker(n++);
        const {node,line,caption}=entry;
        const {px,py}=found;
        node.hit=entry.hit=mark;
        entry.detail=mark.role==='detail';entry.info=mark.role==='info'||entry.detail;
        if(entry.item!==o||caption.textContent!==name) {
          caption.textContent=name;entry.item=o;node.skyTarget=o;
          node.setAttribute('aria-label',mark.role==='land'?'飞向'+name:entry.detail?'打开'+name+'近照':entry.info?'查看'+name+'的档案':'飞向'+o.name);
        }
        node.hidden=false;
        node.className='pin'+(prime?' prime':'')+(hot?' hot':'')+(px<0?' left':'')+(entry.info?' info':'');
        node.style.transform='translate3d('+ox.toFixed(1)+'px,'+oy.toFixed(1)+'px,0)';
        line.style.width=Math.hypot(px,py)+'px';
        line.style.transform='rotate('+Math.atan2(py,px)+'rad)';
        caption.style.left=px+'px';caption.style.top=py+'px';
      }
    }
    for(let i=n;i<this.pins.length;i++)this.pins[i].node.hidden=true;
  }
  hit(f,x,y,radius=11){
    return pickAt(f,this.atlas,x,y,radius,this.targets,this.marks,this.preview);
  }
  pick(f,x,y,radius=11){
    return asAction(this.hit(f,x,y,radius));
  }
}
