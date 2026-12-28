import {asset,blend,clamp,cross,dot,mag,mix,norm} from './atlas.js';
import {connected} from './archive.js';
import {SurfaceTiles,sets} from './planet-tiles.js';
import {bodies} from './planet-data.js';
import {GroundStream} from './ground-stream.js';
import {profiles,groundFrame,pilotState,advance,steer,setHeight,pointOnGround} from './ground-flight.js';
import {Relief,terrainSites,zoneAt} from './terrain.js';
import {maxAt,RegionCache} from './planet-regions.js';
import {face,interpolate,attitude,turn,coordinates,drag,pin,lens,projectSpot,revise,trace} from './planet-math.js';
import {previews} from './planet-previews.js';
const delay=(img,src)=>new Promise((resolve,reject)=>{
 img.decoding='async';img.onload=()=>resolve(img);img.onerror=reject;img.src=src;
});
const log=Math.log10;
const fmt=(v,k=6)=>Number(v.toFixed(k));
const Z=[0,0,1];
const pad=z=>Math.max(z,.00001);
function newState(b,from=b.center){
 return {t:face(b,from),angle:0,pitch:0,full:false,showCloud:true};
}
function cameraHeight(cam,b,zoom){return cam.fit(b)-log(pad(zoom))}
export function surfaceLink(def,suffix,online=connected()){
 if(!def||!suffix)return;
 const [id,a,b,z,roll,angle]=suffix.split(',');
 const spot=def.spots.find(s=>s.id===id);
 const limit=maxAt(def,spot?.lon??+a,spot?.lat??+b,online);
 if(spot){
   const model=a==='3d'?terrainSites.get(spot.id):null;
   return {center:[spot.lon,spot.lat,0],zoom:clamp(model?.zoom||spot.zoom,1,limit),key:spot.id,pitch:model?49:0};
 }
 if(id==='photo')return {photo:true};
 if(id==='fly'&&profiles[def.id]){
   if(!a||!b||!z||![+a,+b,+z,+(roll||0),+(angle||0)].every(Number.isFinite)||
       Math.abs(+a)>180||Math.abs(+b)>90||Math.abs(+(roll||0))>360||+z<=0)return;
   const flight=pilotState(def.id,+z,+(angle||76),false,true);
   return {center:[+a,+b,-(+(roll||0))],zoom:Math.min(limit,profiles[def.id].approach),flight};
 }
 if(id!=='surface'||!a||!b||![+a,+b,+z,+(roll||0)].every(Number.isFinite)||Math.abs(+a)>360||Math.abs(+b)>90||Math.abs(+(roll||0))>360)return;
 return {center:[+a,+b,+(roll||0)],zoom:clamp(+z,1,limit),pitch:clamp(Number(angle)||0,0,59)};
}
export class PlanetView{
 constructor(camera,request){
   this.cam=camera;this.request=request;
   this.tiles=new SurfaceTiles(request);this.stream=new GroundStream(request);
   this.states=new Map();this.images=new Map();
   this.regions=new RegionCache(request);this.relief=new Relief(request);
 }
 enabled(o){return o?.kind==='planet'&&this.flat!==o.id&&!!bodies[o.id]}
 limit(o,spot){
   if(!this.enabled(o))return 0;
   const b=bodies[o.id],t=this.states.get(o.id)?.t;
   const [lon,lat]=spot?[spot.lon,spot.lat]:t?coordinates(t.n,b.k,b.graphic):b.center;
   return maxAt(b,lon,lat,connected());
 }
 state(o){
   if(!this.states.has(o.id))this.states.set(o.id,newState(bodies[o.id]));
   return this.states.get(o.id);
 }
 prepare(id,quick=false){
   if(!id)return;
   let rec=this.images.get(id);
   if(!rec){
     rec={};this.images.set(id,rec);
     const img=new Image();
     rec.smallDone=delay(img,previews[id]).then(()=>{rec.small=img;this.request()}).catch(()=>{});
   }
   if(quick||rec.loading||rec.full)return rec;
   rec.loading=true;
   rec.ready=(async()=>{
     const url=asset('planets/'+id+'.webp');
     if(typeof createImageBitmap==='function'&&location.protocol!=='file:'){
       try{
         const r=await fetch(url,{priority:'high'});if(!r.ok)throw Error('basemap');
         return await createImageBitmap(await r.blob());
       }catch{}
     }
     return delay(new Image(),url);
   })().then(img=>{
     rec.full=img;rec.since=performance.now();
     this.images.delete(id);this.images.set(id,rec);
     let size=0;
     for(const [k,row] of [...this.images].reverse()){
       if(row.full)size+=row.full.width*row.full.height;
       if(row.full&&k!==this.on&&size>26000000){row.full=null;row.ready=null}
     }
   }).catch(()=>{rec.error=true}).finally(()=>{rec.loading=false;this.request()});
   return rec;
 }
 preload(o){
   if(!this.enabled(o))return;
   const def=bodies[o.id],cold=this.arrival?.o===o,m=this.prepare(o.id,cold);
   if(cold)return {done:this.arrival.done};
   if(def.extra)this.prepare(def.extra);
   if(def.rings&&!this.rings){
     this.rings=fetch(asset('planets/saturn-rings.bin')).then(r=>r.arrayBuffer()).then(raw=>{
       if(raw.byteLength!==8192)throw Error('ring');
       this.ringFailed=false;this.ring=new Uint8Array(raw);this.request();
     }).catch(()=>{this.ringFailed=true;this.rings=null;this.request()});
   }
   return {done:m.ready||m.smallDone};
 }
 start(o,config){
   this.arrival?.release();this.halt();this.stop();this.flat=config?.photo?o.id:null;
   if(!this.enabled(o))return;
   const state=newState(bodies[o.id],config?.center);
   if(config?.flight&&this.relief.enabled){state.flight=config.flight;state.pitch=state.angle=config.flight.angle}
   state.spot=config?.key;this.states.set(o.id,state);
   let heights;
   if(config?.pitch&&this.relief.enabled){
     const zone=zoneAt(o.id,config.center[0],config.center[1],config.zoom);
     if(zone){state.pitch=config.pitch;heights=this.relief.load(zone).done}
     else if(profiles[o.id]&&config.zoom>=6)state.pitch=config.pitch
   }
   const map=config?.zoom>2.5&&this.regions.prefetch(bodies[o.id],config.center[0],config.center[1],config.zoom);
   if(map&&config.zoom>11&&location.protocol!=='file:'){
     // Direct surface URLs get their map and elevation before the full
     // global mosaic. A wider view or a slow server releases the queue.
     const entry=this.arrival={o};
     entry.done=new Promise(resolve=>{
       const release=entry.release=()=>{
         if(entry!==this.arrival)return;
         clearTimeout(entry.timer);this.arrival=null;
         this.preload(o);resolve();this.request();
       };
       entry.timer=setTimeout(release,11500);
       Promise.allSettled([map,heights]).then(release);
     });
   }
   this.preload(o);
   if(config?.zoom)return cameraHeight(this.cam,o,config.zoom);
 }
 stop(){
   this.tiles.cancelApproach();
   this.pin=this.rotor=this.arc=null;
   this.isDown=false;this.moved=false;
 }
 halt(){
   const state=this.current?.state;
   if(state?.flight){state.pitch=state.angle=0;state.flight=null}
 }
 cancel(keep=false){
   if(!keep)this.halt();
   this.destination=null;
   if(this.arc)this.cam.goal=this.cam.logSpan;
   this.stop();
 }
 inactive(){
   if(!this.current)return;
   this.halt();this.current=null;this.on=null;this.tiles.clear();this.stream.clear();this.stop();
 }
 address(o,zoom){
   const state=this.states.get(o.id),b=bodies[o.id];
   if(!b||!state)return o.id;
   if(!this.enabled(o))return o.id+'@photo';
   const [lon,lat,roll]=attitude(state.t,b);
   if(state.flight&&!state.flight.leaving){
     const f=state.flight;
     return [o.id+'@fly',fmt(lon),fmt(lat),fmt(f.target,1),fmt((-roll+360)%360,3),fmt(f.angle,2)].join(',');
   }
   return [o.id+'@surface',fmt(lon),fmt(lat),fmt(zoom??10**(this.cam.fit(o)-this.cam.logSpan),5),fmt(roll,4)].join(',')+(state.pitch?','+fmt(state.pitch,2):'');
 }
 down(){
   if(!this.current)return;
   this.cancel(true);this.isDown=true;this.lastMove=0;
 }
 up(reduced){
   this.isDown=false;
   if(reduced||performance.now()-this.lastMove>85)this.rotor=null;
   this.request();
 }
 pan(dx,dy,x,y,physical=false){
   const p=this.current;
   if(!p||p.zoom<.14)return false;
   const state=p.state;
   const source=state.t;
   if(state.flight){
     if(steer(state,dx,dy,p.w,p.h))this.request();
     return true;
   }
   if(state.pitch){
     state.t=turn(source,source.n,-dx*4.6/Math.max(350,Math.min(p.w,p.h)));
     state.angle=state.pitch=clamp(state.pitch+dy*.18,10,59);
     this.rotor=this.pin=null;this.request();return true;
   }
   if(!physical){x=p.cx+dx;y=p.cy+dy}
   this.arc=null;this.pin=null;state.spot=null;
   const t=state.t=drag(source,revise(p,source),x-dx,y-dy,x,y);
   const now=performance.now(),dt=clamp((now-this.lastMove)/1000,.008,.084);
   const motion=cross(source.n,t.n),s=mag(motion);
   if(physical&&s>1e-11&&this.lastMove){
      const rate=Math.min(2.44,Math.min(1200,Math.max(p.w,p.h))/p.ppm,Math.atan2(s,dot(source.n,t.n))/dt);
      this.rotor={axis:norm(motion),rate};
   }else this.rotor=null;
   this.lastMove=now;this.request();return true;
 }
 anchor(x,y){
   const p=this.current;
   this.arc=this.rotor=this.pin=null;
   if(!p||p.state.flight||p.state.pitch||p.zoom<.65||!Number.isFinite(x+y))return;
   const hit=trace(revise(p,p.state.t),x,y);
   if(hit)this.pin={hit,x,y};
   p.state.spot=null;
 }
 get pilot(){return this.current?.state.flight}
 leave(){
   const f=this.pilot;
   if(!f)return;
   if(f.leaving)return;
   const p=this.current,c=this.cam;
   // Keep pulling away when climbing out of cruise. Reframe the orbit
   // far enough away that levelling the lens never dives toward the ground.
   const R=p.def.radius*1000;
   const target=Math.min(p.zoom,this.limit(p.o),4.394*R/Math.max(1,2.05*f.alt));
   c.goal=c.logSpan=cameraHeight(c,p.o,Math.max(1,target));c.velocity=0;
   f.keys.clear();f.cruise=false;f.leaving=true;
   this.request();
 }
 changeHeight(delta){
   const f=this.pilot;
   if(!f||f.leaving)return;
   if(delta>0&&f.target>=f.top&&f.alt>f.top*.92){this.leave();return}
   setHeight(f,delta);this.changed?.();this.request();
 }
 cruise(){
   const f=this.pilot;
   if(f&&!f.leaving){f.cruise=!f.cruise;this.changed?.();this.request()}
 }
 fly(x,y){
   const p=this.current;
   if(!p?.canFly||this.cam.flight)return false;
   if(this.pilot){this.leave();return true}
   const point=Number.isFinite(x+y)?pointOnGround(p,x,y):p.center;
   if(!point)return false;
   const [lon,lat]=point,spot={lon,lat},def=p.def;
   const max=this.limit(p.o,spot),prof=profiles[def.id];
   spot.zoom=Math.min(max,Math.max(prof.approach,p.zoom));
   const far=!connected()&&!zoneAt(def.id,lon,lat,spot.zoom);
   const alt=far?prof.top*.77:clamp(p.height*def.radius*1000*.5,prof.min,prof.entry);
   const flight=pilotState(def.id,alt,76,!this.reduced);
   this.cancel();p.state.spot=null;
   const roll=attitude(p.state.t,def)[2];
   if(spot.zoom>p.zoom*1.1||point!==p.center){
     this.travel(spot);this.arc.end=face(def,[lon,lat,roll]);this.arc.flight=flight;
     if(connected()&&!this.reduced)this.tiles.anticipate(p,lon,lat,spot.zoom);
     if(spot.zoom<=p.zoom*1.1)this.arc.duration=.46;
   }else{
     p.state.pitch=p.state.angle=0;
     p.state.flight=flight;
     this.cam.goal=this.cam.logSpan;this.cam.velocity=0;
     this.changed?.();this.request();
   }
   return true;
 }
 tilt(){
   const p=this.current;
   if(!p||!p.zone||!this.relief.enabled)return;
   this.cancel();const {state,zone}=p;
   if(state.pitch){state.pitch=0;this.changed?.();this.request();return}
   if(state.spot==='tycho'&&zone.id==='tycho-peak'){
     this.travel(p.def.spots.find(s=>s.id===zone.id),false,true);return;
   }
   if(!zone.dynamic)this.relief.load(zone);
   state.pitch=49;
   const aim=Math.min(this.limit(p.o),zone.zoom);
   if(p.zoom<aim)this.cam.zoomTo(cameraHeight(this.cam,p.o,aim),this.reduced,'scrub');
   this.changed?.();this.request();
 }
 travel(spot,reset=false,terrain=false){
   const p=this.current;
   if(!p)return;
   this.halt();this.stop();const c=this.cam,b=p.def,state=p.state;
   if(reset){state.full=false;state.showCloud=true}
   const end=face(b,reset?b.center:[spot.lon,spot.lat,0]),from=state.t;
   const arc=Math.acos(clamp(dot(from.n,end.n),-1,1));
   const zone=terrain&&this.relief.enabled&&terrainSites.get(spot?.id);
   const zoom=reset?1:Math.min(this.limit(p.o,spot),zone?.zoom||spot.zoom);
   state.pitch=0;
   if(zone)this.relief.load(zone);
   if(!reset&&zoom>2.5)this.regions.prefetch(b,spot.lon,spot.lat);
   const to=cameraHeight(c,p.o,zoom),start=c.logSpan;
   const fit=c.fit(p.o),d=Math.abs(start-to);
   const peak=Math.max(start,to,Math.min(fit,fit+log(Math.max(.000001,arc*1.45))));
   state.spot=reset?null:spot.id;
   this.arc={from,end,start,to,peak,zone,t:0,duration:clamp(.68+d*.59+arc*.46,.72,3.8)};
   c.velocity=0;c.goal=c.logSpan;this.request();
 }
 before(dt,reduced,auto){
   const p=this.current,c=this.cam;
   if(!p)return;
   if(c.flight){this.stop();return}
   this.auto=auto;this.reduced=reduced;
   const st=p.state;
   if(st.flight){
     const active=advance(st,p.def,dt,reduced);
     if(active)this.request();
     if(active==='exited'||this.wasMoving&&!st.flight?.rate||st.flight?.rate&&performance.now()>(this.nextHash||0)){
       this.changed?.();this.nextHash=performance.now()+2200;
     }
     this.wasMoving=!!st.flight?.rate;
     return;
   }
   if(st.pitch&&(!p.zone||!this.relief.enabled||!p.canFly&&p.zoom<Math.min(p.zone.zoom*.29,this.limit(p.o)*.35)&&c.goal>=c.logSpan||p.canFly&&p.zoom<=7&&c.goal>c.logSpan))st.pitch=0;
   if(st.angle!==st.pitch){
     st.angle+=((st.pitch-st.angle)*(reduced?1:1-Math.exp(-dt*9.5)));
     if(Math.abs(st.pitch-st.angle)<.04)st.angle=st.pitch;
     this.request();
   }
   const a=this.arc,t=p.state.t;
   if(a){
     const k=clamp(a.t+=reduced?1:dt/a.duration);
     const curve=blend(0,1,k);
     const rise=a.peak-a.start,fall=a.peak-a.to,s=rise/(rise+fall||1);
     const L=rise<.001||fall<.001?mix(a.start,a.to,curve):
       k<s?mix(a.start,a.peak,blend(0,s,k)):mix(a.peak,a.to,blend(s,1,k));
     const turnT=rise<.001?blend(0,a.flight?.42:.63,k):fall<.001?blend(.35,1,k):blend(s*.37,s+.51*(1-s),k);
     p.state.t=interpolate(a.from,a.end,turnT);
     c.logSpan=c.goal=L;c.velocity=0;
     if(k===1){this.arc=null;p.state.t=a.end;if(a.zone)p.state.pitch=49;if(a.flight)p.state.flight=a.flight;this.changed?.()}
     this.request();return;
   }
   if(!this.isDown&&!this.rotor&&c.goal<c.min-.0001){c.goal=c.min;c.velocity=0}
   if(auto){
     p.state.t=p.state.pitch?turn(t,t.n,-dt*.22):turn(t,Z,-dt*.128/Math.max(1,p.zoom*.68));
     this.pin=this.rotor=null;
   }else if(this.rotor&&!this.isDown){
     const r=this.rotor,tau=.139;
     if(reduced||Math.abs(r.rate*p.ppm)<.9){this.rotor=null;this.changed?.();return}
     const dv=-Math.expm1(-dt/tau);
     p.state.t=turn(t,r.axis,r.rate*tau*dv);
     r.rate*=1-dv;this.request();
   }
 }
 frame(f,o,zoom,alpha){
   if(this.arrival&&(this.arrival.o!==o||zoom<7&&!f.flying))this.arrival.release();
   const def=bodies[o.id];
   if(this.on!==o.id){
     if(this.on)this.tiles.clear();
     this.preload(o);this.on=o.id;
   }
   const m=this.images.get(o.id),other=this.images.get(def.extra);
   if(!m?.small&&!m?.full)return;
   const now=performance.now(),state=this.state(o);
   const cx=f.free?f.aim.x:f.cx;
   const base=f.h*(f.narrow?.421:f.h<510?.449:.441);
   const cy=base+(f.free?f.aim.y-f.cy:0);
   let p=lens(def,state.t,f.w,f.h,zoom,cx,cy);
   if(this.pin&&!f.flying){
     const {hit,x,y}=this.pin;
     state.t=pin(state.t,p,hit,x,y);
     p=revise(p,state.t);
     if(!f.changing)this.pin=null;
   }
   const fade=m.full?blend(0,370,now-m.since):0;
   if(m.full&&fade<1)this.request();
   p.refresh=this.request;p.alpha=alpha;p.o=o;p.state=state;
   p.maps={small:m.small||m.full,full:m.full,extra:other?.full||other?.small,ring:def.rings?this.ring:null,fade};
   p.center=coordinates(p.n,def.k,def.graphic);
   p.fullLight=state.full?1:0;p.cloud=state.showCloud?blend(3.45,1.04,zoom)*.75:0;
   p.mask=['venus','jupiter','neptune','uranus'].includes(o.id);
   p.gain=({earth:1.18,moon:1.5,mercury:1.49,venus:1.16,jupiter:1.13,pluto:1.09,mars:1.18})[o.id]||1.06;
   p.gamma=({earth:.94,moon:.79,mercury:.84,mars:.95})[o.id]||1;
   p.moving=!!(f.changing||f.flying||this.isDown||this.rotor||this.arc);
   p.auto=this.auto;
   groundFrame(this,p,now,connected(),f.reduced);
   if(state.flight?.rate)p.moving=true;
   if(state.pitch!==state.angle)p.moving=true;
   const stable=(!p.moving||!f.flying&&!this.arc&&!this.isDown&&!this.rotor&&f.motion<.25)&&(!this.auto||!!p.terrain);
   if(zoom>2.5)this.regions.apply(p,now);
   if(!f.flying&&sets[o.id]&&(connected()||p.mesh&&this.tiles.store.size))this.tiles.update(p,stable||!!p.mesh,now,connected());
   else if(this.tiles.front)this.tiles.clear();
   p.loading=this.tiles.busy||p.reading;
   const summit=p.patches?.find(cut=>cut.priority);
   p.hasEOX=o.id==='earth'&&(p.layers?.some(l=>l.group.id==='earth')||p.patches?.some(c=>c.group.id==='earth'));
   if(summit&&summit.dist<.48)p.live=summit.group;
   if(p.field?.ortho){
     const win=p.field.ortho;
     const key=p.live?.id;
     const sharper=win.g.body==='moon'&&['apollo','tycho','change4'].includes(key)||
          win.g.body==='mars'&&(key==='hirise'||key==='curiosity')&&win.g.proj.step>.56;
     if(!sharper){
       p.ortho=win;
       const tile=win.cells.find(c=>c?.tile.k===win.key);
       if(tile?.a>.5)p.live=win.g.group;
     }
   }
   // Decouple exposure from asynchronous tile arrivals. The first
   // response should never brighten or darken the rest of the screen.
   const close=blend(2.7,10,zoom);
   if(o.id==='earth'){p.gain=mix(p.gain,1,close);p.gamma=mix(p.gamma,1,close)}
   if(o.id==='moon'){p.gain=mix(p.gain,1.05,close);p.gamma=mix(p.gamma,.91,close)}
   if(o.id==='mars')p.gain=mix(p.gain,1.07,blend(24,83,zoom));
   if(o.id==='pluto')p.gain=mix(p.gain,1,close);
   if(p.fullLight)p.gain=p.gamma=1;
   const source=p.live?.source||def.source;
   const exposure={o,surface:p,source,m:{key:o.id},key:o.id,zoom,alpha,cx,cy,limb:o.id==='earth',
     state:m.error?'error':m.full?'ready':'loading',marks:[],dots:[],width:p.radius*2,height:p.radius*2};
   if(!f.flying&&!this.arc&&!state.flight&&!state.pitch&&state.angle<8&&zoom>.68){
     for(const s of def.spots){
       if(s.id==='tycho-peak'&&zoom<38||s.id==='tycho'&&zoom>=75)continue;
       if(s.id==='jezero-hirise'&&zoom<250||s.id==='jezero'&&zoom>=250)continue;
       if(['opposite','equator','far-side','edge','polar','bands','north','south','belt','band'].includes(s.id))continue;
       const pt=projectSpot(p,s.lon,s.lat);
       if(!pt||pt.cosine<.23||pt.x<7||pt.y<7||pt.x>p.w-7||pt.y>p.h-7)continue;
       exposure.marks.push({o,p:pt,role:'land',spot:s,label:s.name,prime:true});
     }
   }
   this.current=p;
   return exposure;
 }
}
