// The atlas uses the same camera basis on the CPU and GPU. The viewport
// origin is the focus on the screen. A unit on the focal plane spans one
// viewport height. Distances passed to a shader are local, never astronomical
// absolute positions at the same precision as a planet.
const header=`#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 pixel;
uniform vec2 res, origin;
uniform vec3 rightAxis, upAxis, front;
uniform float t;
const float PI=3.14159265359, TAU=6.28318530718, EYE=2.9;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float rnd(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float hash(float p) {
  p=fract(p*.1031);
  p*=p+33.33;p*=p+p;
  return fract(p);
}
vec2 screen(){return (gl_FragCoord.xy-origin)/res.y;}
vec3 ray(){vec2 p=screen();return normalize((rightAxis*p.x+upAxis*p.y)-front*EYE);}
`;

export const sky=header+`
uniform sampler2D skyMap;
uniform float interstellar,cosmic,night;
void main(){
  vec2 p=screen();
  vec3 r=normalize(rightAxis*p.x+upAxis*p.y-front*1.65);
  vec2 texel=vec2(atan(r.x,r.y)/TAU,asin(clamp(r.z,-1.,1.))/PI)*vec2(5.,3.);
  vec3 dust=textureLod(skyMap,texel+vec2(.59,.37),.38).rgb;
  float glow=exp(-dot(p,p)*3.);
  float edge=smoothstep(.44,1.42,length(vec2(p.x*.85,p.y*1.5)));
  vec3 col=vec3(.009,.014,.025)+vec3(.006,.013,.027)*glow;
  col+=pow(dust,vec3(1.42))*vec3(.4,.55,.84)*(.27+.73*interstellar);
  col+=vec3(.036,.041,.06)*exp(-9.*abs(r.z))*interstellar;
  col+=vec3(.007,.01,.018)*cosmic;
  col*=1.-.66*edge;
  col*=1.-.46*night;
  pixel=vec4(max(col+(rnd(gl_FragCoord.xy)-.5)*.009,vec3(0.)),1.);
}`;

// Integrate the emission and dust in an inclined disk. Surface brightness
// comes from an arm-density texture and a distinct gas/noise field. Spheroids
// and irregulars have their own density laws. Point populations are drawn
// separately, with real parallax and a vertical velocity dispersion proxy.
export const galaxy=header+`
uniform sampler2D arms,gas;
uniform float span, fade, angle,variant,kind,seed;
uniform vec3 center,profile;
vec3 local(vec3 p){
  p.xy=rot(angle)*p.xy;
  if(variant>.45) p.x=-p.x;
  return p;
}
vec3 integrated(vec3 eye,vec3 d,float dc){
  // Distances are in galaxy diameters. Restrict integration to an oblate
  // ellipsoid so the edge-on view keeps both the dust lane and the bulge.
  vec3 volume=vec3(1.,1.,kind>1.5&&kind<2.5?4.:12.);
  vec3 q=eye*volume, v=d*volume;
  float a=dot(v,v), b=dot(q,v);
  float ts=-b/a;
  vec3 closest=q+v*ts;
  float h=.266-dot(closest,closest);
  if(h<=0.)return vec3(0.);
  h=sqrt(h/a);
  float nearZ=max(0.,ts-h),farZ=ts+h;
  if(farZ<=nearZ)return vec3(0.);
  float path=farZ-nearZ;
  float lod=clamp(log2(1260.*span/res.y)-.7,0.,5.);
  float travel=path/9.;
  float st=rnd(gl_FragCoord.xy);
  vec3 col=vec3(0.);
  float transmission=1.;
  bool irregular=kind>1.5&&kind<2.5;
  for(int i=0;i<9;i++){
    vec3 p=eye+d*(nearZ+travel*(float(i)+.28+st*.44));
    float r=length(p.xy);
    float z=p.z;
    vec2 pos=p.xy;
    vec2 tc=pos+vec2(.5);
    vec2 gasUV=tc*1.72+vec2(p.z*2.+seed*.051,p.z*2.);
    float turb=textureLod(gas,gasUV,lod+.8).r;
    if(irregular){
      pos=vec2(pos.x*1.17,pos.y*1.45);
      tc=pos+.5+vec2(.085,-.146);
      tc+=.056*vec2(turb-.5,textureLod(gas,tc*4.1,2.).r-.5);
    }
    vec3 emit=textureLod(arms,tc,lod).rgb;
    float localDust=textureLod(gas,pos*6.8+vec2(seed*.02,z*5.5),lod+.2).r;
    float vertical=exp(-abs(z)*mix(170.,80.,sat(r*2.)));
    if(irregular)vertical=exp(-abs(z)*42.);
    float inside=1.-smoothstep(.41,.502,r);
    float granular=clamp(.61+.38*turb+.4*localDust,.58,1.48);
    vec3 heat=vec3(1.18,1.01,.94);
    vec3 mid=mix(vec3(.79,1.0,1.34),vec3(.72,.96,1.52),variant);
    vec3 c=pow(emit,vec3(1.24))*mix(heat,mid,smoothstep(.047,.30,r));
    c*=granular;
    float optical=vertical*inside*travel;
    if(irregular){
      c*=.7*vec3(.72,.86,1.47)*(.32+1.48*turb*turb);
      optical*=.38;
    }
    if(kind>2.5) {
      c=mix(c,vec3(1.,.81,.62)*(.12+.25*turb)*smoothstep(.1,.38,r),.58);
    }
    col+=transmission*c*(optical*138.);
    transmission*=exp(-optical*(7.+23.*sat(turb-.33)));
  }
  // A thin young-star and dust component lies inside the thicker disk.
  // Integrating its narrow profile analytically avoids under-sampling.
  float k=abs(d.z);
  float h0=-eye.z/(abs(d.z)<.0001?.0001:d.z);
  vec3 mid=eye+d*h0;
  float rad=length(mid);
  float a0=smoothstep(.012,.127,k);
  float cloud=textureLod(gas,mid.xy*3.7+seed*.091,lod).r;
  vec3 plate=vec3(0.);
  if(rad<.503 && h0>0.) {
    vec2 tc=mid.xy+.5;
    vec3 young=textureLod(arms,tc,lod-.25).rgb;
    float dust=textureLod(gas,mid.xy*9.1,lod+.24).r;
    float tilt=1.-smoothstep(.19,.38,rad);
    vec3 inner=vec3(1.37,1.018,.84);
    vec3 outer=mix(vec3(.72,.98,1.39),vec3(.84,.93,1.29),variant);
    plate=pow(young,vec3(1.31))*mix(inner,outer,1.-tilt)*vec3(1.1,1.01,1.06);
    plate*=1.3*(.76+.31*cloud+.19*dust);
    plate*=1.-smoothstep(.445,.504,rad);
  }
  // Logarithmic density waves. Pitch, multiplicity, stellar population,
  // rings and companions are assigned per host; none are a plate photograph.
  if(profile.x>0. && rad<.5 && h0>0.) {
    float noise=textureLod(gas,mid.xy*1.31+vec2(.16,.63),lod).r;
    float mottle=textureLod(gas,mid.xy*6.3+seed*.061,lod+.12).r;
    float dustlets=textureLod(gas,mid.xy*16.+seed*.14,lod+.07).r;
    float a=atan(mid.y,mid.x)-log(.064+rad)*profile.y;
    float phase=(a+.44*(noise-.5)+.29*(mottle-.5))*profile.x;
    float thin=1.-smoothstep(.035,.64,1.-cos(phase));
    float strand=pow(.5+.5*cos(phase+.61),2.);
    float inner=smoothstep(.03,.14,rad);
    float density=(.26+.82*thin+.45*strand)*(.53+.96*inner);
    float blue=clamp(rad*2.6+profile.z*.15,0.,1.);
    float edge=(1.-smoothstep(.27,.505,rad))*exp(-2.8*rad);
    float detail=max(.0,.32*noise+.39*mottle+.19*dustlets+.20*cloud);
    float strength=(.18+3.32*pow(detail,2.87));
    vec3 tone=mix(vec3(1.36,.78,.46),vec3(.45,.77,1.31),blue);
    vec3 knot=vec3(.96,.34,.5)*pow(detail,7.)*2.83*thin;
    vec3 newArms=(tone*density*strength+knot)*edge*1.62;
    if(profile.z<-.5){
      // Andromeda-like rings with pronounced inner dust lanes.
      float ring=exp(-sq((rad-.24+.024*noise)*28.))+.55*exp(-sq((rad-.343+.018*mottle)*38.));
      newArms*=.62+.25*ring;
      newArms+=vec3(.58,.79,1.32)*ring*.39*strength;
      newArms*=1.-.76*exp(-sq((rad-.176+.028*cloud)*65.));
    }
    plate=mix(plate,newArms,.77);
  }
  float attenuation=mix(.026,.17,smoothstep(.01,.88,k));
  vec3 diffuse=col*attenuation;
  if(irregular)return col*vec3(.49,.42,.39);
  if(profile.x>0.)diffuse*=.61;
  if(kind>2.5)plate*=.41;
  float lane=(1.-smoothstep(.065,.31,k))*exp(-sq(eye.z+d.z*dc)*1850.);
  return (diffuse+plate*a0)*(1.-lane*.66);
}
void main(){
  vec3 d=local(ray());
  vec3 eye=local(front*EYE*span-center);
  float along=-dot(eye,d);
  if(along<0.)discard;
  vec3 b=eye+d*along;
  float r=length(b);
  if(r>.84)discard;
  float dotCenter=dot(front,d);
  float k=abs(d.z);
  float rad=length(b*vec3(.88,1.,1.4));
  vec3 amber=vec3(1.,.57,.26),gold=vec3(1.,.8,.56);
  vec3 c=vec3(0.);
  if(kind>.5&&kind<1.5){
    vec3 u=vec3(1.,1.04+.67*variant,1.19+variant*.47);
    vec3 a=eye*u,v=d*u;
    float rr=length(a-v*dot(a,v)/dot(v,v));
    float y=sqrt(rr);
    float dust=textureLod(gas,b.xy*3.6+seed*.036,1.).r;
    c=vec3(1.,.748,.48)*3.6*exp(-6.7*y)+vec3(.64,.69,.87)*.27*exp(-4.4*y);
    c+=vec3(1.,.89,.74)*exp(-66.*r)*.53;
    c*=mix(vec3(1.,.86,.79),vec3(.93,1.,1.33),variant)*mix(1.,dust+.47,.18);
    c*=1.-smoothstep(.33,.59,rr);
  }else{
    c=integrated(eye,d,along);
    if(kind<1.5||kind>2.5){
      float bulge=(kind>2.5?1.58:1.);
      float lane=(1.-smoothstep(.075,.32,k))*exp(-sq(b.z/.014));
      float dust=.52+.48*textureLod(gas,b.xy*8.+b.z,1.5).r;
      vec3 nucleus=amber*.4*exp(-24.*rad/bulge)+gold*.35*exp(-55.*rad/bulge);
      nucleus+=vec3(1.,.93,.84)*(.58*exp(-r*105.)+1.15*exp(-r*303.));
      nucleus*=1.-lane*dust*(kind>2.5?1.34:1.01);
      c+=max(vec3(0.),nucleus);
      c+=vec3(.78,.43,.27)*.061*exp(-r*7.);
      c+=vec3(.18,.34,.64)*.061*exp(-r*4.);
      if(profile.z>1.5){
        vec3 delta=eye-vec3(-.35,.304,.02);
        float q=length(delta-d*dot(delta,d));
        c+=vec3(1.,.78,.5)*(.58*exp(-q*24.)+1.73*exp(-q*118.));
      }
    }else{
      c+=vec3(.08,.12,.22)*exp(-r*6.);
    }
  }
  float visible=smoothstep(.016,.5,along);
  vec3 l=1.-exp(-max(c,vec3(0.))*1.28);
  float noise=(rnd(gl_FragCoord.xy)-.5)*.023*min(1.,5.*l.g);
  pixel=vec4((l+noise)*fade*visible,1.);
}`;

export const pointVertex=`#version 300 es
precision highp float;
layout(location=0) in vec4 position;
layout(location=1) in vec4 rgb;
uniform vec2 res,origin;
uniform vec3 rightAxis,upAxis,front,center;
uniform float scale,fade,ratio,mode,t,motion,reach;
out vec3 col;
out float diameter;
out float seed;
const float EYE=2.9;
void main() {
  vec3 p=position.xyz*scale+center;
  float z=dot(p,front);
  float persp=1.-z/EYE;
  float size=position.w;
  float a=fade*rgb.w;
  seed=fract(dot(position.xyz,vec3(31.7,-57.9,77.2)));
  vec2 xy=vec2(dot(p,rightAxis),dot(p,upAxis));
  if(mode==4.) {
    // Distant sky points live on the celestial sphere.
    persp=-z/1.65;
  } else {
    a*=smoothstep(.05,.42,persp);
    a*=1.-smoothstep(reach*.43,reach,-z);
  }
  if(mode==0.){
    size*=clamp(pow(max(.1,scale),.29),.56,5.7);
    a*=min(1.5,sqrt(max(.15,scale))+.06);
  }else if(mode==1.){
    // Size and brightness proxy. Visibility is limited to a local volume
    // so that a distant cluster never collapses into a solid white spot.
    float dist=length(p-2.9*front);
    size*=clamp(3.35/max(.15,dist),.37,3.75);
    a*=clamp(6./max(.15,dist),.17,1.45);
  }
  if(persp<.045 || a<.001) {
    gl_Position=vec4(3.,3.,2.,1.);gl_PointSize=1.;col=vec3(0.);diameter=1.;return;
  }
  vec2 pixel=origin+xy*res.y/persp;
  float factor=mode==4. ? 1. : clamp(1./persp,.43,2.95);
  float wiggle=sin(t*(1.24+seed)+seed*171.);
  size=size*ratio*(.62+.38*factor);
  if(mode!=3.)a*=1.+motion*.125*wiggle;
  a*=clamp(factor,.54,1.48);
  diameter=clamp(size,1.2,420.);
  gl_PointSize=diameter;
  gl_Position=vec4(pixel*2./res-1.,0.,1.);
  col=rgb.xyz*a;
}`;

export const pointFrag=`#version 300 es
precision highp float;
in vec3 col;
in float diameter,seed;
uniform float mode;
uniform sampler2D arms;
out vec4 pixel;
void main() {
  vec2 p=gl_PointCoord-.5;
  float r2=dot(p,p);
  if(r2>.25)discard;
  float r=sqrt(r2);
  vec3 c;
  if(mode==2.) {
    // Oriented distant galaxy with a legible, minimum-size stellar core.
    float a=seed*12.3;
    vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
    q.y*=1.04+seed*2.4;
    float rr=length(q);
    vec3 shape=texture(arms,q+.5).rgb*1.21;
    c=col*(.54*exp(-rr*7.)+.44*exp(-r*9.)+shape);
    c+=col*.24*exp(-rr*rr*256.);
  }else if(mode==3.) {
    c=col*(.28*exp(-r2*19.)+.78*exp(-r*18.)+.62*exp(-r2*220.));
  }else{
    float k=clamp((diameter-2.)/18.,0.,1.);
    float core=exp(-r2*mix(29.,540.,sqrt(k)));
    float glow=.31*exp(-r*10.6)+.14*exp(-r2*27.);
    float spike=exp(-abs(p.x*p.y)*490.-r*6.2)*smoothstep(9.,29.,diameter);
    if(mode==5.) {
      core=exp(-r2*870.)+.78*exp(-r2*175.);
      glow=.32*exp(-r*9.8)+.085*exp(-r2*16.);
      spike=exp(-abs(p.x*p.y)*850.-r*6.);
    }
    c=col*(core+glow+.22*spike);
  }
  pixel=vec4(c*(1.-smoothstep(.365,.5,r)),1.);
}`;
const noise=`
float noise3(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  float k=i.x+157.*i.y+113.*i.z;
  return mix(
    mix(mix(hash(k),hash(k+1.),f.x),mix(hash(k+157.),hash(k+158.),f.x),f.y),
    mix(mix(hash(k+113.),hash(k+114.),f.x),mix(hash(k+270.),hash(k+271.),f.x),f.y),f.z);
}
float fbm(vec3 p) {
  float n=0.,a=.56;
  for(int i=0;i<5;i++){
    n+=a*noise3(p);
    p=p.yzx*2.09+vec3(.79,8.93,5.92); a*=.486;
  }
  return n;
}
`;
export const star=header+noise+`
uniform vec3 tint;
uniform float radius,turn,pitch,seed,fade;
uniform sampler2D gas;
void main(){
  vec2 p=(gl_FragCoord.xy-origin)/radius;
  float r=length(p),aa=.75/max(radius,2.);
  vec3 c=vec3(0.);
  float alpha=0.;
  vec3 hot=mix(tint,tint*tint,.58);
  if(r<1.+aa){
    vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
    float z=n.z;
    n.yz=rot(pitch)*n.yz;n.xz=rot(turn+t*.025)*n.xz;
    n+=vec3(seed,0.,0.);
    float f=fbm(n*5.+t*.026);
    float u=fbm(n*21.+f*1.6+vec3(0.,.12*t,0.));
    float cells=fbm(n*110.+u*3.+vec3(0.,0.,t*.38));
    float grain=noise3(n*254.+u*3.+vec3(t*.42,0.,0.));
    float spots=1.-smoothstep(.16,.26,.64*f+.36*u);
    float field=mix(.57,1.13,sqrt(z))*(.94+.72*(f-.5)+.76*(u-.5)+.79*(cells-.5)+.28*(grain-.5))*(1.-spots*.76);
    float power=max(.12,field);
    c=1.-exp(-pow(hot,vec3(1.36))*pow(vec3(power),vec3(1.75))*2.6);
    c+=.23*hot*power+.23*hot*exp(-abs(1.-r)*124.);
    c+=.03*(rnd(gl_FragCoord.xy)-.5);
    alpha=1.-smoothstep(1.-aa,1.+aa,r);
  }
  if(r>.88) {
    float d=abs(r-1.);
    vec2 dir=p/max(r,.01);
    float plume=fbm(vec3(dir*8.+r*1.4,seed+.095*t));
    float tendrils=fbm(vec3(dir*46.+plume*6.+r*4.,seed+.14*t));
    float light=exp(-d*(9.8+11.*plume))*(.19+pow(tendrils*1.95,4.)*.075)+.20*exp(-d*3.);
    float ring=.64*exp(-d*82.)+.14*exp(-d*8.);
    light+=ring+.085*exp(-d*1.5);
    float loop=abs(d-.07*pow(plume*1.53,4.));
    light+=.17*exp(-loop*174.)*smoothstep(.54,.67,plume);
    c=mix(hot*light,c,alpha);
    alpha=max(alpha,sat(light*.82));
  }
  pixel=vec4(c*fade,alpha*fade);
}`;

export const planet=header+noise+`
uniform float radius,turn,pitch,idx,fade;
uniform sampler2D earth,flow;
void main() {
  vec2 p=(gl_FragCoord.xy-origin)/radius;
  float r=length(p);
  bool ringed=idx==5.;
  if(r>1.43&&!ringed)discard;
  float aa=min(.08,.9/radius);
  float s=sqrt(max(0.,1.-r*r));
  vec3 v=vec3(p,s),light=normalize(vec3(-.81,.24,.43));
  vec3 albedo=vec3(.5),haze=vec3(.35,.47,.65);
  float cangle=ringed?.38:idx==4.?-.13:idx==6.?1.32:-.28;
  mat2 roll=rot(-cangle);
  float tilt=.27+.6*pitch;
  float shade=1.,ringA=0.;
  vec3 ring=vec3(0.);
  float zp=0.;
  if(ringed){
    vec2 lp=roll*p;
    float sn=sin(tilt);
    if(abs(sn)<.017)sn=sn<0.?-.017:.017;
    zp=-lp.y*cos(tilt)/sn;
    float d=length(vec3(lp,zp));
    float strength=.5+.30*sin(d*64.)+.093*sin(d*512.)+.15*sin(d*186.);
    float bands=smoothstep(1.23,1.55,d)*(1.-smoothstep(2.29,2.31,d));
    float gap=smoothstep(1.93,1.94,d)*(1.-smoothstep(2.,2.015,d));
    ringA=bands*(.37+.46*strength+.33*(1.-smoothstep(1.91,1.93,d)))*(1.-.92*gap);
    vec3 onRing=vec3(p,zp);
    float shadow=length(onRing-light*max(0.,-dot(onRing,light)));
    ring=mix(vec3(.54,.44,.36),vec3(.98,.88,.75),strength)*(.19+.81*smoothstep(.96,1.07,shadow));
    vec3 normal=vec3(-sin(cangle)*cos(tilt),cos(cangle)*cos(tilt),sn);
    float hit=-dot(v,normal)/dot(light,normal);
    float ds=length(v+light*max(hit,0.));
    shade=1.-.58*smoothstep(1.24,1.48,ds)*(1.-smoothstep(2.24,2.32,ds));
  }
  vec3 color=vec3(0.);
  float alpha=0.;
  if(r<1.+aa){
    vec3 n=v;
    n.xy=roll*n.xy;
    n.yz=rot(-tilt)*n.yz;
    n.xz=rot(turn+t*.041+.43)*n.xz;
    vec2 ll=vec2(atan(n.x,n.z)/TAU+.5,.5-asin(clamp(n.y,-1.,1.))/PI);
    float rough=fbm(n*6.);
    float fine=fbm(n*41.+rough*4.);
    if(idx==2.){
      albedo=textureLod(earth,ll,clamp(log2(325./max(radius,1.)),0.,5.)).rgb;
      float ocean=smoothstep(.018,.13,albedo.b-albedo.r);
      albedo+=ocean*vec3(.005,.087,.17);
      float clouds=fbm(n*8.+rough*2.+vec3(t*.027,0.,0.));
      float a=smoothstep(.48,.74,.66*clouds+.24*fine+.12*rough);
      albedo=mix(albedo,vec3(.915,.957,1.),a);
      albedo+=.45*ocean*pow(max(dot(v,normalize(light+vec3(0,0,1))),0.),58.);
      haze=vec3(.12,.48,1.);
    }else if(idx==4.||idx==5.||idx>=6.) {
      float y=n.y+.041*rough+.016*fine;
      vec2 storm=(ll-vec2(.572,.619))*vec2(14.,25.);
      float sr=length(storm);
      if(idx==4.)y+=.03*sin(sr*13.)*exp(-sr*sr);
      float bands=.36*sin(y*21.)+.22*sin(y*52.+.7)+.11*sin(y*163.)+.06*sin(y*410.);
      float b=.51+.42*bands+.32*(rough-.5)+.27*(fine-.5);
      if(idx==4.){
        albedo=mix(vec3(.33,.15,.068),vec3(1.,.92,.77),smoothstep(.20,.69,b));
        albedo=mix(albedo,vec3(.78,.34,.15)*(.83+.17*sin(sr*29.)),.84*(1.-smoothstep(.53,1.,sr)));
        haze=vec3(.87,.7,.52);
      }else if(idx==5.){
        albedo=mix(vec3(.64,.46,.25),vec3(1.,.9,.73),b+.075);
        haze=vec3(1.,.84,.61);
      }else if(idx==6.){
        albedo=mix(vec3(.34,.66,.71),vec3(.64,.9,.9),b);
        haze=vec3(.39,.91,1.);
      }else{
        albedo=mix(vec3(.08,.2,.65),vec3(.37,.75,1.),b);
        haze=vec3(.18,.46,1.);
      }
    }else if(idx==3.){
      albedo=mix(vec3(.23,.126,.086),vec3(.99,.51,.26),smoothstep(.28,.7,rough*.73+fine*.27));
      albedo=mix(albedo,vec3(.88,.82,.75),smoothstep(.92,1.,abs(n.y)+fine*.072));
      haze=vec3(1.,.49,.27);
    }else if(idx==1.){
      albedo=mix(vec3(.65,.37,.12),vec3(1.,.91,.67),rough*.5+.35*fine+.18*sin(n.y*13.+rough*5.));
      haze=vec3(1.,.7,.23);
    }else{
      albedo=vec3(1.,.92,.84)*(.24+.68*rough+.37*(fine-.5));
      haze=vec3(.29,.29,.28);
    }
    float ndl=dot(v,light);
    float sun=pow(max(0.,ndl+.049),.76);
    float rim=pow(1.-s,3.15);
    color=albedo*(.037+1.11*sun)*shade+haze*(rim*.8+.063)*sat(ndl+.64);
    color+=.016*(rnd(gl_FragCoord.xy)-.5);
    alpha=1.-smoothstep(1.-aa,1.+aa,r);
    color*=alpha;
  }
  if(r>.95) {
    float atmo=exp(-abs(r-1.)*46.)*sat(dot(normalize(p),light.xy)+.45);
    color+=haze*atmo*(1.-alpha)*.57;
    alpha=max(alpha,.66*atmo);
  }
  if(ringA>0.){
    ringA=sat(ringA);
    if(zp>s) {
      color=mix(color,ring,ringA);
      alpha=alpha+(1.-alpha)*ringA;
    }else{
      color+=ring*ringA*(1.-alpha);
      alpha=alpha+(1.-alpha)*ringA;
    }
  }
  pixel=vec4(color*fade,alpha*fade);
}`;

export const cosmicGlow=header+`
uniform float radius,fade;
void main(){
  float r=length((gl_FragCoord.xy-origin)/radius);
  float haze=(.024*exp(-4.4*abs(1.-r))+.045*exp(-24.*abs(1.-r))+.11*exp(-370.*abs(1.-r)));
  pixel=vec4(vec3(.42,.65,1.)*haze*fade,1.);
}`;
