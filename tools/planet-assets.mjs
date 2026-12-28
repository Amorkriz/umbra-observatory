// Optional rebuild from the original mission files described in SURFACES.md.
// node tools/planet-assets.mjs /directory/containing/mission-data (requires sharp)
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import {createHash} from 'node:crypto';
if(!process.argv[2])throw Error('Pass the directory containing the downloaded originals');
const src=path.resolve(process.argv[2]);
const site=fileURLToPath(new URL(existsSync(new URL('../dist/index.html',import.meta.url))?'../dist/':'../',import.meta.url));
const out=path.join(site,'assets/planets');
await fs.mkdir(out,{recursive:true});
const maps={
 earth:['raw/earth.jpg',4096],
 moon:['luna/sources/WAC_GLOBAL_E000N0000_032P.TIF',4096],
 mars:['luna/sources/Mars_Viking_MDIM21_ClrMosaic_global_2500m.png',4096],
 mercury:['rock/MESSENGER-4096.png',4096],
 venus:['rock/Venus_C3.tif',4096],
 pluto:['rock/PIA11707.tif',4096],
 jupiter:['outer/jupiter-32.tif',3600],
 saturn:['outer/saturn-30.tif',1800],
 'saturn-south':['outer/saturn-33.tif',1800],
 clouds:['raw/clouds.jpg',2048],
 uranus:['outer/uranus-22.tif',721],
 neptune:['outer/neptune-22.tif',721]
};
const hash=data=>createHash('sha256').update(data).digest('hex');
const first={};
for(const [name,[file,width]] of Object.entries(maps)){
 const p=path.join(src,file),source=await fs.readFile(p);
 const img=sharp(source,{limitInputPixels:false,failOn:'error'}),{width:w,height:h}=await img.metadata();
 if(w<width||Math.abs(w/2-h)>1)throw Error(file+' must be a native 2:1 map');
 // Preserve the original projection, longitude origin and missing regions.
 const web=await img.clone().resize({width}).toColourspace('srgb').webp({quality:91,effort:4,smartSubsample:true}).toBuffer();
 await fs.writeFile(path.join(out,name+'.webp'),web);
 const small=await img.clone().resize({width:512}).toColourspace('srgb').webp({quality:78,effort:4}).toBuffer();
 first[name]='data:image/webp;base64,'+small.toString('base64');
 console.log(name,w,h,hash(source),web.length,hash(web));
}
await fs.writeFile(path.join(site,'planet-previews.js'),'// First-pass mission maps. See SURFACES.md.\nexport const previews='+JSON.stringify(first)+';\n');
const profile=async name=>(await fs.readFile(path.join(src,'outer',name+'.TAB'),'utf8')).trim().split(/\r?\n/).map(l=>l.split(',').map(Number));
const iof=await profile('IS2_P0001_V01_KM002'),uv=await profile('PS1P01');
if(iof[0][0]!==74000||uv[0][0]!==72000)throw Error('Unexpected radius axis');
// Integrate ISS brightness and PPS transmission separately. No invented ring bands.
const rings=Buffer.alloc(4096*2);
for(let j=0;j<4096;j++){
 const a=74000+j*(138700-74000)/4096,b=74000+(j+1)*(138700-74000)/4096;
 let n=0,value=0,m=0,blocked=0;
 for(let k=Math.ceil((a-74000)/2);iof[k]&&iof[k][0]<b;k++){
   const f=iof[k][1];
   if(f<-.15||f>1)continue;
   value+=Math.max(0,f);n++;
 }
 for(let k=Math.ceil((a-72000)/5);uv[k]&&uv[k][0]<b;k++){
   const t=uv[k][3];
   if(t<=-1||t>99)continue;
   blocked+=1-Math.exp(-Math.max(0,t));m++;
 }
 rings[2*j]=Math.min(255,Math.round(255*value/Math.max(n,1)/.125));
 rings[2*j+1]=Math.min(255,Math.round(255*blocked/Math.max(m,1)));
}
await fs.writeFile(path.join(out,'saturn-rings.bin'),rings);

const summit=path.join(src,'terrain/sentinel/everest.rgb');
if(existsSync(summit)){
 const rgb=await fs.readFile(summit);
 if(rgb.length!==3072*3072*3)throw Error('Run tools/everest.py on the original granules first');
 await fs.mkdir(path.join(out,'regions'),{recursive:true});
 await sharp(rgb,{raw:{width:3072,height:3072,channels:3}})
  .webp({quality:89,effort:5,smartSubsample:true}).toFile(path.join(out,'regions/everest-s2.webp'));
}
