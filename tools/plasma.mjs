// Creates a tileable, scalar density field in (azimuth, log radius) coordinates.
// Only used when changing the art direction. Run with Node and sharp installed.
import sharp from "sharp";
import {fileURLToPath} from "node:url";
import {existsSync} from 'node:fs';
const path=existsSync(new URL('../dist/index.html', import.meta.url))?'../dist/assets/':'../assets/';
const W=1536, H=2048;
const output = new Uint8Array(W*H);
let seed = 120221;
function random() { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }
const grid = Float32Array.from({length:256*256},()=>random()*2-1);
function wrap(i,period){return ((i%period)+period)%period}
function lattice(x,y){return grid[((y*131+x*1597)&65535)]}
function noise(x,y,sx,sy) {
  x*=sx; y*=sy;
  const j=Math.floor(x),k=Math.floor(y);
  const ix=wrap(j,sx), iy=wrap(k,sy), jx=wrap(j+1,sx), jy=wrap(k+1,sy);
  x-=j; y-=k;
  const f=x*x*(3-2*x),g=y*y*(3-2*y);
  return (1-g)*((1-f)*lattice(ix,iy)+f*lattice(jx,iy))
       +g*((1-f)*lattice(ix,jy)+f*lattice(jx,jy));
}
const tau=Math.PI*2;
for(let j=0;j<H;j++){
  for(let i=0;i<W;i++){
    const u=i/W,v=j/H;
    const warp=noise(u,v,5,24)*.006 + noise(u,v,10,41)*.0032 + noise(u,v,26,77)*.0018;
    const x=u+v*2+warp*6, y=v+warp;
    const curl=noise(x,y,18,84)*.0025+noise(x+.122,y,49,240)*.001;
    const c=y+curl, d=x+curl*4;
    const swirl=noise(d,c,9,63)*.57+noise(d,c,26,148)*.36+noise(d,c,44,309)*.21+
         noise(d,c,121,632)*.157+noise(d,c,245,1063)*.13+noise(d,c,488,1900)*.095;
    const wisps=Math.pow(1-Math.abs(noise(d,c,40,297)),4)*.26+Math.pow(1-Math.abs(noise(d,c,83,420)),6)*.16;
    const strands=noise(u+v*3,v+warp*.28,6,271)*.32+noise(u+v*4,v+warp*.25,9,487)*.2+noise(u,v+warp*.13,4,1011)*.109;
    const clouds=noise(x,y,5,15)*.36 + noise(u,v,15,49)*.23;
    const fine=(random()-.5)*.14;
    const f=swirl+strands+wisps+clouds+fine;
    output[i+j*W]=Math.min(255,Math.max(0,Math.round(113+f*93)));
  }
}
await sharp(output,{raw:{width:W,height:H,channels:1}}).webp({quality:88,effort:6}).toFile(fileURLToPath(new URL(path+'plasma.webp',import.meta.url)));
