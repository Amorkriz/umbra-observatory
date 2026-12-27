// ICRS and UMBRA's heliocentric Galactic axes (-Xgal, -Ygal, Zgal).
const D=Math.PI/180, DEG=180/Math.PI;
const R=[[.0548755604,.8734370902,.4838350155],
         [-.4941094279,.4448296300,-.7469822445],
         [-.8676661490,-.1980763734,.4559837762]];
export function galactic(p) {
  return R.map(row=>row[0]*p[0]+row[1]*p[1]+row[2]*p[2]);
}
export function position(ra,dec,dist=1) {
  const a=D*ra,b=D*dec,d=dist*Math.cos(b);
  return galactic([d*Math.cos(a),d*Math.sin(a),dist*Math.sin(b)]);
}
export function equatorial(p) {
  const [x,y,z]=[0,1,2].map(i=>R[0][i]*p[0]+R[1][i]*p[1]+R[2][i]*p[2]);
  return {ra:(Math.atan2(y,x)*DEG+360)%360,dec:Math.atan2(z,Math.hypot(x,y))*DEG};
}
export function coords(o) {
  return Number.isFinite(o.ra)?{ra:o.ra,dec:o.dec}:equatorial(o.pos);
}
// Plate coordinates from AVM WCS metadata in the original, uncropped frames.
export function projectPlate(wcs,ra,dec){
  const t=wcs.angle*D, d=dec*D, d0=wcs.dec*D, a=(ra-wcs.ra)*D;
  const div=Math.sin(d)*Math.sin(d0)+Math.cos(d)*Math.cos(d0)*Math.cos(a);
  if(div<=0)return;
  const E=DEG*Math.cos(d)*Math.sin(a)/div;
  const N=DEG*(Math.cos(d0)*Math.sin(d)-Math.sin(d0)*Math.cos(d)*Math.cos(a))/div;
  let x=wcs.cx-(E*Math.cos(t)+N*Math.sin(t))/wcs.fovX;
  let y=wcs.cy+(E*Math.sin(t)-N*Math.cos(t))/wcs.fovY;
  if(Math.abs(x-.5)>.56||Math.abs(y-.5)>.56)return;
  if(wcs.fine){
    const X=x-.5,Y=y-.5,v=[1,X,Y,X*X,X*Y,Y*Y];
    const calc=c=>c.reduce((s,t,i)=>s+t*v[i],0);
    x+=calc(wcs.fine.dx);y+=calc(wcs.fine.dy);
  }
  return x>=0&&x<=1&&y>=0&&y<=1?{x,y}:undefined;
}
export function milkyPlate(pos){
  // Rigid alignment of the ESO GigaGalaxy equirectangular mosaic to HYG.
  // The mosaic's central pixel is not Galactic longitude/latitude 0,0.
  const a=-pos[0],b=-pos[1],c=pos[2];
  const x=.9979781449*a+.0562699905*b-.0295518257*c;
  const y=-.0557254583*a+.9982665071*b+.0189381656*c;
  const z=.0305662482*a-.0172530864*b+.9993838279*c;
  return {x:.5-Math.atan2(y,x)/(2*Math.PI),y:1498.7/3000-Math.atan2(z,Math.hypot(x,y))/Math.PI};
}
// Reverse the rigid plate calibration, using the transpose of the same
// rotation. This identifies a sky direction, never a distance or a star.
export function directionOnMilkyPlate(u,v){
  const az=(.5-u)*2*Math.PI,lat=(1498.7/3000-v)*Math.PI;
  if(!Number.isFinite(az+lat)||Math.abs(lat)>Math.PI/2)return;
  const x=Math.cos(lat)*Math.cos(az),y=Math.cos(lat)*Math.sin(az),z=Math.sin(lat);
  const a=.9979781449*x-.0557254583*y+.0305662482*z;
  const b=.0562699905*x+.9982665071*y-.0172530864*z;
  const c=-.0295518257*x+.0189381656*y+.9993838279*z;
  return equatorial([-a,-b,c]);
}
// Flat LCDM comoving radii, Planck 2018 H0 and Omega_m. The measured z
// and sky position are preserved separately. Units in the output are ly.
const zStep=.001, integral=new Float64Array(7502);
const ec=z=>1/Math.sqrt(.315*(1+z)**3+.685);
for(let i=1;i<integral.length;i++) {
  integral[i]=integral[i-1]+ec((i-.5)*zStep)*zStep*299792.458/67.4*3261563.78;
}
export function comoving(z) {
  const x=z/zStep,lo=Math.floor(x);
  return integral[lo]+(x-lo)*(integral[lo+1]-integral[lo]);
}
export class RedshiftCatalog {
  constructor(buffer,quasar) {
    if(!buffer.byteLength||buffer.byteLength%20)throw Error('Incomplete redshift table');
    this.data=new Int32Array(buffer);
    this.n=this.data.length/5;
    this.quasar=quasar;
    this.xyz=new Float32Array(3*this.n);
    this.index=new Map();
    for(let i=0;i<this.n;i++){
      const p=this.at(i);
      this.xyz.set(position(p.ra,p.dec,p.dist),3*i);
      this.index.set(this.designation(i).replaceAll('.',''),i);
    }
  }
  at(i) {
    const j=i*5,raw=this.data;
    const redshift=this.quasar?raw[j+2]/1e6:raw[j+2]/299792.458;
    return {ra:raw[j]/1e6,dec:raw[j+1]/1e6,redshift,dist:comoving(redshift)};
  }
  designation(i){
    const j=i*5,d=this.data;
    const a=String(d[j+3]).padStart(8,'0'),b=String(Math.abs(d[j+4])-1).padStart(7,'0');
    const sign=d[j+4]<0?'-':'+';
    return this.quasar?a.slice(0,6)+'.'+a.slice(6)+sign+b.slice(0,6)+'.'+b.slice(6):a+sign+b;
  }
  object(i){
    const {ra,dec,redshift,dist}=this.at(i),q=this.quasar;
    const name=this.designation(i),key=(q?'SDSS J':'2MASX J')+name;
    // The scale is a navigation field, never the diameter of the source.
    return {id:(q?'sdssj':'2masxj')+name,kind:q?'quasar':'galaxy',name:key,
      latin:q?'SDSS · DR16Q':'2MASS Redshift Survey',type:q?'类星体':'星系',key,ra,dec,redshift,dist,
      size:dist*Math.tan((q?.038:.066)*D),catalog:q?'sdss':'2mrs',pos:position(ra,dec,dist),
      cz:q?null:this.data[5*i+2],index:i,aliases:key,style:0};
  }
  lookup(str){
    let raw=str.toLowerCase().replace(/[\s.]/g,'').replace(this.quasar?/^sdssj?/:/^2masxj?/,'');
    const index=this.index.get(raw);
    if(index!==undefined)return this.object(index);
  }
}
export const V1='381169658804170880';
export function plateKey(o) {
  if(!o)return '';
  return o.id==='rigilkentaurus'||o.id==='toliman'?'alphacentauri':o.id;
}
export function surveyWidth(o){
  if(o.kind==='galaxy')return o.catalog==='2mrs'?.105:Math.min(8,Math.max(.075,(o.diam||0)/o.dist*DEG*1.7));
  if(o.kind==='quasar')return .3962*900/3600;
  return o.vmag<2?.48:o.vmag<5?.33:.18;
}
export function survey(o){
  const {ra,dec}=coords(o);
  const fov=surveyWidth(o);
  if(o.kind==='quasar'){
    const params=new URLSearchParams({ra:ra.toFixed(7),dec:dec.toFixed(7),scale:'.3962',width:'900',height:'900'});
    const url='https://skyserver.sdss.org/dr18/SkyServerWS/ImgCutout/getjpeg?'+params;
    return {key:'field-'+o.id,remote:true,url,page:url,w:900,h:900,fov,instrument:'SDSS · DR18',mode:'可见光巡天视场',
      credit:'Sloan Digital Sky Survey (SDSS) · SkyServer',date:'',
      note:'图像取自斯隆数字巡天。中心标记对应 DR16Q 光谱目录的天球坐标。类星体在这个尺度上只能显示为光点。若该天区缺少成像或天体过暗，图中可能看不到目标。',
      rights:'https://www.sdss.org/collaboration/image-use-policy/'};
  }
  const params=new URLSearchParams({hips:'CDS/P/2MASS/color',width:'900',height:'900',fov:fov.toFixed(5),
    projection:'TAN',coordsys:'icrs',ra:ra.toFixed(7),dec:dec.toFixed(7),format:'jpg'});
  const url='https://alasky.cds.unistra.fr/hips-image-services/hips2fits?'+params;
  return {key:'field-'+o.id,remote:true,url,page:url,w:900,h:900,fov,instrument:'2MASS · CDS',mode:'近红外巡天视场',
    credit:'2MASS · UMass & IPAC/Caltech · HiPS © CNRS/Unistra (CDS), ODbL-1.0',date:'',
    note:'按星表坐标从 CDS 截取的 J、H、K 近红外合成星场。中心是目标的星表方向，未必能分辨目标。暗弱天体可能不可见，亮星可能出现饱和、衍射或拼接痕迹。',
    rights:'https://opendatacommons.org/licenses/odbl/1-0/'};
}
export function externalField(o) {
  const c=coords(o);
  return 'https://aladin.cds.unistra.fr/AladinLite/?target='+encodeURIComponent(c.ra.toFixed(7)+' '+c.dec.toFixed(7))+'&fov='+surveyWidth(o).toFixed(5)+'&survey=CDS%2FP%2F2MASS%2Fcolor';
}
