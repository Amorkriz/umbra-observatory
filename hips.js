// ICRS TAN projection and nested HEALPix. A tile is always a real survey
// image. These routines only transform coordinates and resample its pixels.
const D=Math.PI/180;
const TAU=2*Math.PI;
export const cellWidth=180/Math.PI*Math.sqrt(Math.PI/3);
export const sampleWidth=cellWidth/512;
export function tangent(ra,dec,angle=0){
  const a=ra*D,b=dec*D,t=angle*D;
  const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const ct=Math.cos(t),st=Math.sin(t);
  // One unit on the tangent plane is 1 degree in the small-angle limit.
  // For zero rotation, north is up and east is left.
  return {
    ra,dec,angle,
    x:ca*cb,y:sa*cb,z:sb,
    xx:D*(sa*ct+ca*sb*st),xy:D*(-ca*ct+sa*sb*st),xz:-D*cb*st,
    yx:D*(-sa*st+ca*sb*ct),yy:D*(ca*st+sa*sb*ct),yz:-D*cb*ct
  };
}
export function direction(t,u,v){
  const x=t.x+t.xx*u+t.yx*v,y=t.y+t.xy*u+t.yy*v,z=t.z+t.xz*u+t.yz*v;
  return {ra:(Math.atan2(y,x)/D+360)%360,dec:Math.atan2(z,Math.hypot(x,y))/D};
}
export function project(t,ra,dec){
  const a=ra*D,b=dec*D,c=Math.cos(b);
  const x=Math.cos(a)*c,y=Math.sin(a)*c,z=Math.sin(b);
  const div=(t.x*x+t.y*y+t.z*z)*D*D;
  if(!(div>1e-15))return;
  return {u:(t.xx*x+t.xy*y+t.xz*z)/div,v:(t.yx*x+t.yy*y+t.yz*z)/div};
}
export function arcSpan(t,u,v,width){
  const a=direction(t,u-width/2,v),b=direction(t,u+width/2,v);
  return angular(a,b);
}
export function angular(a,b){
  const s=Math.sin((a.dec-b.dec)*D*.5),c=Math.sin((a.ra-b.ra)*D*.5);
  return 2*Math.asin(Math.min(1,Math.sqrt(s*s+c*c*Math.cos(a.dec*D)*Math.cos(b.dec*D))))/D;
}
export function formatAngle(deg){
  if(deg>=1)return Number(deg.toFixed(2))+'°';
  if(deg*60>=1)return Number((deg*60).toFixed(2))+'′';
  return Number((deg*3600).toFixed(2))+'″';
}
function spread(value){
  // Tile orders used here are <= 15. Avoid overflowing the full pixel ID
  // when combining the face number and local interleaved coordinates.
  let x=value&65535;
  x=(x|(x<<8))&0x00ff00ff;
  x=(x|(x<<4))&0x0f0f0f0f;
  x=(x|(x<<2))&0x33333333;
  return (x|(x<<1))&0x55555555;
}
function nested(turn,z,n,out){
  const q=turn<0?turn+4:turn>=4?turn-4:turn;
  const az=Math.abs(z);
  let face,x,y;
  if(az<=2/3){
    const a=.5+q,b=.75*z;
    const l=a-b,r=a+b,f=Math.floor(l),g=Math.floor(r);
    face=f===g?(f|4):f<g?f:g+8;
    x=n*(r-g);y=n*(1-l+f);
  }else{
    const f=Math.floor(q),a=q-f,nr=n*Math.sqrt(Math.max(0,3*(1-az)));
    const l=a*nr,r=(1-a)*nr;
    if(z>0){face=f;x=n-r;y=n-l}
    else{face=f+8;x=l;y=r}
  }
  const i=Math.min(n-1,Math.max(0,Math.floor(x))),j=Math.min(n-1,Math.max(0,Math.floor(y)));
  out.id=face*n*n+spread(i)+2*spread(j);
  // HiPS PNG/JPEG scanlines: the local HEALPix y axis is the column,
  // x is the row. Subtract half a pixel to reference sample centres.
  out.x=(y-j)*512-.5;out.y=(x-i)*512-.5;
  return out;
}
export function healpix(ra,dec,order){
  if(!Number.isFinite(ra)||!Number.isFinite(dec)||Math.abs(dec)>90||
    !Number.isInteger(order)||order<0||order>15)throw RangeError('ICRS / HiPS');
  return nested(((ra%360)+360)%360/90,Math.sin(dec*D),2**order,{});
}
function sample(t,u,v,n,out){
  const a=t.x+t.xx*u+t.yx*v,b=t.y+t.xy*u+t.yy*v,c=t.z+t.xz*u+t.yz*v;
  return nested(Math.atan2(b,a)*(4/TAU),c/Math.sqrt(a*a+b*b+c*c),n,out);
}
export function tilePath(order,id,ext){
  return '/Norder'+order+'/Dir'+(10000*Math.floor(id/10000))+'/Npix'+id+'.'+ext;
}
export function level(view,maximum,preview=false){
  const aim=Math.min(preview?710:1960,Math.max(view.w,view.h)*view.ratio);
  const angle=Math.max(view.w,view.h)*view.scale;
  const order=Math.log2(sampleWidth*aim/angle);
  return Math.min(maximum,Math.max(0,Math.floor(order+(preview?.06:.48))));
}
export function patchFor(view,order){
  const step=sampleWidth/2**order;
  const long=Math.max(view.w,view.h);
  // Enough overscan for small drags, without pulling an entire survey.
  const pad=.036;
  const width=view.w*view.scale*(1+2*pad),height=view.h*view.scale*(1+2*pad);
  const inc=Math.max(step*.87,view.scale/Math.max(1,view.ratio),long*view.scale/1960);
  const w=Math.max(48,Math.round(width/inc)),h=Math.max(48,Math.round(height/inc));
  const left=view.u-width/2,top=view.v-height/2;
  return {t:view.t,left,top,width,height,w,h,order};
}
export function plan(p){
  const {t,width,height,left,top,order}=p,n=2**order;
  const tiles=new Map(),pos={};
  const nx=Math.ceil(56*width/Math.max(width,height)),ny=Math.ceil(56*height/Math.max(width,height));
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const u=width*i/nx,v=height*j/ny;
    sample(t,left+u,top+v,n,pos);
    let tile=tiles.get(pos.id);
    if(!tile){tile={id:pos.id,count:0,r2:Infinity};tiles.set(pos.id,tile)}
    tile.count++;
    tile.r2=Math.min(tile.r2,(u-width/2)**2+(v-height/2)**2);
  }
  return [...tiles.values()].sort((a,b)=>a.r2-b.r2||b.count-a.count);
}
// Render a fresh tangent-plane patch in short slices. Interaction transforms
// the last patch immediately. No fetch or CPU projection on drag frames.
export async function raster(p,tiles,alive=()=>true,partial=false){
  const {t,left,top,width,height,w,h,order}=p,n=2**order;
  const out=new Uint8ClampedArray(w*h*4),pos={};
  let hit=0,core=0,colored=0,index=0,inside=0;
  const dx=width/w,dy=height/h;
  const endX=w*.65,startX=w*.35,startY=h*.35,endY=h*.65;
  let until=performance.now()+7;
  let id=-1,data;
  for(let j=0;j<h;j++){
    const v=top+dy*(j+.5);
    for(let i=0;i<w;i++,index+=4){
      const u=left+dx*(i+.5);
      sample(t,u,v,n,pos);
      if(pos.id!==id){
        id=pos.id;data=tiles.get(id);
      }
      const central=i>=startX&&i<=endX&&j>=startY&&j<=endY;
      if(central)inside++;
      if(!data)continue;
      const x=Math.max(0,Math.min(510.999999,pos.x)),y=Math.max(0,Math.min(510.999999,pos.y));
      const k=4*((y|0)*512+(x|0)),fx=x-(x|0),fy=y-(y|0);
      if(data[k+3]<24&&data[k+7]<24&&data[k+2051]<24&&data[k+2055]<24)continue;
      const a=(1-fx)*(1-fy),b=fx*(1-fy),c=(1-fx)*fy,d=fx*fy;
      for(let k0=0;k0<4;k0++){
        const l=k+k0;
        out[index+k0]=data[l]*a+data[l+4]*b+data[l+2048]*c+data[l+2052]*d;
      }
      if(out[index+3]<24)continue;
      hit++;if(central)core++;
      if(out[index]+out[index+1]+out[index+2]>8)colored++;
    }
    if((j&7)===7&&performance.now()>until){
      if(!alive())return;
      await new Promise(r=>setTimeout(r,0));
      until=performance.now()+7;
    }
  }
  if(!alive())return;
  const total=w*h;
  return {...p,rgba:out,partial,area:hit/total,core:core/(inside||1),light:colored/total};
}

