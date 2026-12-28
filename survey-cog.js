// Reader for the Astrogeology team's public, losslessly compressed COGs.
// A single-range GET must return just that interval. Unrecognised formats,
// incomplete tiles and invalid projection metadata never reach the shader.
import {D,wrap} from './planet-math.js';
import {unpack,floatPredictor,rangeBytes,VOID} from './ground-sources.js';

const widthOf={1:1,2:1,3:2,4:4,12:8,16:8};
const requireValue=(test,msg)=>{if(!test)throw Error('COG '+msg)};
const u64=(view,i)=>view.getUint32(i,true)+4294967296*view.getUint32(i+4,true);
const readAt=(view,i,type)=>type===3?view.getUint16(i,true):type===4?view.getUint32(i,true):
   type===16?u64(view,i):type===12?view.getFloat64(i,true):view.getUint8(i);
export function directory(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
 const magic=v.getUint16(2,true),big=magic===43;
 requireValue(v.getUint16(0,true)===0x4949&&(magic===42||big&&v.getUint16(4,true)===8),'TIFF');
 const ptr=i=>big?u64(v,i):v.getUint32(i,true),levels=[];
 let start=ptr(big?8:4);
 while(start>0&&start<bytes.length-32&&levels.length<10){
   const count=big?u64(v,start):v.getUint16(start,true);
   const first=start+(big?8:2),size=big?20:12;
   if(count>96||first+count*size+8>bytes.length)break;
   const tags=new Map();
   for(let j=0;j<count;j++){
     const p=first+j*size,k=v.getUint16(p,true),type=v.getUint16(p+2,true);
     const width=widthOf[type],n=ptr(p+4);
     if(!width||n<1||n>500000)continue;
     const inline=p+(big?12:8),off=n*width>(big?8:4)?ptr(inline):inline;
     if(!Number.isSafeInteger(off)||off<0)continue;
     tags.set(k,{type,off,n,width});
   }
   const read=(tag,i=0,fallback)=>{
     const t=tags.get(tag);
     if(!t||i>=t.n||t.off+(i+1)*t.width>bytes.length)return fallback;
     return readAt(v,t.off+t.width*i,t.type);
   };
   const string=key=>{
     const t=tags.get(key);
     if(!t||t.type!==2||t.off+t.n>bytes.length||t.n>16384)return '';
     return new TextDecoder().decode(bytes.subarray(t.off,t.off+t.n)).replace(/\0.*$/s,'');
   };
   const geo=k=>{
     const n=read(34735,3)||0;
     for(let j=4;j<=(n*4)&&j<256;j+=4){
       if(read(34735,j)!==k)continue;
       const table=read(34735,j+1),offset=read(34735,j+3);
       return table?read(table,offset):offset;
     }
   };
   const w=read(256),h=read(257),edge=read(322);
   if([256,512].includes(edge)&&edge===read(323)&&w>0&&h>0&&w<500000&&h<500000&&
         read(259)===8&&read(277,0,1)===1&&[16,32].includes(read(258))){
     const nx=Math.ceil(w/edge),ny=Math.ceil(h/edge),offset=tags.get(324),size=tags.get(325);
     if(offset?.n===nx*ny&&size?.n===nx*ny&&[offset,size].every(t=>[3,4,16].includes(t.type))){
       const level={read,string,geo,nx,ny,w,h,edge,offset,size,format:read(339,0,1),bits:read(258),predictor:read(317,0,1)};
       levels.push(level);
     }
   }
   start=ptr(first+size*count);
 }
 requireValue(levels.length,'directory');
 return levels;
}
export function projection(first,level,body){
 const {geo,read}=first,R=geo(2057);
 const scale=read(33550,0),gap=read(33550,1);
 const step=scale*first.w/level.w,sy=gap*first.h/level.h;
 const offsX=read(33922,3),offsY=read(33922,4);
 requireValue(Math.abs(R-(body==='mars'?3396190:1737400))<2&&Math.abs(geo(2058)-R)<1,'radius');
 requireValue(step>.07&&step<5000&&Math.abs(step/sy-1)<.04&&Number.isFinite(offsX+offsY)&&
    (geo(3082)||0)===0&&(geo(3083)||0)===0&&read(33922)===0&&read(33922,1)===0,'transform');
 const x=-offsX/step,y=offsY/sy;
 if(geo(3075)===17){
    const lon=geo(3088)??geo(3080)??0,parallel=geo(3078)??0;
    requireValue(Math.abs(parallel)<89&&!(geo(3089)||0)&&Number.isFinite(lon),'EQC');
    // Move the origin to the image centre so a strip crossing 180° does
    // not get split by normalisation of its central meridian.
    const sx=R*Math.cos(parallel*D)/step;
    return {step,x:level.w*.5,y,sx,sy:R/sy,lon:wrap(lon+(level.w*.5-x)/(D*sx)),polar:0};
 }
 if(geo(3075)===15){
    const pole=geo(3081),scale=geo(3092)??1;
    requireValue(Math.abs(pole)===90&&scale>.8&&scale<=1.01,'polar');
    return {step,x,y,lon:geo(3095)||0,polar:Math.sign(pole),scale:2*R*scale/step,sx:0,sy:0};
 }
 throw Error('COG projection');
}
export async function decodeBlock(level,bytes){
 const {edge:n,format,bits,predictor}=level;
 const size=n*n*bits/8;
 const a=await unpack(bytes,'deflate',size);
 requireValue(a.length===size,'shape');
 if(format===3&&bits===32&&predictor===3)return floatPredictor(a,n);
 requireValue((format===3&&bits===32||format===1&&bits===16)&&[1,2].includes(predictor),'predictor');
 const b=a.byteOffset===0&&a.byteLength===a.buffer.byteLength?a.buffer:a.slice().buffer;
 if(predictor===2){
   const dest=bits===32?new Uint32Array(b):new Uint16Array(b);
   for(let i=0;i<dest.length;i+=n)for(let j=i+1;j<i+n;j++)dest[j]+=dest[j-1];
 }
 return format===3?new Float32Array(b):new Uint16Array(b);
}
function blockAddress(level,header){
 const {offset,size,nx,ny}=level;
 const v=new DataView(header.buffer,header.byteOffset,header.length);
 return (x,y)=>{
   requireValue(x>=0&&x<nx&&y>=0&&y<ny,'outside');
   const i=y*nx+x;
   const get=t=>readAt(v,t.off+i*t.width,t.type);
   const a=get(offset),s=get(size);
   requireValue(Number.isSafeInteger(a)&&a>50&&a<2**40&&s>0&&s<1250000,'address');
   return [a,s];
 };
}
// The overview directories fit near the start. If the selected level has a
// longer offset table, fetch its remaining bytes once and bound the cache.
export async function cog(url,body,mpp,image,signal){
 const bytes=await rangeBytes(url,0,image?32768:16384,signal);
 const levels=directory(bytes),first=levels[0];
 requireValue(image||first.format===3&&first.bits===32,'elevation');
 let chosen=first,proj=projection(first,first,body);
 for(const l of levels.slice(1)){
   if(l.w>=chosen.w||l.format!==first.format||l.bits!==first.bits)continue;
   const p=projection(first,l,body);
   if(p.step>mpp*1.45)break;
   chosen=l;proj=p;
 }
 const end=Math.max(...[chosen.offset,chosen.size].map(t=>t.off+t.n*t.width));
 requireValue(end<=1200000,'table length');
 let head=bytes;
 if(end>bytes.length){
   const tail=await rangeBytes(url,bytes.length,end-bytes.length,signal);
   head=new Uint8Array(end);head.set(bytes);head.set(tail,bytes.length);
 }
 const address=blockAddress(chosen,head);
 const {w,h,nx,ny,edge}=chosen;
 const noData=first.string(42113);
 const invalid=noData?Number(noData):image?0:VOID;
 const read=async(x,y,abort)=>{
   const [off,size]=address(x,y);
   const data=await decodeBlock(chosen,await rangeBytes(url,off,size,abort));
   if(!image)for(let i=0;i<data.length;i++){
     const h=data[i];
     if(!Number.isFinite(h)||h===invalid||h< -13000||h>(body==='moon'?12000:25500))data[i]=VOID;
   }
   return {data,factor:1};
 };
 return {body,w,h,edge,nx,ny,north:90,rate:1,proj,read,invalid,url,z:levels.indexOf(chosen)};
}
