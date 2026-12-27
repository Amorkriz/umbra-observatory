import {MW,SUN,PLANETS,HOLES,AU,ORIGIN,sub,mag,scale,blend,clamp,view} from './atlas.js';
import {pointVertex,pointFragment} from './space-gl.js';
import {starField,islands,surveyPoints,focusMarks} from './fields.js';

export function picksFor(f,a) {
  const L=f.scope,marks=[];
  if(L>9.25) {
    marks.push(view('supercluster'));
    if(a.qsos)for(let i=0;i<a.qsos.n;i+=997)marks.push(a.qsos.object(i));
    return marks;
  }
  if(L>5.19) {
    if(L<6.45)marks.push(MW,a.get('lmc'),a.get('smc'));
    else if(L<7.5)marks.push(MW,a.get('m31'),a.get('m33'),a.get('m81'));
    else marks.push(a.get('m87-galaxy'),MW,a.get('m51'),a.get('m101'),a.get('m104'),a.get('m81'));
    marks.push(...a.prominent,...a.galaxies.slice(0,220));
  }
  if(f.host===MW) {
    if(L>3.1&&L<5.9)marks.push(HOLES[0],view('solar-system'),HOLES[2]);
    if(L<4.1&&L>-.81){
      marks.push(SUN,HOLES[2]);
      for(const id of ['sirius','proximacentauri','vega','altair','barnardsstar','betelgeuse','polaris','rigel','arcturus','capella','antares','deneb','procyon','pollux','ross128','wolf359'])marks.push(a.get(id));
      marks.push(...a.stars);
    }
    if(L<-.5&&L>-7.2)marks.push(SUN,PLANETS[5],PLANETS[8],PLANETS[2],PLANETS[4],PLANETS[7],PLANETS[6],PLANETS[3],PLANETS[1],PLANETS[0],PLANETS[9]);
  } else if(f.host.m===87)marks.push(HOLES[1]);
  if(f.target.kind!=='view'&&f.target.kind!=='field'&&f.target!==MW&&!f.target.sourceId)marks.unshift(f.target);
  return [...new Set(marks)].filter(Boolean);
}

// Only submit measured positions. Brightness and size are display encodings.
export class Engine{
  constructor(canvas,atlas,light=false){
    this.canvas=canvas;this.atlas=atlas;this.batches={};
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
    gl.clearColor(.008,.014,.029,1);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
  }
  async prepare(){this.catalogChanged()}
  resize(w,h){
    this.w=this.canvas.width=w;this.h=this.canvas.height=h;
    this.gl?.viewport(0,0,w,h);
  }
  catalogChanged(){
    const a=this.atlas,b=this.batches;
    if(!b.stars&&a.n)this.upload('stars',starField(a));
    if(!b.islands&&a.galaxies.length)this.upload('islands',islands(a));
    for(const key of ['twomrs','qsos'])if(!b[key]&&a[key])this.upload(key,surveyPoints(a[key]));
  }
  upload(key,data){
    const gl=this.gl;
    if(!gl){this.batches[key]={data};return}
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
    const b=this.batches[key],gl=this.gl;
    if(!b||alpha<.001)return;
    if(!gl)return this.paint(f,b.data,key,alpha,reach,boost,background,relative);
    const u=this.u;
    gl.uniform3fv(u.center,relative?ORIGIN:scale(f.pos,1/f.span));gl.uniform1f(u.scale,relative?1:1/f.span);
    gl.uniform1f(u.fade,alpha);gl.uniform1f(u.reach,reach);gl.uniform1f(u.boost,boost);gl.uniform1i(u.background,background?1:0);
    gl.bindVertexArray(b.vao);gl.drawArrays(gl.POINTS,0,b.count);gl.bindVertexArray(null);
  }
  paint(f,data,key,alpha,reach,boost,background,relative){
    const ctx=this.ctx,span=relative?1:f.span,origin=relative?ORIGIN:f.pos;
    const skip=key==='stars'&&f.flying?4:1;
    for(let i=0;i<data.length;i+=8*skip){
      const x=(data[i]-origin[0])/span,y=(data[i+1]-origin[1])/span,z=(data[i+2]-origin[2])/span;
      const dot=a=>a[0]*x+a[1]*y+a[2]*z;
      let h=dot(f.front),p=Math.sqrt(x*x+y*y+z*z),k=1-h/2.9,a=alpha;
      if(background&&p>.83*reach){if(h>=0)continue;k=-h/1.25;a*=.46}
      else if(p>reach||h>2.73)continue;
      const sx=f.cx+dot(f.right)*f.h/k,sy=f.cy-dot(f.up)*f.h/k;
      if(sx<0||sx>f.w||sy<0||sy>f.h)continue;
      ctx.fillStyle='rgb('+Math.round(255*data[i+4])+','+Math.round(255*data[i+5])+','+Math.round(255*data[i+6])+')';
      const s=Math.max(.9,data[i+3]*.24*boost);
      ctx.globalAlpha=clamp(a*data[i+7]);
      if(s<4)ctx.fillRect(sx-s/2,sy-s/2,s,s);
      else for(let j=1;j<=3;j++){ctx.globalAlpha=clamp(a*data[i+7]/(j*j*1.24));ctx.beginPath();ctx.arc(sx,sy,s*.31*j,0,Math.PI*2);ctx.fill()}
    }
    ctx.globalAlpha=1;
  }
  draw(f){
    const gl=this.gl,r=this.h/f.h,L=f.scope;
    if(gl){
      gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(this.program);
      const u=this.u;
      gl.uniform2f(u.res,this.w,this.h);gl.uniform2f(u.origin,this.w*.5,(f.h-f.cy)*r);gl.uniform1f(u.ratio,r);
      gl.uniform3fv(u.rightAxis,f.right);gl.uniform3fv(u.upAxis,f.up);gl.uniform3fv(u.front,f.front);
    }else{
      this.ctx.setTransform(r,0,0,r,0,0);this.ctx.fillStyle='#02040a';this.ctx.fillRect(0,0,f.w+1,f.h+1);
    }
    const narrow=f.narrow?.72:1,local=mag(f.pos);
    const distant=blend(8.24,9.37,L);
    if(L>7.8)this.layer(f,'qsos',distant*1.03,5.5,narrow*1.14);
    if(L>5.05&&L<10.22){
      const opacity=blend(5.02,5.75,L)*blend(10.22,8.47,L);
      this.layer(f,'twomrs',opacity*.95,5,narrow);
      this.layer(f,'islands',opacity,5.6,narrow);
    }
    if(L<5.56&&(local<37000||local/f.span<5)){
      const background=local<1&&L<2.8;
      const faded=blend(5.48,3.36,L)*(.61+.39*blend(-.31,1.72,L));
      this.layer(f,'stars',faded,7,1.04+.29*blend(2.44,.28,L),background);
    }
    const marks=[];
    for(const [o,c,size] of focusMarks(f)){
      const offset=scale(sub(o.pos,f.pos),1/f.span);
      if(mag(offset)>5.2)continue;
      if(o.kind==='planet'&&((o.id==='moon'?o.parentDistance:o.range)*AU*f.zoom<3))continue;
      if(o.sourceId||o===SUN&&L>5.6||o.kind==='hole'&&L>6.2)continue;
      const k=o===SUN?1+blend(-3,-6,L)*.87:1;
      marks.push(...offset,size*k,...c,o===SUN?1.14:.91);
    }
    if(marks.length){
      this.upload('marks',new Float32Array(marks));
      this.layer(f,'marks',1,6,f.narrow?.79:1,false,true);
    }
  }
}
