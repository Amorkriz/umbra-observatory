import {isSky,connected} from './archive.js';
import {clamp,blend,mix,mag,sub,add,dot,cross,scale,ORIGIN,CENTER,AU,MW,SUN,view,HOLES,PLANETS} from './atlas.js';

const log=Math.log10;
const RAD=Math.PI/180;
const DEFAULT=[-.56,.506,.237];
const ease=t=>blend(0,1,t);
const nearAngle=(start,end)=>start+Math.atan2(Math.sin(end-start),Math.cos(end-start));
const lerp3=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
export const EYE=2.9;

// A path is determined by a target, not by a set of fixed scenes. Zooming
// out leaves the target centred. On the main path the camera passes the Sun,
// then the center of our galaxy, then the barycentric area of the Local Group.
export function positionFor(target,logSpan,atlas) {
  if(target.kind!=='view'&&target!==MW)return target.pos;
  let p=lerp3(ORIGIN,CENTER,blend(3.69,4.85,logSpan));
  if(target.id==='local'||target.id==='universe'||target.id==='supercluster'||target.id==='satellites'||target===MW){
    p=lerp3(p,view('local').pos,blend(5.82,6.76,logSpan)*(1-blend(7,8.1,logSpan)));
  }
  return p;
}
export function hostFor(obj,atlas) {
  if(obj.kind==='galaxy'||obj.kind==='quasar')return obj;
  if(obj===HOLES[1])return atlas.get('m87-galaxy')||MW;
  if(obj.host)return obj.host;
  return MW;
}
export function innerFor(target,atlas) {
  return target===MW||target.kind==='view'?SUN:target;
}
export function displayFor(target,L,atlas) {
  const host=hostFor(target,atlas),near=mag(host.pos);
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
  if(L>-1.58)return view('oort-cloud');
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
  }
  get ratio(){return this.w/this.h}
  get max(){return this.holesOnly?this.fit(this.target)+.15:this.fit(view('universe'))}
  get min(){
    const obj=innerFor(this.target,this.atlas);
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
    const last=this.fit(this.target);
    this.w=w;this.h=h;
    const next=this.fit(this.target);
    if(Math.abs(last-this.goal)<.001 && !this.flight)this.logSpan=this.goal=next;
    this.goal=clamp(this.goal,this.min,this.max);
  }
  remember(){
    if(this.history.length>22)this.history.shift();
    this.history.push({o:this.target,L:this.goal,a:this.angles.slice(),yaw:this.yaw,pitch:this.pitch});
  }
  go(o,options={}) {
    if(!o)return;
    const {snap=false,save=true,a=orientation(o),yaw=0,pitch=0}=options;
    const was=this.target;
    if(save && (was!==o||Math.abs(this.goal-this.fit(o))>.02))this.remember();
    this.target=o;
    this.goal=clamp(options.L??this.fit(o),this.min,this.max);
    const to=positionFor(o,this.goal,this.atlas);
    this.yaw=yaw;this.pitch=pitch;
    this.az=nearAngle(this.angles[0],a[0]);this.el=a[1];this.roll=nearAngle(this.angles[2],a[2]);
    const sep=mag(sub(to,this.pos));
    const apex=clamp(Math.max(this.logSpan,this.goal,log(Math.max(1e-18,sep)*1.83)),-25,this.max);
    const d=apex*2-this.logSpan-this.goal;
    if(snap) {
      this.pos=to.slice();this.logSpan=this.goal;this.angles=[this.az,this.el,this.roll];this.flight=null;
    }else{
      // Blend position mostly where both endpoints fit in the field. A
      // direct linear interpolation across 10+ orders would lose the target.
      this.flight={source:was,part:0,start:this.logSpan,from:this.pos.slice(),to,fromA:this.angles.slice(),time:0,
        duration:clamp(.61+.123*d,.62,2.85),apex};
    }
    this.offset=null;
  }
  back(snap){
    const entry=this.history.pop();
    if(entry)this.go(entry.o,{...entry,save:false,snap});else this.go(MW,{snap,save:false});
  }
  interrupt() {
    if(this.flight){
      this.goal=this.logSpan;
      this.flight=null;
      [this.az,this.el,this.roll]=this.angles;
      this.offset=sub(this.pos,positionFor(this.target,this.logSpan,this.atlas));
    }
  }
  zoomTo(L,immediate=false) {
    this.interrupt();
    this.goal=clamp(L,this.min,this.max);
    if(immediate)this.logSpan=this.goal;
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
    if(f){
      f.time+=dt;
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
      this.logSpan=mix(this.logSpan,this.goal,k);
      if(Math.abs(this.logSpan-this.goal)<.00008)this.logSpan=this.goal;
      this.pos=positionFor(this.target,this.logSpan,this.atlas);
      if(this.offset){
        this.offset=scale(this.offset,1-k);
        if(mag(this.offset)<Math.pow(10,this.logSpan-5))this.offset=null;
        else this.pos=add(this.pos,this.offset);
      }
      this.angles=lerp3(this.angles,[this.az,this.el,this.roll],k);
    }
    const F=makeFrame(this.pos,Math.pow(10,this.logSpan),this.angles,this.w,this.h,now);
    const active=f&&f.part<.5?f.source:this.target;
    F.target=this.target;F.active=active;F.host=hostFor(active,this.atlas);
    F.inner=innerFor(active,this.atlas);
    F.scope=F.L-log(Math.max(1,1.12/this.ratio));
    F.current=this.flight?this.target:displayFor(this.target,F.scope,this.atlas);
    F.yaw=this.yaw;F.pitch=this.pitch;
    F.flying=!!this.flight;
    F.fit=o=>this.fit(o);
    F.mapObject=displayFor(active,F.scope,this.atlas);
    F.phase=f?f.part:1;
    return F;
  }
}
