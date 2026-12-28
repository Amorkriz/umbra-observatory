// Display two visible scales. Targeted descents prefetch a small pyramid.
// Requests use geographic tiles or the native GIBS polar stereographic grid.
import {clamp,blend} from './atlas.js';
import {coordinates,face,ground,lens,wrap} from './planet-math.js';
import {destination} from './ground-flight.js';
import {closeups} from './planet-data.js';
export const COLS=11,ROWS=9,SLOTS=COLS*ROWS;
const wmts=(body,layer,format='jpg')=>(z,x,y)=>
 'https://trek.nasa.gov/tiles/'+body+'/EQ/'+layer+'/1.0.0/default/default028mm/'+z+'/'+y+'/'+x+'.'+format;
const wms=(id,layers)=>(z,x,y)=>{
 const d=180/(2**z),west=-180+x*d,north=90-y*d;
 return 'https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/'+id+'/'+id+'_simp_cyl.map&SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&LAYERS='+layers+
 '&STYLES=&FORMAT=image/png&TRANSPARENT=TRUE&BBOX='+[west,north-d,west+d,north].join(',')+'&WIDTH=512&HEIGHT=512';
};
const polar=(sign,code,date)=>({
 size:512,min:1,max:5,polar:sign,
 src:(z,x,y)=>'https://gibs.earthdata.nasa.gov/wmts/epsg'+code+'/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/'+date+'/250m/'+z+'/'+y+'/'+x+'.jpeg'
});
// EPSG:3413 / EPSG:3031, WGS84. The positive sign points north.
// The pole is exactly at the intersection of the centre four tiles.
export function stereographic(lon,lat,n,sign){
 const e=.08181919084262149,b=sign*lat*Math.PI/180;
 const l=(lon+(sign>0?45:0))*Math.PI/180;
 const es=e*Math.sin(b);
 const t=Math.tan(Math.PI/4-b*.5)/(((1-es)/(1+es))**(e*.5));
 const r=t*(sign>0?2.939793869114895:2.9486170335912374);
 return [n*(1+r*Math.sin(l)),n*(1+sign*r*Math.cos(l))];
}
export const sets={
 arctic:polar(1,3413,'2025-06-21'),
 antarctic:polar(-1,3031,'2025-12-21'),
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
 if(id==='earth'&&(y< -58||y>83))return y>0?sets.arctic:sets.antarctic;
 if(id==='moon')for(const key of ['apollo','change4','tycho','ce2'])if(test(key))return sets[key];
 if(id==='mars')for(const key of ['hirise','curiosity','ctx'])if(test(key))return sets[key];
 if(sets[id]&&inside(sets[id],x,y))return sets[id];
}
export const mod=(x,n)=>(x%n+n)%n;
export function pointAt(lon,lat,n,group){
 if(group?.polar)return stereographic(lon,lat,n,group.polar);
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
 let desired=Math.PI*p.ppm*scale;
 const group=groupAt(p.def.id,x,y,desired);
 if(!group||p.zoom<(p.def.id==='pluto'?3.25:2.1)||desired<2520)return;
 if(group.polar)desired=4194304/(p.def.radius*1000)*p.ppm*Math.min(1.34,1520/Math.max(p.h,p.w));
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
 const d=(g.agl??g.range*c)/Math.max(.055,c-sy*s);
 const X=d*sx,Y=d*(s+sy*c)-(g.eyeBack??s*g.range);
 if(p.mesh)return destination(p,X*g.ca-Y*g.sa,X*g.sa+Y*g.ca);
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
 const [fx,fy]=pointAt(...coords,n,group),ox=Math.floor(fx)-5,oy=Math.floor(fy)-4;
 const d=180/n,cells=new Map();
 const add=(lon,lat)=>{
   const [x,y]=pointAt(lon,lat,n,group);
   if(group.polar&&(x<0||x>=2*n||y<0||y>=2*n))return;
   const tx=Math.floor(x),ty=Math.floor(y);
   const a=group.polar?tx-ox:mod(tx-ox,2*n),b=ty-oy;
   if(a<0||a>=COLS||b<0||b>=ROWS)return;
   const index=a+b*COLS;if(cells.has(index))return;
   const [l,s,r,t]=group.bounds,west=tx*d-180,north=90-ty*d;
   if(!group.polar&&(west>=r||west+d<=l||north-d>=t||north<=s))return;
   const score=Math.hypot(ox+a+.5-fx,ty+.5-fy);
   cells.set(index,{key:tag(group,z,tx,ty),x:tx,y:ty,z,group,index,score});
 };
 add(...coords);
 const cols=Math.min(23,Math.max(11,Math.ceil(p.w/103))),rows=Math.min(21,Math.max(10,Math.ceil(p.h/103)));
 for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
   const ll=footprint(p,j*(p.w+40)/cols-20,i*(p.h+40)/rows-20);
   if(ll)add(...ll);
 }
 // Deep flights see a fan of terrain ahead of the nadir. Include entire
 // tiles between the sampled rays and a margin for motion and steep walls.
 if(group.polar){
   const lead=p.mesh?Math.max(0,p.terrain.agl/(4194304/n)):0;
   const reach=Math.min(3,Math.max(.075,lead));
   for(let j=0;j<ROWS;j++)for(let i=0;i<COLS;i++){
     const x=ox+i,y=oy+j,index=i+j*COLS;
     if(cells.has(index)||x<0||x>=2*n||y<0||y>=2*n)continue;
     if(Math.hypot(clamp(fx,x,x+1)-fx,clamp(fy,y,y+1)-fy)>reach)continue;
     const score=Math.hypot(x+.5-fx,y+.5-fy);
     cells.set(index,{key:tag(group,z,x,y),x,y,z,group,index,score});
   }
 }else if(p.mesh){
   const g=p.terrain,tilt=Math.sin(g.angle);
   const width=Math.max(1,g.mx/n),height=g.my/n;
   const half=.56*Math.hypot(width,height);
   const k=p.w*.56/p.focal;
   for(let j=0;j<ROWS;j++)for(let i=0;i<COLS;i++){
     const ex=(ox+i+.5-fx)*width,ny=(fy-oy-j-.5)*height;
     const fwd=ny*g.ca-ex*g.sa,side=ex*g.ca+ny*g.sa;
     const depth=(fwd+g.eyeBack)*tilt+g.agl*Math.cos(g.angle);
     const margin=half*(level.overview?.94:1.1);
     if(depth+margin<0||Math.abs(side)>Math.max(0,depth)*k+margin+g.agl*.3||
        fwd<-(1.18-tilt)*g.range-margin)continue;
     if(Math.hypot(ex,ny)>4.25*height+margin)continue;
     const index=i+j*COLS;
     if(!cells.has(index))add(-180+(ox+i+.5)*d,90-(oy+j+.5)*d);
   }
   for(const job of cells.values()){
     const ex=(ox+job.index%COLS+.5-fx)*width,ny=(fy-job.y-.5)*height;
     const fwd=ny*g.ca-ex*g.sa,side=ex*g.ca+ny*g.sa;
     job.score=(Math.hypot(fwd,side)-.47*tilt*fwd+.34*Math.abs(side))/height;
     if(job.index===4*COLS+5)job.score=-1;
   }
 }
 const jobs=[...cells.values()].sort((a,b)=>a.score-b.score);
 if(p.mesh)jobs.length=Math.min(jobs.length,level.overview?11:group.size===512?22:25);
 return {...level,ox,oy,jobs,center:tag(group,z,Math.floor(fx),Math.floor(fy))};
}
// When a link opens between the saved landmarks, a few tiles at a
// wider scale keep the whole area visible during the finer requests.
// Use exactly the same service/layer, projections and coverage bounds.
export function overviewFor(p,level){
 const {group}=level;
 if(p.mesh){
   let family=group;
   if(group===sets.hirise||group===sets.curiosity)family=sets.ctx;
   if([sets.tycho,sets.apollo,sets.change4].includes(group))family=sets.ce2;
   if(group===sets.ce2&&level.z===group.min)family=sets.moon;
   const z=Math.min(family.max,Math.max(family.min,level.z-3));
   if(z>=level.z)return;
   return layout(p,{group:family,z,n:2**z,k:family.id+'/'+z,overview:true,forKey:level.k});
 }
 if(level.z<group.min+2||p.zoom<22)return;
 let best;
 for(let z=Math.max(group.min,level.z-3);z>=Math.max(group.min,level.z-4);z--){
   const wide=layout(p,{group,z,n:2**z,k:group.id+'/'+z,overview:true,forKey:level.k});
   if(wide.jobs.length&&wide.jobs.length<(best?.jobs.length??5))best=wide;
   if(best?.jobs.length<=2)break;
 }
 return best;
}
// A right-click from orbit specifies the landing point before the first
// frame of the descent. Retrieve a small pyramid around that point instead
// of issuing new requests for every intermediate frame along the great arc.
export function approachPlan(p,lon,lat,zoom){
 if(zoom<14||zoom<p.zoom*1.7)return [];
 const axes=face(p.def,[lon,lat]);
 const levels=new Map();
 for(let z=Math.max(p.zoom,9);;z=Math.min(zoom,z*5.1)){
   const q=lens(p.def,axes,p.w,p.h,z);q.center=[lon,lat];
   const level=levelFor(q);
   if(level&&!levels.has(level.k)){
     const view=layout(q,level);
     if(view.jobs.length)levels.set(level.k,{...level,jobs:view.jobs.slice(0,4)});
   }
   if(z>=zoom)break;
 }
 return Array.from(levels.values()).slice(-5);
}
// A handful of CTX JPEGs are truncated even on HTTP 200. Never texture
// the surface with the decoder's grey padding. Use the same geographic
// quadrant of an observed parent image and keep its lower resolution.
async function decodeRaster(blob,group){
 if(group===sets.ctx&&blob.type.includes('jpeg')){
   const tail=new Uint8Array(await blob.slice(-2).arrayBuffer());
   if(tail[0]!==255||tail[1]!==217)throw Error('Truncated CTX');
 }
 if(typeof createImageBitmap==='function')return createImageBitmap(blob,{premultiplyAlpha:'none'});
 const url=URL.createObjectURL(blob);
 try{
   const img=new Image();img.src=url;await img.decode();return img;
 }finally{URL.revokeObjectURL(url)}
}
async function loadTile(job,signal,depth=0){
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
 try{bitmap=await decodeRaster(b,g)}catch(e){
   if(signal.aborted||g!==sets.ctx||z<=g.min||depth>=2)throw e;
   const parent=await loadTile({group:g,z:z-1,x:Math.floor(x/2),y:Math.floor(y/2)},signal,depth+1);
   const n=g.size,d=n/2;
   bitmap=document.createElement('canvas');bitmap.width=bitmap.height=n;
   bitmap.getContext('2d').drawImage(parent,(x%2)*d,(y%2)*d,d,d,0,0,n,n);
   bitmap.coarser=1+(parent.coarser||0);
   parent.close?.();
 }
 if(bitmap.width!==g.size||bitmap.height!==g.size||signal.aborted){bitmap.close?.();throw Error('decode')}
 return bitmap;
}
export class SurfaceTiles{
 constructor(invalidate){
   this.request=invalidate;
   this.store=new Map();this.failed=new Map();this.waiting=new Map();this.plan=[];
 }
 remember(key,img){
   if(this.store.has(key)){img.close?.();return}
   this.store.set(key,{img,since:performance.now()});
   let area=0;
   for(const [k,tile] of [...this.store.entries()].reverse()){
     area+=tile.img.width**2;
     if(area>11e6&&!this.pinned?.has(k)){tile.img.close?.();this.store.delete(k)}
   }
 }
 cancelApproach(){
   const a=this.approach;
   if(!a)return;
   this.approach=null;clearTimeout(a.timer);a.ctrl.abort();
 }
 anticipate(p,lon,lat,zoom){
   this.cancelApproach();
   const stages=approachPlan(p,lon,lat,zoom);
   if(!stages.length)return;
   const ctrl=new AbortController();
   const a=this.approach={stages,ctrl,body:p.def.id,inflight:new Set()};
   const jobs=stages.flatMap(l=>l.jobs.slice(0,2)).concat(stages.flatMap(l=>l.jobs.slice(2)));
   const next=async()=>{
     while(jobs.length&&!ctrl.signal.aborted){
       const job=jobs.shift(),k=job.key;
       if(this.store.has(k)||this.waiting.has(k)||this.failed.get(k)>performance.now())continue;
       a.inflight.add(k);
       try{
         const img=await loadTile(job,ctrl.signal);
         if(ctrl.signal.aborted)img.close?.();else this.remember(k,img);
       }catch{
         // The regular loader retries a failed speculative request at rest.
       }finally{a.inflight.delete(k);this.request()}
     }
   };
   a.timer=setTimeout(()=>{if(a===this.approach)this.cancelApproach()},9200);
   for(let j=0;j<3;j++)next();
 }
 clear(evict=false){
   if(evict)this.cancelApproach();
   this.plan=[];clearTimeout(this.timer);this.wanted=null;this.front=this.old=null;
   for(const item of this.waiting.values())item.abort();
   this.waiting.clear();this.busy=false;this.issue=false;
   if(evict){for(const v of this.store.values())v.img.close?.();this.store.clear()}
 }
 retry(){this.failed.clear();this.wanted=null;this.request()}
 update(p,stable,now,online=true){
   if(!online&&this.wanted)this.clear();
   if(this.approach&&(!online||this.approach.body!==p.def.id))this.cancelApproach();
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
   if(p.mesh){
     const wide=this.old?.overview&&this.old.forKey===a.k?this.old:overviewFor(p,a);
     if(wide)this.old=wide;
   }else if(!hasPrevious&&!p.patches?.some(c=>coveredBy(p,c))&&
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
       }else if(online&&(layer===a||p.mesh&&layer.overview)){
         if(this.failed.get(job.key)>now)errors++;else pending++;
       }
     }
     if(loaded.length)visible.push({...layer,loaded});
   }
   // Changing from a sphere to a mesh changes the desired zoom. Bridge
   // it with a loaded wider map until the two regular layers cover here.
   while(this.approach&&visible.length<2){
     const fine=visible[0];
     const limit=fine?fine.n*fine.group.size:a.n*a.group.size*1.05;
     let bridge;
     for(const stage of this.approach.stages){
       if(stage.n*stage.group.size>=limit||stage.k===fine?.k)continue;
       const [x,y]=pointAt(...p.center,stage.n,stage.group);
       if(!this.store.has(tag(stage.group,stage.z,Math.floor(x),Math.floor(y))))continue;
       bridge=stage;
     }
     if(bridge){
       const group=layout(p,bridge),loaded=[];
       for(const job of group.jobs){
         const tile=this.store.get(job.key);
         if(tile)loaded.push({job,tile,alpha:blend(0,305,now-tile.since)});
       }
       if(loaded.length){
         visible.unshift({...group,loaded});continue;
       }
     }
     break;
   }
   p.layers=visible;
   const central=visible.slice().reverse().find(l=>this.store.has(l.center));
   if(central){
     p.live=central.group;
     p.coarser=this.store.get(central.center)?.img?.coarser||0;
   }
   this.busy=pending>0;this.issue=!!errors;
   if(!online)return;
   const signature=key+':'+Array.from(keep).join('|')+(p.mesh?'!':'');
   if(this.wanted!==signature||this.stable!==stable||stable&&pending&&!this.timer&&!this.plan.length&&!this.waiting.size){
     this.wanted=signature;this.stable=stable;
     clearTimeout(this.timer);this.plan=[];
     for(const [key,ctrl] of this.waiting)if(!keep.has(key))ctrl.abort();
     this.timer=0;
     const schedule=()=>{
       this.timer=0;
       // Start one centre tile immediately, alongside a bounded overview.
       const mid=this.old?.overview?this.old.jobs:[];
       this.plan=mid.length&&a.jobs.length?[a.jobs[0],...mid.slice(0,2),...a.jobs.slice(1,6),...mid.slice(2),...a.jobs.slice(6)]:a.jobs.slice();
       this.pump();
     };
     if(stable&&pending){
       if(p.mesh)schedule();else this.timer=setTimeout(schedule,95);
     }
   }
 }
 pump(){
   const pending=this.waiting;
   while(this.plan.length&&pending.size<(this.front?.group.size===512?3:5)){
     const job=this.plan.shift(),key=job.key;
     if(this.store.has(key)||pending.has(key)||this.approach?.inflight.has(key)||this.failed.get(key)>performance.now())continue;
     const ctrl=new AbortController();
     pending.set(key,ctrl);
     const timer=setTimeout(()=>{ctrl.timedOut=true;ctrl.abort()},13500);
     loadTile(job,ctrl.signal).then(img=>{
       if(ctrl.signal.aborted||!this.pinned?.has(key)){img.close?.();return}
       this.remember(key,img);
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
