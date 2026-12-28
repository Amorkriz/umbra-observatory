// Planet-fixed, right handed, +Z north, longitudes east. Camera axes are
// kept in Float64 on the CPU, including while passing over either pole.
import {dot,add,sub,scale,norm,mag,cross,clamp} from './atlas.js';
export const D=Math.PI/180;
export const wrap=x=>x-360*Math.floor((x+180)/360);
const pair=(x,y,a)=>add(scale(x,Math.cos(a)),scale(y,Math.sin(a)));
export function bearing(lon,lat,roll=0,ratio=1,graphic=false){
  const l=lon*D,b=graphic?Math.atan2(ratio*ratio*Math.sin(lat*D),Math.cos(lat*D)):lat*D;
  const n=[Math.cos(b)*Math.cos(l),Math.cos(b)*Math.sin(l),Math.sin(b)];
  const e=[-Math.sin(l),Math.cos(l),0],u=cross(n,e);
  return {r:pair(e,u,roll*D),u:pair(u,e,-roll*D),n};
}
export function coordinates(n,k=1,graphic=false){
  return [Math.atan2(n[1],n[0])/D,Math.atan2(n[2],Math.hypot(n[0],n[1])*(graphic?k*k:1))/D];
}
export function attitude({r,u,n},b){
  const [lon,lat]=coordinates(n,b.k,b.graphic);
  return [lon,lat,Math.atan2(r[2],u[2])/D];
}
export const face=(b,p)=>bearing(p[0],p[1],p[2]||0,b.k,b.graphic);
export function rotate(v,axis,a){
  const c=Math.cos(a);
  return add(add(scale(v,c),scale(cross(axis,v),Math.sin(a))),scale(axis,dot(axis,v)*(1-c)));
}
export function turn(t,axis,angle){
  const n=norm(rotate(t.n,axis,angle));
  const u=norm(cross(n,rotate(t.r,axis,angle)));
  return {n,u,r:cross(u,n)};
}
export function align(t,from,to,amount=1){
  const c=cross(from,to),s=mag(c),d=dot(from,to);
  if(s<1e-13)return d>0?t:turn(t,t.u,Math.PI*amount);
  return turn(t,scale(c,1/s),Math.atan2(s,d)*amount);
}
export function interpolate(t,goal,f){
  // Start along the great circle and remove any residual bank about the
  // target. Near-antipodal targets retain the original heading.
  const end=align(t,t.n,goal.n),step=align(t,t.n,goal.n,f);
  const bank=Math.atan2(dot(end.u,goal.r),dot(end.r,goal.r));
  return turn(step,step.n,bank*f);
}
export function lens(def,axes,w,h,zoom,cx=w/2,cy=h*.44){
  const ring=!!def.rings,thin=w<760&&w/h<1.04;
  const size=ring?Math.min(w*(thin?.186:.179),h*(thin?.14:.241)):
    Math.min(w*(thin?.407:.39),h*(thin?.252:h<510?.302:.339));
  const focal=size*(ring?8.6:5.3),q=1/(def.k*def.k)-1;
  const R=1/Math.sqrt(1+axes.n[2]**2*q);
  const height=(Math.hypot(1,focal/size)-1)/Math.max(1e-8,zoom);
  const ppm=focal/height,eye=R+height;
  return {def,...axes,w,h,zoom,cx,cy,q,R,eye,height,ppm,focal,
    radius:focal/Math.sqrt(height*(2*R+height)),mpp:def.radius*1000/ppm};
}
export function revise(p,t){return lens(p.def,t,p.w,p.h,p.zoom,p.cx,p.cy)}
// Use the smaller positive root of the ellipsoid intersection. Writing c
// in terms of height protects precision in the last few metres of a zoom.
export function trace(p,x,y){
  const sx=(x-p.cx)/p.focal,sy=(p.cy-y)/p.focal;
  const a=sub(add(scale(p.r,sx),scale(p.u,sy)),p.n);
  const b=p.eye*(-1+p.q*a[2]*p.n[2]),A=1+sx*sx+sy*sy+p.q*a[2]*a[2];
  const c=p.height*(2*p.R+p.height)/(p.R*p.R);
  const d=b*b-A*c;
  if(d<0||b>=0)return;
  const z=c/(Math.sqrt(d)-b);
  return add(add(scale(p.r,sx*z),scale(p.u,sy*z)),scale(p.n,p.R+(p.height-z)));
}
export function ground(p,x,y){
  const hit=trace(p,x,y);
  return hit&&coordinates(hit,p.def.k,p.def.graphic);
}
export function projectSpot(p,lon,lat){
  const n=face(p.def,[lon,lat]).n;
  const v=scale(n,1/Math.sqrt(1+p.q*n[2]**2));
  const normal=[v[0],v[1],v[2]*(1+p.q)];
  const ray=sub(scale(p.n,p.eye),v);
  if(dot(normal,ray)<=0)return;
  const z=dot(ray,p.n);
  return {x:p.cx-dot(p.r,ray)*p.focal/z,y:p.cy+dot(p.u,ray)*p.focal/z,depth:z,
    cosine:dot(norm(normal),norm(ray))};
}
// Work in world coordinates, so a drag from a crater to a new pixel maps
// that *same* crater to the pixel. Re-intersect only for an oblate planet.
export function pin(t,p,hit,x,y){
  const goal=norm(hit);
  for(let i=0;i<(p.q?5:1);i++){
    const current=trace(p,x,y);
    if(!current)break;
    const a=norm(current);
    if(mag(sub(a,goal))<1e-12)break;
    t=align(t,a,goal);p=revise(p,t);
  }
  return t;
}
export function drag(t,p,x,y,x1,y1){
  const a=trace(p,x,y),b=trace(p,x1,y1);
  if(a&&b)return pin(t,p,a,x1,y1);
  // Dragging in the surrounding sky still works. No pole clamp or seams.
  const dx=x1-x,dy=y1-y,d=Math.hypot(dx,dy);
  if(d<1e-6)return t;
  const axis=norm(add(scale(p.u,-dx),scale(p.r,-dy)));
  return turn(t,axis,d/Math.max(p.ppm,Math.min(p.w,p.h)*.21));
}
export function labelKm(km){
  if(km>=1e5)return +(km/10000).toFixed(1)+' 万公里';
  if(km>=1)return (+km.toPrecision(3)).toLocaleString('zh-CN')+' 公里';
  return +(km*1000).toPrecision(3)+' 米';
}
export function labelLocation(lon,lat,dp=2){
  lon=wrap(lon);
  return Math.abs(lat).toFixed(dp)+'°'+(lat>=0?'N':'S')+'  '+Math.abs(lon).toFixed(dp)+'°'+(lon>=0?'E':'W');
}
