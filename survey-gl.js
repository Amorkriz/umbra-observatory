// A mission orthophoto or higher-resolution Earth aerial layer. Its native
// grid often differs from the height grid, even in one observing product.
import {surveyGL,surveyTransform} from './ground-gl.js';
import {GRID} from './ground-stream.js';

export const detailShader=surveyGL+`
uniform sampler2DArray detailSheet;
uniform vec4 detailBounds,detailOrigin,detailAxis,detailPolar;
uniform vec4 detailSlots[13];
float photoAt(ivec2 q){
 if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,ivec2(7))))return -1.;
 int i=q.x+q.y*7;
 return detailSlots[i/4][i%4];
}
float strengthAt(ivec2 q){
 float slot=photoAt(q);
 return slot<0.?0.:min(1.,fract(slot)*1.25);
}
vec3 surveyImage(vec3 prior,vec2 delta){
 if(detailBounds.z<1.)return prior;
 vec2 px;
 if(detailBounds.w==1.){
   float offset=-delta.y*pi,mid=(.5-ctr.y)*pi+.5*offset;
   float dy=sin(.5*offset)/max(.0001,cos(mid));
   px=detailAxis.xy+detailBounds.xy*vec2(.5*delta.x,-atanh(clamp(dy,-.999999,.999999))/pi);
   if(any(lessThan(px,vec2(0.))))return prior;
 }else px=imageDelta(delta,detailAxis,detailPolar);
 if(any(lessThan(px,vec2(0.)))||any(greaterThanEqual(px,detailBounds.xy)))return prior;
 vec2 point=px/detailBounds.z-detailOrigin.xy;
 ivec2 q=ivec2(floor(point));
 float slot=photoAt(q);
 if(slot<0.)return prior;
 float a=min(1.,fract(slot)*1.25);
 vec2 frac=fract(point),edge=smoothstep(vec2(.17),vec2(.5),abs(frac-.5));
 ivec2 side=ivec2(sign(frac-.5));
 a=min(a,mix(1.,strengthAt(q+ivec2(side.x,0)),edge.x));
 a=min(a,mix(1.,strengthAt(q+ivec2(0,side.y)),edge.y));
 a=min(a,mix(1.,strengthAt(q+side),edge.x*edge.y));
 vec4 pic=texture(detailSheet,vec3(frac,floor(slot)));
 vec3 shade=detailBounds.w==1.?pic.rgb:vec3(pic.r);
 return mix(prior,shade,a*(detailBounds.w==1.?pic.a:pic.g));
}
`;
export const detailKeys='detailSheet detailBounds detailOrigin detailAxis detailPolar detailSlots';
export class SurveyImages{
 constructor(gl){this.gl=gl;this.codes=new Float32Array(52)}
 draw(u,p){
   const gl=this.gl,t=gl.TEXTURE_2D_ARRAY;
   const win=p.ortho,g=win?.g,width=g?.edge||1,rgba=!!g?.merc;
   gl.activeTexture(gl.TEXTURE13);gl.uniform1i(u.detailSheet,13);
   if(!this.texture||g&&(width!==this.width||rgba!==this.rgba)){
     if(this.texture)gl.deleteTexture(this.texture);
     this.texture=gl.createTexture();this.width=width;this.rgba=rgba;
     this.pages=new Map();this.capacity=g?18:1;
     gl.bindTexture(t,this.texture);
     gl.texStorage3D(t,1,rgba?gl.RGBA8:gl.RG8,width,width,this.capacity);
     gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
     gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(t,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   }else gl.bindTexture(t,this.texture);
   if(!g){gl.uniform4f(u.detailBounds,0,0,0,0);return}
   const {axis,polar}=rgba?{axis:[win.px-win.ox*g.edge,win.py-win.oy*g.edge,0,0],polar:[0,0,0,0]}:surveyTransform(win,p);
   gl.uniform4fv(u.detailAxis,axis);
   gl.uniform4fv(u.detailPolar,polar);
   gl.uniform4f(u.detailBounds,g.w,g.h,g.edge,rgba?1:0);
   gl.uniform4f(u.detailOrigin,rgba?0:win.ox,rgba?0:win.oy,0,0);
   const seen=new Set(),pages=this.pages;
   const ready=win.cells.map((c,j)=>c&&[c,j,(j%GRID-3)**2+(Math.floor(j/GRID)-3)**2]).filter(Boolean).sort((a,b)=>a[2]-b[2]);
   this.codes.fill(-1);
   for(const [{tile,a},j] of ready){
     if(seen.size===this.capacity)break;
     let k=pages.get(tile);
     if(k===undefined){
       k=pages.size;
       if(k>=this.capacity){
         for(const [other,index] of pages)if(!seen.has(index)){k=index;pages.delete(other);break}
       }
       gl.texSubImage3D(t,0,0,0,k,width,width,1,rgba?gl.RGBA:gl.RG,gl.UNSIGNED_BYTE,tile.data);
     }
     pages.delete(tile);pages.set(tile,k);seen.add(k);this.codes[j]=k+.8*a;
   }
   gl.uniform4fv(u.detailSlots,this.codes);
 }
}
