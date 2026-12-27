// A single reversible path, parameterised by the base-10 field span in
// light years. Both continuous input and the optional guided trip use it.
import {clamp,mix,mag,scale,add,CENTER,AU,MW,SUN,PLANETS,view} from './atlas.js';

export const EARTH=PLANETS[2];
export const onEarthPath=o=>o===MW||o===EARTH||o.kind==='view';
export const inSystem=o=>onEarthPath(o)||o.kind==='planet'||o===SUN;
export const destination=o=>onEarthPath(o)?EARTH:o;
export const smooth=t=>t*t*t*(10+t*(6*t-15));
const ramp=(a,b,x)=>smooth(clamp((x-a)/(b-a)));
const group=view('local').pos;
const galaxy=Math.log10(84500);
const log=Math.log10;

// The overview follows the Local Group, then the Galactic centre and the
// observer's neighbourhood. Shrink the offset *faster* than the field to
// prevent a last-frame kick when changing to heliocentric coordinates.
export function routePosition(body,L){
  if(L>2.8){
    const d=Math.min(L-galaxy,0);
    const mw=10**(-3.32*d*d)*ramp(2.8,3.6,L);
    const lg=ramp(5.46,6.86,L)*ramp(8.29,7.15,L);
    return add(scale(CENTER,mw*(1-lg)),scale(group,lg));
  }
  const at=destination(body);
  if(at.kind!=='planet')return [0,0,0];
  if(at.id==='moon'){
    const a=routePosition(EARTH,L);
    const b=ramp(log(at.parentDistance*AU)+1.69,log(at.parentDistance*AU)+.16,L);
    return a.map((v,i)=>mix(v,at.pos[i],b));
  }
  const range=log(mag(at.pos));
  return scale(at.pos,ramp(range+1.45,range+.04,L));
}

// Small continuous changes in the viewing direction give distant, measured
// stars a stable angular reference when the nearest object is far away.
export function routeAngles(L){
  const cluster=ramp(10.68,8.05,L),group=ramp(8.38,6.3,L);
  const band=ramp(6.74,4.88,L),neighbours=ramp(4.2,1.47,L);
  const arc=ramp(2.2,-1.55,L),orbit=ramp(-1.84,-3.58,L),earth=ramp(-4.07,-8.48,L);
  return [
    -.36-.21*cluster-.55*group+.56*band+.39*neighbours+.56*arc-.545*orbit-.31*earth,
    .34-.14*cluster+.34*group-.034*band-.31*neighbours+.34*arc+.294*orbit-.13*earth,
    .18-.1*cluster+.05*group+.107*band-.18*neighbours-.13*arc+.193*orbit-.165*earth
  ];
}

// Seconds per decade. The optical speed tapers in the three fields with
// photographic / orbital detail. The monotone clock is identical in reverse.
const density=L=> {
  const hill=(middle,width)=>Math.exp(-(((L-middle)/width)**2));
  return .75+.41*hill(10.2,1.21)+.56*hill(6.63,.9)+2.26*hill(4.94,.73)+
    .34*hill(2,1.68)-.24*hill(-.7,1.4)+1.17*hill(-3.27,1.15)+
    .56*hill(-4.96,.75)+.4*hill(-7.13,.64)+2.03*hill(-8.42,.76);
};
const first=-15,step=64;
const clock=new Float64Array(29*step+1);
for(let i=1;i<clock.length;i++)clock[i]=clock[i-1]+density(first+(i-.5)/step)/step;
function at(L){
  const x=clamp((L-first)*step,0,clock.length-1),n=Math.min(Math.floor(x),clock.length-2);
  return mix(clock[n],clock[n+1],x-n);
}
function span(t){
  let lo=0,hi=clock.length-1;
  while(hi>lo+1){const m=(lo+hi)>>1;if(clock[m]<t)lo=m;else hi=m}
  return first+(lo+clamp((t-clock[lo])/(clock[hi]-clock[lo])))/step;
}
// Integrate a smoothstep at either end. Cruise for the middle of the trip.
const progress=(t,r)=>{
  const x=Math.min(t,1-t),q=x/r;
  const d=(x>=r?x-.5*r:r*q*q*q*(1-.5*q))/(1-r);
  return t>.5?1-d:d;
};
export function passage(start,end,cinematic=false,rate=1){
  const a=at(start),b=at(end),seconds=Math.abs(b-a);
  const duration=cinematic?Math.max(1.45,seconds/.935)/rate:Math.max(.53,.31+.385*seconds);
  const r=clamp(.74/duration,.057,.42);
  return {duration,at(t){
    if(t<=0)return start;
    if(t>=1)return end;
    return span(mix(a,b,progress(t,r)));
  }};
}

// Exact critical damping with an optical speed limit. It never coasts
// past the requested scale, even when the wheel reverses between frames.
export function settle(x,v,target,dt,rate,limit){
  const diff=x-target;
  if(Math.abs(diff)<.000025)return [target,0];
  if(diff*v>0)v=0;
  const q=v+rate*diff,k=Math.exp(-rate*dt);
  let y=target+(diff+q*dt)*k,w=(v-rate*q*dt)*k;
  if((y-target)*diff<=0)return [target,0];
  if(Math.abs(y-x)>limit*dt){w=Math.sign(y-x)*limit;y=x+dt*w}
  return [y,clamp(w,-limit,limit)];
}
