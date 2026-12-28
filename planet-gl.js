// Continuous perspective rays intersect the current ellipsoid and, for
// Saturn, its equatorial ring plane. The colours come from mission rasters.
// Nothing in this shader generates geography, clouds, or a star background.
import {SurveyImages,detailShader,detailKeys} from './survey-gl.js';
import {terrainShaders,Landscape} from './ground-gl.js';
import {coordinates,D} from './planet-math.js';
import {pointAt,COLS,ROWS,SLOTS} from './planet-tiles.js';
const vertex=`#version 300 es
uniform vec4 rect;
out vec2 uv;
void main(){
 vec2 a=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 uv=rect.xy+a*rect.zw;
 gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,0.,1.);
}`;
const library=`uniform sampler2D mapSmall,mapLarge,extra,ring,patchA,patchB,patchC;
uniform vec4 localA,localB,localC;
uniform vec3 weights;
uniform sampler2D heights,lowHeights;
uniform vec4 focusBox,localMeters,highLow,look;
uniform sampler2DArray tiles;
uniform vec3 east,north,pole,sky,bx,by,bz;
uniform vec4 screen,shape,color,atmo,options,background,foreground;
uniform vec2 ctr,view,polarSigns;
uniform vec4 cells[${Math.ceil(SLOTS*2/4)}];
const int columns=${COLS},rows=${ROWS};
float code(ivec2 p,int offset){
 if(p.x<0||p.y<0||p.x>=columns||p.y>=rows)return -1.;
 int i=offset+p.y*columns+p.x;
 return cells[i/4][i%4];
}
float weight(ivec2 p,int offset){
 float k=code(p,offset);return k<0.?0.:min(1.,fract(k)*1.25);
}
const float pi=3.14159265359;
const float tau=6.28318530718;
float square(float x){return x*x;}
float crop(float x){return clamp(x,0.,1.);}
float phase(float y,float x){
 if(x>0.&&abs(y)<.03*x){float a=y/x;return a*(1.-a*a*(.33333333-.2*a*a));}
 return atan(y,x);
}
${detailShader}
vec3 region(vec3 rgb,vec2 delta,vec4 box,sampler2D data,float amount){
 if(amount<=0.)return rgb;
 vec2 loc=delta*box.zw+box.xy;
 float edge=max(abs(loc.x-.5),abs(loc.y-.5));
 if(edge>=.5)return rgb;
 vec4 src=texture(data,loc);
 return mix(rgb,src.rgb,amount*src.a*(1.-smoothstep(.38,.5,edge)));
}
vec2 stereoOffset(vec2 st,float signPole){
 float lat=signPole*(.5-st.y)*pi;
 float l=(st.x-.5)*tau+(signPole>0.?.25*pi:0.);
 float es=.08181919084*sin(lat);
 float t=tan(.25*pi-.5*lat)/pow((1.-es)/(1.+es),.04090959542);
 float radius=t*(signPole>0.?2.9397938691:2.9486170336);
 return radius*vec2(sin(l),signPole*cos(l));
}
vec3 sampleGrid(vec3 rgb,vec2 delta,vec4 desc,int offset){
 if(desc.z<.5)return rgb;
 float cap=offset==0?polarSigns.x:polarSigns.y;
 vec2 displacement=delta;
 if(cap!=0.){
   vec2 st=ctr+delta*vec2(.5,1.);
   if(cap*(.5-st.y)<.27)return rgb;
   displacement=stereoOffset(st,cap)-stereoOffset(ctr,cap);
 }
 vec2 xy=displacement*desc.z+desc.xy;
 if(cap==0.)xy.x=mod(xy.x,2.*desc.z);
 ivec2 cell=ivec2(floor(xy));
 float slot=code(cell,offset);
 if(slot<0.)return rgb;
 float size=abs(desc.w);
 vec2 st=clamp(fract(xy),vec2(.501/size),vec2(1.-.501/size));
 if(desc.w<0.)st*=.5;
 vec4 pic=texture(tiles,vec3(st,floor(slot)));
 // Transparent WMS / NAC gaps retain the lower-resolution observation.
 // Feather only the exposed edge of a *group* of tiles until its
 // neighbours load. Fully loaded neighbours have unit weight at the seam.
 float a=min(1.,fract(slot)*1.25);
 vec2 rel=fract(xy)-.5;
 ivec2 side=ivec2(sign(rel));
 // A wide fade would hide the centre near a tile boundary, especially
 // when the current overview occupies several screen widths.
 vec2 edge=smoothstep(vec2(atmo.w>0.?.15:.465),vec2(.5),abs(rel));
 float l=weight(cell+ivec2(side.x,0),offset);
 float t=weight(cell+ivec2(0,side.y),offset);
 float c=weight(cell+side,offset);
 a=min(a,min(mix(1.,l,edge.x),mix(1.,t,edge.y)));
 a=min(a,mix(1.,c,edge.x*edge.y));
 if(atmo.w>0.&&cap==0.){
   vec2 dr=displacement*desc.z;
   dr.x-=round(dr.x/(2.*desc.z))*2.*desc.z;
   float d=length(dr*vec2(max(.06,view.x),1.));
   a*=1.-smoothstep(2.05,4.6,d);
 }
 return mix(rgb,pic.rgb,pic.a*a);
}
`;
const sampling=`vec2 st=ctr+relative*vec2(.5,1.);
   vec2 dx=dFdx(st),dy=dFdy(st);
   dx.x-=round(dx.x);dy.x-=round(dy.x);
   vec3 src=textureGrad(mapSmall,st,dx,dy).rgb;
   if(atmo.x>.0)src=mix(src,textureGrad(mapLarge,st,dx,dy).rgb,atmo.x);
   if(sat)src=mix(src,textureGrad(extra,st,dx,dy).rgb,smoothstep(445./900.,459./900.,st.y));
   src=region(src,relative,localA,patchA,weights.x);
   src=region(src,relative,localB,patchB,weights.y);
   src=region(src,relative,localC,patchC,weights.z);
   src=sampleGrid(src,relative,background,0);
   src=sampleGrid(src,relative,foreground,${SLOTS});
   src=surveyImage(src,relative);
   if(weights.x<0.)src=region(src,relative,localA,patchA,-weights.x);
   if(weights.y<0.)src=region(src,relative,localB,patchB,-weights.y);
   if(weights.z<0.)src=region(src,relative,localC,patchC,-weights.z);
   `;
const fragment=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
in vec2 uv;
out vec4 pixel;
${library}
// Rays are parameterised by height relative to the target. In tilted
// views the camera circles that point. March from the observer to find
// the first visible face, then bisect the height crossing. The DEM uses
// 16-bit fixed point metres and an explicit validity channel.
vec2 metresAt(vec2 uv){
 if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec2(highLow.y-.01,0.);
 vec4 t=textureLod(heights,uv,0.);
 if(highLow.w<1.){
   vec4 first=textureLod(lowHeights,uv,0.);
   if(first.a>=.999&&t.a>=.999)t=mix(first,t,highLow.w);
 }
 if(t.a<.999)return vec2(highLow.y-.01,0.);
 return vec2(dot(t.rg,vec2(65280.,255.))*highLow.x+highLow.y,1.);
}
vec2 angleAt(vec2 plane){
 return vec2(plane.x*look.z-plane.y*look.w,-plane.y*look.z-plane.x*look.w)*localMeters.xy;
}
vec2 topography(vec2 slope,out float coverage){
 float s=look.x,c=look.y;
 float denom=max(.073,c-slope.y*s);
 vec2 dir=vec2(slope.x,s+slope.y*c)/denom;
 vec2 origin=angleAt(dir*c-vec2(0.,s));
 vec2 direction=angleAt(dir);
 vec2 start=focusBox.xy+origin*focusBox.zw;
 vec2 stepDown=-direction*focusBox.zw;
 float top=min(c-.009,highLow.z+.000002);
 float bottom=max(-1.7,highLow.y-.000002);
 float a=top,b=bottom;
 // Same data, shorter search during dragging.
 int count=localMeters.w>.5?18:42;
 for(int i=1;i<=42;i++){
   if(i>count)break;
   float f=float(i)/float(count);
   float h=mix(top,bottom,f);
   vec2 z=metresAt(start+stepDown*h);
   if(z.x>=h){b=h;break;}
   a=h;
 }
 for(int i=0;i<8;i++){
   float h=(a+b)*.5;
   if(metresAt(start+stepDown*h).x>=h)b=h;else a=h;
 }
 float height=.5*(a+b);
 coverage=metresAt(start+stepDown*height).y;
 return origin-direction*height;
}
vec2 radial(float rho){
 float t=(rho*60268.-74000.)/64700.;
 vec2 density=texture(ring,vec2(clamp(t,0.,1.),.5)).rg;
 return density*step(0.,t)*step(t,1.);
}
void main(){
 vec2 pixelXY=(uv*screen.xy-screen.zw)*vec2(1.,-1.);
 vec2 slope=pixelXY/shape.x;
 float h=shape.y,R=shape.z,q=shape.w,eye=R+h;
 vec3 lateral=slope.x*bx+slope.y*by;
 vec3 ray=lateral-bz;
 float A=1.+dot(slope,slope)+q*square(ray.z);
 float B=eye*(-1.+q*ray.z*bz.z);
 float C=h*(2.*R+h)/(R*R);
 float d=B*B-A*C;
 float aa=max(fwidth(d),.000001);
 float z=C/max(.0000001,sqrt(max(0.,d))-B);
 bool solid=d>=-aa*.5&&B<0.;
 bool sat=options.x==2.;
 float body=solid?crop(.5+d/aa):0.;
 vec3 sun=normalize(-.54*bx+.35*by+.79*bz);
 float rd=-eye*bz.z/(abs(ray.z)<1.e-7?1.e-7:ray.z);
 vec3 ringHit=bz*eye+rd*ray;
 float rho=length(ringHit.xy);
 bool hasRing=sat&&rd>0.&&rho>1.22&&rho<2.307;
 float haze=length(sky);
 if(!solid&&!hasRing&&(haze<.01||d<-.41))discard;
 vec3 point=(R+(h-z))*bz+z*lateral;
 vec3 N=normalize(vec3(point.xy,point.z*(1.+q)));
 vec3 V=-normalize(ray);
 float facing=crop(dot(V,N));
 float lit=dot(sun,N);
 float close=1.-smoothstep(.21,3.1,h);
 float diffuse=.135+.885*pow(crop((lit+.092)/1.092),.64);
 float light=mix(diffuse,1.,max(close,options.y));
 vec3 rgb=vec3(0.);
 if(solid){
   vec3 p=vec3(point.xy,point.z*(1.+q*options.w));
   vec3 off=lateral*z;
   off.z*=1.+q*options.w;
   float E=dot(east,off),H=dot(north,off);
   float r=dot(p,pole);
   float ax=r*view.x-H*view.y;
   float rr=length(vec2(ax,E));
   float dr=ax>0.?E*E/max(1.e-15,rr+ax):rr-ax;
   // The local tangent components preserve sub-tile precision at z=17.
   float dl=phase(E,ax);
   float db=phase(H-view.y*dr,r+view.x*dr);
   vec2 relative=vec2(dl/pi,-db/pi);
   float valid=1.;
   if(localMeters.z>.00001){
     vec2 hit=topography(slope,valid);
     relative=mix(relative,hit,localMeters.z);
     valid=mix(1.,valid,localMeters.z);
   }
   ${sampling}
   bool missing=st.y<color.z||st.y>color.w||((options.z==1.||(options.z==2.&&st.y>.649))&&max(max(src.r,src.g),src.b)<.022);
   rgb=src*color.x;
   if(color.y!=1.)rgb=pow(max(rgb,vec3(0.)),vec3(color.y));
   if(options.x==1.){
     // A separately observed MODIS cloud mosaic recedes on approach.
     float cloud=textureGrad(extra,st,dx,dy).r*atmo.y;
     float water=smoothstep(-.004,.04,(src.b-src.r)*.9+src.b-src.g);
     vec3 air=vec3(.009,.077,.168)*(1.-close);
     rgb+=air*(.36+.76*water);
     vec3 halfway=normalize(sun+V);
     float shine=pow(crop(dot(halfway,N)),52.)*.30*water*(1.-close);
     rgb=mix(rgb+shine*vec3(.8,.92,1.),vec3(.99,1.,1.),crop(cloud*1.09));
   }
   if(missing){
     // A cartographic mask, never a mirrored or extrapolated back side.
     float hatch=step(.84,fract((gl_FragCoord.x+gl_FragCoord.y)/11.));
     rgb=vec3(.066,.082,.111)+hatch*.048;
   }
   if(localMeters.z>.0001&&options.y<.5&&valid>.5){
     // Optional display lighting on measured slopes. Derivatives are
     // sampled in the native DEM grid at its actual horizontal spacing.
     vec2 uvh=focusBox.xy+relative*focusBox.zw;
     vec2 du=1./vec2(textureSize(heights,0));
     vec2 delta=du/(localMeters.xy*focusBox.zw);
     vec2 ax=metresAt(uvh+vec2(du.x,0.)),bx=metresAt(uvh-vec2(du.x,0.));
     vec2 ay=metresAt(uvh+vec2(0.,du.y)),by=metresAt(uvh-vec2(0.,du.y));
     if(ax.y*bx.y*ay.y*by.y>.99){
       vec3 normal=normalize(vec3(vec2(bx.x-ax.x,ay.x-by.x)/(2.*delta),1.));
       float slope=dot(normal,normalize(vec3(-.7,.47,.68)));
       float shade=.58+.6*clamp(slope+.06,0.,1.);
       rgb*=mix(1.,shade,localMeters.z);
     }
   }
   if(valid<1.){
     float hatch=step(.84,fract((gl_FragCoord.x+gl_FragCoord.y)/11.));
     rgb=mix(vec3(.066,.082,.111)+hatch*.048,rgb,valid);
   }
   rgb*=light;
   if(sat&&point.z*sun.z<0.&&abs(sun.z)>.001){
     vec2 proj=point.xy-sun.xy*(point.z/sun.z);
     float a=radial(length(proj)).g;
     rgb*=mix(1.,.51+.49*pow(max(.0,1.-a),1./max(.09,abs(sun.z))),1.-options.y);
   }
   // Thin limb scattering is display lighting, independent of the map.
   float illum=.18+.82*smoothstep(-.25,.83,lit);
   float shell=pow(1.-facing,3.7)*.74+pow(1.-facing,1.8)*.215;
   rgb+=sky*illum*shell*(1.-close);
 }
 vec3 outRGB=rgb*body;
 float a=body;
 if(haze>.01&&d<aa*.5){
    float g=(.49*exp(min(0.,d)*53.)+.09*exp(min(0.,d)*10.))*(.24+.76*smoothstep(-.36,.79,lit))*(1.-close);
    outRGB+=sky*g*(1.-a);a+=g*(1.-a);
 }
 if(hasRing){
    vec2 ringData=radial(rho);
    float incidence=abs(dot(V,vec3(0.,0.,1.)));
    float optical=1.-pow(max(.0,1.-ringData.y),1./max(.058,incidence));
    float opacity=min(1.,.75*optical+.36*smoothstep(.005,.38,ringData.x));
    vec3 shadeDir=vec3(sun.xy,sun.z*sqrt(1.+q));
    float along=max(0.,-dot(ringHit,shadeDir)/dot(shadeDir,shadeDir));
    float shadow=smoothstep(.95,1.045,length(ringHit+along*shadeDir));
    float I=pow(crop(ringData.x*1.32),.51)*(.40+.60*shadow);
    vec3 ringRGB=I*vec3(1.,.888,.749);
    if(!solid||rd<z){
       outRGB=outRGB*(1.-opacity)+ringRGB*opacity;
       a=a+opacity*(1.-a);
    }else{
       outRGB+=ringRGB*opacity*(1.-a);a+=opacity*(1.-a);
    }
 }
 pixel=vec4(outRGB,a)*atmo.z;
}`;
function program(gl,vertexShader=vertex,fragmentShader=fragment){
 const prog=gl.createProgram();
 for(const [kind,src] of [[gl.VERTEX_SHADER,vertexShader],[gl.FRAGMENT_SHADER,fragmentShader]]){
   const shader=gl.createShader(kind);
   gl.shaderSource(shader,src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(prog,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 return prog;
}
const ringLen=4096;
export class PlanetGL{
 constructor(gl){
   this.gl=gl;this.prog=program(gl);
   const keys=detailKeys+' rect east north pole sky bx by bz screen shape color atmo options ctr view polarSigns mapSmall mapLarge extra ring tiles background foreground cells localA localB localC weights patchA patchB patchC heights lowHeights focusBox localMeters highLow look';
   this.uniforms=prog=>Object.fromEntries(keys.split(' ').map(k=>[k,gl.getUniformLocation(prog,k)]));
   this.orbit=this.uniforms(this.prog);
   this.surveys=new SurveyImages(gl);
   this.rasters=new Map();this.codes=new Float32Array(Math.ceil(SLOTS*2/4)*4);
 }
 bind(slot,img,ring=false){
   const gl=this.gl,key=img||this;
   gl.activeTexture(gl.TEXTURE0+slot);
   let tex=this.rasters.get(key);
   if(tex){gl.bindTexture(gl.TEXTURE_2D,tex);this.rasters.delete(key)}
   else{
     tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
     const target=gl.TEXTURE_2D;
     gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
     gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
     gl.texParameteri(target,gl.TEXTURE_WRAP_S,ring?gl.CLAMP_TO_EDGE:gl.REPEAT);
     gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     if(!img)gl.texImage2D(target,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
     else if(ring)gl.texImage2D(target,0,gl.RG8,ringLen,1,0,gl.RG,gl.UNSIGNED_BYTE,img);
     else gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
     gl.generateMipmap(target);
   }
   this.rasters.set(key,tex);
   while(this.rasters.size>7){
     const first=this.rasters.keys().next().value;
     gl.deleteTexture(this.rasters.get(first));this.rasters.delete(first);
   }
 }
 heightMap(p){
   const gl=this.gl,u=this.u,t=gl.TEXTURE_2D;
   const local=p.terrain;
   gl.activeTexture(gl.TEXTURE7);
   if(!this.hmap){
     this.hmap=gl.createTexture();gl.bindTexture(t,this.hmap);
     gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
     gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(t,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     gl.texImage2D(t,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   }else gl.bindTexture(t,this.hmap);
   gl.uniform1i(u.heights,7);
   gl.activeTexture(gl.TEXTURE9);
   if(local?.coarse){
     if(!this.lowMap){
       this.lowMap=gl.createTexture();gl.bindTexture(t,this.lowMap);
       gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
       gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(t,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     }else gl.bindTexture(t,this.lowMap);
     if(this.oldGrid!==local.coarse){
       const g=local.coarse;
       gl.texImage2D(t,0,gl.RGBA,g.n,g.n,0,gl.RGBA,gl.UNSIGNED_BYTE,g.rgba);
       this.oldGrid=g;
     }
   }else gl.bindTexture(t,this.hmap);
   gl.uniform1i(u.lowHeights,9);
   gl.activeTexture(gl.TEXTURE7);
   if(!local){gl.uniform4f(u.localMeters,0,0,0,0);return}
   const {z,map,x,y,focus,range,angle,ca,sa,mx,my,strength}=local;
   if(map!==this.heightData){
     gl.texImage2D(t,0,gl.RGBA,map.n,map.n,0,gl.RGBA,gl.UNSIGNED_BYTE,map.rgba);
     this.heightData=map;
   }
   gl.uniform4f(u.focusBox,x,y,180/z.sx,180/z.sy);
   gl.uniform4f(u.localMeters,range/mx,range/my,strength,p.moving||p.auto?1:0);
   gl.uniform4f(u.highLow,z.step/range,(z.base-focus)/range,(z.peak-focus)/range,local.detail);
   gl.uniform4f(u.look,Math.sin(angle),Math.cos(angle),ca,sa);
 }
 sheet(layers,p){
   const gl=this.gl,t=gl.TEXTURE_2D_ARRAY,u=this.u;
   gl.activeTexture(gl.TEXTURE4);
   const size=layers?.length?Math.max(...layers.map(l=>l.group.size)):0;
   if(!this.book||size>this.width||size===256&&this.width===512){
     if(this.book)gl.deleteTexture(this.book);
     this.book=gl.createTexture();this.width=size||1;
     this.pages=new Map();
     this.length=size===512?38:size?88:1;
     gl.bindTexture(t,this.book);
     gl.texStorage3D(t,1,gl.RGBA8,this.width,this.width,this.length);
     gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
     gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(t,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   }else gl.bindTexture(t,this.book);
   this.codes.fill(-1);
   gl.uniform2f(u.polarSigns,layers?.[0]?.group.polar||0,layers?.[1]?.group.polar||0);
   gl.uniform4f(u.background,0,0,0,0);gl.uniform4f(u.foreground,0,0,0,0);
   let transferred=0;
   const reserved=new Set();
   for(let i=(layers?.length||0)-1;i>=0;i--){
     const layer=layers[i],offset=i*SLOTS;
     const [x,y]=pointAt(...p.center,layer.n,layer.group);
     const n=layer.group.size;
     gl.uniform4f(i?u.foreground:u.background,x-layer.ox,y-layer.oy,layer.n,n===this.width?n:-n);
     for(const {job,tile,alpha} of layer.loaded){
       if(reserved.size===this.length)break;
       let entry=this.pages.get(job.key);
       if(!entry||entry.img!==tile.img){
         if(transferred>=5){p.refresh();continue}
         let slot=entry?.slot??this.pages.size;
         if(slot>=this.length){
           for(const [key,e] of this.pages){
             if(reserved.has(e.slot))continue;
             slot=e.slot;this.pages.delete(key);break;
           }
         }
         gl.texSubImage3D(t,0,0,0,slot,n,n,1,gl.RGBA,gl.UNSIGNED_BYTE,tile.img);
         entry={slot,img:tile.img};transferred++;
       }
       this.pages.delete(job.key);this.pages.set(job.key,entry);
       reserved.add(entry.slot);
       this.codes[offset+job.index]=entry.slot+alpha*.80;
     }
   }
   gl.uniform4fv(u.cells,this.codes);
 }
 draw(f,p){
   const gl=this.gl,def=p.def;
   if(p.mesh&&!this.land){
     try{
       const prog=program(gl,...terrainShaders(library,sampling));
       this.land={prog,u:this.uniforms(prog),scene:new Landscape(gl,prog)};
     }catch(e){
       console.warn('Terrain fallback',e.message);
       p.failTerrain?.();return;
     }
   }
   const u=this.u=p.mesh?this.land.u:this.orbit;
   gl.useProgram(p.mesh?this.land.prog:this.prog);gl.bindVertexArray(null);
   const {small,full,extra,ring}=p.maps;
   this.bind(0,small);this.bind(1,full||small);this.bind(2,extra);this.bind(3,ring,true);
   // A coarse, intermediate and close range map may be visible together.
   // Texture unit 7 is reserved for the local elevation grid.
   const [r0,r1,r2]=p.patches||[];
   this.bind(5,r0?.img);this.bind(6,r1?.img);this.bind(8,r2?.img);
   gl.uniform1i(u.patchA,5);gl.uniform1i(u.patchB,6);gl.uniform1i(u.patchC,8);
   gl.uniform3f(u.weights,r0?.priority?-r0.alpha:r0?.alpha||0,
     r1?.priority?-r1.alpha:r1?.alpha||0,r2?.priority?-r2.alpha:r2?.alpha||0);
   if(r0)gl.uniform4f(u.localA,r0.x,r0.y,r0.sx,r0.sy);
   if(r1)gl.uniform4f(u.localB,r1.x,r1.y,r1.sx,r1.sy);
   if(r2)gl.uniform4f(u.localC,r2.x,r2.y,r2.sx,r2.sy);
   if(!p.mesh)this.heightMap(p);
   this.sheet(p.layers,p);this.surveys.draw(u,p);
   gl.uniform1i(u.mapSmall,0);gl.uniform1i(u.mapLarge,1);gl.uniform1i(u.extra,2);gl.uniform1i(u.ring,3);gl.uniform1i(u.tiles,4);
   gl.uniform3fv(u.bx,p.r);gl.uniform3fv(u.by,p.u);gl.uniform3fv(u.bz,p.n);gl.uniform3fv(u.sky,def.sky);
   gl.uniform4f(u.screen,f.w,f.h,p.cx,p.cy);
   gl.uniform4f(u.shape,p.focal,p.height,p.R,p.q);
   const [lon,lat]=p.center,a=lon*D,b=lat*D,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
   gl.uniform3f(u.east,-sa,ca,0);gl.uniform3f(u.north,-ca*sb,-sa*sb,cb);gl.uniform3f(u.pole,ca*cb,sa*cb,sb);
   gl.uniform2f(u.view,cb,sb);
   gl.uniform2f(u.ctr,(lon-def.first)/360,.5-lat/180);
   gl.uniform4f(u.options,def.id==='earth'?1:def.rings?2:0,p.fullLight,p.mask?1:def.id==='pluto'?2:0,def.graphic?1:0);
   gl.uniform4f(u.atmo,p.maps.fade,p.cloud,p.alpha,p.mesh?1:0);
   gl.uniform4f(u.color,p.gain,p.gamma,(90-(def.clip?.[1]??90))/180,(90-(def.clip?.[0]??-90))/180);
   if(p.mesh){this.land.scene.draw(p);return}
   const width=Math.max(20,p.radius*(def.rings?3.45:1.23)+3);
   const x=Math.max(0,p.cx-width),y=Math.max(0,p.cy-width);
   const x2=Math.min(p.w,p.cx+width),y2=Math.min(p.h,p.cy+width);
   gl.uniform4f(u.rect,x/p.w,y/p.h,(x2-x)/p.w,(y2-y)/p.h);
   gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.drawArrays(gl.TRIANGLES,0,3);
   gl.blendFunc(gl.ONE,gl.ONE);gl.activeTexture(gl.TEXTURE0);
 }
}
