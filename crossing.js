// The compositor keeps exactly the departing exposure, without UI. It moves
// about the picked pixel while the 3D camera follows the catalogue position.
import {blend,clamp} from './atlas.js';
export class Crossing{
  constructor(port,plates){
    this.port=port;this.plates=plates;this.held=[];
  }
  retain(link,f,engine,canvas){
    if(!link.image)return;
    const p=this.plates;
    const scale=Math.min(1,Math.sqrt(1960000/(canvas.width*canvas.height)));
    const image=document.createElement('canvas');
    image.width=Math.round(canvas.width*scale);
    image.height=Math.round(canvas.height*scale);
    image.className='outgoing';image.setAttribute('aria-hidden','true');
    const ctx=image.getContext('2d',{alpha:false});
    if(f.texture||p.canvas.hidden||f.plate.alpha<.999){
      engine.draw(f);ctx.drawImage(canvas,0,0,image.width,image.height);
    }
    if(!p.canvas.hidden){
      ctx.globalAlpha=f.plate.alpha;
      ctx.drawImage(p.canvas,0,0,image.width,image.height);
    }
    link.image=image;
    link.plate={dx:p.dx,dy:p.dy,last:p.last,context:p.context,telescope:p.telescope};
    // Also retain the original pixel coordinate. When both exposures are
    // on the GPU, reproject the full source, including areas off-screen.
    const src=f.plate;
    if((src.bitmap?.naturalWidth||src.bitmap?.width)&&!src.locating&&!src.pendingPhoto&&!src.dynamic&&src.alpha>.999){
      const dx=f.cx+link.x*f.h-src.cx,dy=f.cy-link.y*f.h-src.cy;
      const x0=src.x0+(src.c*dx+src.s*dy)/src.width;
      const y0=src.y0+(-src.s*dx+src.c*dy)/src.height;
      link.plate.source={...src,x0,y0,viewport:f.h};
    }
    if(p.telescope){
      p.telescope.onchange=null;p.telescope.pause();p.telescope=null;
    }
    this.held.push(link);
    // Keep a bounded set of full-resolution return views. Older frames can
    // still be recreated from their view, offset, band and sky coordinates.
    while(this.held.length>3)this.release(this.held[0]);
  }
  release(link){
    if(!link)return;
    if(link.image&&typeof link.image!=='boolean'){
      link.image.remove();link.image.width=1;link.image.height=1;
    }
    link.plate?.telescope?.destroy();
    link.image=null;link.plate=null;
    const i=this.held.indexOf(link);if(i>=0)this.held.splice(i,1);
  }
  trim(history){
    for(const old of this.held.slice())if(!history.some(s=>s.link===old))this.release(old);
  }
  restore(link){
    const p=this.plates;
    p.reset();
    if(link.plate){
      const s=link.plate;
      p.dx=s.dx;p.dy=s.dy;p.last=s.last;p.context=s.context;
      if(s.telescope){
        p.telescope=s.telescope;s.telescope=null;
        p.telescope.onchange=()=>p.onSkyUpdate?.(p.telescope);
      }
    }else if(link.sky)p.preset=link.sky;
    else if(link.shift)p.resumeShift=link.shift;
    this.release(link);
  }
  show(f,photos){
    const g=f.free,link=g?.link;
    const shot=link?.image;
    if(this.shown&&this.shown!==shot){this.shown.remove();this.shown=null}
    if(!shot||typeof shot==='boolean')return;
    const alpha=1-blend(f.aligned?.746:.29,.995,g.q);
    if(alpha<=.001){shot.hidden=true;return}
    const k=f.aligned?.k??10**(Math.min(.83,.38+.082*link.travel)*g.q);
    const source=link.plate?.source;
    if(source&&photos?.choose(source,true)){
      if(this.shown){this.shown.remove();this.shown=null}
      const scale=k*f.h/source.viewport;
      const angle=source.angle-(f.aligned?.roll||0);
      f.departure={...source,cx:f.aim.x,cy:f.aim.y,alpha,angle,c:Math.cos(angle),s:Math.sin(angle),
        width:source.width*scale,height:source.height*scale};
      return;
    }
    if(this.shown!==shot){
      this.port.insertBefore(shot,this.plates.canvas);
      this.shown=shot;
    }
    shot.hidden=false;
    // Project the originally hovered sky coordinate, not the caption.
    const x=f.cx+link.x*f.h,y=f.cy-link.y*f.h;
    const angle=-(f.aligned?.roll||0),c=Math.cos(angle),s=Math.sin(angle);
    const dx=f.aim.x-(c*x-s*y)*k,dy=f.aim.y-(s*x+c*y)*k;
    shot.style.opacity=alpha.toFixed(4);
    shot.style.transform='translate3d('+dx+'px,'+dy+'px,0) rotate('+angle+'rad) scale('+k+')';
  }
}
