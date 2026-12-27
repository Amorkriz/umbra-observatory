// Canvas fallback for browsers without WebGL 2 and for lost GPU contexts.
// Same catalog, camera, projections, input, picking, and object links.
import {asset,MW,SUN,PLANETS,ORIGIN,clamp,blend,starColor} from './atlas.js';
import {makeDisk,makeSky,localStars,spheroid,web} from './fields.js';
import {globeRadius,lensFade} from './engine.js';

const png=async name=>{
  const i=new Image();i.src=asset(name);await i.decode();return i;
};
const rgb=c=>'rgb('+c.map(x=>Math.round(x*255)).join(',')+')';
const TAU=2*Math.PI;
export class SkyChart {
  constructor(canvas,atlas) {
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.atlas=atlas;
    this.holes={};this.solids={};
  }
  async prepare(){
    const disk=await png('spiral.webp');
    this.disk=makeDisk(disk,39500);this.ball=spheroid(25500);
    this.sky=makeSky(24000);
    this.catalogChanged();
    for(const id of ['sgr','cyg','m87']){
      png(id+'.webp').then(i=>{this.holes[id]=i;this.onChange()}).catch(()=>{});
    }
    png('earth-small.webp').then(i=>{this.solids.earth=i;this.onChange()}).catch(()=>{});
  }
  catalogChanged(){
    if(this.atlas.n&&!this.stars)this.stars=localStars(this.atlas);
  }
  resize(w,h){
    this.canvas.width=this.w=w;this.canvas.height=this.h=h;
  }
  draw(f){
    const ctx=this.ctx,r=this.h/f.h,w=f.w,h=f.h;
    ctx.setTransform(r,0,0,r,0,0);
    ctx.fillStyle='#030711';ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation='lighter';
    const glow=(x,y,size,c,a)=>{
      if(!isFinite(x+y+size)||size<=0||size>w*9)return;
      const g=ctx.createRadialGradient(x,y,0,x,y,size);
      g.addColorStop(0,c);g.addColorStop(.2,c+'91');g.addColorStop(1,c+'00');
      ctx.fillStyle=g;ctx.globalAlpha=clamp(a);ctx.fillRect(x-size,y-size,size*2,size*2);
    };
    const plot=(arr,center,scale,strength,space=false,stars=false)=>{
      if(!arr||strength<.003)return;
      const {right:R,up:U,front:N}=f;
      const X=center[0]-f.pos[0],Y=center[1]-f.pos[1],Z=center[2]-f.pos[2];
      for(let i=0;i<arr.length;i+=8){
        const x=arr[i]*scale+(space?0:X),y=arr[i+1]*scale+(space?0:Y),z=arr[i+2]*scale+(space?0:Z);
        const d=N[0]*x+N[1]*y+N[2]*z;
        if(!space&&(d<-4*f.span||d>2.5*f.span))continue;
        const k=space?-1.65*h/d:h/(f.span-d/2.9);
        if(k<=0)continue;
        const px=f.cx+(R[0]*x+R[1]*y+R[2]*z)*k;
        if(px<0||px>w)continue;
        const py=f.cy-(U[0]*x+U[1]*y+U[2]*z)*k;
        if(py<0||py>h)continue;
        const c=arr[i+4]>.9?(arr[i+6]>.75?'#ffebd3':'#ffb16c'):'#84bbff';
        const s=arr[i+3];
        ctx.fillStyle=c;
        ctx.globalAlpha=clamp(strength*arr[i+7]);
        const size=stars?Math.min(3.4,s*.18):Math.min(1.9,.68+s*.13);
        ctx.fillRect(px,py,size,size);
        if(stars&&s>11)glow(px,py,s*.68,c,strength*.51);
      }
    };
    plot(this.sky,ORIGIN,1,.82,true);
    const L=f.scope;
    if(L>7.65){
      this.net??=web(7831,380,68700);
      plot(this.net,ORIGIN,9.3e10,blend(7.65,10,L)*.85);
      plot(this.net,ORIGIN,3e9,blend(7.6,8.3,L)*blend(10,9,L)*.81);
    }
    if(L>4.85&&L<9.6){
      const a=blend(4.85,5.5,L)*blend(9.6,8.24,L);
      for(const g of [MW,...this.atlas.galaxies]) {
        const u=f.project(g.pos,4);
        if(!u||u.x<-30||u.x>w+30||u.y<-30||u.y>h+30)continue;
        const c=g.style===1?'#ffb776':'#a5bcff';
        glow(u.x,u.y,(g.prominent||g===MW?17:5),c,a);
      }
    }
    const host=f.host,dist=Math.log10(f.span/host.size);
    if(dist<1.64&&dist>-1.77){
      const p=f.project(host.pos);
      const alpha=blend(-1.77,-.72,dist)*blend(1.64,.17,dist);
      if(p)glow(p.x,p.y,Math.min(h,p.factor*host.size*.19),'#ffa56f',alpha*.68);
      plot(host.style===1?this.ball:this.disk,host.pos,host.size,alpha*1.39);
    }
    if(L<3.8&&L>-1.18)plot(this.stars,ORIGIN,1,blend(3.8,2,L)*blend(-1.18,.21,L),false,true);
    if(L<5.2&&L>-7.8){
      const sun=f.project(ORIGIN);
      if(sun)glow(sun.x,sun.y,25+51*blend(-1,-4,L),'#ffad52',1.1);
      if(L<-1)for(const planet of PLANETS){
        const p=f.project(planet.pos);
        if(p)glow(p.x,p.y,9,'#b6dafe',1);
      }
    }
    const o=f.inner,pos=f.project(o.pos),radius=globeRadius(f),fade=lensFade(f);
    if(pos&&fade<1&&L<4.46){
      const c=o.kind==='planet'?['#a89d96','#dfa65a','#347ce4','#cb6745','#c0986d','#eeb980','#8bced6','#3273cd'][o.index]:o===SUN?'#ff9c30':o.kind==='hole'?'#ffb16e':rgb(starColor(o.ci));
      if(o!==SUN&&o.kind!=='star')glow(pos.x,pos.y,36,c,1);
      const s=radius;
      if(s>2&&o.kind!=='hole'&&s<w*4){
        ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
        const gradient=ctx.createRadialGradient(pos.x-.35*s,pos.y-.37*s,.1*s,pos.x,pos.y,s);
        gradient.addColorStop(0,'#fff5db');gradient.addColorStop(.69,c);gradient.addColorStop(1,o.kind==='star'?c:'#111621');
        ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(pos.x,pos.y,s,0,TAU);ctx.fill();
        if(this.solids[o.id]){
          const im=this.solids[o.id],height=s*3.86,width=height*im.width/im.height;
          ctx.save();ctx.clip();ctx.drawImage(im,pos.x-width*.5,pos.y-height*.452,width,height);ctx.restore();
        }
        if(o.id==='saturn'){
          ctx.strokeStyle='#efcf9f';ctx.lineWidth=.28*s;ctx.beginPath();
          ctx.ellipse(pos.x,pos.y,2*s,Math.max(.12,s*.48),-.39,0,TAU);ctx.stroke();
        }
      }
    }
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    if(fade>0&&this.holes[o.id]){
      const im=this.holes[o.id],height=Math.max(.5*o.size*f.zoom,.018*Math.min(w,h))/.204,width=height*im.width/im.height;
      ctx.save();ctx.globalAlpha=fade;ctx.translate(f.cx,f.cy);ctx.rotate(-f.yaw*.0023);
      ctx.drawImage(im,-width*.5,-height*.446,width,height);
      ctx.restore();
    }
  }
}
