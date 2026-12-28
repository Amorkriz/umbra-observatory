"""Reproject the two adjacent 2024-12-17 Sentinel-2A granules in SURFACES.md.
Input names: S2A_45RVL_20241217_0_L2A_red.tif, etc. Use R/G/B = 04/03/02.
Requires rasterio, numpy and pyproj. The output is a 10 m class packed RGB raster.
"""
import sys
from pathlib import Path
import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.windows import Window

def convert(folder):
    # 30.4 km window sampled on a north-up geographic grid. In the overlap
    # use the southern tile below northing 3099760. Both are from one pass.
    n=3072
    x=86.925 + .305*((np.arange(n)+.5)/n-.5)
    y=27.9881 - .270*((np.arange(n)+.5)/n-.5)
    transform=Transformer.from_crs(4326,32645,always_xy=True)
    out=np.zeros((n,n,3),dtype='u1')
    for tile in ('45RVM','45RVL'):
        files=[folder/('S2A_'+tile+'_20241217_0_L2A_'+k+'.tif') for k in ['red','green','blue']]
        north=tile=='45RVM'
        bounds=Window(7570,8540 if north else 0,3340,1670 if north else 2020)
        data=[]
        for file in files:
            with rasterio.open(file) as f:
                assert f.crs.to_epsg()==32645
                data.append(f.read(1,window=bounds))
                tr=f.window_transform(bounds)
        for a in range(0,n,128):
            X,Y=transform.transform(*np.meshgrid(x,y[a:a+128]))
            mask=Y>=3099760 if north else Y<3099760
            if not np.any(mask):
                continue
            u,v=~tr*(X[mask],Y[mask])
            u-=.5
            v-=.5
            i,j=u.astype(int),v.astype(int)
            assert (i>=0).all() and (j>=0).all() and (i+1<bounds.width).all() and (j+1<bounds.height).all()
            dx,dy=u-i,v-j
            for k,d in enumerate(data):
                r=d[j,i]*(1-dx)+d[j,i+1]*dx
                s=d[j+1,i]*(1-dx)+d[j+1,i+1]*dx
                dn=r*(1-dy)+s*dy
                # L2A processing baseline 05.11. Positive reflectance is
                # square-root stretched with one exposure for all bands.
                val=np.sqrt(np.clip((dn-1000)/11000,0,1))
                out[a:a+128,:,k][mask]=np.round(255*val).astype('u1')
    out.tofile(folder/'everest.rgb')
if __name__=='__main__':
    convert(Path(sys.argv[1]))
