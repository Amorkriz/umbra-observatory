import {PlanetGL} from './planet-gl.js';
import {FlightPlates} from './flight-gl.js';
import {MW,SUN,PLANETS,HOLES,AU,ORIGIN,sub,mag,scale,blend,clamp,view} from './atlas.js';
import {EARTH} from './passage.js';
import {pointVertex,pointFragment} from './space-gl.js';
import {starField,islands,surveyPoints,focusMarks,quickFields,weights,solarFocus} from './fields.js';

export function picksFor(f,a) {
  const L=f.scope,marks=[];
  if(L>9.25) {
    marks.push(view('supercluster'));
    if(a.qsos)for(let i=0;i<a.qsos.n;i+=997)marks.push(a.qsos.object(i));
    return marks;
  }
  if(L>5.19) {
    if(L>7.57&&L<9.26)marks.push(view('local'));
    if(L<6.45)marks.push(MW,a.get('lmc'),a.get('smc'));
    else if(L<7.5)marks.push(MW,a.get('m31'),a.get('m33'),a.get('m81'));
    else marks.push(a.get('m87-galaxy'),MW,a.get('m51'),a.get('m101'),a.get('m104'),a.get('m81'));
    marks.push(...a.prominent,...a.galaxies.slice(0,220));
  }
  if(f.host===MW) {
    if(L>3.1&&L<5.9)marks.push(HOLES[0],view('solar-system'),HOLES[2]);
    if(L<4.1&&L>-.81){
      marks.push(solarFocus(f),HOLES[2]);
      for(const id of ['sirius','proximacentauri','vega','altair','barnardsstar','betelgeuse','polaris','rigel','arcturus','capella','antares','deneb','procyon','pollux','ross128','wolf359'])marks.push(a.get(id));
      marks.push(...a.stars);
    }
    if(L<-.5&&L>-7.2)marks.push(solarFocus(f),PLANETS[5],PLANETS[8],PLANETS[2],PLANETS[4],PLANETS[7],PLANETS[6],PLANETS[3],PLANETS[1],PLANETS[0],PLANETS[9]);
  } else if(f.host.m===87)marks.push(HOLES[1]);
  if(f.target.kind!=='view'&&f.target.kind!=='field'&&f.target!==MW&&!f.target.sourceId)marks.unshift(f.target);
  return [...new Set(marks)].filter(Boolean);
}

// Only submit measured positions. Brightness and size are display encodings.
export class Engine{
  constructor(canvas,atlas,light=false,invalidate=()=>{}){
    this.canvas=canvas;this.atlas=atlas;this.batches={};this.previewData={};
    const gl=this.gl=light?null:canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'});
    if(!gl){this.ctx=canvas.getContext('2d',{alpha:false});this.light=true;return}
    const program=this.program=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,pointVertex],[gl.FRAGMENT_SHADER,pointFragment]]){
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    this.u=Object.fromEntries('res origin rightAxis upAxis front center scale fade ratio reach boost background'.split(' ').map(k=>[k,gl.getUniformLocation(program,k)]));
    try{this.photos=new FlightPlates(gl,invalidate)}catch{this.photos=null}
    gl.clearColor(.008,.014,.029,1);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
  }
  async prepare(){this.catalogChanged()}
  resize(w,h){
    this.w=this.canvas.width=w;this.h=this.canvas.height=h;
    this.gl?.viewport(0,0,w,h);
  }
  preview(buffer){
    if(!buffer)return;
    for(const [key,points] of Object.entries(quickFields(buffer))){
      if(!this.batches[key]){this.previewData[key]=points;this.upload('quick-'+key,points)}
    }
    this.hasPreview=true;
  }
  catalogChanged(){
    const a=this.atlas,b=this.batches;
    const add=(key,points)=>{
      this.upload(key,points);
      if(b['quick-'+key])b[key].fadeAt=performance.now();
    };
    if(!b.stars&&a.n)add('stars',starField(a));
    if(!b.islands&&a.galaxies.length)add('islands',islands(a));
    for(const key of ['twomrs','qsos'])if(!b[key]&&a[key])add(key,surveyPoints(a[key]));
  }
  upload(key,data){
    const gl=this.gl;
    if(!gl){
      const colors=new Array(data.length/8);
      for(let i=0;i<data.length;i+=8)colors[i/8]='rgb('+Math.round(255*data[i+4])+','+Math.round(255*data[i+5])+','+Math.round(255*data[i+6])+')';
      this.batches[key]={data,colors};return;
    }
    let b=this.batches[key];
    if(!b){
      b=this.batches[key]={vao:gl.createVertexArray(),vbo:gl.createBuffer()};
      gl.bindVertexArray(b.vao);gl.bindBuffer(gl.ARRAY_BUFFER,b.vbo);
      for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16)}
      gl.bindVertexArray(null);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,b.vbo);
    gl.bufferData(gl.ARRAY_BUFFER,data,key==='marks'?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
    b.count=data.length/8;
  }
  layer(f,key,alpha,reach,boost=1,background=false,relative=false){
    if(alpha<.001)return;
    const old=this.batches['quick-'+key],b=this.batches[key];
    if(old){
      const t=!b?0:blend(0,720,performance.now()-b.fadeAt);
      if(t<1){
        const brightness=key==='islands'?1:1.14;
        this.render(f,old,key,alpha*(1-t)*brightness,reach,boost*(1+.18*(1-t)),background,relative);
        if(!b)return;
        this.refining=true;alpha*=t;
      }else{
        if(this.gl){this.gl.deleteBuffer(old.vbo);this.gl.deleteVertexArray(old.vao)}
        delete this.batches['quick-'+key];delete this.previewData[key];
      }
    }
    if(b){
      // The same 62,532 quasars overlap more on a phone in portrait.
      // Attenuate only the dense overview, leaving individual points bright.
      if(key==='qsos'){
        const extent=Math.min(f.w/.93,f.h)/(f.narrow?605:840);
        alpha*=1-(1-clamp(extent**1.72,.31,1))*blend(9.73,10.67,f.scope);
      }
      this.render(f,b,key,alpha,reach,boost,background,relative);
    }
  }
  render(f,b,key,alpha,reach,boost,background,relative){
    const gl=this.gl;
    if(!gl)return this.paint(f,b,key,alpha,reach,boost,background,relative);
    const u=this.u;
    gl.uniform3fv(u.center,relative?ORIGIN:scale(f.pos,1/f.span));gl.uniform1f(u.scale,relative?1:1/f.span);
    gl.uniform1f(u.fade,alpha);gl.uniform1f(u.reach,reach);gl.uniform1f(u.boost,boost);gl.uniform1i(u.background,background?1:key==='stars'?2:0);
    gl.bindVertexArray(b.vao);gl.drawArrays(gl.POINTS,0,b.count);gl.bindVertexArray(null);
  }
  paint(f,{data,colors},key,alpha,reach,boost,background,relative){
    const ctx=this.ctx,span=relative?1:f.span,origin=relative?ORIGIN:f.pos;
    const skip=1;
    // Keep the same sample while in motion and at rest on Canvas-only devices.
    const right=f.right,up=f.up,front=f.front;
    for(let i=0;i<data.length;i+=8*skip){
      const x=(data[i]-origin[0])/span,y=(data[i+1]-origin[1])/span,z=(data[i+2]-origin[2])/span;
      let h=front[0]*x+front[1]*y+front[2]*z,p=Math.sqrt(x*x+y*y+z*z),k=1-h/2.9,a=alpha;
      if(background){if(h>=0||p<3.9)continue;k=-h/1.25;a*=.46*blend(3.9,7,p)}
      else if(p>reach||h>2.73)continue;
      else {
        a*=blend(reach,reach*.62,p)*blend(2.73,2.37,h);
        if(key==='stars')a*=.045+.955*blend(.01,.47,p);
      }
      const sx=f.cx+(right[0]*x+right[1]*y+right[2]*z)*f.h/k,sy=f.cy-(up[0]*x+up[1]*y+up[2]*z)*f.h/k;
      if(sx<0||sx>f.w||sy<0||sy>f.h)continue;
      ctx.fillStyle=colors[i/8];
      const s=Math.max(.9,data[i+3]*.24*boost);
      ctx.globalAlpha=clamp(a*data[i+7]);
      if(s<4)ctx.fillRect(sx-s/2,sy-s/2,s,s);
      else for(let j=1;j<=3;j++){ctx.globalAlpha=clamp(a*data[i+7]/(j*j*1.24));ctx.beginPath();ctx.arc(sx,sy,s*.31*j,0,Math.PI*2);ctx.fill()}
    }
    ctx.globalAlpha=1;
  }
  draw(f){
    this.refining=false;
    const gl=this.gl,r=this.h/f.h,L=f.scope;
    if(gl){
      gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(this.program);
      const u=this.u;
      gl.uniform2f(u.res,this.w,this.h);gl.uniform2f(u.origin,this.w*.5,(f.h-f.cy)*r);gl.uniform1f(u.ratio,r);
      gl.uniform3fv(u.rightAxis,f.right);gl.uniform3fv(u.upAxis,f.up);gl.uniform3fv(u.front,f.front);
    }else{
      this.ctx.setTransform(r,0,0,r,0,0);this.ctx.fillStyle='#02040a';this.ctx.fillRect(0,0,f.w+1,f.h+1);
    }
    if(f.texture&&f.plate.sky&&f.plate.alpha===1&&!f.plate.reveal){
      this.photos.draw(f);return;
    }
    const narrow=f.narrow?.72:1,v=weights(f);
    this.layer(f,'qsos',v.qsos*1.03,5.5,narrow*1.14);
    this.layer(f,'twomrs',v.islands*.95,5,narrow);
    this.layer(f,'islands',v.islands,5.6,narrow);
    const boost=.91+.38*blend(2.44,.28,L);
    this.layer(f,'stars',v.stars,7,boost);
    this.layer(f,'stars',v.background,7,boost,true);
    const marks=[];
    for(const [o,c,size] of focusMarks(f)){
      const offset=scale(sub(o.pos,f.pos),1/f.span);
      if(mag(offset)>5.2||o.sourceId)continue;
      let strength=.91,k=1;
      if(o.kind==='planet'){
        const projected=(o.id==='moon'?o.parentDistance:o.range)*AU*f.zoom;
        strength*=blend(1.8,9,projected);
        if(f.plate?.surface&&o===f.plate.o)strength*=1-blend(.003,.06,f.plate.zoom);
        if(o===EARTH){
          k=1+.56*blend(-3.6,-5.51,L);
          if(f.plate?.limb)strength*=1-blend(.003,.064,f.plate.zoom);
        }
      }else if(o===SUN){
        strength=1.18*blend(5.58,5,L);
        k=.61+.54*blend(3.3,.1,L)+.4*blend(-1.62,-4.8,L);
      }else if(o.kind==='hole')strength*=blend(6.2,5.19,L);
      if(strength>.002)marks.push(...offset,size*k,...c,strength);
    }
    if(marks.length){
      this.upload('marks',new Float32Array(marks));
      this.layer(f,'marks',1,6,f.narrow?.79:1,false,true);
    }
    if(f.departure)this.photos.draw(f,f.departure);
    if(f.texture)this.photos.draw(f);
    const p=f.plate?.surface;
    if(p){
      if(gl&&!this.noGlobe){
        try{
          this.planet??=new PlanetGL(gl);
          this.planet.draw(f,p);return;
        }catch(e){this.noGlobe=true;console.warn('Planet fallback',e.message)}
      }
      this.surfaceFallback?.(p);
    }
  }
}
