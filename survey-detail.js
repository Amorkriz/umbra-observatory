// Location-based discovery. A catalogue result is a candidate, not proof
// of coverage. Its actual georeferencing and centre pixels must also match.
import {clamp} from './atlas.js';
import {D,wrap} from './planet-math.js';
import {EarthDetail} from './earth-detail.js';
import {cog} from './survey-cog.js';
import {getSmall,pixel,VOID} from './ground-sources.js';

const portal='https://stac.astrogeology.usgs.gov/';
const api=portal+'api/collections/';
const astro='https://astrogeo-ard.s3-us-west-2.amazonaws.com/';
const doc=portal+'docs/data/';
const baseMoon=astro+'moon/kaguya/terrain_camera/';
const baseMars=astro+'mars/mro/';
export const collections={
 kaguya:{
   body:'moon',collection:'kaguya_terrain_camera_usgs_dtms_v2',prefix:baseMoon+'usgs_dtms_v2/',
   source:'辉夜号 · TC',link:doc+'moon/kaguyatc_dtms/',credit:'JAXA / SELENE · USGS Astrogeology · Terrain Camera DTM v2 · CC0',
   datum:'相对 1,737.4 公里参考球',photoKey:'orthoimage_left',instrument:'辉夜号 · TC'
 },
 ctxdtm:{
   body:'mars',collection:'mro_ctx_controlled_usgs_dtms',prefix:baseMars+'ctx/controlled/usgs/',
   source:'MRO · CTX',link:doc+'mars/ctxdtms/',credit:'NASA / JPL / MSSS · USGS Astrogeology · CTX ASP DTM',
   datum:'相对火星重力等势面'
 },
 hidtm:{
   body:'mars',collection:'mro_hirise_socet_dtms',prefix:baseMars+'hirise/controlled/dtm/',
   source:'HiRISE',link:doc+'mars/hirise_dtms/',credit:'NASA / JPL / University of Arizona · USGS Astrogeology · HiRISE DTM',
   datum:'相对火星重力等势面',photoKey:'ortho_0',instrument:'MRO · HiRISE'
 }
};
const inside=(coords,x,y)=>{
 let hit=false;
 for(let i=0,j=coords.length-1;i<coords.length;j=i++){
   const a=wrap(coords[i][0]-x),b=coords[i][1],c=wrap(coords[j][0]-x),d=coords[j][1];
   if(b>y!==d>y&&a+(c-a)*(y-b)/(d-b)>0)hit=!hit;
 }
 return hit;
};
export function score(feature,lon,lat){
 const g=feature.geometry,b=feature.bbox;
 if(!b||b.length!==4||!g?.coordinates||!['Polygon','MultiPolygon'].includes(g.type))return Infinity;
 const polygons=g.type==='Polygon'?[g.coordinates]:g.coordinates;
 const covers=polygons.some(p=>p.length&&inside(p[0],lon,lat)&&!p.slice(1).some(r=>inside(r,lon,lat)));
 // Several catalogues describe the unrectified footprint or the bounding
 // box. A small tolerance allows the actual TIFF to settle edge cases.
 const c=feature.properties?.['proj:centroid'];
 const x=c?.lon??(b[0]+b[2])/2,y=c?.lat??(b[1]+b[3])/2;
 const u=Math.abs(wrap(lon-x))/Math.max(.01,Math.abs(b[2]-b[0]));
 const v=Math.abs(lat-y)/Math.max(.01,b[3]-b[1]);
 return (covers?0:1)+Math.hypot(u,v);
}
function safeAsset(assets,k,config){
 const url=assets?.[k]?.href;
 return typeof url==='string'&&url.length<660&&url.startsWith(config.prefix)&&!url.includes('..')&&
    /^[\w/.-]+\.tif$/i.test(url.slice(config.prefix.length))?url:undefined;
}
export function queryBounds(lon,lat){
 // Quantised cells prevent a moving camera from issuing a search each
 // frame. Also keeps exact coordinates out of catalogue query strings.
 const span=Math.min(4,.06/Math.max(.01,Math.cos(lat*D)));
 const w=360/Math.ceil(360/span);
 const west=-180+Math.floor((wrap(lon)+180)/w)*w;
 const south=-90+Math.min(2999,Math.floor((lat+90)/.06))*.06;
 return [west,south,Math.min(180,west+w),Math.min(90,south+.06)].map(v=>+v.toFixed(7)).join(',');
}
const stopped=signal=>{if(signal.aborted)throw Error('Aborted')};
async function search(id,bbox,signal){
 const config=collections[id];
 const data=await getSmall(api+config.collection+'/items?bbox='+bbox+'&limit=14',signal,1250000);
 const fs=JSON.parse(new TextDecoder().decode(data)).features;
 if(!Array.isArray(fs))throw Error('STAC');
 const rows=[];
 for(const f of fs.slice(0,14)){
   const dtm=safeAsset(f.assets,'dtm',config);
   if(!dtm||!f.id||!/^[-\w.]{4,180}$/.test(f.id))continue;
   rows.push({id,dtm,ortho:config.photoKey&&safeAsset(f.assets,config.photoKey,config),name:f.id,
     geometry:f.geometry,bbox:f.bbox,properties:{'proj:centroid':f.properties?.['proj:centroid']}});
 }
 return rows;
}
export function inSurvey(g,lon,lat,pad=0){
 if(!g)return false;
 const [x,y]=pixel(g,lon,lat);
 return x>=pad&&y>=pad&&x<g.w-pad&&y<g.h-pad;
}
// A narrow validity ramp at the observed edge avoids a vertical step
// where a stereo pair ends within a tile. No elevation is extrapolated.
export function mask(data,n,valid){
 const a=new Uint8Array(n*n);
 for(let i=0;i<a.length;i++){
   if(!valid(data[i]))continue;
   a[i]=Math.min(i%n?a[i-1]+1:16,i>=n?a[i-n]+1:16,16);
 }
 for(let i=a.length-1;i>=0;i--){
   if(a[i])a[i]=Math.min(a[i],i%n<n-1?a[i+1]+1:16,i+n<a.length?a[i+n]+1:16);
 }
 for(let i=0;i<a.length;i++)a[i]=Math.round(a[i]*255/16);
 return a;
}
function displayRange(values,invalid){
 const sample=[];
 for(let i=0;i<values.length;i+=7){
   const v=values[i];
   if(Number.isFinite(v)&&v>0&&v!==invalid&&v<100000)sample.push(v);
 }
 if(sample.length<100)throw Error('No image');
 sample.sort((a,b)=>a-b);
 const lo=sample[Math.floor(.01*sample.length)],hi=sample[Math.floor(.995*sample.length)];
 if(hi<=lo)throw Error('Flat image');
 return [lo,hi];
}
function imageMap(data,n,invalid,tone){
 const [lo,hi]=tone,output=new Uint8Array(n*n*2);
 const a=mask(data,n,v=>Number.isFinite(v)&&v>0&&v!==invalid&&v<100000);
 for(let i=0;i<data.length;i++){
    const l=clamp((data[i]-lo)/(hi-lo),-.3,1.18);
    output[2*i]=clamp(Math.round(49+l*164),0,255);
    output[2*i+1]=a[i];
 }
 return {data:output,factor:1};
}
function metadata(g,row,photo){
 const info=collections[row.id];
 const address=api+info.collection+'/items/'+encodeURIComponent(row.name);
 g.id=row.id+(photo?'-ortho':'');
 g.source=info.source;g.link=info.link;g.credit=info.credit;g.datum=info.datum;
 g.product=row.name;g.catalog=address;
 g.key=g.id+'/'+row.name+'/'+g.z;
 if(photo){
   g.photo=true;
   g.group={id:g.id,source:{instrument:info.instrument,mode:'正射影像',credit:info.credit,
     page:info.link,url:address,fullCredit:info.credit+' · '+row.name,
     note:'同一立体测绘区的灰度正射图，显示亮度按原始像素分布拉伸。实际覆盖受照度、投影和观测空洞影响。'}};
 }
 return g;
}
async function checked(row,lon,lat,resolution,photo,signal){
 const info=collections[row.id];
 const g=metadata(await cog(photo?row.ortho:row.dtm,info.body,resolution,photo,signal),row,photo);
 if(!inSurvey(g,lon,lat,3))return;
 const [u,v]=pixel(g,lon,lat),n=g.edge;
 const x=Math.floor(u/n),y=Math.floor(v/n);
 const initial=await g.read(x,y,signal);
 const value=initial.data[(Math.floor(v)%n)*n+Math.floor(u)%n];
 if(!Number.isFinite(value)||value===VOID||value===g.invalid||photo&&value<=0)return;
 const read=g.read,tone=photo&&displayRange(initial.data,g.invalid);
 const map=t=>photo?imageMap(t.data,n,g.invalid,tone):{...t,mask:mask(t.data,n,v=>v!==VOID)};
 g.read=async(x,y,signal)=>map(await read(x,y,signal));
 return {g,x,y,tile:map(initial)};
}

export class SurveyDetail{
 constructor(request,remember){
   this.request=request;this.remember=remember;this.earth=new EarthDetail(request,remember);this.cache=new Map();
 }
 clear(){
   this.key=this.retry=null;this.active=null;this.photo=null;this.body=null;this.earth.clear();
   this.stop();
 }
 stop(){
   clearTimeout(this.timer);this.ctrl?.abort();this.ctrl=null;this.busy=false;
 }
 async candidates(id,bbox,lon,lat,signal){
   const key=id+bbox;
   let rows=this.cache.get(key);
   if(!rows){
     rows=await search(id,bbox,signal);
     this.cache.set(key,rows);
     if(this.cache.size>20)this.cache.delete(this.cache.keys().next().value);
   }
   return rows.map(row=>({row,cost:score(row,lon,lat)})).filter(q=>q.cost<1.95).sort((a,b)=>a.cost-b.cost);
 }
 async resolve(plan,signal){
   const {body,bbox,lon,lat,level,photo,series}=plan;
   const ids=body==='moon'?['kaguya']:series?['hidtm','ctxdtm']:['ctxdtm'];
   let result,feature;
   for(const id of ids){
     let rows;
     try{rows=await this.candidates(id,bbox,lon,lat,signal)}catch{stopped(signal);continue}
     for(const {row} of rows.slice(0,body==='moon'?4:3)){
       stopped(signal);
       if(this.active?.product===row.name&&this.active.target===level&&inSurvey(this.active,lon,lat,24)&&!this.invalid){
         feature=row;result={g:this.active};break;
       }
       try{result=await checked(row,lon,lat,level,false,signal)}catch{stopped(signal);continue}
       if(result){feature=row;break}
     }
     if(result)break;
   }
   stopped(signal);
   if(!result)return;
   result.g.target=level;
   this.active=result.g;this.invalid=false;
   if(result.tile)this.remember(result);
   if(this.photo?.product!==feature.name)this.photo=null;
   this.request();
   if(feature.ortho&&photo&&(this.photo?.product!==feature.name||this.photo.target!==photo)){
     const img=await checked(feature,lon,lat,photo,true,signal);
     stopped(signal);
     if(img){
       img.g.target=photo;
       this.photo=img.g;this.remember(img);
       this.request();
     }
   }
 }
 update(p,now,online,range,failed){
   const [lon,lat]=p.center,body=p.def.id;
   if(online&&body==='earth'){
     if(body!==this.body){this.clear();this.body=body}
     const result=this.earth.update(p,range);
     this.busy=this.earth.busy;
     return result;
   }
   if(!online||!['moon','mars'].includes(body)||(p.state.flight?.alt??range)>(body==='moon'?83000:124000)){
     if(this.body)this.clear();return;
   }
   if(body!==this.body){this.clear();this.body=body}
   const flight=p.state.flight,r=flight?.alt??range;
   const bbox=queryBounds(lon,lat);
   const quantum=(x,min)=>Math.max(min,2**Math.round(Math.log2(Math.max(x,min))));
   const level=quantum(r/(flight?680:1120),body==='moon'?32:1);
   const photo=r>36500?0:quantum(r/(flight?670:1300),body==='moon'?10:.25);
   const series=body==='mars'&&r<48000;
   const key=[body,bbox,level,photo,series].join('/');
   const usable=inSurvey(this.active,lon,lat);
   this.invalid=!!(usable&&failed(this.active,lon,lat));
   if(key!==this.key||this.invalid&&this.retry!==key){
     this.stop();
     this.key=key;this.busy=true;
     if(this.invalid)this.retry=key;
     const plan={body,bbox,lon,lat,level,photo,series};
     this.timer=setTimeout(()=>{
       const ctrl=this.ctrl=new AbortController();
       const timer=setTimeout(()=>ctrl.abort(),25500);
       this.resolve(plan,ctrl.signal).catch(()=>{}).finally(()=>{
         clearTimeout(timer);
         if(this.ctrl===ctrl){this.busy=false;this.ctrl=null;this.request()}
       });
     },p.moving&&!flight?480:190);
   }
   if(usable){
     const image=photo&&inSurvey(this.photo,lon,lat)?this.photo:null;
     return {dem:this.active,image};
   }
 }
}
