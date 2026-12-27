// A single WCS-defined image quickly provides an overview while the HiPS
// tiles arrive. Both use the very same tangent plane and image bounds.
// https://alasky.cds.unistra.fr/hips-image-services/hips2fits
export function cutoutWCS(p,w,h){
  const {t,width,height,left,top}=p;
  const a=t.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const x=width/w,y=height/h;
  return {NAXIS:2,NAXIS1:w,NAXIS2:h,CTYPE1:'RA---TAN',CTYPE2:'DEC--TAN',
    CUNIT1:'deg',CUNIT2:'deg',CRVAL1:t.ra,CRVAL2:t.dec,
    CRPIX1:.5-left/x,CRPIX2:h+.5+top/y,
    CD1_1:-c*x,CD1_2:-s*y,CD2_1:-s*x,CD2_2:c*y};
}
export function cutoutURL(id,p,w,h){
  const wcs=JSON.stringify(cutoutWCS(p,w,h));
  return 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits?'+new URLSearchParams({hips:id,wcs,format:'png'});
}
// Outreach plates sometimes have opaque black wedges *outside* the image.
// Only omit zero RGB padding connected to the edge or transparent pixels.
// Retain dark emission and all enclosed zero-valued pixels.
export function trimPadding(data,w,h){
  const count=w*h;
  let queue,read=0,write=0;
  const add=i=>{
    const k=i*4;
    if(!data[k+3]||data[k]||data[k+1]||data[k+2])return;
    if(!queue)queue=new Uint32Array(count);
    queue[write++]=i;data[k+3]=0;
  };
  for(let i=0,k=0;i<count;i++,k+=4){
    if(!data[k+3]||data[k]||data[k+1]||data[k+2])continue;
    if(i<w||i>=count-w||!(i%w)||i%w===w-1||!data[k-1]||!data[k+7]||!data[k+3-4*w]||!data[k+3+4*w])add(i);
  }
  while(read<write){
    const i=queue[read++];
    if(i>=w)add(i-w);
    if(i<count-w)add(i+w);
    if(i%w)add(i-1);
    if(i%w<w-1)add(i+1);
  }
  return write;
}
export function coverageStats(data,w,h){
  let area=0,light=0,core=0,inner=0;
  const x0=w*.35,y0=h*.35,x1=w*.65,y1=h*.65;
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
    const mid=i>=x0&&i<=x1&&j>=y0&&j<=y1;
    if(mid)inner++;
    if(data[k+3]<24)continue;
    area++;if(mid)core++;
    if(data[k]+data[k+1]+data[k+2]>8)light++;
  }
  return {area:area/(w*h),core:core/(inner||1),light:light/(w*h)};
}
export async function readCutout(layer,patch,signal,limit=442){
  const size=Math.max(patch.w,patch.h),ratio=Math.min(1,limit/size);
  const w=Math.max(24,Math.round(patch.w*ratio)),h=Math.max(24,Math.round(patch.h*ratio));
  if(signal.aborted)return;
  const ctrl=new AbortController(),stop=()=>ctrl.abort();
  const timer=setTimeout(stop,limit<750?12000:24200);
  signal.addEventListener('abort',stop,{once:true});
  let img,url;
  try{
    const response=await fetch(cutoutURL(layer.id,patch,w,h),{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok||!response.headers.get('Content-Type')?.startsWith('image/png')||Number(response.headers.get('Content-Length'))>5100000)return;
    const blob=await response.blob();
    if(signal.aborted||blob.size>5100000)return;
    if(globalThis.createImageBitmap)img=await createImageBitmap(blob);
    else{img=new Image();img.src=url=URL.createObjectURL(blob);await img.decode()}
    if(signal.aborted||img.width!==w||img.height!==h)return;
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,0,0);
    const pixels=ctx.getImageData(0,0,w,h);
    if(['webb','hst'].includes(layer.key)&&trimPadding(pixels.data,w,h))ctx.putImageData(pixels,0,0);
    const stats=coverageStats(pixels.data,w,h);
    if(stats.area<.001||stats.light<.00015)return;
    return {...patch,w,h,canvas,layer,...stats,order:patch.order,step:patch.width/w,cutout:true,preview:limit<750};
  }catch{return}
  finally{
    clearTimeout(timer);signal.removeEventListener('abort',stop);
    img?.close?.();if(url)URL.revokeObjectURL(url);
  }
}

