import {traceTable} from './geodesics.js';
import * as shaders from './shaders.js';

function loadImage(path) {
  const img=new Image();
  img.src=globalThis.umbraMedia?.[path.split('/').pop()]||path;
  return img.decode().then(()=>img);
}

export const looks=[
  {eye:5.4,roll:12,cloudSeed:0,rotation:.2,outer:[1,.117,.028],mid:[1,.318,.081],hot:[1,.78,.53]},
  {eye:16,roll:-16,cloudSeed:1.7,rotation:.52,outer:[.95,.038,.026],mid:[1,.168,.081],hot:[1,.60,.3]},
  {eye:38,roll:22,cloudSeed:3.9,rotation:-.42,outer:[.185,.115,.85],mid:[.218,.49,1.0],hot:[.728,.94,1.]}
];

export class Lens {
  constructor(canvas) {
    this.canvas=canvas;
    const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'default'});
    if(!gl)throw new Error('WebGL 2 unavailable');
    this.gl=gl;
    this.hdr=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
    
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.DITHER);
    this.buffers=[];
  }
  async init() {
    const gl=this.gl;
    const images=Promise.all([loadImage('./assets/milky-way.webp'),loadImage('./assets/plasma.webp')]);
    this.programs={};
    for (let pass of ['lens','down','up','grade']) this.programs[pass]=this.link(shaders.vertex,shaders[pass]);
    const table=traceTable();
    this.tableSize=[table.width,table.height];
    this.rays=this.texture(table.width,table.height,gl.RGBA16F,gl.FLOAT,table.data);
    const [sky,disk]=await images;
    this.sky=this.image(sky,gl.MIRRORED_REPEAT);
    this.flow=this.image(disk,gl.REPEAT);
    this.ready=true;
    return this;
  }
  link(vs,fs) {
    const gl=this.gl;
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const s=gl.createShader(type);
      gl.shaderSource(s,this.hdr?src:src.replace('300 es','300 es\n#define LOW_RANGE 1'));
      gl.compileShader(s);
      gl.attachShader(program,s);
      gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
      const error=gl.getAttachedShaders(program).map(s=>gl.getShaderInfoLog(s)).join('\n');
      throw new Error(error+' '+gl.getProgramInfoLog(program));
    }
    const uniform={};
    for(let i=0,n=gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS); i<n;i++) {
      const {name,type}=gl.getActiveUniform(program,i);
      const location=gl.getUniformLocation(program,name);
      uniform[name]={type,location};
    }
    return {program,uniform};
  }
  texture(w,h,format,type,data=null) {
    const gl=this.gl, t=gl.createTexture(), target=gl.TEXTURE_2D;
    gl.bindTexture(target,t);
    gl.texImage2D(target,0,format,w,h,0,gl.RGBA,type,data);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;
  }
  image(img,wrap) {
    const gl=this.gl,t=gl.createTexture(),target=gl.TEXTURE_2D;
    gl.bindTexture(target,t);
    gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,wrap);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,wrap);
    gl.generateMipmap(target);
    return t;
  }
  target(w,h) {
    const gl=this.gl;
    const tex=this.texture(w,h,this.hdr?gl.RGBA16F:gl.RGBA8,this.hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE);
    const target=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    const fbo={w,h,tex,target};
    this.buffers.push(fbo);
    return fbo;
  }
  resize(w,h) {
    if(w===this.w && h===this.h)return;
    const gl=this.gl;
    for (const {tex,target} of this.buffers) {
      gl.deleteTexture(tex); gl.deleteFramebuffer(target);
    }
    this.buffers=[];
    this.canvas.width=this.w=w;
    this.canvas.height=this.h=h;
    this.base=this.target(w,h);
    this.down=[];this.up=[];
    const n=Math.min(8,Math.max(5,Math.round(Math.log2(Math.min(w,h)))-3));
    for(let i=1;i<=n;i++) {
      this.down.push(this.target(Math.max(1,w>>i),Math.max(1,h>>i)));
      if(i<n) this.up.push(this.target(Math.max(1,w>>i),Math.max(1,h>>i)));
    }
  }
  pass(name,target,values) {
    const gl=this.gl,{program,uniform}=this.programs[name];
    gl.bindFramebuffer(gl.FRAMEBUFFER,target?.target??null);
    gl.viewport(0,0,target?.w??this.w,target?.h??this.h);
    gl.useProgram(program);
    let unit=0;
    for (const key in uniform) {
      const {type,location}=uniform[key];
      const v=values[key];
      switch(type){
        case gl.SAMPLER_2D:
          gl.activeTexture(gl.TEXTURE0+unit);
          gl.bindTexture(gl.TEXTURE_2D,v);
          gl.uniform1i(location,unit++);
          break;
        case gl.FLOAT_VEC3: gl.uniform3fv(location,v);break;
        case gl.FLOAT_VEC2: gl.uniform2fv(location,v);break;
        case gl.FLOAT: gl.uniform1f(location,v);break;
      }
    }
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  render(state) {
    const {w,h}=this, rad=Math.PI/180;
    const {radius,origin=[w*.5,h*.54],time=0,azimuth=0,eye,roll,cloudSeed,rotation,outer,mid,hot,bloom=.278,grain=.029}=state;
    const shared={res:[w,h],origin,radius,outerTint:outer,midTint:mid,hotTint:hot};
    this.pass('lens',this.base,{
      ...shared, tableSize:this.tableSize, eye:eye*rad,roll:roll*rad,azimuth:azimuth*rad,cloudSeed,rotation:rotation+azimuth/360,
      time,rays:this.rays,sky:this.sky,flow:this.flow
    });
    let source=this.base;
    for(const next of this.down) {
      this.pass('down',next,{img:source.tex,stepSize:[.985/source.w,.985/source.h]});
      source=next;
    }
    for(let i=this.up.length-1;i>=0;--i) {
      let next=this.up[i];
      this.pass('up',next,{img:source.tex,hi:this.down[i].tex,stepSize:[.66/source.w,.66/source.h]});
      source=next;
    }
    if(state.fade<1) {
      const gl=this.gl;
      gl.enable(gl.BLEND);
      gl.blendColor(0,0,0,state.fade);
      gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA);
    }
    this.pass('grade',null,{...shared,img:this.base.tex,bloom:source.tex,wide:this.down.at(-1).tex,amount:bloom,grain});
    this.gl.disable(this.gl.BLEND);
  }
}
