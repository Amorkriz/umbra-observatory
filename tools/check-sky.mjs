// Reproducible offline geometry, source selection and archive validation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base=new URL(fs.existsSync(new URL('../dist/index.html',import.meta.url))?'../dist/':'../',import.meta.url);
const load=name=>import(new URL(name+'.js',base));
const {tangent,project,direction,angular,healpix,tilePath,plan,raster}=await load('hips');
const {layers,fieldGeometry,fieldFrame,candidates,coverageURL}=await load('surveys');
const {trimPadding,cutoutWCS}=await load('cutouts');
const {locate,scienceHeader}=await load('exposure');
const {readSources,gaiaNumber,coneURL}=await load('sources');
const {parseDirection,recognizable,archiveQuery,product,roundRA,roundDec,isSky}=await load('archive');
const close=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,[a,b].join(' vs '));

for(const [ra,dec,angle] of [[10.7523331482,41.2596417071,1.92],[359.99999,0,0],[0,89.99999,175],[107,-89.999,-115],[14,-71,45]]){
  const t=tangent(ra,dec,angle);
  for(const [u,v] of [[.002,-.01],[-1,2.7],[.033,.26],[-.15,.024]]){
    const spot=direction(t,u,v);
    const point=project(t,spot.ra,spot.dec);
    close(point.u,u);close(point.v,v);
    // Arbitrary crop off centre. FITS coordinates start at the bottom left.
    const p={t,left:u-.034,top:v-.087,width:.11,height:.152};
    const wcs=cutoutWCS(p,1100,1520);
    const match=locate(wcs,spot);
    close(match.x,340,1e-5);close(match.y,870,1e-5);
  }
}
assert.equal(healpix(10.6847,41.2691,9).id,173380);
const n=healpix(202.4696,47.1952,10);
assert.equal(n.id,2823051);close(n.x,246.10946,.001);close(n.y,106.14537,.001);
assert.equal(healpix(202.4696,47.1952,14).id,722701103);
assert.equal(healpix(359.9999,-55,15).id,12101881920);
assert.equal(tilePath(14,722701103,'png'),'/Norder14/Dir722700000/Npix722701103.png');
for(const a of [0,1.1,86,180,270,350.54,-9.46])for(const d of [-90,-71,-24,0,46,62,89,90]){
  for(let order=0;order<=15;order++){
    const pt=healpix(a,d,order);
    assert(pt.id>=0&&pt.id<12*4**order&&Number.isInteger(pt.id));
    if(order)assert.equal(Math.floor(pt.id/4),healpix(a,d,order-1).id);
  }
}
assert.throws(()=>healpix(1,92,3));assert.throws(()=>healpix(0,0,16));
assert(angular({ra:.001,dec:15},{ra:359.999,dec:15})<.002);
const plane={t:tangent(202.4696,47.1952),width:.00041,height:.00025,left:-.000205,top:-.000125,w:41,h:25,order:10};
assert.equal(plan(plane)[0].id,n.id);
const tile=new Uint8ClampedArray(512*512*4);
for(let j=0;j<512;j++)for(let i=0;i<512;i++)tile.set([i%256,j%256,33,255],(512*j+i)*4);
const sample=await raster(plane,new Map([[n.id,tile]]));
assert.equal(sample.core,1);
const mid=4*(12*41+20);
assert.deepEqual([...sample.rgba.slice(mid,mid+4)],[246,106,33,255]);
const black=new Uint8ClampedArray(5*5*4).fill(255);
for(const i of [1,6,12])black.set([0,0,0,255],4*i);
assert.equal(trimPadding(black,5,5),2);assert.equal(black[4*12+3],255);

assert.equal(Object.keys(layers).length,54);
assert.equal(new Set(Object.values(layers).map(l=>l.id)).size,54);
for(const [k,l] of Object.entries(layers)){
  assert.equal(l.key,k);assert.equal(new URL(l.url).protocol,'https:');
  assert(l.order>0&&l.order<=15&&l.by&&l.note&&l.label);
  assert(['webb','hst','survey'].includes(l.family));
}
const g={kind:'galaxy',id:'m51',ra:202.469625,dec:47.195167,diam:110000,dist:31000000};
const geometry=fieldGeometry(g,{});
const v=fieldFrame(geometry,{x0:.5,y0:.5,cx:450,cy:360,width:2440},{w:900,h:800},2);
const point=v.projectICRS(g.ra,g.dec);
close(point.x,450);close(point.y,360);
assert.equal(new URL(coverageURL(v.eye)).searchParams.get('RA'),'202.469625');
const all=new Set(['webb','hst','hstc','sdss','h_I','phat']);
assert.equal(candidates(g,'auto',all,.05)[0],'webb');
assert.equal(candidates(g,'hst',all,.15)[0],'phat');
assert.equal(candidates(g,'auto',new Set(['h_I','sdss']),.03)[0],'h_I');
assert.equal(candidates(g,'survey',all,.05)[0],'sdss');
assert.equal(candidates(g,'auto',new Set(['ps1','desi','sdss']),.1)[0],'desi');
assert.equal(candidates({kind:'star'},'auto',new Set(),.05)[0],'mass');
assert.equal(candidates({kind:'star'},'auto',new Set(['ps1','desi']),.05)[0],'ps1');
assert.equal(candidates(g,'auto',new Set(),.05)[0],'dss');
assert.equal(candidates(g,'webb',new Set(),.05).length,0);
assert(!isSky({kind:'planet',id:'saturn'}));assert(isSky(g));
assert.equal(roundRA(-.01),'359.990000');assert.equal(roundRA(359.99999997),'0.000000');
assert.equal(roundDec(-.0000001),'0.000000');
for(const invalid of ['sky~360~1~.1~','12, 102','NaN, 0','<bad>', 'sky~12~4~0~M51'])assert(!parseDirection(invalid));
assert.equal(parseDirection('202.469625，47.195167').kind,'field');
assert.equal(recognizable('猎户座大星云'),'M42');assert.equal(recognizable('../NGC42'),'');
assert.equal(recognizable('constructor'),'constructor');
assert.equal(archiveQuery('HST',202.469625,47.195167),'./observations/HST/202.469625/47.195167.xml');
assert.throws(()=>archiveQuery('Other',202,1));
const id='1551988807528831232';
const list=readSources('#Name: I/355\n'+id+'\t202.48361818297\t+47.19860788937\t18.209126\t-0.230\t-1.786\n');
assert.equal(list[0].gaia,id);
assert.equal(parseDirection(list[0].id).gaia,id);
assert.equal(gaiaNumber('Gaia DR3 '+id),id);
assert.throws(()=>coneURL(g,2));
assert.equal(new URL(coneURL(g,.03)).searchParams.get('-source'),'I/355/gaiadr3');
const file='jw01783-o003_t009_nircam_clear-f444w_i2d.jpg';
const a={obs_collection:'JWST',calib_level:'3',dataproduct_type:'image',instrument_name:'NIRCAM/IMAGE',access_url:'https://mast.stsci.edu/api/v0.1/Download/file?uri=mast:JWST/product/'+file};
assert(product(a,'JWST').s3.endsWith('/jwst/public/jw01783/L3/t/o003/'+file));
assert.equal(product(a,'JWST').band,'F444W');
assert(!product(a,'HST'));assert(!product({...a,access_url:'https://example.org/'+file},'JWST'));
assert(!product({...a,access_url:a.access_url.replace('.jpg','_thumb.jpg')},'JWST'));
// Test a primary header followed by a 2-D SCI extension padded to FITS blocks.
const block=fields=>(Object.entries(fields).map(([key,value])=>
  (key.padEnd(8)+'= '+value).padEnd(80)).join('')+'END'.padEnd(80)).padEnd(2880);
const fits=new TextEncoder().encode(block({SIMPLE:'T',NAXIS:0})+block({XTENSION:"'IMAGE   '",NAXIS:2,NAXIS1:520,NAXIS2:440,EXTNAME:"'SCI     '",CTYPE1:"'RA---TAN'",CTYPE2:"'DEC--TAN'",CRVAL1:3,CRVAL2:4,CRPIX1:260.5,CRPIX2:220.5,CD1_1:-.00001,CD2_2:.00001,CD1_2:0,CD2_1:0}));
assert(!scienceHeader(fits,440,520));assert(!scienceHeader(fits.slice(0,500),520,440));
const h=scienceHeader(fits,520,440);const center=locate(h,{ra:3,dec:4});
close(center.x,260);close(center.y,220);assert(!locate(h,{ra:200,dec:0}));
console.log('OK · 54 sky layers, ICRS/TAN, HEALPix, Gaia identifiers, FITS placement and archive validation');

