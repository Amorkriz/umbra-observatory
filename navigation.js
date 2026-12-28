import {EYE,advance,applyPose,cameraPose,planeStep,region,resizeLink} from './focus.js';
import {onEarthPath,inSystem,destination,routePosition,routeAngles,passage,settle,smooth} from './passage.js';
import {isSky,connected} from './archive.js';
import {clamp,blend,mix,mag,sub,add,dot,cross,scale,ORIGIN,CENTER,AU,MW,SUN,view,HOLES,PLANETS} from './atlas.js';

const log=Math.log10;
const RAD=Math.PI/180;
const DEFAULT=[-.56,.506,.237];
const ease=t=>blend(0,1,t);
const nearAngle=(start,end)=>start+Math.atan2(Math.sin(end-start),Math.cos(end-start));
const lerp3=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
export {EYE};

export function positionFor(target,L) {
  if(target.id==='inner-system'&&L<0)return scale(routePosition(target,L),blend(-4.12,-5.4,L));
  return inSystem(target)?routePosition(target,L):target.pos;
}
export function hostFor(obj,atlas) {
  if(obj.kind==='galaxy'||obj.kind==='quasar')return obj;
  if(obj===HOLES[1])return atlas.get('m87-galaxy')||MW;
  if(obj.host)return obj.host;
  return MW;
}
export function innerFor(target,atlas) {
  return destination(target);
}
export function displayFor(target,L,atlas) {
  const host=hostFor(target,atlas),near=mag(host.pos);
  if(target.id==='inner-system'&&L<-3.58&&L>-4.48)return target;
  if(target.kind==='field'&&L<.6)return target;
  if(target.catalog&&L<log(target.size)+1.47)return target;
  if(target.sourceId&&L<log(target.size)+.83)return target;
  if(target.kind==='galaxy'&&target!==MW&&L<log(target.size)+.7)return target;
  if(target.kind==='star'&&target!==SUN&&!target.sourceId&&L<Math.min(3.52,log(target.size)+1.35))return target;
  if(target.kind==='hole'&&L<log(target.size)+2.22)return target;
  if(L>9.27)return view('universe');
  if(L>7.55&&(host===MW||near<1e7))return view('supercluster');
  if(L>6.03&&(host===MW||near<4e6))return view('local');
  if(L>5.44&&host===MW)return view('satellites');
  if(host!==MW)return host;
  if(L>3.69)return MW;
  const obj=innerFor(target,atlas);
  if(obj.kind==='hole'||obj.sourceId)return obj;
  if(obj.kind==='star'&&obj!==SUN)return obj;
  if(L>.74)return view('nearby');
  if(L>-1.61)return view('oort-cloud');
  if(L>-2.78)return view('kuiper-belt');
  if((L>-4.53&&obj===SUN)||(obj.kind==='planet'&&L>log(obj.range*AU)+.35))return view('solar-system');
  return obj;
}
export function orientation(target) {
  if(target.id==='local')return [-1.14,.56,.13];
  if(target.id==='satellites')return [.83,.42,.18];
  if(target.id==='universe')return [-.36,.34,.18];
  if(target.id==='supercluster')return [-.57,.2,.08];
  if(target.id==='nearby')return [-.29,.56,.09];
  if(target.id==='kuiper-belt')return [-.45,.47,.22];
  if(target.id==='solar-system'||target.kind==='planet'||target===SUN)return [-.155,.83,.12];
  return DEFAULT;
}
export function makeFrame(pos,span,angles,w,h,time=0){
  const [az,el,roll]=angles;
  const ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(el),se=Math.sin(el),cr=Math.cos(roll),sr=Math.sin(roll);
  const front=[sa*ce,-ca*ce,se];
  const r=[ca,sa,0],u=cross(front,r);
  const right=add(scale(r,cr),scale(u,-sr)),up=add(scale(u,cr),scale(r,sr));
  const narrow=w<760&&w/h<1.04;
  const cx=w*.5,cy=h*(narrow?.412:h<480?.438:.452);
  const zoom=h/span;
  const project=(p,maxDepth=10)=>{
    const x=p[0]-pos[0],y=p[1]-pos[1],z=p[2]-pos[2];
    const depth=(front[0]*x+front[1]*y+front[2]*z)/span;
    if(depth>EYE*.95||depth<-maxDepth)return null;
    const factor=zoom/(1-depth/EYE);
    return {x:cx+factor*(right[0]*x+right[1]*y+right[2]*z),
      y:cy-factor*(up[0]*x+up[1]*y+up[2]*z),factor,depth};
  };
  return {w,h,cx,cy,narrow,az,el,roll,front,right,up,span,L:log(span),pos,time,project,zoom};
}
export class Camera {
  constructor(atlas) {
    this.atlas=atlas;this.target=MW;
    this.w=innerWidth;this.h=innerHeight;
    this.az=DEFAULT[0];this.el=DEFAULT[1];this.roll=DEFAULT[2];
    this.angles=DEFAULT.slice();
    this.logSpan=this.goal=this.fit(MW);
    this.pos=CENTER.slice();
    this.yaw=0;this.pitch=0;this.spin=0;
    this.history=[];
    this.velocity=0;this.input='wheel';this.flight=null;this.previousSpan=this.logSpan;
  }
  get ratio(){return this.w/this.h}
  get homePath(){return onEarthPath(this.target)}
  get route(){return inSystem(this.target)}
  scope(L){return L-log(Math.max(1,1.12/this.ratio))}
  place(o,L){return positionFor(o,this.scope(L))}
  attitude(L){return routeAngles(this.scope(L))}
  get max(){return this.holesOnly?this.fit(this.target)+.15:this.fit(view('universe'))}
  get min(){
    const obj=innerFor(this.target,this.atlas);
    const zoom=this.surfaceLimit?.(obj);
    if(zoom)return this.fit(obj)-Math.log10(zoom);
    if(isSky(obj)&&connected()){
      const scale=obj.fov||({m31:6,m33:2,lmc:8,smc:7,'hubble-v1':.044})[obj.id]||
        (obj.kind==='galaxy'&&obj.diam?obj.diam/obj.dist*72:obj.sourceId?.058:obj.kind==='star'?.15:.08);
      return this.fit(obj)-clamp(Math.log10(scale*3600/12),1.36,3.58);
    }
    const range=obj.kind==='galaxy'?1.12:obj.kind==='planet'?.91:obj.kind==='hole'?.72:obj.sourceId?.95:.84;
    return this.fit(obj)-range;
  }
  fit(o) {
    const aspect=this.ratio;
    if(o.kind==='field')return 0;
    if(o.kind==='view'){
      let factor=o.id==='solar-system'?1.13:o.id==='universe'?.93:1.1;
      return log(o.span*Math.max(1,factor/aspect));
    }
    if(o===MW)return log(84500*Math.max(1,1.12/aspect));
    if(o.kind==='galaxy'||o.kind==='quasar')return log(o.size*1.25*Math.max(1,1.15/aspect));
    if(o.kind==='hole')return log(o.size*2.35*Math.max(1,.93/aspect));
    return log(o.size*(o.id==='saturn'?2.38:1.93)*Math.max(1,(o.id==='saturn'?1.23:.82)/aspect));
  }
  size(w,h) {
    if(w<1||h<1||w===this.w&&h===this.h)return;
    const old=this.fit(this.target),f=this.flight;
    const oldSpan=this.logSpan,field=this.scope(oldSpan);
    const end=this.fit(innerFor(this.target)),far=this.fit(view('universe'));
    const band=this.fit(MW),oldA=this.attitude(oldSpan);
    this.w=w;this.h=h;
    const next=this.fit(this.target);
    for(const step of this.history)if(step.link)resizeLink(this,step.link);
    if(f?.link){
      this.goal=f.sign>0?f.link.to.L:f.link.from.L;
      return;
    }
    if(this.plane){
      const d=this.fit(MW)-band;
      this.logSpan+=d;this.goal+=d;
      return;
    }
    if(this.route&&(!f||f.path)){
      // Keep the same field on rotation, including mid-flight and paused
      // views. The Earth and the wide survey each have their own framing.
      const bandShift=this.fit(MW)-band;
      const wideShift=this.fit(view('universe'))-far;
      const closeShift=this.fit(innerFor(this.target))-end;
      const reframe=L=>L+mix(mix(bandShift,wideShift,blend(far-2,far,L)),
        closeShift,blend(end+2,end+.1,L));
      this.goal=clamp(f?.auto||Math.abs(this.goal-old)<.001?next:reframe(this.goal),this.min,this.max);
      this.logSpan=clamp(reframe(oldSpan),this.min,this.max);
      if(!f&&Math.abs(oldSpan-old)<.001&&Math.abs(this.goal-next)<.001)this.logSpan=next;
      const d=sub(this.attitude(this.logSpan),oldA);
      this.angles=add(this.angles,d);
      this.az+=d[0];this.el+=d[1];this.roll+=d[2];
      const anchor=f?.useSource?f.source:this.target;
      const offset=sub(this.pos,positionFor(anchor,field));
      this.pos=add(this.place(anchor,this.logSpan),scale(offset,10**(this.logSpan-oldSpan)));
      if(f)this.continuePassage({...f,endA:this.attitude(this.goal)});
    }else if(!f){
      const delta=Math.abs(old-this.goal)<.001?next-old:0;
      this.logSpan+=delta;this.goal=clamp(this.goal+delta,this.min,this.max);
    }
  }
  remember(){
    if(this.history.length>22)this.history.shift();
    this.history.push(cameraPose(this));
  }
  continuePassage(original){
    const start=this.logSpan,from=this.pos.slice(),fromA=this.angles.slice();
    const path=passage(start,this.goal,original.auto,original.rate);
    const fromBase=this.attitude(start),toBase=this.attitude(this.goal);
    const fromOffset=sub(from,this.place(this.target,start));
    const offsetA=sub(fromA,fromBase);
    // Preserve the shortest arc even after a full manual rotation.
    const endA=toBase.map((theta,i)=>nearAngle(theta+offsetA[i],original.endA[i]));
    [this.az,this.el,this.roll]=endA;
    this.flight={...original,start,from,fromA,path,offsetA,endA,fromOffset,
      toOffset:sub(endA,toBase),duration:path.duration,time:0,part:0};
  }
  go(o,options={}) {
    if(!o)return;
    const {snap=false,save=true,yaw=0,pitch=0,auto=false,rate=1}=options;
    const was=this.target;
    if(save&&(was!==o||Math.abs(this.goal-this.fit(o))>.02))this.remember();
    this.target=o;this.skyChart=false;this.plane=null;this.landed=null;
    this.goal=clamp(options.L??this.fit(o),this.min,this.max);
    const to=this.place(o,this.goal);
    const a=options.a||(this.route?this.attitude(this.goal):orientation(o));
    this.yaw=yaw;this.pitch=pitch;this.velocity=0;
    this.az=nearAngle(this.angles[0],a[0]);this.el=a[1];this.roll=nearAngle(this.angles[2],a[2]);
    const sep=mag(sub(to,this.pos));
    const apex=clamp(Math.max(this.logSpan,this.goal,log(Math.max(1e-18,sep)*1.83)),-25,this.max);
    const d=apex*2-this.logSpan-this.goal;
    if(snap){
      this.pos=to.slice();this.logSpan=this.goal;this.angles=[this.az,this.el,this.roll];this.flight=null;
    }else if(this.route&&inSystem(was)&&
      (destination(was)===destination(o)||this.scope(this.logSpan)>-2.63||
       this.scope(this.goal)>-2.63)&&sep/10**Math.max(this.logSpan,this.goal)<1.65){
      // On a retreat, continue following the old planet until the Sun
      // fits in the frame. Never teleport a close-up to the wrong orbit.
      const useSource=destination(was)!==destination(o)&&this.scope(this.logSpan)<-2.63;
      this.continuePassage({source:was,auto,rate,endA:a,useSource});
    }else{
      this.flight={source:was,part:0,start:this.logSpan,from:this.pos.slice(),to,fromA:this.angles.slice(),time:0,
        duration:clamp(.61+.151*d,.62,3.05),apex};
    }
    this.offset=null;
  }
  back(snap){
    const entry=this.history.pop();
    if(entry?.plane){
      this.flight=null;applyPose(this,entry);
    }else if(entry)this.go(entry.o,{...entry,save:false,snap});else this.go(MW,{snap,save:false});
  }
  interrupt() {
    if(this.flight){
      const f=this.flight;
      if(f.useSource&&this.scope(this.logSpan)<-2.63)this.target=f.source;
      this.goal=this.logSpan;
      this.flight=null;this.velocity=0;
      [this.az,this.el,this.roll]=this.angles;
      if(f.link){this.plane=[0,0,0];this.offset=null;return}
      const diff=sub(this.pos,this.place(this.target,this.logSpan));
      this.offset=mag(diff)>1e-6*10**this.logSpan?diff:null;
    }
  }
  zoomTo(L,immediate=false,input='wheel'){
    this.interrupt();this.input=input;
    this.goal=clamp(L,this.min,this.max);
    if(immediate){
      const prev=this.logSpan;
      if(!this.plane&&this.route)this.advanceAngles(this.logSpan,this.goal);
      this.logSpan=this.goal;this.velocity=0;
      if(this.plane)planeStep(this,prev);
    }
  }
  advanceAngles(from,to){
    if(from===to)return;
    const shift=sub(this.attitude(to),this.attitude(from));
    this.az+=shift[0];this.el=clamp(this.el+shift[1],-1.54,1.54);this.roll+=shift[2];
    this.angles=add(this.angles,shift);this.angles[1]=clamp(this.angles[1],-1.54,1.54);
  }
  move(dx,dy,nearHole=false){
    this.interrupt();
    const speed=3.6/Math.min(this.w*1.12,this.h);
    if(nearHole){
      this.yaw+=dx*speed/RAD;
      this.pitch=clamp(this.pitch+dy*speed/RAD,-32,63);
    }else{
      this.az-=dx*speed;
      this.el=clamp(this.el+dy*speed,-1.54,1.54);
    }
  }
  update(dt,now,orbit=false,reduced=false) {
    const f=this.flight;
    const before=this.logSpan;
    this.landed=null;
    if(f?.link){
      advance(this,f,dt);
    }else if(f?.path){
      if(!f.paused)f.time+=dt;
      const t=clamp(f.time/f.duration),k=smooth(t);
      this.logSpan=f.path.at(t);f.part=t;
      const anchor=f.useSource?f.source:this.target;
      this.pos=this.place(anchor,this.logSpan);
      if(!f.useSource&&mag(f.fromOffset)>0){
        const retreat=10**Math.min(0,this.logSpan-f.start);
        this.pos=add(this.pos,scale(f.fromOffset,(1-k)*retreat));
      }
      this.angles=add(this.attitude(this.logSpan),lerp3(f.offsetA,f.toOffset,k));
      this.angles[1]=clamp(this.angles[1],-1.54,1.54);
      if(t>=1){
        this.pos=this.place(this.target,this.goal);
        this.angles=f.endA.slice();this.flight=null;
      }
    }else if(f){
      if(!f.paused)f.time+=dt;
      const t=clamp(f.time/f.duration);
      const rise=f.apex-f.start,fall=f.apex-this.goal;
      const midpoint=(rise+.78)/(rise+fall+1.56);
      const s=t<midpoint?f.start+rise*ease(t/midpoint):f.apex-fall*ease((t-midpoint)/(1-midpoint));
      this.logSpan=s;
      const b=blend(Math.max(0,midpoint-Math.min(.46,1.55/(2+rise))),Math.min(1,midpoint+Math.min(.46,1.55/(2+fall))),t);
      f.part=b;
      this.pos=lerp3(f.from,f.to,b);
      this.angles=lerp3(f.fromA,[this.az,this.el,this.roll],ease(t));
      if(t>=1)this.flight=null;
    }else{
      const k=reduced?1:1-Math.exp(-dt*12.7);
      if(orbit)this.az+=dt*.095;
      const scrubbing=this.input==='scrub',pinching=this.input==='pinch';
      const speed=scrubbing?clamp(3+Math.abs(this.goal-this.logSpan)*1.85,4,15):
        pinching?4.6:this.route?3.35:3.95;
      [this.logSpan,this.velocity]=reduced?[this.goal,0]:
        settle(before,this.velocity,this.goal,dt,scrubbing?31:pinching?42:22,speed);
      if(Math.abs(this.logSpan-this.goal)<.000055){this.logSpan=this.goal;this.velocity=0}
      if(this.plane)planeStep(this,before);
      else{
        if(this.route)this.advanceAngles(before,this.logSpan);
        this.pos=this.place(this.target,this.logSpan);
      }
      if(this.offset){
        this.offset=scale(this.offset,1-k);
        if(mag(this.offset)<Math.pow(10,this.logSpan-5))this.offset=null;
        else this.pos=add(this.pos,this.offset);
      }
      this.angles=lerp3(this.angles,[this.az,this.el,this.roll],k);
    }
    const F=makeFrame(this.pos,Math.pow(10,this.logSpan),this.angles,this.w,this.h,now);
    const active=f?.link?this.target:f?.path?f.useSource&&this.scope(this.logSpan)<-2.63?f.source:this.target:
      f&&f.part<.5?f.source:this.target;
    F.free=this.flight?.link?f:null;
    if(this.skyChart&&this.logSpan>this.fit(MW)+.7)this.skyChart=false;
    F.skyChart=!!this.skyChart;
    F.plane=!!this.plane;
    F.route=!F.plane&&inSystem(active)&&(!this.flight||!!f.path);
    F.travelling=!!(f?.path&&this.flight);
    F.sailing=!!(F.travelling&&f.auto);
    F.changing=!!(this.flight&&!f.paused)||Math.abs(this.logSpan-this.goal)>.00006&&!f;
    F.motion=Math.abs(before-this.logSpan)/Math.max(.001,dt);
    F.target=this.target;F.active=active;F.host=hostFor(active,this.atlas);
    F.inner=innerFor(active,this.atlas);
    F.scope=this.scope(F.L);
    F.current=F.plane?region(F):this.flight&&!f.path?this.target:displayFor(active,F.scope,this.atlas);
    F.yaw=this.yaw;F.pitch=this.pitch;
    F.flying=!!this.flight;
    F.fit=o=>this.fit(o);
    F.mapObject=F.plane?F.current:displayFor(active,F.scope,this.atlas);
    F.phase=f?f.part:1;
    return F;
  }
}
