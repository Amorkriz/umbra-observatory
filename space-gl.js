// Data points share the CPU camera. Coordinates are heliocentric light years.
export const pointVertex=`#version 300 es
precision highp float;
layout(location=0) in vec4 data;
layout(location=1) in vec4 style;
uniform vec2 res,origin;
uniform vec3 rightAxis,upAxis,front,center;
uniform float scale,fade,ratio,reach,boost;
uniform int background;
out vec4 tint;
void main(){
  vec3 p=data.xyz*scale-center;
  float r=length(p);
  float d=dot(p,front);
  float factor=1.-d/2.9;
  float size=1.;
  float opacity=fade;
  bool backdrop=background==1;
  if(backdrop){
    if(d>=0.){gl_Position=vec4(2.,2.,0.,1.);gl_PointSize=1.;return;}
    // Cross-fade the angular and spatial representations of each HYG row.
    // Never flip a star directly from one perspective to the other.
    factor=-d/1.25;size=.79;
    opacity*=.6*smoothstep(3.9,7.,r);
  }else{
    if(d>=2.73||r>=reach){gl_Position=vec4(2.,2.,0.,1.);gl_PointSize=1.;return;}
    size=clamp(1.07/factor,.54,2.8);
    opacity*=1.-smoothstep(reach*.62,reach,r);
    if(background==2)opacity*=mix(.045,1.,smoothstep(.01,.47,r));
    opacity*=1.-smoothstep(2.37,2.73,d);
  }
  vec2 plane=vec2(dot(p,rightAxis),dot(p,upAxis))/factor;
  vec2 pixel=origin+plane*res.y;
  gl_Position=vec4(2.*pixel/res-1.,0.,1.);
  gl_PointSize=clamp(data.w*ratio*size*boost,1.35,176.*ratio);
  tint=vec4(style.rgb,style.a*opacity);
}`;
export const pointFragment=`#version 300 es
precision highp float;
in vec4 tint;
out vec4 pixel;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float r=dot(q,q);
  if(r>1.)discard;
  float strength=(1.59*exp(-22.*r)+.27*exp(-7.*r)+.048*exp(-3.2*r))*tint.a;
  pixel=vec4(tint.rgb*strength,1.);
}`;
