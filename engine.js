import {Lens,looks} from './renderer.js';
import {vertex} from './shaders.js';
import * as GL from './space-gl.js';
import * as fields from './fields.js';
import {MW,SUN,HOLES,PLANETS,AU,ORIGIN,scale,sub,mag,asset,blend,clamp,starColor,view} from './atlas.js';

const log=Math.log10;
const RAD=Math.PI/180;
const planetColors=[[.79,.72,.62],[1,.84,.48],[.39,.72,1],[1,.41,.25],[1,.76,.56],[1,.85,.6],[.51,.96,1],[.28,.54,1]];
const makeImage=async name=>{
  const img=new Image();img.src=asset(name);await img.decode();return img;
};
export function globeRadius(frame){
  const obj=frame.inner;
  const projected=frame.project(obj.pos);
  if(!projected)return 0;
  const size=projected.factor*obj.size*.5;
  const min=Math.min(frame.w,frame.h);
  const relative=log(frame.span/obj.size);
  // Keep unresolved stars reachable. Physical angular size takes over near
  // the surface. The UI explicitly notes this magnification.
  const boost=blend(5.75,1,relative)*min*.061;
  return Math.hypot(size,boost);
}
export function lensFade(frame) {
  if(frame.inner.kind!=='hole')return 0;
  const angular=log(frame.span/frame.inner.size);
  const center=mag(sub(frame.inner.pos,frame.pos))/frame.span;
  return blend(3.84,2.1,angular)*blend(.19,.03,center);
}
export function picksFor(frame,atlas){
  const {scope:L,host}=frame;
  const marks=[];
  if(L>8.55){
    marks.push(view('supercluster'));
    return marks;
  }
  if(L>5.22) {
    if(L<6.5)marks.push(MW,atlas.get('lmc'),atlas.get('smc'));
    else if(L<7.5)marks.push(MW,atlas.get('m31'),atlas.get('m33'),atlas.get('m81'));
    else marks.push(atlas.get('m87-galaxy'),MW,atlas.get('m51'),atlas.get('m101'),atlas.get('m104'),atlas.get('m81'));
    marks.push(...atlas.prominent,...atlas.galaxies.slice(0,225));
  }
  if(host===MW){
    if(L>3.15&&L<5.7)marks.push(HOLES[0],view('solar-system'),HOLES[2]);
    if(L<3.63&&L>-.78){
      marks.push(SUN,HOLES[0],HOLES[2]);
      for(const n of ['sirius','proximacentauri','vega','altair','barnardsstar','betelgeuse','polaris','rigel','arcturus','capella','antares','deneb','procyon','pollux','ross128','wolf359']){
        marks.push(atlas.get(n));
      }
      marks.push(...(atlas.stars||[]));
    }
    if(L<-.58&&L>-6.82)marks.push(SUN,...PLANETS.slice().reverse());
  }else{
    if(host.m===87)marks.push(HOLES[1]);
    if(L>log(host.size)-.16)marks.push(...atlas.prominent.filter(o=>o!==host),...atlas.galaxies.slice(0,225).filter(o=>o!==host));
  }
  if(L<3.6&&L>-1.5&&frame.samples)marks.push(...frame.samples);
  return [...new Set(marks)].filter(Boolean);
}

export class Engine extends Lens {
  constructor(canvas,atlas){
    super(canvas);this.atlas=atlas;
    this.clouds={};this.host=null;
    this.records={};this.queue=[];
  }
  async prepare(){
    const gl=this.gl;
    const spiral=makeImage('spiral.webp');
    await super.init();
    for(const name of ['sky','galaxy','star','planet','cosmicGlow']){
      this.programs[name]=this.link(vertex,GL[name]);
    }
    this.points=this.link(GL.pointVertex,GL.pointFrag);
    const img=await spiral;
    this.arms=this.image(img,gl.CLAMP_TO_EDGE);
    this.earth=this.sky;
    this.named('sky',fields.makeSky(this.canvas.clientWidth<640?42000:75500));
    this.named('disk',fields.makeDisk(img,fields.countFor(this.canvas.clientWidth)));
    this.isReady=true;
    makeImage('earth.webp').then(img=>{this.earth=this.image(img,gl.REPEAT);this.onChange?.()}).catch(()=>this.onError?.('地球纹理未加载'));
    this.catalogChanged();
    return this;
  }
  catalogChanged(){
    if(!this.isReady)return;
    if(this.atlas.n&&!this.clouds.stars)this.named('stars',fields.localStars(this.atlas));
    if(this.atlas.galaxies.length&&!this.clouds.islands)this.named('islands',fields.islandField(this.atlas));
  }
  named(key,a,dynamic=false){
    const gl=this.gl;
    let batch=this.clouds[key];
    if(!batch){
      const vao=gl.createVertexArray(),buffer=gl.createBuffer();
      gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      for(let i=0;i<2;i++){
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,16*i);
      }
      gl.bindVertexArray(null);
      batch=this.clouds[key]={vao,buffer};
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,batch.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,a,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
    batch.n=a.length/8;
    return batch;
  }
  pointsAt(key,mode,center,factor,fade,reach=4,count=1){
    const batch=this.clouds[key];
    if(!batch||fade<.002)return;
    const gl=this.gl,program=this.points;
    gl.useProgram(program.program);
    const values={...this.shared,center,scale:factor,mode,fade,reach,ratio:this.ratio,motion:1};
    for(const [k,{location:l,type}] of Object.entries(program.uniform)){
      const v=values[k];
      if(type===gl.FLOAT)gl.uniform1f(l,v);
      else if(type===gl.FLOAT_VEC2)gl.uniform2fv(l,v);
      else if(type===gl.FLOAT_VEC3)gl.uniform3fv(l,v);
      else if(type===gl.SAMPLER_2D){
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.arms);
        gl.uniform1i(l,0);
      }
    }
    gl.bindVertexArray(batch.vao);
    gl.drawArrays(gl.POINTS,0,Math.floor(batch.n*count));
    gl.bindVertexArray(null);
  }
  hostLayer(f,rel){
    const host=f.host;
    const dist=f.span/host.size,m=log(dist),center=rel(host.pos);
    const angle=host.seed*3.981%6.283,variant=(host.seed*1.49)%1;
    if(mag(center)>5.3+.63/dist)return;
    const profile=host===MW||host.style!==0?[0,0,0]:
      host.m===31?[2,5.65,-1]:host.m===51?[2,2.79,2]:
      host.m===33?[5,-2.67,1]:host.m===101?[3,2.44,.47]:
      host.m===81?[2,4.36,.23]:[2+(host.seed%4),2.18+(host.seed%71)*.038,variant];
    if(m<1.78&&m>-1.5){
      const fade=blend(1.78,1.25,m)*blend(-1.5,-.64,m);
      this.pass('galaxy',null,{...this.shared,arms:this.arms,gas:this.flow,
        span:dist,center:scale(center,dist),seed:host.seed%113,angle,kind:host.style,variant,fade,profile});
    }
    if(m<1.5&&m>-2.15) {
      let key='disk';
      if(host.style===1||host.style===2){
        key=host.style===1?'ball':'chaos';
        if(!this.clouds[key])this.named(key,fields.spheroid(fields.countFor(f.w)*.77|0,host.style===2));
      }
      if(profile[0]>0){
        key='spiral';
        if(this.generatedHost!==host){
          this.named(key,fields.densityWaves(host,profile,fields.countFor(f.w)));
          this.generatedHost=host;
        }
      }
      const fade=blend(1.5,.39,m)*blend(-2.15,-1.36,m)*blend(-1.75,-.63,m)*(host.style===0?.58*blend(-.06,.41,Math.abs(f.el))+.12:.95);
      const raw=this.shared;
      const rotate=axis=>{
        const c=Math.cos(angle),s=Math.sin(angle);
        return [(variant>.45?-1:1)*(axis[0]*c-axis[1]*s),axis[1]*c+axis[0]*s,axis[2]];
      };
      this.shared={...raw,rightAxis:rotate(f.right),upAxis:rotate(f.up),front:rotate(f.front)};
      this.pointsAt(key,0,rotate(center),1/dist,fade,3);
      this.shared=raw;
    }
  }
  surrounding(f,rel) {
    const {L,span,host,pos}=f;
    const solar=mag(pos)/span;
    if(host===MW&&L<1.25&&L>-4.34&&solar<.76){
      if(!this.clouds.oort)this.named('oort',fields.debris());
      if(!this.clouds.belt)this.named('belt',fields.debris(true));
      this.pointsAt('oort',1,rel(ORIGIN),1/span,blend(1.25,.39,L)*blend(-1.63,-.57,L)*.91,2.75);
      this.pointsAt('belt',1,rel(ORIGIN),AU/span,blend(-1.76,-2.62,L)*blend(-4.09,-2.99,L)*.84,2.22);
    }
    const inHyg=blend(4.22,3.39,L)*blend(-1.29,-.42,L)*blend(8,2,solar);
    if(inHyg>0)this.pointsAt('stars',1,rel(ORIGIN),1/span,inHyg*blend(3.94,2.06,L)*.92,5.44);
    const withinHost=mag(sub(host.pos,pos))/host.size;
    const m=log(span/host.size);
    if(m<-.44&&L>-.81&&withinHost<.64){
      if(this.host!==host){this.host=host;this.records={}}
      const center=rel(host.pos);
      const visible=[];
      for(let j=0;j<6;j++){
        const u=m+j+1;
        const amount=blend(-1.42,-.5,u)*blend(.43,-.28,u)*blend(-.81,.2,L)*(1-inHyg*.94);
        if(amount<=.003)continue;
        if(!this.records[j]){
          const {a,scale,marks}=fields.stellarLayer(host,j);
          this.named('near'+j,a);this.records[j]={scale,marks};
        }
        const pop=this.records[j];
        this.pointsAt('near'+j,0,center,pop.scale/span,amount,3);
        if(amount>.31)visible.push(...pop.marks);
      }
      f.samples=visible;
    }
  }
  cosmic(f,rel){
    if(f.L<7.44)return;
    if(!this.clouds.web){
      const n=f.w<660?126000:224000;
      this.named('web',fields.web(7831,660,n));
      this.named('midweb',fields.web(3741,520,n*.62|0));
    }
    const home=rel(ORIGIN),d=9.3e10/f.span;
    const weight=blend(9.29,10.36,f.L);
    this.pointsAt('web',3,home,d,weight*(.82+.32*blend(10.68,9.8,f.L)),3.7);
    this.pointsAt('midweb',3,home,d*.21,blend(8.75,9.82,f.L)*blend(10.75,10.12,f.L)*1.3,3.8);
    this.pointsAt('web',3,home,d*.021,blend(7.45,8.44,f.L)*blend(9.95,9.09,f.L)*.94,3.6);
    if(d<2.5)this.pass('cosmicGlow',null,{...this.shared,radius:this.h*d*.5,fade:blend(2.5,1.22,d)});
  }
  beacons(f,rel) {
    const {L,inner,host}=f,data=[];
    const push=(o,size,tint,power)=>{
      if(power<.01)return;
      let p=rel(o.pos);
      if(mag(p)>6)return;
      data.push(...p,size,...tint,power);
    };
    if(L>4.52&&L<8.85) {
      for(const g of this.atlas.prominent){
        let v=f.project(g.pos,4);
        if(!v)continue;
        const selected=g===host;
        const apparent=g.size*v.factor;
        const bright=g.prominent||g===MW;
        const strength=blend(8.85,7.95,L)*blend(4.94,5.55,f.scope)*(selected?blend(100,11,apparent):1);
        push(g,Math.min(226,Math.max(bright?54:23,apparent*1.01)),g.style===1?[1,.69,.45]:[.82,.88,1],strength*(bright?.93:.64)*(g.m===-1?.64:1));
      }
      if(data.length) {
        this.named('glints',new Float32Array(data),true);
        this.pointsAt('glints',2,ORIGIN,1,1,5);
        data.length=0;
      }
    }
    if(host===MW) {
      for(let h of [HOLES[0],HOLES[2]]){
        if(h===inner&&L<-.44)continue;
        push(h,h.index?39:73,h.index?[.5,.71,1]:[1,.62,.23],blend(5.35,4.84,f.scope)*1.21);
      }
      if(L>-5.98){
        const alpha=inner===SUN?blend(-6.2,-5.3,L):1;
        push(SUN,clamp(42+(1-blend(-4.3,-1,L))*133,40,176),[1,.75,.39],1.72*alpha*blend(5.48,4.79,f.scope));
      }
      if(L<1.56&&L>-2.21){
        for(let s of this.atlas.stars||[])if(s.dist<92&&s!==inner){
          push(s,clamp(57-3.7*s.vmag,22,64),starColor(s.ci),.95*blend(1.56,1.14,L));
        }
      }
      if(L<-1.9&&L>-7.98){
        for(let p of PLANETS){
          const weight=blend(-1.95,-3,L)*blend(-1.75,-.31,log(p.au*AU/f.span));
          if(p===inner&&globeRadius(f)>8)continue;
          push(p,25+1.4*p.index,planetColors[p.index],weight*1.44);
        }
      }
    }
    if(inner!==SUN) {
      const u=log(f.span/inner.size);
      const isHole=inner.kind==='hole';
      const tint=isHole?(inner.index===2?[.48,.71,1]:[1,.64,.3]):inner.kind==='planet'?planetColors[inner.index]:starColor(inner.ci);
      const amount=blend(1.34,2.77,u)*blend(inner.kind==='planet'?-2.68:4.85,inner.kind==='planet'?-4.43:3.35,L);
      push(inner,54+143*blend(7.85,2.6,u),tint,1.43*amount);
    }
    if(data.length) {
      this.named('glints',new Float32Array(data),true);
      this.pointsAt('glints',5,ORIGIN,1,1,6);
    }
  }
  draw(f) {
    const gl=this.gl;
    const rel=p=>scale(sub(p,f.pos),1/f.span);
    const ratio=this.ratio=this.h/f.h;
    const shared=this.shared={res:[this.w,this.h],origin:[this.w*.5,(f.h-f.cy)*ratio],t:f.time,
      rightAxis:f.right,upAxis:f.up,front:f.front};
    const {L,inner}=f;
    const stars=blend(4,2.11,L),hole=lensFade(f);
    if(hole<1) {
      gl.disable(gl.BLEND);
      this.pass('sky',null,{...shared,skyMap:this.sky,interstellar:stars,cosmic:blend(7,9,L),night:blend(8,10,L)});
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      this.pointsAt('sky',4,ORIGIN,1,(.78+.22*stars)*(1-.86*blend(8.2,10.52,L)),4);
      this.cosmic(f,rel);
      if(L>4.59&&L<9.54){
        const fade=blend(4.94,5.56,f.scope)*blend(9.54,8.32,L);
        this.pointsAt('islands',2,rel(ORIGIN),1/f.span,fade*blend(9.68,7.64,L)*.83,6.3);
      }
      this.hostLayer(f,rel);
      this.surrounding(f,rel);
      this.beacons(f,rel);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      const radius=globeRadius(f)*ratio;
      const sp=f.project(inner.pos);
      if(sp&&inner.kind!=='hole'&&radius>1.15) {
        const origin=[sp.x*ratio,(f.h-sp.y)*ratio];
        const body={...shared,radius,origin,fade:blend(1.15,5,radius),turn:f.az,pitch:f.el};
        if(inner.kind==='star') {
          const tint=inner===SUN?[1,.585,.226]:starColor(inner.ci);
          this.pass('star',null,{...body,tint,gas:this.flow,seed:(inner.index||0)%87});
        }else {
          this.pass('planet',null,{...body,idx:inner.index,earth:this.earth,flow:this.flow});
        }
      }
      gl.disable(gl.BLEND);
    }
    if(hole>0) {
      const look=looks[inner.index];
      const radius=Math.max(.5*f.zoom*inner.size,.018*Math.min(f.w,f.h))*ratio;
      super.render({...look,origin:shared.origin,radius,fade:hole,eye:clamp(look.eye+f.pitch,1.03,83),
        roll:look.roll+f.yaw*.13,azimuth:f.yaw,time:f.time});
    }
  }
}
