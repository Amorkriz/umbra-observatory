import {random,starColor,clamp,sub,mag,add,scale,MW} from './atlas.js';
import {simStar} from './navigation.js';

const TAU=Math.PI*2;
const normal=rand=>Math.sqrt(-2*Math.log(.000001+rand()))*Math.cos(TAU*rand());
export const countFor=w=>w<680?86000:161000;

// Rejection sample the density map once. Each sample receives an independent
// height, size, color and parallax. Near the bulge the disk thickens.
export function makeDisk(img,count) {
  const w=img.width,h=img.height;
  const off=document.createElement('canvas');off.width=w;off.height=h;
  const ctx=off.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(img,0,0);
  const pixels=ctx.getImageData(0,0,w,h).data;
  const rnd=random(83197),out=new Float32Array(count*8);
  let i=0;
  while(i<count*8){
    const x=rnd()-.5,y=rnd()-.5,r=Math.hypot(x,y);
    if(r>.5)continue;
    const offset=4*(Math.floor((y+.5)*h)*w+Math.floor((x+.5)*w));
    const red=pixels[offset]/255,green=pixels[offset+1]/255,blue=pixels[offset+2]/255;
    const intensity=(red+green+blue)*.33333;
    if(rnd()>.026+1.62*intensity**1.45)continue;
    const spread=.0084+.043*Math.exp(-17*r);
    const z=normal(rnd)*spread*(.45+1.64*rnd()**3);
    const cool=rnd()*.63+.38*clamp(r*3);
    const spark=rnd()**13;
    out[i++]=x;out[i++]=y;out[i++]=z;
    out[i++]=1.42+1.24*rnd()+spark*2.8+12*screenFlares(rnd);
    out[i++]=clamp(.99-.46*cool+red*.41);
    out[i++]=clamp(.56+.33*cool+.27*green);
    out[i++]=clamp(.33+.72*cool+.55*blue);
    out[i++]=(.048+.26*spark+.14*rnd()**4)*(.66+intensity*.86);
  }
  return out;
}
const screenFlares=rnd=>rnd()>.997?.18+rnd()**3:0;

export function spheroid(count,irregular=false) {
  const rnd=random(irregular?839759:78197),a=new Float32Array(count*8);
  const knots=Array.from({length:19},()=>[normal(rnd)*.137,normal(rnd)*.084,normal(rnd)*.045]);
  for(let i=0;i<a.length;){
    let r=.017+.152*rnd()**1.58;
    const k=knots[Math.floor(rnd()*knots.length)];
    const p=irregular? [0,1,2].map(j=>k[j]+r*normal(rnd)*.5):[r*normal(rnd),r*normal(rnd)*.87,r*normal(rnd)*.65];
    if(mag(p)>.48)continue;
    for(let j of p)a[i++]=j;
    const blue=rnd()>.79||irregular&&rnd()>.24;
    a[i++]=1.53+1.14*rnd()+5*rnd()**13;
    a[i++]=blue?.55:1;a[i++]=.63+.33*rnd();a[i++]=blue?1:.57;
    a[i++]=(.055+.39*rnd()**8)*(irregular?1.1:.54);
  }
  return a;
}
export function makeSky(count=62000) {
  const rnd=random(597761),a=new Float32Array(count*8);
  for(let i=0;i<a.length;){
    const z=rnd()*2-1,t=rnd()*TAU,r=Math.sqrt(1-z*z),shine=rnd()**9;
    const intense=rnd()>.987;
    const color=starColor(rnd()*1.27-.33);
    a[i++]=r*Math.sin(t);a[i++]=r*Math.cos(t);a[i++]=z;
    a[i++]=1.3+2*rnd()+4.9*shine+(intense?15*rnd():0);
    a[i++]=color[0];a[i++]=color[1];a[i++]=color[2];
    a[i++]=.065+shine*.89+(intense?.7:0)+.27*rnd()**2;
  }
  return a;
}

export function localStars(atlas) {
  const {n,f,bytes,shorts,named}=atlas;
  const a=new Float32Array(n*8);
  for(let i=0;i<n;i++){
    const j=i*7,k=i*8;
    const color=bytes[i*28+26];
    const c=starColor(color===-128?.64:color/40);
    const b=clamp((11.6-shorts[i*14+12]/100)/12);
    const special=named.has(i);
    a[k]=f[j+3];a[k+1]=f[j+4];a[k+2]=f[j+5];
    a[k+3]=3+b*b*10+(special?9:0);
    a[k+4]=c[0];a[k+5]=c[1];a[k+6]=c[2];
    a[k+7]=.36+.74*b+(special?.48:0);
  }
  return a;
}
export function islandField(atlas) {
  const all=[MW,...atlas.galaxies],a=new Float32Array(all.length*8);
  const rnd=random(3617);
  for(let i=0;i<all.length;i++){
    const g=all[i],k=8*i;
    a.set(g.pos,k);
    a[k+3]=g.prominent||g===MW?20:4+5*rnd()+Math.min(g.size/19000,5);
    const c=g.style===1?[1,.76,.54]:g.style===2?[.61,.8,1]:[.89,.92,1];
    a.set(c,k+4);
    a[k+7]=g.prominent||g===MW?.97:g.m===-1?.54:.36+.61*rnd();
  }
  return a;
}

// Model of a large-scale web: clustered nodes linked to their nearest
// neighbours by gently curved, variable-width bundles. Not a redshift survey.
export function web(seed=1918,n=610,points=185000) {
  const rnd=random(seed),nodes=[[0,0,0]],segments=[];
  while(nodes.length<n) {
    const p=[rnd()-.5,rnd()-.5,rnd()-.5];
    if(mag(p)<.48)nodes.push(p);
  }
  for(let i=0;i<n;i++) {
    const p=nodes[i],list=[];
    for(let j=0;j<n;j++) if(j!==i) {
      const d=sub(nodes[j],p);
      const dist=d[0]*d[0]+d[1]*d[1]+d[2]*d[2];
      if(dist<.04)list.push([dist,j]);
    }
    list.sort((a,b)=>a[0]-b[0]);
    for(let [,j] of list.slice(0,3+Math.floor(rnd()*3))) {
      if(j>i)segments.push([p,sub(nodes[j],p),[normal(rnd)*.012,normal(rnd)*.012,normal(rnd)*.012],.61+rnd()*.75,rnd()]);
    }
  }
  const data=new Float32Array(points*8);
  let k=0;
  while(k<data.length){
    const [p,d,w,brightness,kind]=segments[Math.floor(rnd()*segments.length)];
    const f=rnd(),a=f*f*(3-2*f),s=Math.sin(Math.PI*a);
    const width=.00065+.005*rnd()**4+(rnd()>.92?.018*rnd():.0011*rnd());
    const x=p[0]+a*d[0]+s*w[0]+normal(rnd)*width;
    const y=p[1]+a*d[1]+s*w[1]+normal(rnd)*width;
    const z=p[2]+a*d[2]+s*w[2]+normal(rnd)*width;
    if(x*x+y*y+z*z>.25)continue;
    const spark=rnd()**15,halo=rnd()<.074;
    data[k++]=x;data[k++]=y;data[k++]=z;
    data[k++]=halo?13+23*rnd():1.4+3.66*rnd()+spark*5;
    const warm=kind>.815||spark>.82;
    data[k++]=warm?1:.35+.31*kind;data[k++]=warm?.59:.54+.16*kind;data[k++]=warm?.33:1;
    data[k++]=brightness*(halo?.027:.085+.119*rnd()+spark*.18);
  }
  return data;
}
// Always generate positions from a stable key. The detail level can be
// persisted in a URL without serializing an array of local stars.
export function stellarLayer(host,level) {
  const rnd=random(7194+host.seed*183+level*23);
  const count=2670,scale=host.size*10**(-1-level);
  const a=new Float32Array(count*8),marks=[];
  for(let i=0;i<count;i++){
    const p=[rnd()-.5,rnd()-.5,(rnd()-.5)*(level===0?.39:1)];
    const ci=rnd()*1.99-.27,k=i*8;
    const size=2.28+3.82*rnd()+13*rnd()**17;
    a.set(p,k);a[k+3]=size;a.set(starColor(ci),k+4);a[k+7]=.18+.65*rnd()**4;
    if(size>11)marks.push(simStar(host,10000*(level+1)+i,add(host.pos,p.map(v=>v*scale)),ci));
  }
  return {a,scale,marks};
}

// A low-opacity hypothesis layer and two planetesimal belts. The point
// samples illustrate populations and are not assigned catalog identifiers.
export function debris(belt=false) {
  const rnd=random(belt?29176:6721);
  const n=belt?17300:41600;
  const data=new Float32Array(n*8);
  for(let i=0;i<data.length;i+=8){
    const a=rnd()*TAU;
    const z=belt?normal(rnd)*.059:rnd()*2-1;
    const d=belt?(30+20*(rnd()*.57+rnd()*.43)):(.042+1.16*Math.pow(rnd(),1.46));
    const r=d*Math.sqrt(Math.max(0,1-z*z));
    const bright=rnd()**8;
    data[i]=r*Math.cos(a);data[i+1]=r*Math.sin(a);data[i+2]=z*d;
    data[i+3]=1.04+1.7*rnd()+2.08*bright;
    data[i+4]=.52+.37*rnd();data[i+5]=.66+.28*rnd();data[i+6]=1;
    data[i+7]=.052+.14*rnd()+.28*bright;
  }
  return data;
}

export function densityWaves(host,[arms,pitch,ring],count){
  const rnd=random(763+host.seed),a=new Float32Array(count*8);
  let i=0;
  while(i<a.length){
    let r=Math.sqrt(rnd())*.458;
    if(ring<-.5&&rnd()<.39)r=(rnd()<.72?.232:.335)+.018*normal(rnd);
    let phase=Math.log(.064+r)*pitch+Math.floor(rnd()*arms)*TAU/arms;
    phase+=(rnd()<.14?2.5:.28)*normal(rnd);
    const bulge=rnd()<.26;
    if(bulge){r=Math.pow(rnd(),1.54)*.18;phase=rnd()*TAU}
    let x=r*Math.cos(phase),y=r*Math.sin(phase);
    if(ring>1.5&&rnd()<.095){x=-.35+normal(rnd)*.035;y=.304+normal(rnd)*.032;r=.05}
    const warmth=clamp(1.23-r*3.4+normal(rnd)*.29);
    const bright=rnd()**7;
    a[i++]=x;a[i++]=y;a[i++]=normal(rnd)*(bulge?.031:.0097);
    a[i++]=1.76+rnd()+3.63*bright+14*screenFlares(rnd);
    a[i++]=.51+.49*warmth;
    a[i++]=.72+.21*rnd();a[i++]=1-warmth*.45;
    a[i++]=.061+.33*bright;
  }
  return a;
}
