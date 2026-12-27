// A reversible camera move between two *observed* poses. Coordinates are in
// light years. Only angular sources use a screen ray rather than a distance.
import {add,sub,scale,dot,mag,mix,clamp,MW,view,AU} from './atlas.js';
import {smooth} from './passage.js';

export const EYE=2.9;
const log=Math.log10;
export function cameraPose(c){
  return {o:c.target,L:c.logSpan,pos:c.pos.slice(),a:c.angles.slice(),yaw:c.yaw,pitch:c.pitch,
    skyChart:!!c.skyChart,plane:c.plane?.slice(),ref:c.fit(c.target)};
}
export function applyPose(c,p){
  c.target=p.o;c.angles=p.a.slice();[c.az,c.el,c.roll]=p.a;
  c.logSpan=c.goal=p.L;c.yaw=p.yaw;c.pitch=p.pitch;c.pos=p.pos.slice();
  c.velocity=0;c.offset=null;c.skyChart=!!p.skyChart;c.plane=p.plane?.slice()||null;
}
// A point on the plane through the current focus. The CPU and GPU use
// exactly the same perspective projection, with the camera EYE fields away.
export const ray=(f,x,y)=>add(scale(f.right,(x-f.cx)/f.h),scale(f.up,(f.cy-y)/f.h));
export function planeStep(c,oldL){
  if(!c.plane)return;
  // expm1 avoids loss of precision for very small trackpad deltas.
  const step=-(10**oldL)*Math.expm1((c.logSpan-oldL)*Math.LN10);
  c.pos=add(c.pos,scale(c.plane,step));
}
export function frameAt(c,f,x,y){
  c.skyChart=false;c.offset=null;
  c.plane=ray(f,x,y);
}
export function panBy(c,f,dx,dy){
  c.plane=[0,0,0];c.offset=null;
  const shift=ray(f,f.cx-dx,f.cy-dy);
  c.pos=add(c.pos,scale(shift,f.span));
}
// A chart in open space must not describe a remote position as Earth's
// orbit. At small scales, the field remains tied to its actual neighbourhood.
export function region(f){
  const L=f.scope,d=mag(f.pos);
  if(L>9.26)return view('universe');
  if(L>7.55||d>1.1e7)return view('supercluster');
  if(L>6.03||d>7e5)return view('local');
  if(L>5.44||d>52000)return view('satellites');
  if(L>3.69||d>3500)return MW;
  if(L>.74||d>1.5)return view('nearby');
  if(L>-1.61||d>155*AU)return view('oort-cloud');
  if(L>-2.78||d>49*AU)return view('kuiper-belt');
  return view('solar-system');
}
export function connection(c,f,hit){
  const {o,p}=hit,from=cameraPose(c),end=c.fit(o);
  const to={o,L:end,ref:end,pos:c.place(o,end),a:from.a.slice(),yaw:0,pitch:0};
  const offset=sub(to.pos,from.pos),z=dot(offset,f.front)/f.span;
  const image=!!(f.plate?.alpha>.01),angular=image||hit.distant||o.sourceId||o.kind==='field';
  const x=(p.x-f.cx)/f.h,y=(f.cy-p.y)/f.h;
  const travel=Math.abs(end-from.L);
  // Named regions can have a framing centre separate from their chart dot.
  const physical=f.project(to.pos,1000);
  const track=physical&&!angular?[(physical.x-f.cx)/f.h,(f.cy-physical.y)/f.h]:[x,y];
  // Start from the actual sight line. Keep relative positions as doubles
  // to retain the Moon/Earth offset when crossing multiple decades.
  return {from,to,subject:o,origin:f.current,travel,image,angular:!!angular,
    basis:[f.right,f.up,f.front],x,y,z,offset,track,
    duration:clamp(.88+.40*travel+.12*Math.hypot(x,y),1.02,4.25)};
}
// Constant optical speed in the middle and zero velocity at both ends.
const ease=t=>{
  const x=Math.min(t,1-t),r=.245,q=x/r;
  const d=(x>r?x-r/2:r*q*q*q*(1-q*.5))/(1-r);
  return t>.5?1-d:d;
};
export function sample(link,t){
  const {from,to,offset,basis:[r,u,b],x,y,z}=link;
  if(t<=0)return {L:from.L,pos:from.pos.slice(),q:0,k:0};
  if(t>=1)return {L:to.L,pos:to.pos.slice(),q:1,k:1};
  const q=ease(t),k=smooth(clamp(t/.84)),L=mix(from.L,to.L,q),span=10**L;
  if(link.angular){
    // Co-register a point from an all-sky or WCS plate with the incoming
    // view. The source image is retained until the matching ray takes over.
    const direction=add(scale(r,x),scale(u,y));
    const anchor=scale(direction,(1-k)*span);
    const residual=scale(sub(offset,scale(direction,10**from.L)),(1-smooth(clamp(t/.48)))*(1-q));
    return {L,pos:sub(to.pos,add(anchor,residual)),q,k};
  }
  // Perspective-correct offset: the selected point travels along a single
  // smooth screen track even when its starting depth is far from the plane.
  const depth=z*(1-k);
  const lateral=(1-depth/EYE)*(1-k);
  const at=add(scale(b,depth),scale(add(scale(r,link.track[0]),scale(u,link.track[1])),lateral));
  return {L,pos:sub(to.pos,scale(at,span)),q,k};
}
export function fly(c,link,sign,immediate=false){
  const current=c.flight;
  if(current?.link===link){
    current.sign=sign;current.paused=false;current.gain=Math.max(1,current.gain);
    current.snap=immediate;
  }else{
    c.flight={link,sign,source:link.from.o,duration:link.duration,time:sign>0?0:link.duration,
      gain:1,pace:1,velocity:sign,part:sign>0?0:1,snap:immediate};
  }
  c.velocity=0;c.offset=null;c.skyChart=false;c.plane=null;
  c.target=link.subject;
  c.goal=sign>0?link.to.L:link.from.L;
}
export function advance(c,g,dt){
  const {link,sign,duration}=g;
  if(!g.paused){
    const catchUp=1-Math.exp(-dt*20);
    g.velocity+=catchUp*(sign-g.velocity);
    g.pace+=catchUp*(g.gain-g.pace);
    g.gain=1+(g.gain-1)*Math.exp(-dt*2.45);
    g.time=g.snap?(sign>0?duration:0):clamp(g.time+dt*g.velocity*g.pace,0,duration);
  }
  const t=g.time/duration,state=sample(link,t);
  g.part=t;g.k=state.k;g.q=state.q;
  c.pos=state.pos;c.logSpan=state.L;
  if(link.turn){
    const d=smooth(clamp((t-.31)/.69));
    c.angles=link.to.a.map((a,i)=>a+d*link.turn[i]);
    c.pos=add(c.pos,scale(link.drift,d));
  }
  if((t===1&&sign>0)||(t===0&&sign<0)){
    applyPose(c,sign>0?link.arrival||link.to:link.from);
    c.flight=null;
    c.landed=g;
  }
}
export function resizeLink(c,link){
  const {from,to}=link;
  const before=from.L;
  from.L+=c.fit(from.o)-from.ref;from.ref=c.fit(from.o);
  to.L=to.ref=c.fit(to.o);
  if(link.arrival){
    link.arrival.L=to.L;link.arrival.ref=to.ref;
  }
  const ratio=10**(before-from.L);
  link.x*=ratio;link.y*=ratio;link.z*=ratio;link.track=link.track.map(k=>k*ratio);
  link.travel=Math.abs(to.L-from.L);
}
