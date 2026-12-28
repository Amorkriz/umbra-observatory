// Surface tilt is confined to real DEM windows. All units exported to
// the shader are metres or radians, with vertical scale exactly 1:1.
import {asset,blend,clamp} from './atlas.js';
import {D,wrap,attitude} from './planet-math.js';
import {zones} from './terrain-index.js';
const page='https://astrogeology.usgs.gov/search/map/';
const lro='https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_';
export const copNotice='produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.';
const earth=['Copernicus DEM GLO-30','https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM',copNotice];
const moon='NASA / GSFC / Intuitive Machines · LROC / ASU · NASA PDS';
const mars='NASA / JPL / University of Arizona · MSSS · USGS Astrogeology';
const records={
 fuji:[2150,...earth],everest:[2450,...earth],'grand-canyon':[3950,...earth],sahara:[1320,...earth],
 'tycho-peak':[1800,'LRO NAC · 第谷中央峰',lro+'TYCHOPK',moon],
 apollo11:[11700,'LRO NAC · 静海',lro+'APOLLO11',moon],
 jezero:[1510,'MRO CTX · 杰泽罗',page+'mars_2020_science_investigation_ctx_dem_mosaic',mars],
 'jezero-hirise':[22400,'HiRISE · 杰泽罗',page+'mars_2020_terrain_relative_navigation_hirise_dtm_mosaic',mars],
 tenzing:[38,'新视野号 · LORRI / MVIC',page+'pluto_new_horizons_lorri_mvic_global_dem_300m','NASA / JHUAPL / SwRI · LPI · P. Schenk et al. · USGS']
};
export const terrainSites=new Map(zones.map(z=>{
 const [zoom,source,link,credit]=records[z.id];return [z.id,{...z,zoom,source,link,credit}];
}));
export function readHeights(data,z){
 if(data.byteLength!==2*z.n*z.n)throw Error('Invalid DEM window');
 const raw=new DataView(data),values=new Uint16Array(z.n*z.n),rgba=new Uint8Array(4*values.length);
 for(let row=0,i=0;row<z.n;row++){
   let v=0;
   for(let col=0;col<z.n;col++,i++){
     v=(v+raw.getUint16(2*i,true))&65535;
     values[i]=v;rgba[i*4]=v>>>8;rgba[i*4+1]=v&255;rgba[i*4+3]=v?255:0;
   }
 }
 return {values,rgba,n:z.n};
}
export function elevation(map,z,x,y){
 const X=x*map.n-.5,Y=y*map.n-.5;
 const a=Math.floor(X),b=Math.floor(Y),u=X-a,v=Y-b;
 if(a<0||b<0||a>=map.n-1||b>=map.n-1)return;
 const at=b*map.n+a,d=map.values,m=at+map.n;
 if(!d[at]||!d[at+1]||!d[m]||!d[m+1])return;
 return z.base+z.step*((d[at]*(1-u)+d[at+1]*u)*(1-v)+(d[m]*(1-u)+d[m+1]*u)*v);
}
const offset=(z,lon,lat)=>[.5+wrap(lon-z.lon)/z.sx,.5+(z.lat-lat)/z.sy];
export function zoneAt(id,lon,lat,zoom,inset=.15){
 let best;
 for(const z of terrainSites.values()){
   if(z.body!==id)continue;
   const [x,y]=offset(z,lon,lat);
   if(Math.min(x,y,1-x,1-y)<inset)continue;
   if(!best||Math.abs(Math.log(z.zoom/zoom))<Math.abs(Math.log(best.zoom/zoom)))best=z;
 }
 return best;
}
// Local metric for a longitude or latitude interval of pi radians.
// The Moon and spacecraft maps use planetocentric coordinates.
export function metric(def,lat){
 const a=def.radius*1000,phi=lat*D,s=Math.sin(phi),c=Math.cos(phi);
 const e=1-def.k*def.k;
 if(def.graphic){
   const d=Math.sqrt(1-e*s*s);
   return [Math.PI*a*c/d,Math.PI*a*(1-e)/(d**3)];
 }
 const r=a/Math.sqrt(1+e*s*s/(1-e));
 return [Math.PI*r*c,Math.PI*r];
}
// Bound the tilted frustum by the measured rectangle, including its
// lowest possible elevation. In particular portrait screens must not
// look through the far edge of a narrow lunar DTM.
export function tiltLimit(p,zone,goal,x,y,mx,my,focus,range,roll){
 const a=Math.cos(roll),b=Math.sin(roll);
 const spanX=zone.sx*mx/180,spanY=zone.sy*my/180;
 const left=spanX*(x-.016),right=spanX*(1-x-.016);
 const bottom=spanY*(1-y-.016),top=spanY*(y-.016);
 const check=angle=>{
   const s=Math.sin(angle),c=Math.cos(angle);
   for(const v of [zone.base,Math.min(zone.peak,focus+range*c*.99)]){
     for(const j of [-1,1]){
       const sy=(p.cy-(j<0?p.h:0))/p.focal,d=c-s*sy;
       if(d<.09)return false;
       const distance=(range*c-(v-focus))/d;
       const Y=-s*range+distance*(s+sy*c);
       for(const i of [-1,1]){
         const X=distance*i*p.w/(2*p.focal);
         const E=X*a-Y*b,N=X*b+Y*a;
         if(E>right||-E>left||N>top||-N>bottom)return false;
       }
     }
   }
   return true;
 };
 if(check(goal))return goal;
 let low=0,high=goal;
 for(let i=0;i<11;i++){
   const m=.5*(low+high);
   if(check(m))low=m;else high=m;
 }
 return low;
}
export class Relief{
 constructor(request){
   this.request=request;this.maps=new Map();this.gpu=true;
 }
 get enabled(){return this.gpu&&typeof DecompressionStream==='function'}
 load(z){
   if(!z||!this.enabled)return;
   let row=this.maps.get(z);
   if(row){this.maps.delete(z);this.maps.set(z,row);return row}
   row={};this.maps.set(z,row);
   const read=async small=>{
     const url=asset('planets/'+(small?'fast/':'relief/')+z.id+'.bin');
     const r=await fetch(url,{credentials:'same-origin',priority:'high'});
     if(!r.ok)throw Error('DEM');
     const stream=r.body.pipeThrough(new DecompressionStream('gzip'));
     return readHeights(await new Response(stream).arrayBuffer(),small?{n:z.n/4}:z);
   };
   // The offline package has the complete grid available locally.
   if(location.protocol!=='file:')read(true).then(map=>{
     if(row.map)return;
     row.coarse=row.map=map;row.at=performance.now();this.request();
   }).catch(()=>{});
   row.done=read(false).then(map=>{
     row.map=map;row.fullAt=performance.now();row.at??=row.fullAt;
   }).catch(()=>{row.error=true}).finally(this.request);
   if(this.maps.size>3)this.maps.delete(this.maps.keys().next().value);
   return row;
 }
 apply(p,now,reduced){
   if(!this.enabled||p.zoom<4)return;
   const [lon,lat]=p.center,st=p.state;
   const z=p.zone=zoneAt(p.def.id,lon,lat,p.zoom);
   if(!z)return;
   const row=st.pitch||st.angle?this.load(z):this.maps.get(z);
   if(!row?.map){
     if(row?.error){p.demError=true;st.pitch=st.angle=0}
     else p.demReading=!!row;
     return;
   }
   const [x,y]=offset(z,lon,lat);
   let focus=elevation(row.map,z,x,y);
   const first=!row.fullAt;
   if(!Number.isFinite(focus)){
     if(first&&!row.error){p.demReading=true;return}
     p.demError=true;st.pitch=st.angle=0;return;
   }
   p.previewDEM=first;
   if(row.error)p.demPartial=true;
   const coarse=row.coarse;
   const detail=first||!coarse||reduced?1:blend(0,420,now-row.fullAt);
   if(detail<1){
     const low=elevation(coarse,z,x,y);
     if(Number.isFinite(low))focus=low+(focus-low)*detail;
     this.request();
   }else if(!first)row.coarse=null;
   p.elevation=focus;
   if(!st.angle)return;
   const [mx,my]=metric(p.def,lat);
   const range=p.height*p.def.radius*1000;
   const reach=Math.min(Math.min(x,1-x)*z.sx*mx/180,Math.min(y,1-y)*z.sy*my/180);
   const near=blend(.41,.99,reach/range);
   const fade=reduced?1:blend(0,495,now-row.at);
   if(fade<1)this.request();
   const roll=attitude(p,p.def)[2]*D;
   const angle=tiltLimit(p,z,D*st.angle*fade*near,x,y,mx,my,focus,range,roll);
   if(angle<.0001)return;
   p.terrain={z,map:row.map,coarse:detail<1?coarse:null,detail,x,y,focus,range,angle,roll,mx,my,
      strength:blend(0,.45,angle),ca:Math.cos(roll),sa:Math.sin(roll)};
 }
}
