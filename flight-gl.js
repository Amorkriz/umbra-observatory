// The photographic waypoints and flying targets use the same GPU surface as the star
// catalogue. A camera move changes a few uniforms, never the source pixels.
const vertex=`#version 300 es
out vec2 uv;
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  uv=vec2(p.x,1.-p.y);
  gl_Position=vec4(2.*p-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
uniform sampler2D smallPlate,bigPlate;
uniform vec4 frame,view,shape;
uniform vec2 basis;
uniform vec3 aperture;
in vec2 uv;
out vec4 pixel;
void main(){
  vec2 xy=uv*frame.xy-frame.zw;
  vec2 offset=vec2(dot(xy,basis),dot(xy,vec2(-basis.y,basis.x)));
  vec2 point=view.xy+offset/view.zw;
  float alpha=shape.x;
  if(shape.w<-.5){
    // A fixed photograph, with an aperture in screen pixels. Keep
    // unobserved pixels black, even at a non-centred WCS position.
    if(aperture.x>0.){
      float d=length(offset)/aperture.x;
      if(d>=1.)discard;
      alpha*=1.-smoothstep(aperture.y,1.,d);
      vec2 edge=min(point,1.-point);
      alpha*=mix(smoothstep(0.,.19,min(edge.x,edge.y)),1.,aperture.z);
    }
  }else if(shape.w>.5){
    // EPIC: the circular field includes the actual black margin at the limb.
    float d=distance(point,vec2(.506));
    if(d>.411)discard;
    alpha*=1.-smoothstep(.407,.411,d);
  }else if(shape.z>0.){
    float r=view.z*(.47+.43*(1.-shape.z));
    float d=length(offset/vec2(r,r*(.51+.3*(1.-shape.z))));
    if(d>1.)discard;
    alpha*=(1.-smoothstep(.32,.99,d));
  }
  vec3 rgb=texture(smallPlate,point).rgb;
  if(shape.y>0.)rgb=mix(rgb,texture(bigPlate,point).rgb,shape.y);
  if(point.y<0.||point.y>1.||(shape.w<-.5&&(point.x<0.||point.x>1.)))rgb=vec3(0.);
  pixel=vec4(rgb,alpha);
}`;

const next=()=>new Promise(r=>requestAnimationFrame(r));

export class FlightPlates{
  constructor(gl,invalidate){
    this.gl=gl;
    this.invalidate=invalidate;
    this.limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const program=this.program=gl.createProgram();
    for(const [kind,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,code);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    this.uniforms=Object.fromEntries('smallPlate bigPlate frame view shape basis aperture'.split(' ').map(k=>[k,gl.getUniformLocation(program,k)]));
    this.items=new Map();this.local=new Set();
  }
  keep(key){
    if(key==='earth'||key==='milky-way')return;
    if(this.local.has(key))this.local.delete(key);
    this.local.add(key);
    while(this.local.size>3){
      const oldest=this.local.values().next().value;
      for(const id of [oldest,oldest+'-small']){
        const item=this.items.get(id);
        if(item){this.gl.deleteTexture(item.texture);this.items.delete(id)}
      }
      this.local.delete(oldest);
    }
  }
  async warm(key,image,small=false){
    if(!(image?.naturalWidth||image?.width))return;
    this.keep(key);
    const gl=this.gl,id=key+(small?'-small':'');
    if(this.items.has(id)||gl.isContextLost())return;
    const item={texture:gl.createTexture(),ready:false};
    this.items.set(id,item);
    const bind=()=>{
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,item.texture);
    };
    const mip=key!=='milky-way'&&!small;
    try{
      bind();
      for(const [param,value] of [
        [gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER,gl.LINEAR],
        [gl.TEXTURE_WRAP_S,key==='milky-way'?gl.REPEAT:gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]
      ])gl.texParameteri(gl.TEXTURE_2D,param,value);
      const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
      const limit=key==='milky-way'?this.limit:Math.min(this.limit,2048);
      if(Math.max(w,h)>limit&&typeof createImageBitmap==='function'){
        const factor=limit/Math.max(w,h);
        const scaled=await createImageBitmap(image,{resizeWidth:Math.round(w*factor),resizeHeight:Math.round(h*factor),resizeQuality:key==='milky-way'?'high':'low'});
        await next();
        if(this.items.get(id)!==item||gl.isContextLost()){scaled.close();return}
        bind();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,scaled);scaled.close();
      }else if(key==='milky-way'&&w>3000&&typeof createImageBitmap==='function'){
        // Slice the original 18-megapixel panorama into short transfer jobs.
        // The preview stays available until every row is on the GPU.
        gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);
        // Decode once. Repeatedly cropping an HTMLImageElement can force
        // a full WebP decode for EVERY strip on some graphics backends.
        const pixels=await createImageBitmap(image);
        try{
          for(let y=0;y<h;y+=240){
            await next();
            if(gl.isContextLost())return;
            const strip=await createImageBitmap(pixels,0,y,w,Math.min(240,h-y));
            bind();
            gl.texSubImage2D(gl.TEXTURE_2D,0,0,y,gl.RGBA,gl.UNSIGNED_BYTE,strip);
            strip.close();
          }
        }finally{pixels.close()}
      }else{
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      }
      if(mip)gl.generateMipmap(gl.TEXTURE_2D);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Photograph upload');
      item.ready=true;item.started=performance.now();this.invalidate();
    }catch{
      gl.deleteTexture(item.texture);item.failed=true;
    }
  }
  choose(p,inFlight=false){
    if(!p||p.locating||p.dynamic||p.pendingField||p.pendingPhoto||(!inFlight&&!p.limb&&!p.sky))return false;
    if(!p.bitmap||!p.width)return false;
    this.keep(p.key);
    const full=this.items.get(p.key),tiny=this.items.get(p.key+'-small');
    if(full?.failed)return false;
    if(!full&&p.state==='ready')this.warm(p.key,p.bitmap);
    if(!tiny&&p.low)this.warm(p.key,p.low,true);
    return !!(full?.ready||tiny?.ready);
  }
  draw(f,p=f.plate){
    const gl=this.gl,u=this.uniforms;
    const full=this.items.get(p.key),quick=this.items.get(p.key+'-small');
    const first=quick?.ready?quick:full,second=full?.ready?full:first;
    let amount=full?.ready?1:0;
    if(first!==second){
      const t=Math.min(1,(performance.now()-full.started)/360);
      amount=t*t*(3-2*t)*(p.detail??1);
      if(t<1)this.invalidate();
    }
    gl.useProgram(this.program);
    gl.uniform1i(u.smallPlate,0);gl.uniform1i(u.bigPlate,1);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,first.texture);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,second.texture);
    gl.uniform4f(u.frame,f.w,f.h,p.cx,p.cy);
    gl.uniform4f(u.view,p.x0,p.y0,p.width,p.height);
    gl.uniform2f(u.basis,p.c,p.s);
    gl.uniform4f(u.shape,p.alpha,amount,p.reveal||0,p.limb?1:p.sky?0:-1);
    let radius=0,soft=.25,edge=1;
    if(f.free&&p===f.plate&&!p.limb&&!p.sky){
      const q=Math.max(0,Math.min(1,f.aligned?(p.zoom-.44)/.29:(p.zoom-.53)/.46));
      const a=q*q*(3-2*q);
      edge=a;
      radius=Math.max(8,Math.min(p.width,p.height)*.555)+Math.hypot(f.w,f.h)*1.52*a;
      soft+=.42*a;
    }
    gl.uniform3f(u.aperture,radius,soft,edge);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.activeTexture(gl.TEXTURE0);
  }
}
