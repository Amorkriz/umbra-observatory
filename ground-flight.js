// A flight follows a parallel-transported local frame on the actual body.
// Altitude is a clearance over the loaded surface, never a radius or a
// multiple of the current texture zoom. Angles in shared URLs are degrees.
import {clamp,blend,mix} from './atlas.js';
import {D,turn,wrap,ground,attitude} from './planet-math.js';
import {metric,zoneAt} from './terrain.js';
import {sampleField} from './ground-stream.js';
import {supported,credits} from './ground-sources.js';

export const profiles={
 earth:{min:65,entry:1250,top:68000,approach:2250},
 moon:{min:50,entry:800,top:48000,approach:800},
 mars:{min:110,entry:1900,top:78000,approach:940}
};
export function pilotState(body,height,angle=76,cruise=false,landed=false){
 const {min,entry,top}=profiles[body];
 const alt=clamp(height??entry,min,top);
 return {min,top,alt,target:alt,angle:clamp(angle,0,104),cruise,speed:1,keys:new Set(),
   progress:landed?1:0,leaving:false,distance:0,rate:0};
}
export function steer(state,x,y,w,h){
 const f=state.flight;
 if(!f||f.leaving)return false;
 const rad=3.05/Math.max(360,Math.min(w,h));
 state.t=turn(state.t,state.t.n,-x*rad);
 f.angle=clamp(f.angle+y*rad*.67/D,0,104);
 return true;
}
export function setHeight(f,logDelta){
 if(!f||f.leaving)return;
 f.target=clamp(f.target*10**logDelta,f.min,f.top);
}
export function advance(state,body,dt,reduced){
 const f=state.flight;
 if(!f)return;
 const k=f.keys;
 const axis=(a,b,c,d)=>Number(k.has(a)||k.has(c))-Number(k.has(b)||k.has(d));
 const up=axis('e','q','-','+');
 if(!f.leaving&&up)setHeight(f,dt*up*.55);
 const walk=axis('w','s','arrowup','arrowdown');
 const strafe=axis('d','a','arrowright','arrowleft');
 const forwards=walk||Number(f.cruise);
 const norm=Math.max(1,Math.hypot(forwards,strafe));
 const vmax=Math.max(28,f.alt*.215)*f.speed*(k.has('shift')?3:1);
 const easing=reduced?1:1-Math.exp(-dt*9.2);
 f.alt*=Math.pow(f.target/f.alt,easing);
 if(Math.abs(f.target-f.alt)<.06)f.alt=f.target;
 f.progress=clamp(f.progress+(f.leaving?-1:1)*(reduced?1:dt/(f.leaving?.86:1.32)));
 f.rate=(!f.leaving&&(forwards||strafe))?vmax*blend(.69,1,f.progress):0;
 if(f.rate){
   const angle=f.rate*dt/(body.radius*1000*norm);
   let t=state.t;
   if(forwards)t=turn(t,t.r,-angle*forwards);
   if(strafe)t=turn(t,t.u,angle*strafe);
   state.t=t;f.distance+=dt*f.rate;
 }
 state.pitch=state.angle=f.angle*blend(0,1,f.progress);
 if(f.leaving&&!f.progress){
   state.flight=null;state.pitch=state.angle=0;
   return 'exited';
 }
 return f.rate||k.size||f.leaving||f.progress<1||f.alt!==f.target;
}
// A great-circle displacement expressed about the current viewing origin.
// Used for ray picking and for imagery prefetching on both sides of ±180°.
export function destination(p,east,north){
 const lat=p.center[1]*D,s=Math.sin(lat),c=Math.cos(lat);
 const {mx,my}=p.terrain;
 const e=east*(mx>1?Math.PI*c/mx:Math.PI/my),n=north*Math.PI/my;
 const a=Math.hypot(e,n),w=a?Math.sin(a)/a:1,r=Math.cos(a);
 const x=r*c-n*w*s,y=e*w;
 return [wrap(p.center[0]+Math.atan2(y,x)/D),Math.atan2(r*s+n*w*c,Math.hypot(x,y))/D];
}
export function pointOnGround(p,x,y){
 if(!p?.mesh)return ground(p,x,y);
 const g=p.terrain;
 const sx=(x-p.cx)/p.focal,sy=(p.cy-y)/p.focal;
 const c=Math.cos(g.angle),s=Math.sin(g.angle);
 const front=s+sy*c,down=c-sy*s,R=p.def.radius*1000;
 const at=d=>{
   const X=d*sx,Y=d*front-g.eyeBack;
   const ll=destination(p,X*g.ca-Y*g.sa,X*g.sa+Y*g.ca);
   const h=sampleField(p.field,...ll);
   const clearance=g.eyeZ-d*down+(X*X+Y*Y)/(2*R)-(h?.v??g.focus);
   return {ll,clearance};
 };
 let last=0;
 const max=Math.min(.8*R,Math.max(g.range*15,Math.sqrt(2*R*(Math.abs(g.eyeZ)+18000))*1.4));
 for(let d=Math.max(1,g.agl*.006);d<max;d*=1.14){
   const hit=at(d);
   if(hit.clearance<=0){
     for(let j=0;j<14;j++){
       const mid=(last+d)/2;
       if(at(mid).clearance<=0)d=mid;else last=mid;
     }
     return at(d).ll;
   }
   last=d;
 }
}

export function groundFrame(view,p,now,online,reduced){
 const id=p.def.id,st=p.state,flight=st.flight;
 const stream=view.stream,relief=view.relief;
 if(!supported(id)||!relief.enabled||view.noTerrain){
   if(stream.body)stream.clear();
   if(flight){st.flight=null;st.pitch=st.angle=0}
   relief.apply(p,now,reduced);return;
 }
 p.canFly=true;
 if(!flight&&p.zoom<6){
   if(stream.body)stream.clear();
   return;
 }
 const [lon,lat]=p.center;
 p.roll=attitude(p,p.def)[2]*D;
 const zone=zoneAt(id,lon,lat,p.zoom,0);
 // An offline site provides additional detail when that rectangle really
 // overlaps the camera. It never gates an excursion beyond the rectangle.
 if(zone)p.zone=zone;
 const row=zone&&(flight||st.pitch||st.angle||p.zoom>30?relief.load(zone):relief.maps.get(zone));
 stream.local=row?.map?{zone,map:row.map,at:row.at}:null;
 const field=stream.update(p,now,online,reduced);
 if(!field)return;
 const src=field.source||field.requested||credits[id];
 if(!p.zone)p.zone={...src,dynamic:true,zoom:Math.min(profiles[id].approach,620)};
 p.elevation=field.value;
 p.previewDEM=!!(row?.coarse&&!row.fullAt);
 p.demReading=!!(row&&!row.map&&!row.error);
 p.demPartial=!!(row?.error||field.error);
 if(!flight&&!st.angle)return;
 if(!field.base&&field.value==null){
   if(field.busy){p.demReading=true;return}
   p.demError=true;st.pitch=st.angle=0;st.flight=null;
   return;
 }
 const angle=st.angle*D,roll=p.roll;
 const [mx,my]=metric(p.def,lat);
 const R=p.def.radius*1000,r=p.height*R;
 const k=flight?blend(0,1,flight.progress):0;
 const range=flight?r*(flight.alt/r)**k:r;
 const focus=field.value??0;
 const eyeBack=flight?0:range*Math.sin(angle);
 let agl=flight?range:range*Math.cos(angle);
 p.mesh=true;
 p.failTerrain=()=>{
   view.noTerrain=true;st.flight=null;st.pitch=st.angle=0;
   view.changed?.();view.request();
 };
 const g=p.terrain={z:src,mx,my,focus,angle,roll,ca:Math.cos(roll),sa:Math.sin(roll),range,eyeBack};
 if(!flight){
   const under=sampleField(field,...destination(p,eyeBack*g.sa,-eyeBack*g.ca));
   const diff=(under?.v??focus)-focus-eyeBack*eyeBack/(2*R);
   agl=Math.max(agl,diff+Math.max(40,.045*range));
 }
 g.eyeZ=focus+agl;g.agl=agl;
 if(flight){
   p.focal=mix(p.focal,Math.min(p.h*.916,Math.max(p.w*.99,p.h*.76)),k);
   p.cy=mix(p.cy,p.h*.493,k);
   p.ppm=p.focal*R/range;
   p.mpp=R/p.ppm;
   p.flyingLow=flight;
 }
}
