import {Sources} from './sources.js';
import {readCutout,trimPadding,coverageStats} from './cutouts.js';
import {tangent,project,direction,angular,arcSpan,healpix,tilePath,plan,raster,level,patchFor,sampleWidth,formatAngle} from './hips.js';
import {coords,surveyWidth} from './astrometry.js';
import {connected,limited,mast,roundRA,roundDec} from './archive.js';

const cds='https://alasky.cds.unistra.fr/';
const esa='https://cdn.skies.esac.esa.int/JWST/';
const irsa='https://irsa.ipac.caltech.edu/data/hips/CDS/';
const odb='https://opendatacommons.org/licenses/odbl/1-0/';
const cd='HiPS © CNRS/Unistra · CDS';
const hubble='NASA, ESA, STScI · ESA/Hubble';
const jwst='NASA, ESA, CSA, STScI · ESA/Webb';
const direct='NASA/IPAC IRSA';
export const layers={
  webb:{family:'webb',id:'CDS/P/JWST/EPO',root:cds+'JWST-outreach/CDS_P_JWST_EPO',order:14,
    label:'韦布 · 红外合成',short:'韦布',by:jwst,home:'https://esawebb.org/images/',rights:'https://esawebb.org/copyright/',
    note:'韦布空间望远镜的公开发布图，多种红外滤镜映射成可见色。图块取自 CDS 对 ESA/Webb 发布照片的天球投影。'},
  nir:{family:'webb',id:'ESAVO/P/JWST/NIRCam_Imaging',root:esa+'NIRCam_Imaging',order:15,
    label:'韦布 · NIRCam',short:'近红外',by:'NASA/ESA/CSA · eJWST / ESA, ESAC',home:'https://jwst.esac.esa.int/',
    note:'ESA 的韦布 NIRCam 近红外观测拼图。观测来自不同项目，亮度拉伸和滤镜可能不同。'},
  miri:{family:'webb',id:'ESAVO/P/JWST/P/MIRI_Imaging',root:esa+'MIRI_Imaging',order:13,
    label:'韦布 · MIRI',short:'中红外',by:'NASA/ESA/CSA · eJWST / ESA, ESAC',home:'https://jwst.esac.esa.int/',
    note:'ESA 的韦布 MIRI 中红外观测拼图。灰度表示显示处理后的信号强度。'},
  hst:{family:'hst',id:'CDS/P/HST/EPO',root:cds+'HST-outreach/CDS_P_HST_EPO',order:14,
    label:'哈勃 · 公开彩图',short:'哈勃',by:hubble,home:'https://esahubble.org/images/',rights:'https://esahubble.org/copyright/',
    note:'ESA/Hubble 发布的多波段观测彩图，经 CDS 重新投影。相邻图像可能使用不同滤镜、朝向与处理方式。'},
  phat:{family:'hst',id:'CDS/P/HST/PHAT/color',root:cds+'PHAT/color',order:14,
    label:'哈勃 · PHAT',short:'PHAT',by:'PHAT team · NASA/MAST',home:'https://archive.stsci.edu/prepds/phat/',
    note:'哈勃对仙女座星系开展的 PHAT 观测。颜色来自 F475W 与 F814W，覆盖星系盘的一部分。'},
  hstc:{family:'hst',id:'CDS/P/HST/color',root:cds+'HST-hips/color',order:13,
    label:'哈勃 · 多波段合成',short:'多波段',by:'NASA/ESA HST · STScI / CDS',home:'https://archive.stsci.edu/missions-and-data/hst',
    note:'哈勃档案的多滤镜实验性合成图。各天区的波段覆盖不同，局部可能只有单色。'},
  dss:{family:'survey',id:'CDS/P/DSS2/color',root:irsa+'DSS2/color',backup:cds+'DSS/DSSColor',order:9,
    label:'DSS2 · 可见光',short:'可见光',by:'STScI/NASA · CDS · '+direct,home:irsa+'DSS2/color/properties',rights:'https://archive.stsci.edu/dss/copyright.html',
    note:'全天数字化底片巡天。以红、蓝波段底片合成彩色图，亮星周围可能有饱和晕和衍射。'},
  mass:{family:'survey',id:'CDS/P/2MASS/color',root:irsa+'2MASS/Color',backup:cds+'2MASS/Color',order:9,
    label:'2MASS · 近红外',short:'近红外',by:'UMass · IPAC/Caltech · '+direct,home:'https://irsa.ipac.caltech.edu/Missions/2mass.html',
    note:'2MASS 使用 J、H、Ks 三个近红外波段。数据由马萨诸塞大学和加州理工 IPAC 处理，NASA 与 NSF 资助。'},
  wise:{family:'survey',id:'CDS/P/allWISE/color',root:irsa+'AllWISE/RGB-W4-W2-W1',order:8,
    label:'AllWISE · 红外',short:'红外',by:'WISE · UCLA / JPL-Caltech · '+direct,home:'https://irsa.ipac.caltech.edu/Missions/wise.html',
    note:'WISE 的 W4、W2、W1 波段红外合成图。红外辐射被映射成屏幕上的颜色。'},
  sdss:{family:'survey',id:'CDS/P/SDSS9/color',root:irsa+'SDSS/DR9/color',order:10,
    label:'SDSS DR9 · 可见光',short:'SDSS',by:'Sloan Digital Sky Survey · '+direct,home:'https://www.sdss.org/',rights:'https://www.sdss.org/collaboration/image-use-policy/',
    note:'斯隆数字巡天可见光合成图。巡天天区有限，天体可能很暗或受背景影响。'}
};
// Match individual calibrated filter groups when a colour mosaic does not
// exist. Published HST and JWST collections by Daniel Durand, hosted by CDS.
// The group names and filter sets are those in each HiPS /properties file.
const HST={
  I:'F814W, F791W, F785LP, F775W',wideV:'F606W, F600LP',V:'F555W, F547M, F569W',
  H:'F160W',B:'F450W, F439W, F438W, F435W',R:'F702W, F675W',Y:'F110W, F105W',J:'F140W, F125W, F125LP, F115LP',
  SDSSg:'F475W',SDSSr:'F625W, F622W',SDSSz:'F850LP',U:'F336W, F330W, F300W, F275W',
  wideUV:'F255W, F250W, F225W, F220W, F218W',UV:'F170W',Halpha:'F656N, F657N',Hbeta:'F487N',
  OIII:'F502N',OII:'F375N, F373N',NII:'F658N',SIII:'F673N, FQ672N, FQ674N',CO:'F222M',H2O:'F139M',
  Palpha:'F187N',Palpha_c:'F190N',other:''
};
const shortNames={wideV:'宽 V',wideUV:'宽 UV',Halpha:'Hα',Hbeta:'Hβ',Palpha:'Paα',Palpha_c:'Paα 连续谱',other:'其他滤镜'};
const filterBy='NASA / ESA · D. Durand · CDS';
for(const [band,filters] of Object.entries(HST)){
  const short=shortNames[band]||band;
  layers['h_'+band]={family:'hst',id:'CDS/P/HST/'+band,root:cds+'HST-hips/filter_'+band+'_hips',order:13,
    label:'哈勃 · '+short+' 波段',short,by:filterBy,home:layers.hstc.home,filter:true,
    note:'哈勃档案观测的灰度拼图。'+(filters?'此组包含 '+filters+' 滤镜中的一种或多种。':'汇集未分入其他波段的滤镜。')+'各区域可能来自不同观测。'};
}
for(const band of ['F475W','F814W','F110W','F160W','F336W','F275W']){
  layers['phat_'+band]={...layers.phat,id:'CDS/P/HST/PHAT/'+band,root:cds+'PHAT/'+band,filter:true,
    label:'哈勃 · PHAT '+band,short:'PHAT '+band,note:'仙女座星系 PHAT 巡天的哈勃 '+band+' 单滤镜影像。'};
}
for(const band of ['F200W','F150W','F444W','F115W','F210M','F212N','F480M','OPEN']){
  layers['w_'+band]={family:'webb',id:'CDS/P/JWST/'+band,root:cds+'JWST/CDS_P_JWST_'+band,order:14,
    label:'韦布 · '+band,short:band,by:'NASA / ESA / CSA · D. Durand · CDS',filter:true,home:layers.nir.home,
    note:'CDS 汇集的韦布 '+band+' 观测。灰度取自原档案图层，可在相同坐标比较不同波段。'};
}
layers.niriss={...layers.nir,id:'ESAVO/P/JWST/NIRISS_Imaging',root:esa+'NIRISS_Imaging',label:'韦布 · NIRISS',
  short:'NIRISS',note:'韦布 NIRISS 仪器的近红外成像拼图，由欧洲空间局 ESAC 提供。'};
layers.goods={...layers.hstc,id:'CDS/P/HST/GOODS/color',root:cds+'GOODS/GOODS-color',order:14,
  label:'哈勃 · GOODS',short:'GOODS',by:'GOODS team · NASA / ESA · CDS',note:'哈勃 GOODS 深场观测的多波段合成图。'};
const single=Object.keys(layers).filter(k=>layers[k].filter);


layers.desi={family:'survey',deep:true,id:'CDS/P/DESI-Legacy-Surveys/DR11/color',order:11,ext:'png',
  root:cds+'DESI-legacy-surveys/DR11/CDS_P_DESI-Legacy-Surveys_DR11_color',
  label:'DESI Legacy · DR11',short:'DESI',by:'DESI Imaging Legacy Surveys · CDS',
  home:'https://www.legacysurvey.org/',rights:'https://www.legacysurvey.org/acknowledgment/',
  note:'DESI Legacy Imaging Surveys 第 11 版的 g、r、i、z 合成图。不同天区的曝光深度和滤镜覆盖不同，局部可能呈单色。亮星附近可能有衍射与饱和。'};
layers.ps1={family:'survey',deep:true,id:'CDS/P/PanSTARRS/DR1/color-i-r-g',order:11,ext:'jpg',
  root:cds+'Pan-STARRS/DR1/color-i-r-g',label:'Pan-STARRS1 · DR1',short:'PS1',
  by:'PS1 Science Consortium · CDS',home:'https://archive.stsci.edu/panstarrs/',rights:'https://archive.stsci.edu/panstarrs/',
  note:'Pan-STARRS1 的 i、r、g 光学巡天合成图。夏威夷大学天文研究所与 PS1 科学合作组提供观测。'};
layers.decaps={family:'survey',deep:true,id:'CDS/P/DECaPS/DR2/color',order:11,ext:'png',
  root:cds+'DECaPS/DR2/CDS_P_DECaPS_DR2_color',label:'DECaPS · DR2',short:'DECaPS',
  by:'DECam Plane Survey · NOIRLab · CDS',home:'https://decaps.skymaps.info/',rights:'https://decaps.skymaps.info/',
  note:'DECaPS2 使用布兰科 4 米望远镜的暗能量相机观测南天银盘。密集星场里可能有多个光源重叠。'};
for(const [key,item] of Object.entries(layers)){
  item.key=key;item.ext||=item.family==='survey'?'jpg':'png';
  item.url=item.root+'/properties';
}
const IDS=Object.keys(layers).filter(k=>layers[k].family!=='survey'||layers[k].deep||k==='sdss');
export function coverageURL({ra,dec}){
  const expr='ID=CDS/P/JWST/* || ID=ESAVO/P/JWST/* || ID=CDS/P/HST/* || ID=CDS/P/SDSS9/color || ID=CDS/P/DESI-Legacy-Surveys/DR11/color || ID=CDS/P/PanSTARRS/DR1/color-i-r-g || ID=CDS/P/DECaPS/DR2/color';
  return cds+'MocServer/query?'+new URLSearchParams({RA:roundRA(ra),DEC:roundDec(dec),SR:'0.00018',expr,get:'id',fmt:'json'});
}
const known=new Map();
// Keep only a small, short-lived table of coverage IDs in this tab. The
// requested name, catalogue rows and image pixels are never stored here.
const coverageKey='umbra.hips.coverage.4.54';
function lastChecks(){
  try{
    const checks=JSON.parse(sessionStorage.getItem(coverageKey)||'[]');
    return checks.filter(row=>Array.isArray(row)&&Array.isArray(row[2])&&row[1]>Date.now()).slice(-36);
  }catch{return []}
}
function rememberIDs(key,ids){
  try{
    const row=[key,Date.now()+900000,[...ids]];
    const checks=lastChecks().filter(r=>r[0]!==key).slice(-35);
    sessionStorage.setItem(coverageKey,JSON.stringify([...checks,row]));
  }catch{}
}
function touch(cache,key,value,max){
  cache.delete(key);cache.set(key,value);
  while(cache.size>max)cache.delete(cache.keys().next().value);
  return value;
}
export async function coverage(at,signal){
  const url=coverageURL(at);
  const point=roundRA(at.ra)+'/'+roundDec(at.dec);
  if(known.has(url)&&known.get(url).expires>Date.now())return known.get(url).ids;
  const hit=lastChecks().find(r=>r[0]===point);
  if(hit)return touch(known,url,{ids:new Set(hit[2].filter(k=>IDS.includes(k))),expires:hit[1]},128).ids;
  for(const endpoint of [url,url.replace(cds,'https://alasky.u-strasbg.fr/')]){
    try{
      if(signal?.aborted)break;
      const result=JSON.parse(await limited(endpoint,signal,8900,48000));
      if(!Array.isArray(result)||result.some(k=>typeof k!=='string'))continue;
      const ids=new Set(IDS.filter(k=>result.includes(layers[k].id)));
      rememberIDs(point,ids);return touch(known,url,{ids,expires:Date.now()+900000},128).ids;
    }catch{if(signal.aborted)break}
  }
  throw Error('MOC');
}
const registry=new Map();
export async function records(scope,at,signal){
  const index=scope+'/'+roundRA(at.ra)+'/'+roundDec(at.dec);
  if(registry.has(index))return registry.get(index);
  const rows=await mast(scope,at.ra,at.dec,signal);
  return touch(registry,index,rows,60);
}
export function finderURL(layer,at){
  const id=healpix(at.ra,at.dec,14).id;
  return layer.root+'/HpxFinder'+tilePath(14,id,'').slice(0,-1);
}
function contains(stc,at){
  const values=stc.replace(/^POLYGON\s+(?:J2000|ICRS)\s+/i,'').split(/\s+/).map(Number);
  if(values.length<6||values.length%2||values.some(v=>!Number.isFinite(v)))return false;
  const t=tangent(at.ra,at.dec),points=[];
  for(let i=0;i<values.length;i+=2){
    const p=project(t,values[i],values[i+1]);if(!p)return false;
    points.push(p);
  }
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a.v>0)!==(b.v>0)&&a.u-a.v*(b.u-a.u)/(b.v-a.v)>0)inside=!inside;
  }
  return inside;
}
export async function published(key,at,signal){
  const layer=layers[key];
  if(!['hst','webb'].includes(key))return [];
  const raw=await limited(finderURL(layer,at),signal,10400);
  const picks=new Map();
  for(const s of raw.split('\n')){
    if(!s.trim())continue;
    try{
      const r=JSON.parse(s);
      if(!/^[a-z0-9_-]{2,54}$/i.test(r.name)||!contains(String(r.stc||'').trim(),at))continue;
      const id=r.name;
      picks.set(id,{key,id,url:layer.home+id+'/'});
    }catch{}
  }
  return [...picks.values()].slice(0,12);
}
// The catalogue measurement is a direction. Only frames with a WCS can
// carry over their centre, rotation and arbitrary zoom anchor into HiPS.
export function fieldGeometry(o,m){
  const target=coords(o);
  if(m.wcs&&!m.inField){
    const w=m.wcs;
    return {t:tangent(w.ra,w.dec,w.angle),x:w.cx,y:w.cy,fovX:w.fovX,fovY:w.fovY,registered:true,target};
  }
  let size=o.fov||surveyWidth(o);
  if(o.kind==='galaxy'&&o.diam>0)size=Math.min(8,Math.max(.029,o.diam/o.dist*180/Math.PI*1.24));
  if(o.kind==='star')size=o.sourceId?.058:o.vmag<1?.18:o.vmag<5?.14:.102;
  if(o.kind==='quasar'||o.catalog==='2mrs')size=.068;
  return {t:tangent(target.ra,target.dec),x:.5,y:.5,fovX:size,fovY:size,registered:false,target};
}
export function fieldFrame(g,p,f,ratio){
  const scale=g.fovX/p.width;
  const u=(p.x0-g.x)*g.fovX,v=(p.y0-g.y)*g.fovY;
  const eye=direction(g.t,u,v);
  const span=arcSpan(g.t,u,v,scale*f.w);
  const physical=(y)=>direction(g.t,u,v+y);
  const extent=Math.min(span,angular(physical(-scale*f.h/2),physical(scale*f.h/2)));
  const projectICRS=(ra,dec)=>{
    const s=project(g.t,ra,dec);
    if(s)return {x:p.cx+(s.u-u)/scale,y:p.cy+(s.v-v)/scale};
  };
  // Image centre and interaction focus differ because of the bottom controls.
  return {t:g.t,u:u+(.5*f.w-p.cx)*scale,v:v+(.5*f.h-p.cy)*scale,ratio,w:f.w,h:f.h,scale,eye,span,extent,projectICRS};
}
export function candidates(o,choice,available,extent){
  const has=k=>available?.has(k);
  const jw=['webb','nir','miri','niriss'].filter(has);
  const hub=['phat','hst','goods','hstc'].filter(has);
  const bands=single.filter(has);
  const web=[...jw,...bands.filter(k=>layers[k].family==='webb')];
  const hst=[...hub,...bands.filter(k=>layers[k].family==='hst')];
  const deep=(o.kind==='star'||o.gaia?['decaps','ps1','desi','sdss']:['decaps','desi','ps1','sdss']).filter(has);
  const survey=[...deep,o.kind==='star'?'mass':'dss'];
  if(choice==='webb')return web;
  if(choice==='hstPhoto')return has('hst')?['hst']:[];
  if(choice==='hst')return hst;
  if(choice==='survey')return survey;
  if(layers[choice])return [choice];
  // A wide direction picked from the all-sky mosaic needs continuous
  // coverage. Do not replace the reference with a partial survey edge.
  if(o.kind==='field'&&extent>1.05&&!o.gaia)return ['dss'];
  if(extent>1.05)return survey;
  if(extent>.15&&hub.length)return [...hub,...jw,...bands,...survey];
  return [...jw,...hub,...bands,...survey];
}
export function fieldSource(p,layer,underlay,order){
  const {eye,span}=p.view;
  const center=roundRA(eye.ra)+' '+roundDec(eye.dec);
  const url='https://aladin.cds.unistra.fr/AladinLite/?'+new URLSearchParams({target:center,fov:span.toPrecision(6),survey:layer.id});
  const step=sampleWidth/(2**order)*3600;
  const backing=underlay&&underlay.key!==layer.key;
  return {key:'live-'+layer.key,layer:layer.key,remote:true,live:true,page:url,url:layer.url,rights:layer.rights||odb,
    fov:span,eye,order,sampling:step,mode:layer.label.split(' · ').slice(1).join(' · '),
    instrument:layer.label.split(' · ')[0],credit:layer.by+(backing?' · 底图 '+underlay.label.split(' · ')[0]:''),
    note:layer.note+(backing?' 未覆盖的区域以较暗的 '+underlay.label+' 天区作背景。':'')+
      ' 图层按天球方向对齐。天体可能太暗、发生自行，或在当前波段无法分辨。采样间距不等于望远镜分辨率。',
    fullCredit:layer.by+' · '+(layer.root.startsWith(esa)?'ESASky':cd)+(backing?' / '+underlay.by:''),
    layerName:layer.id,background:backing?underlay:null};
}


// At most a small RAM cache of the 512x512 tiles that have actually been
// visited. No bulk download, persistence or mirroring of remote surveys.
const tileCache=new Map();
const deviceCap=()=>innerWidth<680||navigator.deviceMemory<=4?18:36;
async function pixels(response,signal){
  if(Number(response.headers.get('Content-Length'))>3200000)throw Error('oversize tile');
  const blob=await response.blob();
  if(signal.aborted||blob.size>3200000||!/^image\/(png|jpeg|jpg|webp)/.test(blob.type))throw Error('tile format');
  let img,url;
  try{
    if(globalThis.createImageBitmap)img=await createImageBitmap(blob);
    else{
      img=new Image();img.src=url=URL.createObjectURL(blob);
      await img.decode();
    }
    if(img.width!==512||img.height!==512)throw Error('tile dimensions');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,0,0);
    const d=ctx.getImageData(0,0,512,512).data;
    canvas.width=canvas.height=1;
    return d;
  }finally{img?.close?.();if(url)URL.revokeObjectURL(url)}
}
async function tile(layer,order,id,signal){
  const path=tilePath(order,id,layer.ext),key=layer.key+path;
  const prev=tileCache.get(key);
  if(prev&&Date.now()<prev.expires){
    touch(tileCache,key,prev,deviceCap());
    return prev.data;
  }
  for(const host of [layer.root,layer.backup].filter(Boolean)){
    if(signal.aborted)return;
    const control=new AbortController();
    const cancel=()=>control.abort();
    const timer=setTimeout(cancel,host===layer.root&&layer.backup?10800:24500);
    signal.addEventListener('abort',cancel,{once:true});
    try{
      const r=await fetch(host+path,{signal:control.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(r.status===404&&!layer.backup){
        touch(tileCache,key,{data:null,expires:Date.now()+240000},deviceCap());
        return null;
      }
      if(!r.ok)throw Error('tile HTTP');
      const data=await pixels(r,signal);
      if(!signal.aborted)touch(tileCache,key,{data,expires:Date.now()+1800000},deviceCap());
      return data;
    }catch{
      if(signal.aborted)return;
    }finally{
      signal.removeEventListener('abort',cancel);clearTimeout(timer);
    }
  }
}
function bitmap(result,layer){
  const {rgba,w,h,...patch}=result;
  if(['webb','hst'].includes(layer.key)&&trimPadding(rgba,w,h))Object.assign(patch,coverageStats(rgba,w,h));
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  canvas.getContext('2d').putImageData(new ImageData(rgba,w,h),0,0);
  return {...patch,canvas,layer};
}
async function compose(layer,v,signal,soft,show,progress,prior){
  let order=level(v,layer.order,soft);
  let area=patchFor(v,order);
  let jobs=plan(area).filter((j,i)=>i<5||j.count>1).slice(0,30);
  const science=layer.family!=='survey'||layer.deep&&layer.ext==='png';
  let preview,previewed=false,lastPaint=0;
  const tiles=new Map();
  let cursor=0,failures=0,done=0,uncovered=0,painting=false,finished=false;
  const warm=jobs.filter(j=>tileCache.has(layer.key+tilePath(order,j.id,layer.ext))).length;
  const notCached=warm<jobs.length*.65;
  const needsOverview=science&&(!prior||prior.layer!==layer||!relevant(prior,v))&&
    Math.max(area.w,area.h)>590&&jobs.length>3&&notCached;
  const overview=needsOverview?readCutout(layer,area,signal,395).then(p=>{
    if(!p||signal.aborted||finished||p.core<.008&&p.area<.085)return;
    preview=p;
    if(!previewed||tiles.size<3)show(p);
  }):null;
  // On a cold view, a single full-resolution WCS cutout transfers much
  // less than all the partially intersecting 512 px science PNGs. Fall
  // back to individual HiPS tiles if the cutout service is unavailable.
  if(science&&jobs.length-warm>=5&&layer.root.startsWith(cds)){
    const maxPixels=innerWidth<680?1480:1800;
    const hd=await readCutout(layer,area,signal,maxPixels);
    if(signal.aborted)return {failures:0};
    if(hd&&(hd.core>.01||hd.area>.008)){
      finished=true;show(hd);return {patch:hd,failures:0,uncovered:0};
    }
    if(preview&&notCached&&jobs.length>9&&Math.max(area.w,area.h)>1100){
      const medium=await readCutout(layer,area,signal,875);
      if(medium){finished=true;show(medium);return {patch:medium,failures:0,uncovered:0}}
      if(signal.aborted)return {failures:0};
    }
    if(preview&&Math.max(area.w,area.h)>920&&jobs.length>10) {
      order=Math.max(0,order-1);area=patchFor(v,order);
      jobs=plan(area).filter((j,i)=>i<5||j.count>1).slice(0,24);
    }
  }
  const publish=async partial=>{
    if(signal.aborted||tiles.size===0)return;
    painting=true;
    try{
      const layerData=await raster(area,tiles,()=>!signal.aborted&&(!partial||!finished),partial);
      if(!layerData||layerData.area<.0008||layerData.light<.00015)return;
      if(!partial&&layerData.core<.006&&layerData.area<.014)return;
      const p=bitmap(layerData,layer);
      if(!p.area||p.core<.006&&p.area<.01)return;
      p.failed=failures;
      if(partial&&(!preview&&p.core<.15||preview&&p.core<.22))return;
      if(preview&&(partial||failures)&&p.area<.999)p.backfill=preview;
      if(!partial||!finished)show(p);
      return p;
    }finally{painting=false;lastPaint=performance.now()}
  };
  const work=async()=>{
    while(!signal.aborted&&cursor<jobs.length){
      const item=jobs[cursor++];
      const data=await tile(layer,order,item.id,signal);
      if(signal.aborted)return;
      done++;
      progress?.(done,jobs.length);
      if(data===null)uncovered++;
      else if(data)tiles.set(item.id,data);
      else failures++;
      if(!painting&&tiles.size&&done<jobs.length-1&&(!previewed||(tiles.size>=3&&performance.now()-lastPaint>1450))){
        previewed=true;
        publish(true).catch(()=>{});
      }
    }
  };
  await Promise.all(Array.from({length:Math.min(soft?3:5,jobs.length)},work));
  if(!signal.aborted&&failures&&!preview&&overview)await overview;
  finished=true;
  let patch=await publish(false);
  if(!signal.aborted&&failures&&!patch&&preview){patch=preview;patch.failed=failures;show(patch)}
  return {patch,failures,uncovered};
}
function drawPatch(ctx,patch,view){
  if(!patch)return;
  const k=1/view.scale;
  const x=(patch.left-view.u)*k+view.w/2,y=(patch.top-view.v)*k+view.h/2;
  if(patch.backfill)drawPatch(ctx,patch.backfill,view);
  ctx.drawImage(patch.canvas,x,y,patch.width*k,patch.height*k);
}
function relevant(patch,view){
  if(!patch)return false;
  const margin=.07;
  const x=(view.u-patch.left)/patch.width,y=(view.v-patch.top)/patch.height;
  return x>margin&&x<1-margin&&y>margin&&y<1-margin;
}
const familyName={webb:'韦布',hst:'哈勃',survey:'巡天'};
export const familyOf=choice=>choice==='hstPhoto'?'hst':layers[choice]?.family||choice;
export class Telescope {
  constructor(o,m,request,option){
    this.o=o;this.m=m;this.request=request;this.geometry=fieldGeometry(o,m);
    if(option==='original'&&m.remote)option=null;
    this.choice=option||'auto';this.force=!!option;this.state='idle';this.seq=0;
    this.archiveState={};this.products={};this.pages={};this.revision=0;this.open=true;
    this.registryAbort=new AbortController();
    this.sources=new Sources(()=>this.update());
    this.intro=setTimeout(()=>this.discover(),240);
    this.archives=setTimeout(()=>this.loadArchive(),860);
  }
  update(){
    if(this.open){this.revision++;this.request();this.onchange?.()}
  }
  destroy(){
    this.open=false;this.seq++;
    for(const timer of [this.intro,this.archives,this.wait])clearTimeout(timer);
    this.controller?.abort();this.registryAbort.abort();this.sources.stop();
    this.base=this.front=null;
  }
  get original(){return !this.m.remote}
  wants(zoom){
    if(!this.open||this.choice==='original')return false;
    if(this.m.remote||this.m.inField||this.force)return true;
    if(this.o.kind==='star'&&!this.o.sourceId&&this.o.id!=='altair'&&this.choice==='auto'){
      // A survey of a bright star often only shows diffraction or a
      // saturated core. Preserve a resolved stellar observation when the
      // wider survey is the only alternative. Survey remains selectable.
      if(!this.ids||![...this.ids].some(k=>layers[k].family!=='survey'))return false;
      if(this.keepPhoto)return false;
    }
    const edge=this.o.id==='hubble-v1'?2.8:this.geometry.registered?1.42:1.15;
    return zoom>=edge;
  }
  select(choice,force=true){
    if(!['auto','original','survey','hstPhoto',...Object.keys(layers)].includes(choice))return;
    if(choice==='original'&&!this.original)return;
    this.choice=choice;this.force=force;this.keepPhoto=false;
    if(choice==='original'){
      this.pause();this.front=this.base=null;this.issue='';
    }else{
      this.stopTiles();this.lastKey='';this.state='loading';this.working=true;this.issue='';this.trying=this.progress=null;
    }
    this.update();
  }
  stopTiles(){
    clearTimeout(this.wait);this.controller?.abort();this.seq++;
  }
  pause(){
    if(this.lastKey)this.sources.stop();
    this.working=false;this.trying=this.progress=null;this.here=this.where=null;
    if(this.lastKey){
      this.stopTiles();this.lastKey='';this.state='idle';
    }
  }
  async discover(){
    if(this.discovering)return this.discovering;
    this.discovering=(async()=>{
      const sig=this.registryAbort.signal,at=this.geometry.target;
      try{
        this.ids=await coverage(at,sig);
        this.reference=at;
        this.queryError=false;
        for(const key of ['webb','hst'])if(this.ids.has(key)){
          published(key,at,sig).then(list=>{this.pages[key]=list;this.update()}).catch(()=>{});
        }
      }catch{
        if(!sig.aborted)this.queryError=true;
      }
      this.update();
      return this.ids;
    })();
    return this.discovering;
  }
  loadArchive(force=false){
    if(!this.open||!connected())return;
    for(const scope of ['JWST','HST']){
      if(this.archiveState[scope]==='loading'||this.products[scope]&&!force)continue;
      this.archiveState[scope]='loading';
      records(scope,this.geometry.target,this.registryAbort.signal).then(list=>{
        this.products[scope]=list;
        this.archiveState[scope]='done';this.update();
      }).catch(()=>{this.archiveState[scope]='unavailable';this.update()});
    }
    this.update();
  }
  retry(){
    for(const at of [this.geometry.target,this.view?.eye].filter(Boolean)){
      known.delete(coverageURL(at));
      const point=roundRA(at.ra)+'/'+roundDec(at.dec);
      try{sessionStorage.setItem(coverageKey,JSON.stringify(lastChecks().filter(r=>r[0]!==point)))}catch{}
    }
    this.discovering=null;this.ids=this.reference=this.where=null;
    this.discover();this.loadArchive();this.select(this.choice,this.force);
  }
  aim(v){
    this.view=v;
    // An exact follow-up after a pan or zoom, but no network traffic for a
    // fly-by. Cancelling an older view also disarms its late image callbacks.
    const key=[this.choice,v.w,v.h,v.scale.toPrecision(5),Math.round(v.u/v.scale),Math.round(v.v/v.scale)].join('/');
    if(this.lastKey===key)return;
    this.stopTiles();
    this.sources.schedule(v);
    this.lastKey=key;this.state='loading';this.issue='';this.working=true;this.trying=this.progress=null;
    const seq=this.seq,controller=this.controller=new AbortController();
    this.wait=setTimeout(async()=>{
      try{
        await this.render(v,seq,controller.signal);
      }catch{
        if(seq===this.seq){
          this.state=this.frame(v)?'ready':'error';this.issue='天区影像暂不可用';this.working=false;this.update();
        }
      }
    },185);
  }
  async render(v,seq,signal){
    const current=()=>seq===this.seq&&!signal.aborted&&this.open;
    const available=async()=>{
      const at=v.eye;
      const epsilon=Math.max(.00003,Math.min(.001,v.extent*.025));
      if(this.where&&angular(this.where,at)<epsilon)return this.here;
      let ids;
      const drift=angular(this.geometry.target,at);
      if(drift<epsilon)ids=await this.discover();
      else{
        const exact=coverage(at,signal).catch(()=>null);
        if(drift<Math.max(.0015,v.extent*.55)){
          // On a short pan we can try the same instrument immediately.
          // The exact coverage request still populates the layer chooser.
          const initial=this.ids||await this.discover();
          if(!current())return;
          if(initial&&[...initial].some(k=>layers[k].family!=='survey')){
            ids=await Promise.race([exact,new Promise(r=>setTimeout(r,1250))]);
            if(ids===undefined){
              this.where=at;this.here=initial;this.update();
              exact.then(updated=>{
                if(!current())return;
                if(updated)this.here=updated;
                this.queryError=!updated;this.update();
              });
              return initial;
            }
          }else ids=await exact;
        }else ids=await exact;
      }
      if(current()){this.where=at;this.here=ids;this.queryError=!ids;this.update()}
      return ids;
    };
    const baseKey=this.o.kind==='star'?'mass':'dss';
    const directLayer=layers[this.choice];
    const primary=directLayer?.family==='survey'?directLayer.key:baseKey;
    const changed=this.front&&!relevant(this.front,v);
    if(changed)this.front=null;
    if(this.base&&!relevant(this.base,v))this.base=null;
    const showBase=p=>{if(current()){this.base=p;this.update()}};
    const showFront=p=>{if(current()){this.front=p;this.update()}};
    let background,low=false;
    const getContext=soft=>{
      if(background&&(soft||!low||level(v,layers[primary].order,false)===level(v,layers[primary].order,true)))return background;
      const old=background;
      low=soft;
      const layer=layers[primary];
      background=(async()=>{
        if(old)await old;
        if(!current())return {};
        return compose(layer,v,signal,soft,showBase);
      })();
      return background;
    };
    const pending=available();
    // The all-sky reference remains behind gaps in the instrument footprint.
    if(!this.original||!this.geometry.registered||directLayer?.family==='survey')getContext(!!this.original&&this.choice!=='survey'&&!directLayer);
    const ids=await pending;
    if(!current())return;
    // A nearby successful coverage check can propose layers on timeout.
    // The new pointing is always sampled and checked independently.
    const near=!ids&&angular(this.geometry.target,v.eye)<Math.max(.0015,v.extent*.55);
    const options=candidates(this.o,this.choice,ids||(near?this.ids:null),v.extent);
    if(!ids&&!options.length&&['webb','hst','hstPhoto'].includes(this.choice))options.push(this.choice==='hstPhoto'?'hst':this.choice);
    if(['webb','hst'].includes(this.choice)&&!options.length)this.issue=familyName[this.choice]+'图层未覆盖此处';
    let matched=false,failures=0,anyMissing=false;
    for(const key of options.slice(0,3)){
      if(!current())return;
      const layer=layers[key];
      this.progress=null;this.trying=layer;this.update();
      if(key===primary){
        const res=await getContext(false);
        if(!current())return;
        if(res.patch){this.base=res.patch;this.front=null;matched=true;failures=res.failures;break}
        failures+=res.failures;continue;
      }
      if(!background)getContext(true);
      const progress=(done,total)=>{
        if(current()&&total>3){this.progress={done,total};this.update()}
      };
      const res=await compose(layer,v,signal,false,showFront,progress,this.front);
      if(!current())return;
      const p=res.patch;
      if(p&&(p.core>.038||p.area>.19||(this.choice!=='auto'&&p.area>.004))){
        this.front=p;matched=true;failures=res.failures;
        this.issue='';
        break;
      }
      if(this.front?.layer===layer)this.front=null;
      if(res.failures)failures+=res.failures;
      anyMissing=true;
    }
    if(!current())return;
    if(!matched){
      this.front=null;
      const result=await getContext(false);
      if(!current())return;
      if(result.patch)this.base=result.patch;
      else{
        const other=layers[primary==='dss'?'mass':'dss'];
        const extra=await compose(other,v,signal,false,showBase);
        if(!current())return;
        if(extra.patch)this.base=extra.patch;
        else if(!relevant(this.base,v))this.base=null;
      }
      if(!this.issue&&this.choice==='auto'&&failures)this.issue='高分辨率图层连接超时';
      if(!this.issue&&this.choice!=='auto'&&anyMissing)this.issue=failures?'部分图层连接超时':'所选图层在此处无有效像素';
    }
    if(background)await background;
    if(!current())return;
    this.working=false;this.trying=null;
    const visible=this.frame(v);
    if(this.original&&this.o.kind==='star'&&!this.o.sourceId&&this.o.id!=='altair'&&
        this.choice==='auto'&&!this.force&&visible?.layer.family==='survey')this.keepPhoto=true;
    this.state=visible?'ready':'error';
    if(visible?.failed&&!this.issue)this.issue='个别图块未能加载';
    if(visible&&directLayer?.family==='survey'&&visible.layer!==directLayer&&!this.issue)this.issue='所选巡天未能加载';
    if(!visible)this.issue='暂时无法读取巡天图';
    this.update();
  }
  frame(v=this.view){
    if(!v)return;
    if(relevant(this.front,v))return this.front;
    if(relevant(this.base,v)){
      if(this.original&&this.working&&!this.front&&this.choice!=='survey'&&layers[this.choice]?.family!=='survey'&&(!this.trying||this.trying.family!=='survey'))return;
      return this.base;
    }
  }
  paint(ctx,p){
    const v=p.view,layer=this.frame(v);
    if(!layer)return false;
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='medium';
    if(layer!==this.base&&this.base&&layer.area<.999){
      ctx.globalAlpha=.30;drawPatch(ctx,this.base,v);ctx.globalAlpha=1;
    }
    drawPatch(ctx,layer,v);
    ctx.restore();
    return true;
  }
  source(p){
    const current=this.frame(p.view);
    if(!current)return;
    const base=current!==this.base&&current.area<.999?this.base?.layer:null;
    const source=fieldSource(p,current.layer,base,current.order);
    if(current.step)source.sampling=current.step*3600;
    return source;
  }
  status(){
    const ids=this.where?this.here:this.ids;
    const webb=ids&&[...ids].some(k=>layers[k].family==='webb');
    const hub=ids&&[...ids].some(k=>layers[k].family==='hst');
    const names=[webb?'韦布':'',hub?'哈勃':''].filter(Boolean);
    return {ids,webb,hub,names};
  }
}

