// STScI provides some rectified preview JPEGs at the same dimensions as
// the matching SCI extension. Never mark an unverified or unrelated image.
const D=Math.PI/180;
export function scienceHeader(bytes,w,h){
  const block=new TextDecoder('ascii').decode(bytes);
  if(!block.startsWith('SIMPLE  ='))return;
  let fields=Object.create(null);
  for(let i=0;i+80<=block.length;i+=80){
    const line=block.slice(i,i+80),key=line.slice(0,8).trim();
    if(key==='END'){
      if(fields.NAXIS===0){
        fields=Object.create(null);
        i=Math.ceil((i+80)/2880)*2880-80;continue;
      }
      if(fields.NAXIS===2&&fields.NAXIS1===w&&fields.NAXIS2===h&&fields.EXTNAME==='SCI'&&
         fields.CTYPE1==='RA---TAN'&&fields.CTYPE2==='DEC--TAN')return fields;
      return;
    }
    if(line.slice(8,10)==='= '){
      const v=line.slice(10).split('/')[0].trim();
      fields[key]=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[EeDd][+-]?\d+)?$/.test(v)?
        Number(v.replace(/[dD]/,'e')):v.replace(/^'(.*)'$/,'$1').trim();
    }
  }
}
export function locate(h,{ra,dec}){
  if(!h)return;
  const a=(ra-h.CRVAL1)*D,b=dec*D,r=h.CRVAL2*D;
  const q=Math.sin(b)*Math.sin(r)+Math.cos(b)*Math.cos(r)*Math.cos(a);
  if(!(q>0))return;
  const east=Math.cos(b)*Math.sin(a)/(q*D);
  const north=(Math.sin(b)*Math.cos(r)-Math.cos(b)*Math.sin(r)*Math.cos(a))/(q*D);
  const xx=h.CD1_1??h.PC1_1*h.CDELT1,xy=h.CD1_2??h.PC1_2*h.CDELT1;
  const yx=h.CD2_1??h.PC2_1*h.CDELT2,yy=h.CD2_2??h.PC2_2*h.CDELT2;
  const determinant=xx*yy-xy*yx;
  if(!(Math.abs(determinant)>1e-20))return;
  const x=h.CRPIX1-.5+(east*yy-north*xy)/determinant;
  const y=h.NAXIS2+.5-h.CRPIX2-(north*xx-east*yx)/determinant;
  if(x>=0&&y>=0&&x<h.NAXIS1&&y<h.NAXIS2)return {x,y,step:Math.hypot(xx,yx)*3600};
}
async function wcs(file,image,at,signal){
  if(!file.s3)return;
  const cap=196608;
  const r=await fetch(file.s3.replace(/\.jpg$/i,'.fits'),{headers:{Range:'bytes=0-196607'},credentials:'omit',referrerPolicy:'no-referrer',signal,redirect:'error'});
  if(r.status!==206||Number(r.headers.get('Content-Length'))>cap){await r.body?.cancel();return}
  const b=await r.arrayBuffer();
  if(b.byteLength>cap)return;
  return locate(scienceHeader(b,image.naturalWidth,image.naturalHeight),at);
}
const $=id=>document.getElementById(id);
const clip=(x,a,b)=>Math.min(b,Math.max(a,x));
export class Exposure {
  constructor(){
    const view=this.view=$('expView');
    this.popup=$('exposure');
    const fingers=new Map();
    const gap=()=>{const [a,b]=[...fingers.values()];return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0};
    this.popup.addEventListener('close',()=>{
      this.ctrl?.abort();clearTimeout(this.timer);
      if(this.img)this.img.removeAttribute('src');
      this.img=this.point=null;
      fingers.clear();$('expCanvas').width=1;
    });
    const zoom=(ratio,x=0,y=0)=>{
      if(!this.img)return;
      const old=this.mag;
      this.mag=clip(this.mag*ratio,1,35);
      this.x=x+(this.x-x)*this.mag/old;this.y=y+(this.y-y)*this.mag/old;
      this.draw();
    };
    view.addEventListener('pointerdown',e=>{
      if(!this.img)return;
      view.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    });
    view.addEventListener('pointermove',e=>{
      const p=fingers.get(e.pointerId);
      if(!p)return;
      const dist=gap(),x=e.clientX,y=e.clientY;
      fingers.set(e.pointerId,{x,y});
      if(dist>0){zoom(gap()/dist);return}
      this.x+=x-p.x;this.y+=y-p.y;this.draw();
    });
    for(const end of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(end,e=>fingers.delete(e.pointerId));
    view.addEventListener('wheel',e=>{
      e.preventDefault();const b=view.getBoundingClientRect();
      zoom(Math.exp(clip(-e.deltaY*.0018,-.58,.58)),e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2);
    },{passive:false});
    view.ondblclick=e=>{e.preventDefault();zoom(1.9)};
    $('expMinus').onclick=()=>zoom(1/1.65);$('expPlus').onclick=()=>zoom(1.65);
    $('expScale').onclick=()=>{this.mag=1;this.x=this.y=0;this.draw()};
    window.addEventListener('resize',()=>{if(this.popup.open)this.draw()});
  }
  draw(){
    const img=this.img;
    if(!img?.naturalWidth||!this.popup.open)return;
    const canvas=$('expCanvas');
    const w=this.view.clientWidth,h=this.view.clientHeight,r=Math.min(2,devicePixelRatio);
    canvas.width=w*r;canvas.height=h*r;
    const ctx=canvas.getContext('2d');ctx.scale(r,r);
    const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight)*this.mag;
    const sw=img.naturalWidth*scale,sh=img.naturalHeight*scale;
    this.x=clip(this.x,-Math.max(0,(sw-w)/2),Math.max(0,(sw-w)/2));
    this.y=clip(this.y,-Math.max(0,(sh-h)/2),Math.max(0,(sh-h)/2));
    const left=(w-sw)/2+this.x,top=(h-sh)/2+this.y;
    ctx.drawImage(img,left,top,sw,sh);
    if(this.point){
      const x=left+this.point.x*scale,y=top+this.point.y*scale;
      ctx.beginPath();ctx.arc(x,y,10,0,2*Math.PI);
      ctx.lineWidth=3;ctx.strokeStyle='#000a';ctx.stroke();
      ctx.lineWidth=1.4;ctx.strokeStyle='#ffd394';ctx.stroke();
    }
    $('expScale').textContent=Number(this.mag.toFixed(2))+'×';
    $('expPlus').disabled=this.mag>=35;$('expMinus').disabled=this.mag<=1;
  }
  open(file,at){
    this.ctrl?.abort();clearTimeout(this.timer);
    this.img=this.point=null;
    const ctrl=this.ctrl=new AbortController(),current=()=>this.ctrl===ctrl&&this.popup.open&&!ctrl.signal.aborted;
    $('expCanvas').width=1;
    this.mag=1;this.x=this.y=0;
    $('expTitle').textContent=[file.scope,file.instrument,file.band].filter(Boolean).join(' · ');
    $('expLoading').hidden=false;$('expLoading').textContent='正在调取观测图…';
    $('expFile').textContent=file.file;
    $('expOpen').href=file.url;$('expScale').textContent='1×';
    const notes=[file.target,file.date,'NASA / STScI · MAST'].filter(Boolean).join(' · ');
    $('expNote').textContent=notes;
    this.popup.showModal();this.popup.scrollTop=0;
    const img=new Image();
    img.referrerPolicy='no-referrer';img.decoding='async';
    const failed=()=>{
      if(!current())return;
      $('expLoading').textContent='预览暂不可用，可打开下方档案原图。';
    };
    let direct=!file.s3;
    img.onerror=()=>{
      if(!current())return;
      if(direct)return failed();
      direct=true;img.src=file.url;
    };
    img.onload=()=>{
      if(!current())return;
      if(img.naturalWidth<64||img.naturalHeight<64)return failed();
      clearTimeout(this.timer);this.img=img;
      $('expLoading').hidden=true;
      const caption=notes+' · '+img.naturalWidth+' × '+img.naturalHeight;
      $('expNote').textContent=caption+'。显示档案画幅，边缘可能缺少数据。';
      this.draw();
      wcs(file,img,at,ctrl.signal).then(p=>{
        if(!current()||!p)return;
        this.point=p;
        $('expNote').textContent=caption+'。金圈按 FITS 坐标标出检索方向，采样约 '+Number(p.step.toPrecision(3))+'″/像素。';
        this.draw();
      }).catch(()=>{});
    };
    this.timer=setTimeout(failed,25000);
    img.src=file.s3||file.url;
    ctrl.signal.addEventListener('abort',()=>img.removeAttribute('src'),{once:true});
  }
}

