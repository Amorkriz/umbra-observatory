// Create the small first-pass point buffers used while the full catalogues load.
// Positions are copied verbatim (3 x float32). Only the chart colours and
// point sizes are quantised. No invented sources or parallaxes are included.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const here=fileURLToPath(new URL('../',import.meta.url));
const root=existsSync(join(here,'dist','atlas.js'))?join(here,'dist'):here;
const load=src=>import(pathToFileURL(resolve(root,src)));
const {Atlas}=await load('atlas.js');
const {starField,islands,surveyPoints}=await load('fields.js');
const a=new Atlas();
a.fetch=async name=>{
  const data=readFileSync(join(root,'assets',name));
  return name.endsWith('.bin')?data.buffer.slice(data.byteOffset,data.byteOffset+data.length):JSON.parse(data);
};
await Promise.all([a.loadStars(),a.loadGalaxies(),a.loadSurvey('qsos'),a.loadSurvey('twomrs')]);
const names=['qsos','twomrs','islands','stars'];
const samples=[
  [surveyPoints(a.qsos),i=>i%11===0],
  [surveyPoints(a.twomrs),i=>i%10===0],
  [islands(a),i=>i%23===0||i===0||a.galaxies[i-1].prominent||a.galaxies[i-1].dist<1e7],
  [starField(a),i=>i%22===0||a.named.has(i)||a.shorts[14*i+12]<=460]
];
const header=Buffer.alloc(20);header.write('UMB1');
const groups=samples.map(([fields,keep],j)=>{
  const out=Buffer.alloc(17*fields.length/8);
  let n=0;
  const clamp=(v,max=255)=>Math.min(max,Math.max(0,Math.round(v)));
  for(let k=0;k<fields.length;k+=8){
    if(!keep(k/8))continue;
    for(let t=0;t<3;t++)out.writeFloatLE(fields[k+t],n*17+4*t);
    out[n*17+12]=clamp(fields[k+3]*8);
    for(let t=0;t<3;t++)out[n*17+13+t]=clamp(fields[k+4+t]*255);
    out[n*17+16]=clamp(fields[k+7]*128);n++;
  }
  header.writeUInt32LE(n,4+4*j);
  console.log(names[j],n);
  return out.subarray(0,n*17);
});
const binary=Buffer.concat([header,...groups]),path=join(root,'assets/flight.bin');
if(process.argv.includes('--check'))assert(binary.equals(readFileSync(path)),'Flight preview no longer matches the catalogues.');
else writeFileSync(path,binary);
console.log('Flight positions',binary.length,'bytes');
