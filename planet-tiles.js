// Requests are bounded to the visible camera footprint and two scales.
// Coordinates in this file are GIS longitude/latitude, not Web Mercator.
import {clamp,blend} from './atlas.js';
import {coordinates,ground,wrap} from './planet-math.js';
import {closeups} from './planet-data.js';
export const COLS=11,ROWS=9,SLOTS=COLS*ROWS;
const wmts=(body,layer,format='jpg')=>(z,x,y)=>
 'https://trek.nasa.gov/tiles/'+body+'/EQ/'+layer+'/1.0.0/default/default028mm/'+z+'/'+y+'/'+x+'.'+format;
const wms=(id,layers)=>(z,x,y)=>{
 const d=180/(2**z),west=-180+x*d,north=90-y*d;
 return 'https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/'+id+'/'+id+'_simp_cyl.map&SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&LAYERS='+layers+
 '&STYLES=&FORMAT=image/png&TRANSPARENT=TRUE&BBOX='+[west,north-d,west+d,north].join(',')+'&WIDTH=512&HEIGHT=512';
};
export const sets={
 earth:{max:13,src:(z,x,y)=>'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless/default/WGS84/'+z+'/'+y+'/'+x+'.jpg',bounds:[-180,-58,180,83]},
 moon:{max:8,src:wmts('Moon','LRO_WAC_Mosaic_Global_303ppd_v02')},
 apollo:{family:'nac',min:9,max:15,src:wmts('Moon','A11_60x60km.eq','png'),bounds:[22.4806483,-.3193414,24.459338,1.6593483]},
 ce2:{min:9,max:11,src:wmts('Moon','CE2_GRAS_DOM_07m'),bounds:[-180,-90,180,83.2842941]},
 change4:{min:9,max:15,src:wmts('Moon','LRO_NAC_Mosaic_50cmpp_VonKarman_v2','png'),bounds:[171.4493162,-48.9293994,179.9242867,-42.0188174]},
 tycho:{min:9,max:14,src:wmts('Moon','LRO_NAC_Mosaic_43S349E_50cmp','png'),bounds:[-12.10517,-43.6431726,-10.3007028,-42.3234729]},
 mars:{max:7,src:wmts('Mars','Mars_Viking_MDIM21_ClrMosaic_global_232m')},
 ctx:{size:512,min:7,max:12,src:(z,x,y)=>'https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer/tile/'+z+'/'+y+'/'+x,bounds:[-180,-88,180,88]},
 curiosity:{min:14,max:16,src:wmts('Mars','curiosity_hirise_mosaic','png'),bounds:[137.1224669,-4.9254743,137.7298129,-4.2489588]},
 hirise:{min:14,max:17,src:wmts('Mars','JEZ_hirise_soc_006_orthoMosaic_25cm_Eqc_latTs0_lon0_first_dd','png'),
  bounds:[77.2229331,18.3067994,77.583964,18.669315]},
 mercury:{max:7,src:wmts('Mercury','Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m')},
 pluto:{size:512,max:5,src:wms('pluto','NEWHORIZONS_PLUTO_MOSAIC')},
 venus:{size:512,max:9,src:wms('venus','MAGELLAN_RightLook,MAGELLAN'),bounds:[-180,-80,180,85]}
};
for(const [id,s] of Object.entries(sets)){
 s.id=id;s.size??=256;s.min??=s.size===512?3:4;
 s.source=closeups[s.family||id];s.bounds??=[-180,-90,180,90];
}
const inside=(s,x,y)=>x>=s.bounds[0]&&y>=s.bounds[1]&&x<=s.bounds[2]&&y<=s.bounds[3];
export function groupAt(id,x,y,pixels){
 const test=key=>inside(sets[key],x,y)&&pixels>=sets[key].size*2**(sets[key].min-.49);
 if(id==='moon')for(const key of ['apollo','change4','tycho','ce2'])if(test(key))return sets[key];
 if(id==='mars')for(const key of ['hirise','curiosity','ctx'])if(test(key))return sets[key];
 if(sets[id]&&inside(sets[id],x,y))return sets[id];
}
export const mod=(x,n)=>(x%n+n)%n;
export function pointAt(lon,lat,n){
 return [mod((lon+180)*n/180,2*n),clamp((90-lat)*n/180,0,n-1e-7)];
}
const tag=(group,z,x,y)=>group.id+'/'+z+'/'+x+'/'+y;
export function levelFor(p){
 const [x,y]=coordinates(p.n,p.def.k,p.def.graphic);
 // Project the viewport onto the local east and north axes. Allow for
 // longitude convergence and roll so a portrait viewport turned sideways
 // does not run off the texture grid. A very small pole cap is singular.
 const c=Math.max(.075,Math.cos(y*Math.PI/180));
 const a=Math.abs(p.r[2])/c,b=Math.abs(p.u[2])/c;
 const wide=Math.max(p.w*.65,b*p.w+a*p.h),tall=Math.max(p.h*.65,a*p.w+b*p.h);
 const tilt=p.terrain?1-.23*Math.sin(p.terrain.angle):1;
 const scale=Math.min(1.53,1320/Math.max(p.w,p.h),1680*c/wide,1310/tall)*tilt;
 const desired=Math.PI*p.ppm*scale;
 const group=groupAt(p.def.id,x,y,desired);
 if(!group||p.zoom<(p.def.id==='pluto'?3.25:2.1)||desired<2520)return;
 const z=clamp(Math.floor(Math.log2(desired/group.size)+.48),group.min,group.max);
 return {group,z,n:2**z,k:group.id+'/'+z};
}
// The tilt changes the footprint, especially along the far edge. Estimate
// the footprint at target elevation. Higher peaks and depressions keep
// their registered lower-resolution image until the next detail level.
export function footprint(p,x,y){
 const g=p.terrain;
 if(!g)return ground(p,x,y);
 const sx=(x-p.cx)/p.focal,sy=(p.cy-y)/p.focal;
 const c=Math.cos(g.angle),s=Math.sin(g.angle);
 const d=g.range*c/Math.max(.083,c-sy*s);
 const X=d*sx,Y=d*(s+sy*c)-s*g.range;
 return [wrap(p.center[0]+(X*g.ca-Y*g.sa)*180/g.mx),p.center[1]+(X*g.sa+Y*g.ca)*180/g.my];
}
export function coveredBy(p,cut){
 if(!cut||cut.alpha<.999||cut.dist>.35)return false;
 for(const x of [0,p.w])for(const y of [0,p.h]){
   const ll=footprint(p,x,y);
   if(!ll)return false;
   const u=cut.x+wrap(ll[0]-p.center[0])/180*cut.sx;
   const v=cut.y+(p.center[1]-ll[1])/180*cut.sy;
   if(Math.max(Math.abs(u-.5),Math.abs(v-.5))>.36)return false;
 }
 return true;
}
// Sparse ray samples find the actual (curved) footprint, even if it
// straddles longitude 180. Ignore the far side, idle frames and blank sky.
export function layout(p,level){
 const {group,z,n}=level;
 const coords=coordinates(p.n,p.def.k,p.def.graphic);
 const [fx,fy]=pointAt(...coords,n),ox=Math.floor(fx)-5,oy=Math.floor(fy)-4;
 const d=180/n,cells=new Map();
 const add=(lon,lat)=>{
   const [x,y]=pointAt(lon,lat,n);
   const tx=Math.floor(x),ty=Math.floor(y);
   const a=mod(tx-ox,2*n),b=ty-oy;
   if(a>=COLS||b<0||b>=ROWS)return;
   const index=a+b*COLS;if(cells.has(index))return;
   const [l,s,r,t]=group.bounds,west=tx*d-180,north=90-ty*d;
   if(west>=r||west+d<=l||north-d>=t||north<=s)return;
   const score=Math.hypot(ox+a+.5-fx,ty+.5-fy);
   cells.set(index,{key:tag(group,z,tx,ty),x:tx,y:ty,z,group,index,score});
 };
 add(...coords);
 const cols=Math.min(23,Math.max(11,Math.ceil(p.w/103))),rows=Math.min(21,Math.max(10,Math.ceil(p.h/103)));
 for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
   const ll=footprint(p,j*(p.w+40)/cols-20,i*(p.h+40)/rows-20);
   if(ll)add(...ll);
 }
 const jobs=[...cells.values()].sort((a,b)=>a.score-b.score);
 return {...level,ox,oy,jobs,center:tag(group,z,Math.floor(fx),Math.floor(fy))};
}
// When a link opens between the saved landmarks, a few tiles at a
// wider scale keep the whole area visible during the finer requests.
// Use exactly the same service/layer, projections and coverage bounds.
export function overviewFor(p,level){
 const {group}=level;
 if(level.z<group.min+2||p.zoom<22)return;
 let best;
 for(let z=Math.max(group.min,level.z-3);z>=Math.max(group.min,level.z-4);z--){
   const wide=layout(p,{group,z,n:2**z,k:group.id+'/'+z,overview:true,forKey:level.k});
   if(wide.jobs.length&&wide.jobs.length<(best?.jobs.length??5))best=wide;
   if(best?.jobs.length<=2)break;
 }
 return best;
}
async function loadTile(job,signal){
 const {group:g,z,x,y}=job;
 const r=await fetch(g.src(z,x,y),{credentials:'omit',mode:'cors',signal,referrerPolicy:'no-referrer'});
 if(!r.ok){
   const e=Error('tile '+r.status);
   e.temporary=[408,500,502,503,504].includes(r.status)&&!r.headers.has('Retry-After');
   throw e;
 }
 if(!/^image\/(jpeg|jpg|png|webp)/.test(r.headers.get('Content-Type')||''))throw Error('tile');
 const b=await r.blob();
 if(b.size>2350000||signal.aborted)throw Error('size');
 let bitmap;
 if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(b,{premultiplyAlpha:'none'});
 else{
   const url=URL.createObjectURL(b);
   try{bitmap=new Image();bitmap.src=url;await bitmap.decode()}finally{URL.revokeObjectURL(url)}
 }
 if(bitmap.width!==g.size||bitmap.height!==g.size||signal.aborted){bitmap.close?.();throw Error('decode')}
 return bitmap;
}
export class SurfaceTiles{
 constructor(invalidate){
   this.request=invalidate;
   this.store=new Map();this.failed=new Map();this.waiting=new Map();this.plan=[];
 }
 clear(evict=false){
   this.plan=[];clearTimeout(this.timer);this.wanted=null;this.front=this.old=null;
   for(const item of this.waiting.values())item.abort();
   this.waiting.clear();this.busy=false;this.issue=false;
   if(evict){for(const v of this.store.values())v.img.close?.();this.store.clear()}
 }
 retry(){this.failed.clear();this.wanted=null;this.request()}
 update(p,stable,now){
   const level=levelFor(p);
   const cut=p.patches?.at(-1);
   const supplied=level&&cut&&(cut.priority||cut.group.id===level.group.id&&cut.z>=level.z||
     cut.group.id==='hirise'&&level.group.id==='ctx'&&cut.z>level.z)&&coveredBy(p,cut);
   const arriving=p.incoming&&coveredBy(p,p.incoming);
   if(!level||supplied||arriving){
     if(supplied){p.patches=[cut];p.live=cut.group}
     if(this.front||this.wanted)this.clear();
     return;
   }
   const key=level.k;
   if(!this.front||key!==this.front.k){
     if(this.front?.jobs.some(j=>this.store.has(j.key)))this.old=this.front;
     this.front=level;
     if(this.old?.k===key)this.old=null;
   }
   const a=this.front=layout(p,level);
   if(this.old)this.old=layout(p,this.old);
   const hasPrevious=this.old&&!this.old.overview&&this.store.has(this.old.center);
   if(!hasPrevious&&!p.patches?.some(c=>coveredBy(p,c))&&
       (this.old?.overview||!this.store.has(a.center))){
     const wide=this.old?.overview&&this.old.forKey===a.k&&this.old.jobs.length<=4?
       this.old:overviewFor(p,a);
     if(wide)this.old=wide;
   }
   const keep=new Set(a.jobs.map(j=>j.key));
   if(this.old)for(const {key} of this.old.jobs)keep.add(key);
   this.pinned=keep;
   let pending=0,errors=0;
   const visible=[];
   for(const layer of [this.old,a]){
     if(!layer)continue;
     const loaded=[];
     for(const job of layer.jobs){
       const tile=this.store.get(job.key);
       if(tile){
         this.store.delete(job.key);this.store.set(job.key,tile);
         const alpha=blend(0,378,now-tile.since);
         if(alpha<1)this.request();
         loaded.push({job,tile,alpha});
       }else if(layer===a){
         if(this.failed.get(job.key)>now)errors++;else pending++;
       }
     }
     if(loaded.length)visible.push({...layer,loaded});
   }
   p.layers=visible;
   const central=visible.slice().reverse().find(l=>this.store.has(l.center));
   if(central)p.live=central.group;
   this.busy=pending>0;this.issue=!!errors;
   const signature=key+':'+a.jobs.map(j=>j.key).join('|');
   if(this.wanted!==signature||this.stable!==stable||stable&&pending&&!this.timer&&!this.plan.length&&!this.waiting.size){
     this.wanted=signature;this.stable=stable;
     clearTimeout(this.timer);this.plan=[];
     for(const [key,ctrl] of this.waiting)if(!keep.has(key))ctrl.abort();
     this.timer=0;
     if(stable&&pending)this.timer=setTimeout(()=>{
       this.timer=0;
       // Start one centre tile immediately, alongside a bounded overview.
       const mid=this.old?.overview?this.old.jobs:[];
       this.plan=mid.length?[a.jobs[0],...mid,...a.jobs.slice(1)]:a.jobs.slice();
       this.pump();
     },95);
   }
 }
 pump(){
   const pending=this.waiting;
   while(this.plan.length&&pending.size<(this.front?.group.size===512?3:5)){
     const job=this.plan.shift(),key=job.key;
     if(this.store.has(key)||pending.has(key)||this.failed.get(key)>performance.now())continue;
     const ctrl=new AbortController();
     pending.set(key,ctrl);
     const timer=setTimeout(()=>{ctrl.timedOut=true;ctrl.abort()},13500);
     loadTile(job,ctrl.signal).then(img=>{
       if(ctrl.signal.aborted||!this.pinned?.has(key)){img.close?.();return}
       this.store.set(key,{img,since:performance.now()});
       let area=0;
       for(const [k,tile] of [...this.store.entries()].reverse()){
         area+=tile.img.width**2;
         if(area>11e6&&!this.pinned.has(k)){tile.img.close?.();this.store.delete(k)}
       }
     }).catch(error=>{
       if(!ctrl.signal.aborted||ctrl.timedOut){
         // One attempt at the back of the visible queue for a transient
         // failure. Don't retry bad coordinates, rate limits or invalid data.
         if(!job.retried&&(ctrl.timedOut||error?.temporary||error?.name==='TypeError')&&
             this.front&&this.waiting.get(key)===ctrl&&this.pinned.has(key)){
           this.plan.push({...job,retried:true});return;
         }
         this.failed.set(key,performance.now()+55000);
         if(this.failed.size>150)this.failed.delete(this.failed.keys().next().value);
       }
     }).finally(()=>{
       clearTimeout(timer);if(pending.get(key)===ctrl)pending.delete(key);
       this.request();this.pump();
     });
   }
 }
}
