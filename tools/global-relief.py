"""Build small whole-body previews and compact byte-range indexes from real data.
Run python3 tools/global-relief.py PATH [earth moon mars] with numpy and rasterio.
The cache holds raw public products. Only TIFF directories, not the large
online rasters, are downloaded for the on-demand levels. See SURFACES.md.
"""
from pathlib import Path
import hashlib, gzip, json, sys, subprocess, struct
import numpy as np

root = Path(__file__).resolve().parents[1]
dest = (root / 'dist' if (root / 'dist/index.html').exists() else root) / 'assets/ground'
pds = 'https://pds-geosciences.wustl.edu/'
s3 = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/'
cyl = pds+'lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/'
meg = pds+'mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/'
sheets = {
    'moon':('ldem_16.img',cyl+'ldem_16.img'),
    'mars':('megt90n000eb.img',meg+'megt90n000eb.img'),
    'earth':('etopo.tif','https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif')
}
archives = {
    'lola':(270336,s3+'wms_basemaps3/Moon/LRO_LOLA_DEM_Global_256ppd_v06_16bit_cog.tif'),
    'sldem':(704512,s3+'wms_basemaps3/Moon/Lunar_LRO_LOLAKaguya_DEMmerge_60N60S_512ppd_radius.tif'),
    'hrsc':(1966080,s3+'mosaic/Mars/HRSC_MOLA_Blend/Mars_HRSC_MOLA_BlendDEM_Global_200mp_v2.tif.ovr')
}
def sha(data):
    return hashlib.sha256(data).hexdigest()

def download(source, url, size=None):
    if not source.exists():
        tmp=source.with_suffix('.part')
        flag=['--range',f'0-{size-1}','--max-filesize',str(size)] if size else []
        subprocess.run(['curl','--fail','--location','--retry','3',*flag,'-o',str(tmp),url],check=True)
        tmp.replace(source)
    if size and source.stat().st_size!=size: raise ValueError('Wrong header length')
    return source

def pack(folder,name,src):
    data = np.rint(src).astype('<i2')
    assert np.min(data)>-14000 and np.max(data)<25000
    # Channel 0 is a valid height. Reserve -32768 for no measurement.
    delta=np.diff(data,axis=1,prepend=np.zeros((len(data),1),dtype='<i2'))
    dest=folder/(name+'.bin')
    dest.write_bytes(gzip.compress(delta.astype('<i2').tobytes(),compresslevel=8,mtime=0))
    return sha(dest.read_bytes())

def base(body,raw):
    if body=='earth':
        import rasterio
        from rasterio.windows import Window
        # Average the published surface (including ice). The global overview
        # shows water level instead of sea-floor relief. Take the mean of
        # the clipped samples, not the clipped mean along the coast.
        with rasterio.open(raw) as f:
            assert f.width==21600 and f.height==10800 and f.crs.to_epsg() in (9518,4326)
            assert abs(f.bounds.left+180)<1e-3 and abs(f.bounds.top-90)<1e-3
            arr=np.empty((1440,2880),np.float32)
            # Exactly 15 source cells per two output cells, with split weights.
            for row in range(0,1440,120):
                t=f.read(1,window=Window(0,row*15//2,21600,900))
                assert np.all(np.isfinite(t)) and np.min(t)>-14000
                np.maximum(t,0,out=t)
                def reduce(a):
                    a=a.reshape(*a.shape[:-1],-1,15)
                    return np.stack((a[...,:7].sum(-1)+.5*a[...,7],a[...,8:].sum(-1)+.5*a[...,7]),-1).reshape(*a.shape[:-2],-1)/7.5
                arr[row:row+120]=reduce(reduce(t).T).T
    else:
        f=np.fromfile(raw,'<i2' if body=='moon' else '>i2').reshape(2880,5760)
        assert np.min(f)>-32768
        # East positive. PDS starts at 0, our rasters at -180 degrees.
        arr=np.roll(f.reshape(1440,2,2880,2).mean((1,3)),1440,axis=1)
        if body=='moon':arr*=.5
    return arr

def indexes(name,raw):
    data=raw.read_bytes()
    assert data[:4]==b'II+\0'
    p=struct.unpack_from('<Q',data,8)[0]
    shapes,buf=[],bytearray()
    for level in range(5 if name=='hrsc' else 4):
        n=struct.unpack_from('<Q',data,p)[0]
        tags={k:(typ,count,value) for k,typ,count,value in
               (struct.unpack_from('<HHQQ',data,p+8+i*20) for i in range(n))}
        w,h,edge=[tags[t][2] for t in (256,257,322)]
        assert [tags[t][2] for t in (258,277,323,339)]==[16,1,edge,2]
        assert tags[259][2]=={'hrsc':1,'sldem':8,'lola':5}[name]
        assert edge==(128 if name=='hrsc' else 512)
        count=((w+edge-1)//edge)*((h+edge-1)//edge)
        def read(tag):
            kind,entries,addr=tags[tag]
            assert entries==count and kind in (16,4)
            return np.frombuffer(data,'<u8' if kind==16 else '<u4',count=count,offset=addr).astype('int64')
        offsets,sizes=read(324),read(325)
        assert sizes.min()>0 and sizes.max()<1000000
        shapes.append([w,h,int(offsets[0]),len(buf)])
        if name=='hrsc':
            assert (sizes==32768).all()
            order=(offsets-offsets[0])//32768-np.arange(count)
            starts=np.flatnonzero(np.r_[True,np.diff(order)!=0])
            assert np.array_equal(offsets,offsets[0]+32768*(np.arange(count)+order))
            shapes[-1].append([[int(i),int(order[i])] for i in starts])
        else:
            # GDAL COG stores an 8-byte leader/trailer between adjacent blocks.
            assert np.array_equal(np.diff(offsets),sizes[:-1]+8)
            buf.extend(sizes.astype('<u4').tobytes())
        p=struct.unpack_from('<Q',data,p+8+20*n)[0]
    if buf:(dest/(name+'-sizes.bin')).write_bytes(gzip.compress(buf,mtime=0))
    return shapes

def main(cache,bodies):
    cache.mkdir(parents=True,exist_ok=True)
    dest.mkdir(parents=True,exist_ok=True)
    path=dest/'atlas.json'
    info=json.loads(path.read_text()) if path.exists() else {}
    for name,(size,url) in archives.items():
        if (name=='hrsc' and 'mars' not in bodies) or (name!='hrsc' and 'moon' not in bodies):continue
        raw=download(cache/(name+'.hdr'),url,size)
        info[name]=dict(url=url,headerHash=sha(raw.read_bytes()),levels=indexes(name,raw))
    for body in bodies:
        source,url=sheets[body]
        raw=download(cache/source,url)
        overview=base(body,raw)
        grid=overview.reshape(360,4,720,4).mean((1,3))
        targets={body:pack(dest,body,grid)}
        for y in range(2):
            for x in range(4):
                key=f'{body}-{x}-{y}'
                targets[key]=pack(dest,key,overview[720*y:720*y+720,720*x:720*x+720])
        info[body]=dict(url=url,sha256=hashlib.file_digest(raw.open('rb'),'sha256').hexdigest(),output=targets)
        print(body,'limits',overview.min(),overview.max(),flush=True)
    path.write_text(json.dumps(info,separators=(',',':'),sort_keys=True)+'\n')

if __name__=='__main__':
    main(Path(sys.argv[1]),sys.argv[2:] or list(sheets))
