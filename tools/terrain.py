"""Reproject the named elevation windows to small east-positive grids.
Run with a directory containing the original GeoTIFFs (see SURFACES.md).
Requires NumPy and Rasterio. Input GeoTIFFs must retain the original
projection and grid registration.
"""
from pathlib import Path
import math
import json
import gzip
import hashlib
import rasterio
from rasterio.windows import Window
import sys
import numpy as np

root = Path(__file__).resolve().parents[1]
site = root / 'dist' if (root / 'dist' / 'index.html').exists() else root
out = site / 'assets/planets/relief'

def data_earth(src, lon, lat):
    # The S3 GLO-30 COGs are PixelIsPoint, 1° squares. The northern and
    # western boundary samples belong to each tile. Stitch before sampling.
    left, right = math.floor(lon.min()), math.floor(lon.max()+1/3600)
    bottom, top = math.ceil(lat.min()-1/3600), math.ceil(lat.max())
    mosaic = np.full((3600*(1+top-bottom), 3600*(1+right-left)), np.nan, dtype='f4')
    for x in range(left, right+1):
        for y in range(bottom, top+1):
            name = 'Copernicus_DSM_COG_10_{}{:02}_00_{}{:03}_00_DEM.tif'.format(
                'N' if y>0 else 'S', abs(y-1), 'E' if x>=0 else 'W', abs(x))
            path = src / name
            with rasterio.open(path) as f:
                assert f.shape == (3600,3600) and f.crs.to_epsg()==4326
                assert np.allclose(f.xy(0,0),(x,y),rtol=0,atol=1e-8)
                i,k=(x-left)*3600,(top-y)*3600
                mosaic[k:k+3600,i:i+3600]=f.read(1)
    return mosaic,(lon-left)*3600,(top-lat)*3600

def data_space(src, pattern, lon, lat):
    file = next(src.glob(pattern))
    with rasterio.open(file) as f:
        params = f.crs.to_dict()
        assert params['proj']=='eqc' and params['lat_0']==0
        delta = (lon-params['lon_0']+180)%360-180
        X = params['R']*np.radians(delta)*math.cos(math.radians(params['lat_ts']))
        Y = params['R']*np.radians(lat)
        fx,fy = ~f.transform*(X,Y)
        fx-=.5
        fy-=.5
        start,stop = max(0,int(fy.min())),min(f.height,int(fy.max())+2)
        west,east = max(0,int(fx.min())),min(f.width,int(fx.max())+2)
        if start>=stop or east<=west:
            raise ValueError('Window is outside '+str(file))
        img = f.read(1,window=Window(west,start,east-west,stop-start),masked=True)
        image = img.astype('f4').filled(np.nan)
        image[(image<=-32760)|(image>40000)] = np.nan
    return image,fx-west,fy-start

def extract(src,body,name,pattern,lon,lat,span_x,span_y,res,step):
    longs = lon+((np.arange(res)+.5)/res-.5)*span_x
    lats = lat+(.5-(np.arange(res)+.5)/res)*span_y
    if body == 'earth':
        dem,x,y = data_earth(src,longs,lats)
    else:
        dem,x,y = data_space(src,pattern,longs,lats)
    # Real surveyed elevations. Do not interpolate across no-data pixels.
    valid = ((y>=0)&(y<dem.shape[0]-1))[:,None]&((x>=0)&(x<dem.shape[1]-1))
    c=np.clip(np.floor(x).astype(int),0,dem.shape[1]-2)
    r=np.clip(np.floor(y).astype(int),0,dem.shape[0]-2)[:,None]
    u,v = x-c,y[:,None]-r
    heights = (1-v)*((1-u)*dem[r,c]+u*dem[r,c+1])+v*((1-u)*dem[r+1,c]+u*dem[r+1,c+1])
    heights[~valid]=np.nan
    nadir=heights[res//2-1:res//2+1,res//2-1:res//2+1]
    low,high=np.nanmin(heights),np.nanmax(heights)
    base=int(np.floor(low))-1
    print(name, 'range',round(float(low),1),round(float(high),1),'center',round(float(np.nanmean(nadir)),1),
          'coverage',round(float(np.isfinite(heights).mean()),4),flush=True)
    if not np.isfinite(nadir).all() or high-base>=65534*step:
        raise ValueError(name+' invalid centre or steps')
    data = np.nan_to_num((heights-base)/step).round().astype('<u2')
    delta = np.diff(data,axis=1,prepend=np.zeros((res,1),dtype='<u2'))
    compressed=gzip.compress(delta.astype('<u2').tobytes(),compresslevel=9,mtime=0)
    (out/(name+'.bin')).write_bytes(compressed)
    return dict(id=name,body=body,lon=lon,lat=lat,sx=span_x,sy=span_y,n=res,step=step,base=base,
                peak=math.ceil(float(high)),source=pattern,sha256=hashlib.sha256(compressed).hexdigest())

windows=[
 ('earth','fuji','GLO-30',138.7274,35.3606,.39,.316,896,.125),
 ('earth','everest','GLO-30',86.925,27.9881,.49,.431,896,.125),
 ('earth','grand-canyon','GLO-30',-112.112,36.106,.257,.200,768,.0625),
 ('earth','sahara','GLO-30',-11.4,21.125,.76,.71,640,.0625),
 ('moon','apollo11','NAC_DTM_APOLLO11.TIF',23.47314,.67416,.072,.072,768,.015625),
 ('moon','tycho-peak','NAC_DTM_TYCHOPK.TIF',-11.34,-43.32,.517,.38,896,.0625),
 ('mars','jezero','M20_JezeroCrater_CTXDEM_20m.tif',77.4511,18.4447,.611,.57,896,.0625),
 ('mars','jezero-hirise','JEZ_hirise_soc*blend40.tif',77.4511,18.4447,.037,.035,768,.015625),
 ('pluto','tenzing','Pluto*16bit.tif',177.38,-15.61,14.8,14.2,768,.25)
]
if __name__=='__main__':
    src=Path(sys.argv[1])
    out.mkdir(parents=True,exist_ok=True)
    rows=[extract(src,*w) for w in windows if len(sys.argv)==2 or w[1] in sys.argv[2:]]
    if len(rows)==len(windows):
        (site/'terrain-index.js').write_text('// Generated from measured elevations by tools/terrain.py\nexport const zones='+json.dumps(rows,indent=1)+';\n')

