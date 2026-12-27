export const vertex=`#version 300 es
precision highp float;
out vec2 uv;
void main(){
  vec2 pos=vec2((gl_VertexID<<1)&2, gl_VertexID&2);
  uv=pos;
  gl_Position=vec4(pos*2.-1.,0.,1.);
}`;
const common=`#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 pixel;
const float PI=3.14159265359, TAU=6.28318530718;
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
float hash(vec2 v){
 vec3 p=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
#ifdef LOW_RANGE
vec4 encode(vec3 color){return vec4(sqrt(max(color,vec3(0.)))*.21,1.);}
vec3 tex(sampler2D src,vec2 coord){vec3 rgb=texture(src,coord).rgb;return rgb*rgb*22.675737;}
#else
vec4 encode(vec3 color){return vec4(color,1.);}
vec3 tex(sampler2D src,vec2 coord){return texture(src,coord).rgb;}
#endif
`;
export const lens=common+`
uniform vec2 res,origin,tableSize;
uniform float eye,roll,azimuth,radius,time,cloudSeed,rotation;
uniform vec3 outerTint,midTint,hotTint;
uniform sampler2D rays,sky,flow;

vec3 littleStars(vec2 point, float n, float likelihood, float strength) {
  vec2 p=point*n;
  vec2 cell=floor(p);
  vec2 local=fract(p)-.5;
  vec2 offset=vec2(hash(cell+25.32),hash(cell+3.142))-.5;
  local+=offset*.67;
  float a=hash(cell);
  float intensity=sat((a-1.+likelihood)/likelihood);
  float width=.01+.021*intensity;
  float aa=clamp(length(fwidth(p))*.35,.005,.32);
  float area=sq(width)+aa*aa;
  float core=exp(-dot(local,local)/area)*sq(width)/area;
  float t=hash(cell+vec2(18.2));
  float halo=.013*exp(-dot(local,local)*57.);
  float spike=exp(-abs(local.x*local.y)*1388.-length(local)*14.);
  halo+=spike*smoothstep(.91,1.,intensity)*.066;
  vec3 tint=mix(vec3(.41,.62,1.),vec3(1.,.81,.59),t);
  return tint*((core+halo)*intensity*intensity*strength);
}

vec3 cosmos(vec2 dir,float angle,float r){
  float farAngle=PI-atan(r*.153);
  angle=mix(farAngle,angle,.092+.908*exp(-abs(r-1.)*3.8));
  vec3 exitRay=vec3(dir*sin(angle),-cos(angle));
  exitRay.yz=rot(eye)*exitRay.yz;
  exitRay.xz=rot(azimuth+cloudSeed)*exitRay.xz;
  vec2 sphere=vec2(atan(exitRay.x,exitRay.z),asin(clamp(exitRay.y,-1.,1.)));
  vec2 k=vec2(6./TAU,3./PI);
  vec2 p=sphere*k+vec2(.62,.764);
  // Star directions are in the same orbit frame as the disc. Fade seams at poles.
  
  float footprint=max(length(dFdx(exitRay)),length(dFdy(exitRay)));
  vec3 clouds=textureLod(sky,p,clamp(log2(max(.001,footprint*1050.))-.8,0.,8.)).rgb;
  vec3 base=clouds*vec3(.84,.93,1.065);
  vec3 stars=littleStars(sphere,78.,.148,2.09)+littleStars(sphere+2.5,36.,.105,1.67);
  base=pow(max(base,vec3(0.)),vec3(2.07))*.47;
  base+=stars*(1.-smoothstep(.0018,.009,footprint));
  base*=smoothstep(1.,1.42,r);
  return base*smoothstep(1.0005,1.008,r);
}

// Advect two independent layers. Blending alternating phases avoids indefinite
// winding of the spiral at high angular velocities near the inner edge.
float sampleFlow(vec2 pos) {
  // The azimuth seam is a whole number of tiles. Keep mip levels continuous.
  vec2 dx=fract(dFdx(pos)+.5)-.5;
  vec2 dy=fract(dFdy(pos)+.5)-.5;
  return textureGrad(flow,pos,.54*dx,.54*dy).r;
}
float density(vec2 st,float motion, float rate) {
  float q=fract(motion), h=fract(motion+.5);
  vec2 f=st+vec2((q-.5)*rate,q*.012);
  vec2 g=st+vec2((h-.5)*rate+.31,h*.012+.17);
  float a=sampleFlow(f);
  float b=sampleFlow(g);
  float w=sin(q*PI);
  return .5+(a-.5)*w+(b-.5)*abs(cos(q*PI));
}

vec4 disc(float invR, float side, float az, float impact) {
  // r in units of the Schwarzschild radius
  float r=1./clamp(invR,.03125,.5);
  if(r>=20.0 || r<=2.03) return vec4(0.);
  float v=log(r/2.5);
  float orbit=pow(3.2/r,1.48);
  float front=smoothstep(2.04,2.81,r);
  float edge=1.-smoothstep(6.,18.,r);
  float beaming=clamp(impact*orbit/1.52,-1.,1.);
  float a=az/TAU+rotation+cloudSeed;
  float motion=time*.029;
  vec2 st=vec2(a+.19*v,.29*v);
  float smoke=density(st,motion,orbit*.83);
  float ribbon=density(st*vec2(5.,2.73)+vec2(.5+v*.24,.042),motion*1.29,orbit*3.05);
  float coarse=density(st*vec2(4.,.51)+vec2(.04,0.),motion*.74,orbit*2.1);
  float radial=texture(flow,vec2(.37+v*.32,v*.73),-.25).r;
  float gas=smoke*.81+ribbon*.61+coarse*.8+radial*.21-1.27;
  float dust=density(st*vec2(17.,2.14),motion*1.63,orbit*7.24);
  gas+=.63*(dust-.5);
  float fil=exp2(gas*5.25);
  float rings=.50*exp(-sq((r-2.92)/.073))+.47*exp(-sq((r-3.19)/.048))+.34*exp(-sq((r-4.3)/.072));
  float energy=front*edge*(.88*fil+rings*1.52);
  float aView=abs(impact)/r;
  float heat=pow(2.68/r,2.91)*exp(.84*beaming);
  
  float innerDust=exp(-sq((r-3.07)/.71));
  float grazed=pow(1.-sin(eye),2.)*smoothstep(.04,.72,aView);
  float extend=(1.+grazed*2.05);
  energy*=extend;
  // Very bright thin filaments in the leading edge of the near side
  float strands=exp(-sq((r-2.58)/.062))+.67*exp(-sq((r-3.2)/.09))+.28*exp(-sq((r-5.2)/.17));
  energy+=front*edge*strands*(.82+smoke)*1.48;
  energy+=front*edge*(.55+fil*.26)*innerDust*1.27;
  heat*=.30+.70*exp(-max(r-4.,0.)*.25);
  float brightness=energy*heat;
  float tint=log2(.001+heat*.76+brightness*.41)+.16;
  vec3 col=mix(outerTint,midTint,smoothstep(-3.3,-.25,tint));
  col=mix(col,hotTint,smoothstep(-.30,1.3,tint)*.83);
  float alpha=front*edge*(1.-exp(-4.9*pow(4.6/r,1.7)*(.62+.38*fil)));
  return vec4(col*brightness*1.13*mix(.66,1.,side),sat(alpha));
}
void main() {
  vec2 p=(gl_FragCoord.xy-origin)/radius;
  p=rot(-roll)*p;
  float rr=max(.00001,length(p));
  vec2 dir=p/rr;
  float sn=sin(eye),cs=cos(eye);
  float phi=atan(sn,-cs*dir.y);
  float t=rr<1. ? .375-.375*sqrt(max(0.,1.-rr)) : .375+.625*sqrt((rr-1.)/13.);
  vec2 tableUV=(vec2(t,phi/PI)*(tableSize-1.)+.5)/tableSize;
  vec4 path=texture(rays,tableUV);
  vec3 space=cosmos(dir,path.w,rr);
  float az=atan(cos(phi)*cs-sin(phi)*dir.y*sn,dir.x*sin(phi));
  float imp=cs*p.x*inversesqrt(1.+sq(rr*.091));
  vec4 front=disc(path.x,1.,az,imp);
  vec4 back=disc(path.y,0.,az+PI,imp);
  vec4 sub=disc(path.z,1.,az,imp);
  float aa=.73/radius;
  float dist=abs(rr-1.);
  float width=.0008+aa;
  float boundary=width*radius;
  float weight=.50+.50*cs*dir.x;
  vec3 rim=(hotTint+midTint*.43)*(.36+.95*weight);
  float edgeLight=exp(-sq(dist/width))*(1.08+2.*weight)*(.86/max(1.,boundary));
  edgeLight+=.096*exp(-dist/.017)+.026*exp(-dist/.064);
  vec3 photon=rim*edgeLight;
  vec3 rest=space*(1.-sub.a)+sub.rgb*.84;
  rest=rest*(1.-back.a)+back.rgb*.44;
  vec3 color=rest*(1.-front.a)+front.rgb+photon*(1.-front.a*.996);
  // A small amount of scattering in tenuous plasma above the main sheet.
  float edgeOn=1.-smoothstep(.077,.29,sn);
  float thickness=.055+.027*abs(p.x);
  float chi=abs(p.y+.91*sn-.007);
  float glow=exp(-chi/thickness)*exp(-abs(p.x)*.72);
  float streak=exp(-chi/.011)*.44*exp(-sq(p.x)*.375);
  float flare=exp(-length(vec2((p.x-1.13)*.61,(p.y+sn*.38)*1.19))*4.);
  float lensing=exp(-abs(p.y-.002+.36*sn)*19.)*exp(-abs(p.x-1.13)*2.);
  color+=hotTint*edgeOn*(streak+.14*lensing);
  color+=midTint*edgeOn*flare*.32*smoothstep(.62,1.2,rr);
  color+=midTint*glow*edgeOn*.37;
  color+=hotTint*sq(glow)*edgeOn*.11;
  pixel=encode(color);
}
`;
export const down=common+`
uniform sampler2D img;
uniform vec2 stepSize;
void main() {
  vec2 s=stepSize;
  vec3 c=tex(img,uv)*4.;
  c+=tex(img,uv+s)+tex(img,uv-s);
  s.x*=-1.;
  c+=tex(img,uv+s)+tex(img,uv-s);
  pixel=encode(c*.125);
}
`;
export const up=common+`
uniform sampler2D img,hi;
uniform vec2 stepSize;
void main() {
  vec2 x=vec2(stepSize.x,0.),y=vec2(0.,stepSize.y);
  vec3 c=tex(img,uv-2.*x)+tex(img,uv+2.*x)+tex(img,uv-2.*y)+tex(img,uv+2.*y);
  c+=2.*(tex(img,uv-x+y)+tex(img,uv+x+y)+tex(img,uv-x-y)+tex(img,uv+x-y));
  pixel=encode(mix(tex(hi,uv),c/12.,.83));
}
`;
export const grade=common+`
uniform sampler2D img,bloom,wide;
uniform vec2 res, origin;
uniform float radius, amount, grain;
uniform vec3 outerTint, midTint;
vec3 tone(vec3 c) {
  // Shoulder preserves an amber falloff between hot gas and white filaments.
  return clamp((c*(2.22*c+.28))/(c*(2.32*c+1.)+.31),0.,1.);
}
void main(){
  vec2 p=gl_FragCoord.xy/res;
  vec3 base=tex(img,p);
  vec3 b=tex(bloom,p);
  vec3 halo=tex(wide,p);
  vec2 xy=(gl_FragCoord.xy-origin)/radius;
  float d=length(xy);
  float shadowMask=smoothstep(.902,1.10,d);
  vec3 light=b*(midTint*.84+.135);
  light+=halo*(outerTint*.62+.074)*.11;
  vec3 c=base+amount*light*(.0003+.99*shadowMask);
  float lens=dot(p-.5,p-.5);
  c*=1.0-.93*lens;
  c=pow(tone(c),vec3(.47));
  c+=vec3(.004,.006,.012)*smoothstep(.65,1.6,d);
  float film=hash(gl_FragCoord.xy)-.5;
  c+=film*grain*(.17+smoothstep(.001,.12,c.r));
  pixel=vec4(c,1.);
}
`;
