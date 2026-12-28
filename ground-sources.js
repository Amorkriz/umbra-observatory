// Numerical heights only. Compressed lunar and Martian products remain on
// USGS storage. The local index contains byte counts, not terrain samples.
import {asset,clamp} from './atlas.js';
import {D,wrap} from './planet-math.js';
const usgs='https://astrogeology.usgs.gov/search/map/';
const pds='https://pds-geosciences.wustl.edu/';
const media=name=>asset('ground/'+name+'.bin');
const s3='https://asc-pds-services.s3.us-west-2.amazonaws.com/';
export const VOID=-32768;
export const supported=id=>['earth','moon','mars'].includes(id);
export const credits={
 earth:{source:'NOAA · ETOPO 2022',link:'https://doi.org/10.25921/fd45-gt74',credit:'NOAA National Centers for Environmental Information · ETOPO 2022 Surface · 水面以上',datum:'大地水准面'},
 moon:{source:'LRO · LOLA',link:pds+'missions/lro/lola.htm',credit:'NASA / GSFC · LOLA Science Team · PDS',datum:'相对 1,737.4 公里参考球'},
 mars:{source:'MGS · MOLA',link:pds+'missions/mgs/megdr.html',credit:'NASA / GSFC · MOLA Science Team · PDS',datum:'火星重力等势面'},
 terrain:{source:'Mapterhorn',link:'https://mapterhorn.com/attribution/',credit:'© Mapterhorn · 地形来源与署名见链接，包含 Copernicus DEM 等多种区域资料',datum:'高程基准随数据源变化'},
 lola:{source:'LRO · LOLA',link:usgs+'moon_lro_lola_dem_118m',credit:'NASA / GSFC · LOLA Science Team · USGS Astrogeology',datum:'相对 1,737.4 公里参考球'},
 sldem:{source:'LOLA + 辉夜号',link:'https://pgda.gsfc.nasa.gov/products/54',credit:'NASA / GSFC · JAXA / SELENE Terrain Camera · USGS · Barker et al. (2016) · SLDEM2015',datum:'相对 1,737.4 公里参考球'},
 hrsc:{source:'HRSC + MOLA',link:usgs+'mars_mgs_mola_mex_hrsc_blended_dem_global_200m',credit:'USGS · Fergason, Hare & Laura (2018) · NASA MOLA (CC0) · ESA / DLR / FU Berlin HRSC (CC BY-SA 3.0 IGO) · v2',datum:'火星重力等势面'}
};
export const grid=(body,id,z,w,h,edge,north=90,merc=false)=>({body,id,z,key:id+'/'+z,
  w,h,edge,north,merc,rate:id==='hrsc'?296.3735*360/106694:1,nx:Math.ceil(w/edge),ny:Math.ceil(h/edge),...credits[id==='etopo'?'earth':id]});
export const overview=(body,quick=false)=>grid(body,body,quick?0:1,quick?720:2880,quick?360:1440,720);
export const etopoGrid=()=>grid('earth','etopo',0,86400,43200,256);
export function liveGrid(body,lat,range){
 if(body==='earth'){
   if(Math.abs(lat)>84.5)return etopoGrid();
   const z=clamp(Math.round(Math.log2(40075017*Math.cos(lat*D)/Math.max(200,range*1.38))),4,12);
   const side=512*2**z;
   return grid(body,'terrain',z,side,side,512,85.0511287798,true);
 }
 if(body==='moon'){
   // Use the 59 m fusion in its actual latitude band. Switch before
   // its edge so views across the seam also have the global laser map.
   if(Math.abs(lat)<59.72&&range<36000)return grid(body,'sldem',0,184320,61440,512,60);
   const z=clamp(Math.floor(Math.log2(range/41000)+.46),0,3);
   return grid(body,'lola',z,92160>>z,46080>>z,512);
 }
 if(body==='mars'){
   // 128-pixel tiled overviews of the HRSC/MOLA blend. The 200 m
   // strip source uses 213388 bytes per row and is never fetched whole.
   const z=clamp(Math.floor(Math.log2(range/37000)+.3),0,4);
   return grid(body,'hrsc',z,Math.ceil(53347/2**z),Math.ceil(26673.5/2**z),128);
 }
}
export function spacing(g,def,lat){
 if(g.proj)return g.proj.step;
 return g.merc?2*Math.PI*def.radius*1000*Math.cos(lat*D)/g.w:
   2*g.north*D*def.radius*1000/g.h;
}
export function pixel(g,lon,lat){
 if(g.proj)return projected(g.proj,lon,lat);
 const u=Math.min(g.w-1e-6,(wrap(lon)+180)/360*g.w*g.rate);
 const y=g.merc?.5-Math.asinh(Math.tan(clamp(lat,-g.north,g.north)*D))/(2*Math.PI):.5-.5*lat/g.north;
 return [u,clamp(y*g.h*g.rate,0,g.h-1e-6)];
}
// Spherical equirectangular or planetocentric polar stereographic.
// Trust the COG's georeferencing. The catalogue footprint is for search.
export function projected(p,lon,lat){
 if(p.polar){
   const r=p.scale*Math.tan(Math.PI/4-p.polar*lat*D/2);
   const l=(lon-p.lon)*D;
   return [p.x+r*Math.sin(l),p.y+p.polar*r*Math.cos(l)];
 }
 return [p.x+wrap(lon-p.lon)*D*p.sx,p.y-lat*D*p.sy];
}
export function indexLunar(levels,u8){
 const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
 return levels.map(([w,h,origin,start])=>{
   const n=Math.ceil(w/512)*Math.ceil(h/512),offsets=new Float64Array(n+1);
   let at=origin;
   for(let i=0;i<n;i++){
     const bytes=v.getUint32(start+i*4,true);
     if(bytes<1||bytes>925000)throw Error('LOLA index');
     offsets[i]=at;at+=bytes+8;
   }
   offsets[n]=at;
   return offsets;
 });
}
export function section(level,i,offsets){
 if(offsets){
   if(i<0||i+1>=offsets.length)throw Error('LOLA tile');
   return [offsets[i],offsets[i+1]-offsets[i]-8];
 }
 const [w,h,base,,runs]=level;
 if(i<0||i>=Math.ceil(w/128)*Math.ceil(h/128))throw Error('HRSC tile');
 let delta=0;
 for(const [start,shift] of runs){if(start>i)break;delta=shift}
 return [base+32768*(i+delta),32768];
}
// TIFF 6.0 MSB-first LZW with its early code-width transition. All input
// and output sizes are bounded by a single known data block.
export function tiffLZW(src,size){
 const prefix=new Uint16Array(4096),suffix=new Uint8Array(4096);
 const temp=new Uint8Array(4097),out=new Uint8Array(size);
 for(let i=0;i<256;i++)suffix[i]=i;
 let n=0,k=0,bits=0,basket=0,width=9,next=258,last=-1,lead=0;
 while(k<src.length||bits>=width){
   while(bits<width){
     if(k===src.length)throw Error('LOLA short code');
     basket=basket*256+src[k++];bits+=8;
   }
   bits-=width;
   const code=basket>>>bits;basket&=(1<<bits)-1;
   if(code===256){width=9;next=258;last=-1;continue}
   if(code===257)break;
   if(code>next||code===next&&last<0)throw Error('LOLA dictionary');
   let j=0,c=code;
   if(c===next){temp[j++]=lead;c=last}
   while(c>=256){
     if(c>=next||j>=4096)throw Error('LOLA code');
     temp[j++]=suffix[c];c=prefix[c];
   }
   temp[j++]=lead=c;
   if(j+n>size)throw Error('LOLA size');
   while(j)out[n++]=temp[--j];
   if(last>=0&&next<4096){
     prefix[next]=last;suffix[next++]=lead;
     if(width<12&&next===(1<<width)-1)width++;
   }
   last=code;
 }
 if(n!==size)throw Error('LOLA incomplete');
 return out;
}
async function readLimited(stream,limit){
 const reader=stream.getReader(),parts=[];let total=0;
 try{
   for(;;){
     const {done,value}=await reader.read();if(done)break;
     total+=value.length;
     if(total>limit){await reader.cancel();throw Error('Excess tile data')}
     parts.push(value);
   }
 }finally{reader.releaseLock()}
 if(parts.length===1)return parts[0];
 const out=new Uint8Array(total);
 let start=0;for(const part of parts){out.set(part,start);start+=part.length}
 return out;
}
export const unpack=(data,format,limit)=>readLimited(new Blob([data]).stream().pipeThrough(new DecompressionStream(format)),limit);
export const getSmall=async(url,signal,limit=1100000)=>{
 const res=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
 if(!res.ok)throw Error('DEM '+res.status);
 return readLimited(res.body,limit);
};
export async function rangeBytes(url,start,size,signal){
 if(!Number.isSafeInteger(start)||start<0||!Number.isInteger(size)||size<1||size>1250000)throw Error('DEM address');
 const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',mode:'cors',signal,
     headers:{Range:'bytes='+start+'-'+(start+size-1)}});
 if(res.status!==206){
   res.body?.cancel().catch(()=>{});
   throw Error('DEM range '+res.status);
 }
 const data=await readLimited(res.body,size);
 if(data.length!==size)throw Error('Truncated DEM');
 return data;
}
export async function decodeGrid(g,src){
 const local=g.id===g.body,w=local?g.w===720?g.w:g.edge:g.edge;
 const n=w*(local&&g.w===720?360:w),target=2*n;
 const u8=local?await unpack(src,'gzip',target):g.id==='lola'?tiffLZW(src,target):
   g.id==='sldem'?await unpack(src,'deflate',target):src;
 if(u8.length!==target)throw Error('DEM shape');
 const data=new Int16Array(u8.buffer.slice(u8.byteOffset,u8.byteOffset+target));
 if(local||g.id==='sldem'){
   for(let i=0;i<n;i+=w)for(let j=i+1;j<i+w;j++)data[j]+=data[j-1];
 }
 return {data,factor:g.id==='sldem'?.5:1};
}
const pending=new Map();
function shared(key,load){
 if(!pending.has(key))pending.set(key,load().catch(e=>{pending.delete(key);throw e}));
 return pending.get(key);
}
async function indexFor(g){
 const atlas=await shared('atlas',async()=>{
   const bytes=await getSmall('./assets/ground/atlas.json',AbortSignal.timeout?.(18000),85000);
   return JSON.parse(new TextDecoder().decode(bytes));
 });
 const item=atlas[g.id];
 if(!item||!item.url.startsWith(s3))throw Error('Unexpected terrain host');
 const offsets=g.id==='hrsc'?null:await shared(g.id,async()=>{
   const bytes=await getSmall(media(g.id+'-sizes'),AbortSignal.timeout?.(18000));
   return indexLunar(item.levels,await unpack(bytes,'gzip',320000));
 });
 const level=item.levels[g.z];
 if(level?.[0]!==g.w||level?.[1]!==g.h)throw Error('DEM version');
 return {url:item.url,level,offsets:offsets?.[g.z]};
}
export function terrarium(samples){
 const data=new Float32Array(samples.length/4);
 for(let i=0,j=0;i<samples.length;i+=4,j++){
   const h=samples[i]*256+samples[i+1]+samples[i+2]/256-32768;
   data[j]=samples[i+3]&&h>=-11500&&h<=9300?h:VOID;
 }
 return {data,factor:1};
}
export async function earthTile({g,x,y},signal){
 const b=await getSmall('https://tiles.mapterhorn.com/'+(g.photo?'imagery/':'')+g.z+'/'+x+'/'+y+'.webp',signal,1350000);
 const tile=await createImageBitmap(new Blob([b],{type:'image/webp'}),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
 try{
   if(tile.width!==512||tile.height!==512)throw Error('Terrain image shape');
   const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(512,512):document.createElement('canvas');
   canvas.width=canvas.height=512;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(tile,0,0);
   const values=ctx.getImageData(0,0,512,512).data;
   return g.photo?{data:new Uint8Array(values.buffer),factor:1}:terrarium(values);
 }finally{tile.close()}
}
// The polar caps and some coastal or open-water cells have no Web
// Mercator tile. Use the published ETOPO surface throughout those areas,
// keeping the last 16 pixels of each 15-degree sheet.
export function floatDirectory(buffer){
 const v=new DataView(buffer.buffer,buffer.byteOffset,buffer.byteLength);
 const i16=i=>v.getUint16(i,true),i32=i=>v.getUint32(i,true);
 if(i32(0)!==0x2a4949)throw Error('ETOPO header');
 const base=i32(4),count=i16(base),tags={};
 for(let i=0;i<count;i++){
   const at=base+2+i*12,type=i16(at+2),n=i32(at+4);
   if(![3,4].includes(type)||n>4096)continue;
   const p=n*(type===3?2:4)<=4?at+8:i32(at+8);
   tags[i16(at)]=Array.from({length:n},(_,j)=>type===3?i16(p+j*2):i32(p+j*4));
 }
 if(![256,257,258,259,317,322,323,339].every((t,i)=>tags[t]?.[0]===[3600,3600,32,8,3,256,256,3][i]))throw Error('ETOPO format');
 return i=>[tags[324][i],tags[325][i]];
}
export function floatPredictor(src,n){
 if(src.byteLength!==n*n*4)throw Error('Floating point block');
 const out=new Float32Array(n*n),v=new Uint8Array(out.buffer);
 for(let k=0;k<src.length;k+=4*n){
   for(let x=k+1;x<k+4*n;x++)src[x]+=src[x-1];
   for(let i=0;i<n;i++){
     const a=k+4*i;
     v[a]=src[k+i+3*n];v[a+1]=src[k+i+2*n];
     v[a+2]=src[k+i+n];v[a+3]=src[k+i];
   }
 }
 return out;
}
export async function unfloat(bytes){
 return floatPredictor(await unpack(bytes,'deflate',262144),256);
}
const sheets=new Map();
async function etopo({x,y,g},signal){
 const data=new Float32Array(65536);data.fill(VOID);
 for(let v=y*256;v<Math.min((y+1)*256,g.h);){
   const b=Math.floor(v/3600),j=Math.floor((v-b*3600)/256),sy=b*3600+j*256;
   const endY=Math.min((y+1)*256,(b+1)*3600,sy+256);
   for(let u=x*256;u<Math.min((x+1)*256,g.w);){
     const a=Math.floor(u/3600),i=Math.floor((u-a*3600)/256),sx=a*3600+i*256;
     const endX=Math.min((x+1)*256,(a+1)*3600,sx+256);
     const north=90-b*15,west=-180+a*15;
     const code=(north>=0?'N':'S')+String(Math.abs(north)).padStart(2,'0')+
       (west<0?'W':'E')+String(Math.abs(west)).padStart(3,'0');
     const url='https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/ETOPO_2022_v1_15s_'+code+'_surface.tif';
     const pos=await shared(code,async()=>floatDirectory(await rangeBytes(url,0,4096,AbortSignal.timeout?.(14500))));
     const key=code+'@'+i+','+j;
     let src=sheets.get(key);
     if(!src){
       src=await unfloat(await rangeBytes(url,...pos(j*15+i),signal));
       sheets.set(key,src);
       if(sheets.size>28)sheets.delete(sheets.keys().next().value);
     }
     for(let r=v;r<endY;r++)for(let c=u;c<endX;c++){
       const h=src[(r-sy)*256+c-sx];
       data[(r-y*256)*256+c-x*256]=h>=-12000&&h<9500?Math.max(0,h):VOID;
     }
     u=endX;
   }
   v=endY;
 }
 return {data,factor:1};
}
export async function loadDEM(job,signal){
 const {g,x,y}=job;
 if(g.read)return g.read(x,y,signal);
 if(g.id===g.body){
    const src=await getSmall(media(g.body+(g.z?'-'+x+'-'+y:'')),signal,1600000);
    return decodeGrid(g,src);
 }
 if(g.id==='terrain'||g.merc)return earthTile(job,signal);
 if(g.id==='etopo')return etopo(job,signal);
 const {url,level,offsets}=await indexFor(g);
 const [start,len]=section(level,x+g.nx*y,offsets);
 return decodeGrid(g,await rangeBytes(url,start,len,signal));
}
