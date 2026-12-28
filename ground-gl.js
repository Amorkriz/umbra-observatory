// Metre-scale terrain on a curved planet. Vertex displacements come only
// from the same DEMs used for the readout. Keep all small displacements
// relative to the eye. Never subtract two planet-scale Cartesian positions.
import {D,wrap} from './planet-math.js';
import {GRID} from './ground-stream.js';
import {VOID} from './ground-sources.js';

// Mapping shared by the vertex DEM and the independently georeferenced
// orthophoto. The origin is specified in pixels at the current focus.
export const surveyGL=`
vec2 imageDelta(vec2 delta,vec4 axis,vec4 pr){
 if(pr.x==0.)return axis.xy+delta*axis.zw;
 float t=pr.y+delta.x*pi;
 float r=pr.w*tan(.25*pi-.5*pr.x*(pr.z-delta.y*pi));
 float base=pr.w*tan(.25*pi-.5*pr.x*pr.z);
 return axis.xy+r*vec2(sin(t),pr.x*cos(t))-base*vec2(sin(pr.y),pr.x*cos(pr.y));
}
`;
export function surveyTransform(win,p){
 const spec=win.g.proj;
 return {axis:[win.px,win.py,Math.PI*spec.sx,Math.PI*spec.sy],
    polar:[spec.polar,(p.center[0]-spec.lon)*D,p.center[1]*D,spec.scale||0]};
}
const projection=`
uniform vec4 lensBox,pose,volume,curve;
uniform bool backdrop;
vec2 relativeAt(vec3 v){
 float ax=v.z*view.x-v.y*view.y;
 float rr=length(vec2(ax,v.x));
 float dr=ax>0.?v.x*v.x/max(1.e-15,rr+ax):rr-ax;
 float dl=rr>1.e-10?phase(v.x,ax):0.;
 float db=phase(v.y-view.y*dr,v.z+view.x*dr);
 return vec2(dl,-db)/pi;
}
`;
const displacement=`
uniform highp sampler2D worldDEM,nearDEM;
uniform highp sampler2DArray grid0,grid1,grid2;
uniform vec4 gridSpec[3],gridOrigin[3],gridXY[3],gridSlots[37],nativeProjection;
uniform vec4 patchUV,patchInfo;
out vec2 grade;
vec2 gradientZ(vec4 v,vec2 cell){
 return .5*vec2(v.y+v.w-v.x-v.z,v.x+v.y-v.z-v.w)/max(vec2(.01),cell);
}
float bilerp4(vec4 t,vec2 f){
 return mix(mix(t.x,t.y,f.x),mix(t.z,t.w,f.x),f.y);
}
float globalHeight(vec2 st){
 ivec2 dim=textureSize(worldDEM,0);
 vec2 xy=vec2(fract(st.x),clamp(st.y,0.,1.))*vec2(dim)-.5;
 ivec2 a=ivec2(floor(xy)),b=a+ivec2(1);
 a.x=(a.x+dim.x)%dim.x;b.x%=dim.x;
 a.y=max(a.y,0);b.y=min(b.y,dim.y-1);
 return bilerp4(vec4(texelFetch(worldDEM,a,0).r,texelFetch(worldDEM,ivec2(b.x,a.y),0).r,
   texelFetch(worldDEM,ivec2(a.x,b.y),0).r,texelFetch(worldDEM,b,0).r),fract(xy));
}
float cellAt(ivec2 ij,int layer){
 ivec4 origin=ivec4(gridOrigin[layer]);
 ivec2 q=ij-origin.xy;
 if(layer==2||gridSpec[layer].w<0.){
   if(q.x<0||ij.x<0||ij.x>=origin.z)return -1.;
 }else q.x=(q.x+origin.z*2)%origin.z;
 if(q.x>=7||q.y<0||q.y>=7)return -1.;
 int index=layer*49+q.y*7+q.x;
 return gridSlots[index/4][index%4];
}
float liveAt(highp sampler2DArray bank,ivec2 ij,int layer,ivec2 size,int edge){
 if((layer==2||gridSpec[layer].w<0.)&&(any(lessThan(ij,ivec2(0)))||any(greaterThanEqual(ij,size))))return -32768.;
 ij.x=(ij.x+size.x)%size.x;ij.y=clamp(ij.y,0,size.y-1);
 float slot=cellAt(ij/edge,layer);
 if(slot<0.)return -32768.;
 return texelFetch(bank,ivec3(ij%edge,int(slot)),0).r;
}
float sideAlpha(float a,ivec2 cell,int layer,float dist){
 if(dist>=.08)return a;
 float slot=cellAt(cell,layer);
 float alpha=slot>=0.?min(1.,fract(slot)*1.25):0.;
 return min(a,mix(alpha,1.,smoothstep(0.,.08,dist)));
}
float gridHeight(highp sampler2DArray bank,int layer,vec2 delta,float prior){
 vec4 spec=gridSpec[layer];
 if(spec.z<1.)return prior;
 float lat=(.5-ctr.y-delta.y)*pi;
 if(abs(lat)>abs(spec.w)+.000001)return prior;
 vec4 axis=gridXY[layer];
 vec2 px=axis.xy+delta*axis.zw;
 if(spec.w<0.){
   // The differential form retains precision even from tens of metres.
   float d=-delta.y*pi,mid=lat-.5*d;
   float dy=sin(.5*d)/max(.0001,cos(mid));
   px.y=axis.y-atanh(clamp(dy,-.999999,.999999))*spec.y/pi;
 }
 if(spec.w<0.){
   if(any(lessThan(px,vec2(0.)))||any(greaterThanEqual(px,vec2(7.*spec.z))))return prior;
 }else if(layer==2){
   px=imageDelta(delta,axis,nativeProjection);
   if(any(lessThan(px,vec2(0.)))||any(greaterThanEqual(px,spec.xy)))return prior;
 }else{
   px.x=mod(px.x,spec.x);
   px.y=clamp(px.y,0.,spec.y-.005);
 }
 ivec2 cell=ivec2(floor(px/spec.z));
 float slot=cellAt(cell,layer);
 if(slot<0.)return prior;
 vec2 r=px-vec2(cell)*spec.z;
 vec2 rem=min(spec.xy-vec2(cell)*spec.z,vec2(spec.z))-r;
 float a=min(1.,fract(slot)*1.25);
 a=sideAlpha(a,cell-ivec2(1,0),layer,r.x/spec.z);
 a=sideAlpha(a,cell+ivec2(1,0),layer,rem.x/spec.z);
 if(layer==2||cell.y>0||spec.w<1.56)a=sideAlpha(a,cell-ivec2(0,1),layer,r.y/spec.z);
 if(layer==2||cell.y+1<int(gridOrigin[layer].w)||spec.w<1.56)a=sideAlpha(a,cell+ivec2(0,1),layer,rem.y/spec.z);
 if(layer==2)a*=texelFetch(bank,ivec3(ivec2(r),int(slot)),0).g;
 if(a<=0.)return prior;
 ivec2 ij=ivec2(floor(px-.5)),size=ivec2(spec.xy);
 int n=int(spec.z);
 vec4 v;
 if(all(greaterThanEqual(r,vec2(.5)))&&all(greaterThan(rem,vec2(.5)))){
   ivec3 p=ivec3(ij%n,int(slot));
   v=vec4(texelFetch(bank,p,0).r,texelFetch(bank,p+ivec3(1,0,0),0).r,
          texelFetch(bank,p+ivec3(0,1,0),0).r,texelFetch(bank,p+ivec3(1,1,0),0).r);
 }else{
   v=vec4(liveAt(bank,ij,layer,size,n),liveAt(bank,ij+ivec2(1,0),layer,size,n),
          liveAt(bank,ij+ivec2(0,1),layer,size,n),liveAt(bank,ij+ivec2(1),layer,size,n));
 }
 if(any(lessThanEqual(v,vec4(-32767.)))){
   float h=texelFetch(bank,ivec3(ivec2(r),int(slot)),0).r;
   if(h<=-32767.)return prior;
   v=mix(v,vec4(h),lessThanEqual(v,vec4(-32767.)));
 }
 float eastStep=pi*max(.00001,cos(lat))/(axis.z*curve.x);
 float northStep=spec.w<0.?eastStep:pi/(axis.w*curve.y);
 if(layer==2&&spec.w>=0.&&nativeProjection.x!=0.){
   eastStep=2.*volume.z/nativeProjection.w;northStep=eastStep;
 }
 grade=mix(grade,clamp(gradientZ(v,vec2(eastStep,northStep)),vec2(-5.),vec2(5.)),a);
 return mix(prior,bilerp4(v,fract(px-.5)),a);
}
float patchHeight(vec2 delta,float prior){
 if(patchInfo.x<=0.)return prior;
 vec2 st=patchUV.xy+delta*patchUV.zw;
 float border=.5-max(abs(st.x-.5),abs(st.y-.5));
 if(border<=.013)return prior;
 vec4 h=textureLod(nearDEM,st,0.);
 if(h.a<.999)return prior;
 float elev=dot(h.rg,vec2(65280.,255.))*patchInfo.z+patchInfo.y;
 float a=patchInfo.x*smoothstep(.013,.14,border);
 vec2 n=vec2(textureSize(nearDEM,0));
 vec2 d=1./n;
 vec4 samples=vec4(dot(textureLod(nearDEM,st-d*.5,0.).rg,vec2(65280.,255.)),
                   dot(textureLod(nearDEM,st+vec2(.5,-.5)*d,0.).rg,vec2(65280.,255.)),
                   dot(textureLod(nearDEM,st+vec2(-.5,.5)*d,0.).rg,vec2(65280.,255.)),
                   dot(textureLod(nearDEM,st+d*.5,0.).rg,vec2(65280.,255.)));
 vec2 steps=pi*vec2(max(.00001,view.x),1.)/(n*patchUV.zw*curve.xy);
 grade=mix(grade,clamp(gradientZ(samples*patchInfo.z,steps),vec2(-5.),vec2(5.)),a);
 return mix(prior,elev,a);
}
`;

export function terrainShaders(library,sampling){
 const precision=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp sampler2D;
`;
 const vertex=precision+`
 uniform vec2 ctr,view;
 uniform vec4 screen;
 uniform int side;
 out vec3 localNormal,world,ray;
 `+library.slice(library.indexOf('const float pi='),library.indexOf(surveyGL))+projection+surveyGL+displacement+`
 void main(){
   if(backdrop){
     vec2 a=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
     vec2 slope=(a*screen.xy-screen.zw)*vec2(1.,-1.)/lensBox.x;
     ray=vec3(slope.x,pose.x+pose.y*slope.y,-pose.y+pose.x*slope.y);
     gl_Position=vec4(a.x*2.-1.,1.-a.y*2.,0.,1.);
     return;
   }
   vec2 grid=vec2(gl_VertexID%side,gl_VertexID/side)*(2./float(side-1))-1.;
   // Camera-relative tessellation. Dense nearby, continuous all the way
   // to the limb. Both axes remain aligned with local east and north.
   float lean=smoothstep(.45,1.32,pose.x+.45*(1.-pose.y));
   float advance=mix(grid.y,(grid.y+.72)/1.72,lean);
   float forward=sinh(advance*curve.w)*curve.z;
   float across=(2.2*curve.z+abs(forward))*max(1.32,.67*screen.x/lensBox.x);
   float sideways=mix(sinh(grid.x*curve.w)*curve.z,grid.x*across,lean);
   vec2 xy=vec2(sideways*pose.z-forward*pose.w,sideways*pose.w+forward*pose.z);
   grade=vec2(0.);
   vec2 ang=xy*curve.xy;
   float theta=length(ang),r=cos(theta);
   float sinc=theta<.001?1.-theta*theta/6.:sin(theta)/theta;
   localNormal=vec3(ang*sinc,r);
   vec2 rel=relativeAt(localNormal);
   float h=globalHeight(vec2(lensBox.y+.5*rel.x,ctr.y+rel.y));
   h=gridHeight(grid0,0,rel,h);
   h=gridHeight(grid1,1,rel,h);
   h=gridHeight(grid2,2,rel,h);
   h=patchHeight(rel,h);
   vec2 pos=xy*sinc+localNormal.xy*h;
   float z=h-(volume.z+h)*2.*square(sin(theta*.5));
   world=vec3(pos,z);
   float x=dot(pos,pose.zw),y=dot(pos,vec2(-pose.w,pose.z))+volume.x;
   ray=vec3(x,y,z-volume.y);
   float depth=y*pose.x-ray.z*pose.y;
   float up=y*pose.y+ray.z*pose.x;
   vec2 clip=vec2(x,up)*(2.*lensBox.x/screen.xy)+
     (screen.zw*2./screen.xy-1.)*vec2(1.,-1.)*depth;
   gl_Position=vec4(clip,lensBox.z*depth-lensBox.w,depth);
 }
 `;
 const fragment=precision+`
 in vec3 localNormal,world,ray;
 in vec2 grade;
 out vec4 pixel;
 uniform vec4 air;
 `+library+projection+`
 vec3 atmosphere(float altitude){
   if(air.x==0.)return vec3(.002,.003,.007);
   vec3 horizon=air.x==1.?vec3(.81,.87,.93):vec3(.92,.70,.53);
   vec3 zenith=air.x==1.?vec3(.075,.25,.48):vec3(.44,.245,.168);
   float path=exp(-max(0.,altitude+air.z)*(air.x==1.?4.9:3.25));
   return mix(zenith,horizon,path)*air.y;
 }
 void main(){
   vec3 direction=normalize(ray);
   vec3 skyColor=atmosphere(direction.z);
   if(backdrop){
     pixel=vec4(skyColor,1.);
     return;
   }
   vec2 relative=relativeAt(normalize(localNormal));
   bool sat=false;
   `+sampling+`
   vec3 rgb=pow(max(src*color.x,vec3(.0)),vec3(color.y));
   vec3 normal=normalize(vec3(-grade,1.));
   if(options.y<.5){
     // A fixed cartographic light for readability. No procedural detail
     // or vertical exaggeration. The original imagery is also available.
     float slope=dot(normal,normalize(vec3(-.74,.31,.72)));
     float exposure=clamp(1.+(slope-.668)*(air.x==0.?.42:.55),.43,1.27);
     rgb*=exposure;
   }
   float dist=length(ray);
   if(air.x>0.){
     float haze=1.-exp(-dist*air.w);
     rgb=mix(rgb,skyColor,haze*air.y*.97);
   }
   pixel=vec4(rgb,1.);
 }
 `;
 return [vertex,fragment];
}

function mesh(gl,side){
 const vao=gl.createVertexArray(),buffer=gl.createBuffer();
 const n=(side-1)*(side-1)*6;
 const indices=new Uint32Array(n);
 for(let y=0,i=0;y<side-1;y++)for(let x=0;x<side-1;x++){
   const a=y*side+x,b=a+side;
   // Alternate diagonals to reduce alignment along one grid direction.
   if((x+y)%2){
     indices[i++]=a;indices[i++]=a+1;indices[i++]=b;
     indices[i++]=b;indices[i++]=a+1;indices[i++]=b+1;
   }else{
     indices[i++]=a;indices[i++]=a+1;indices[i++]=b+1;
     indices[i++]=a;indices[i++]=b+1;indices[i++]=b;
   }
 }
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
 gl.bindVertexArray(null);
 return {vao,buffer,n,side};
}
function texture(gl,t,linear=false){
 const tex=gl.createTexture();
 gl.bindTexture(t,tex);
 gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,linear?gl.LINEAR:gl.NEAREST);
 gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,linear?gl.LINEAR:gl.NEAREST);
 gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(t,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 return tex;
}
// Only intersecting tiles live on the GPU. Texture units for this program
// are independent of the image atlas shared with the orbital renderer.
export class Landscape{
 constructor(gl,program){
   this.gl=gl;
   const keys='worldDEM grid0 grid1 grid2 nativeProjection nearDEM gridSlots gridSpec gridOrigin gridXY patchUV patchInfo lensBox pose volume curve side backdrop air';
   this.u=Object.fromEntries(keys.split(' ').map(k=>[k,gl.getUniformLocation(program,k)]));
   this.banks=[];this.geometry=new Map();
   this.slots=new Float32Array(148);this.spec=new Float32Array(12);
   this.origin=new Float32Array(12);this.xy=new Float32Array(12);
 }
 layer(i,win,p){
   const gl=this.gl,u=this.u,t=gl.TEXTURE_2D_ARRAY;
   const g=win?.g,n=g?.edge||1,cap=n===1?1:i===2?13:n===720?8:n===512?16:24;
   const unit=i===2?12:9+i;
   gl.activeTexture(gl.TEXTURE0+unit);gl.uniform1i(u['grid'+i],unit);
   let bank=this.banks[i];
   if(!bank||g&&n!==bank.n){
     if(bank)gl.deleteTexture(bank.tex);
     bank=this.banks[i]={tex:texture(gl,t),n,capacity:cap,pages:new Map()};
     gl.texStorage3D(t,1,i===2?gl.RG32F:gl.R32F,n,n,cap);
   }else gl.bindTexture(t,bank.tex);
   if(!g)return;
   this.spec.set([g.w,g.h,n,g.north*Math.PI/180*(g.merc?-1:1)],4*i);
   this.origin.set(g.merc?[0,0,7,7]:[win.ox,win.oy,g.nx,g.ny],4*i);
   if(g.proj){
     const {axis,polar}=surveyTransform(win,p);
     this.xy.set(axis,4*i);
     gl.uniform4fv(u.nativeProjection,polar);
   }else{
     const x=g.merc?win.px-win.ox*n:win.px,y=g.merc?win.py-win.oy*n:win.py;
     this.xy.set([x,y,g.w*g.rate/2,g.h*g.rate*90/g.north],4*i);
   }
   const pages=bank.pages,used=new Set();
   // Preserve the centre and its nearest neighbours first.
   const visible=win.cells.map((cell,j)=>cell&&({cell,j,d:(j%GRID-3)**2+(Math.floor(j/GRID)-3)**2})).filter(Boolean).sort((a,b)=>a.d-b.d);
   for(const {cell,j} of visible){
     const tile=cell.tile;
     let slot=pages.get(tile);
     if(slot===undefined){
       if(used.size>=bank.capacity)continue;
       slot=pages.size;
       if(slot>=bank.capacity){
         for(const [other,k] of pages)if(!used.has(k)){slot=k;pages.delete(other);break}
       }
       if(i===2){
         const h=new Float32Array(n*n*2);
         for(let j=0;j<tile.data.length;j++){
           h[2*j]=tile.data[j];h[2*j+1]=tile.mask?tile.mask[j]/255:1;
         }
         gl.texSubImage3D(t,0,0,0,slot,n,n,1,gl.RG,gl.FLOAT,h);
       }else{
         const values=tile.data instanceof Float32Array?tile.data:Float32Array.from(tile.data);
         if(tile.factor!==1)for(let j=0;j<values.length;j++)if(values[j]!==VOID)values[j]*=tile.factor;
         gl.texSubImage3D(t,0,0,0,slot,n,n,1,gl.RED,gl.FLOAT,values);
       }
     }
     pages.delete(tile);pages.set(tile,slot);used.add(slot);
     this.slots[i*GRID*GRID+j]=slot+.8*cell.a;
   }
 }
 prepare(p){
   const gl=this.gl,u=this.u,t=gl.TEXTURE_2D,{base,close,layers}=p.field;
   gl.activeTexture(gl.TEXTURE7);gl.uniform1i(u.worldDEM,7);
   if(!this.global)this.global=texture(gl,t);
   else gl.bindTexture(t,this.global);
   if(this.base!==base||!this.started){
     if(base)gl.texImage2D(t,0,gl.R32F,720,360,0,gl.RED,gl.FLOAT,new Float32Array(base.data));
     else gl.texImage2D(t,0,gl.R32F,1,1,0,gl.RED,gl.FLOAT,new Float32Array(1));
     this.base=base;this.started=true;
   }
   this.slots.fill(-1);this.spec.fill(0);
   for(let i=0;i<3;i++)this.layer(i,layers[i],p);
   gl.uniform4fv(u.gridSlots,this.slots);gl.uniform4fv(u.gridSpec,this.spec);
   gl.uniform4fv(u.gridOrigin,this.origin);gl.uniform4fv(u.gridXY,this.xy);
   gl.activeTexture(gl.TEXTURE11);gl.uniform1i(u.nearDEM,11);
   if(!this.patch){
     this.patch=texture(gl,t,true);
     gl.texImage2D(t,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   }else gl.bindTexture(t,this.patch);
   if(close){
     const {map,z,a}=close;
     if(map!==this.close){
       gl.texImage2D(t,0,gl.RGBA,map.n,map.n,0,gl.RGBA,gl.UNSIGNED_BYTE,map.rgba);
       this.close=map;
     }
     gl.uniform4f(u.patchUV,.5+wrap(p.center[0]-z.lon)/z.sx,.5+(z.lat-p.center[1])/z.sy,180/z.sx,180/z.sy);
     gl.uniform4f(u.patchInfo,a,z.base,z.step,0);
   }else gl.uniform4f(u.patchInfo,0,0,0,0);
 }
 draw(p){
   this.prepare(p);
   const gl=this.gl,u=this.u,g=p.terrain;
   const {angle,ca,sa,mx,my,eyeBack,eyeZ,agl}=g;
   const R=p.def.radius*1000,cl=Math.cos(p.center[1]*Math.PI/180);
   const a=Math.max(1,agl),near=Math.max(1,Math.min(1500,a*.025));
   const span=Math.max(85,Math.hypot(eyeBack,a)*.48);
   const horizon=Math.sqrt(2*R*(Math.max(eyeZ,a)+6400));
   const extent=Math.min(.94*R,Math.max(6*span,Math.min(horizon*1.43,Math.max(span*10,horizon*.14+5*span)*(.9+6*Math.sin(angle)))));
   const far=extent*3+a*3+30000;
   const type=p.def.id==='earth'?1:p.def.id==='mars'?2:0;
   const air=Math.exp(-Math.max(0,eyeZ-1600)/(type===2?21600:13600));
   gl.uniform4f(u.lensBox,p.focal,(p.center[0]+180)/360,(far+near)/(far-near),2*far*near/(far-near));
   gl.uniform4f(u.pose,Math.sin(angle),Math.cos(angle),ca,sa);
   gl.uniform4f(u.volume,eyeBack,eyeZ,R,0);
   gl.uniform4f(u.curve,mx>1?Math.PI*cl/mx:Math.PI/my,Math.PI/my,span,Math.asinh(extent/span));
   gl.uniform4f(u.air,type,air,Math.sqrt(Math.max(0,2*eyeZ/R)),(type===1?1/45000:1/36500));
   const n=p.w<680||p.h<500?177:273;
   if(!this.geometry.has(n))this.geometry.set(n,mesh(gl,n));
   const geom=this.geometry.get(n);
   gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
   gl.uniform1i(u.backdrop,1);gl.drawArrays(gl.TRIANGLES,0,3);
   gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.clear(gl.DEPTH_BUFFER_BIT);
   gl.uniform1i(u.backdrop,0);gl.uniform1i(u.side,n);
   gl.bindVertexArray(geom.vao);
   gl.drawElements(gl.TRIANGLES,geom.n,gl.UNSIGNED_INT,0);
   gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
   gl.blendFunc(gl.ONE,gl.ONE);gl.activeTexture(gl.TEXTURE0);
 }
}
