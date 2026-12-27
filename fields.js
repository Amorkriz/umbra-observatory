// Every vertex corresponds to a catalog row or a single ephemeris vector.
// Sizes and colours below are chart symbols for picking, not surface maps.
import {MW,SUN,PLANETS,HOLES,starColor,clamp} from './atlas.js';

export const planetColors=[[.79,.75,.7],[1,.85,.56],[.45,.76,1],[1,.46,.31],[1,.8,.65],[1,.89,.6],[.57,.94,1],[.4,.65,1],[1,.83,.71],[.89,.91,.95]];
export function starField(atlas){
  const a=new Float32Array(atlas.n*8);
  for(let i=0;i<atlas.n;i++){
    const j=7*i,k=8*i;
    const ci=atlas.bytes[28*i+26];
    const c=ci===-128?[.88,.91,.96]:starColor(ci/40);
    const b=clamp((12-atlas.shorts[14*i+12]/100)/11),known=atlas.named.has(i);
    a[k]=atlas.f[j+3];a[k+1]=atlas.f[j+4];a[k+2]=atlas.f[j+5];
    a[k+3]=3.2+9*b*b+(known?5:0);a.set(c,k+4);a[k+7]=.46+.74*b+(known?.46:0);
  }
  return a;
}
export function islands(atlas){
  const data=[];
  for(const g of [MW,...atlas.galaxies]){
    const highlight=g===MW||g.prominent||g.m>0;
    const c=g.style===1?[1,.76,.54]:g.style===2?[.62,.86,1]:[.8,.89,1];
    data.push(...g.pos,highlight?24:4.5+clamp(g.size/21000,0,5),...c,highlight?1.18:.84);
  }
  return new Float32Array(data);
}
export function surveyPoints(set){
  const data=new Float32Array(set.n*8);
  for(let i=0;i<set.n;i++) {
    const k=i*8,j=i*3;
    data[k]=set.xyz[j];data[k+1]=set.xyz[j+1];data[k+2]=set.xyz[j+2];
    const z=set.quasar?clamp(set.data[i*5+2]*.00000022):0;
    data[k+3]=set.quasar?3.6+1.7*z:4.25;
    data[k+4]=set.quasar?.32+.63*z:.85;
    data[k+5]=set.quasar?.78-.31*z:.8;
    data[k+6]=set.quasar?1:.77;
    data[k+7]=set.quasar?.69:.56;
  }
  return data;
}
export function focusMarks(f){
  const marks=[[SUN,[1,.79,.44],74]];
  if(f.L>-.9&&f.L<6.3)marks.push([HOLES[0],[1,.75,.44],49],[HOLES[2],[.54,.73,1],32]);
  if(f.L<-.75)for(const p of PLANETS)marks.push([p,planetColors[p.index],p.id==='moon'?19:29]);
  if(f.inner!==SUN&&f.inner.kind!=='planet'&&f.inner.kind!=='field')marks.push([f.inner,[.65,.85,1],41]);
  return marks;
}
