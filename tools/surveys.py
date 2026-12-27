"""Rebuild measured-source overlays, 2MRS & the SDSS DR16Q sample from VizieR.

Run AFTER build_catalog.py. Supply an optional TSV cache directory.
No random coordinates or interpolation. See DATA.md for cuts and attribution.
"""
import csv, struct, json, math, sys, subprocess, itertools
from collections import defaultdict
from pathlib import Path
from build_catalog import project, SITE

CACHE = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent/'catalog-input'
OUT = SITE/'assets'
BASE='https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source='
TABLES = {
    'cepheids-freq':('I/358/vcep', 'Source,RA_ICRS,DE_ICRS,Class,PF,P1O,Gmagavg,FundFreq1,ModeClass',15021),
    '2mrsall':('J/ApJS/199/26/table3','ID,RAJ2000,DEJ2000,cz,Kcmag,CAT',44599),
    'dr16q':('VII/289/dr16q','SDSS,RAJ2000,DEJ2000,z',750414)
}
def rows(key):
    table,cols,total=TABLES[key]
    path=CACHE/(key+'.tsv')
    if not path.is_file():
        CACHE.mkdir(parents=True,exist_ok=True)
        subprocess.run(['curl','-fsSL','--compressed','--retry','2','--max-time','300',
                        BASE+table+'&-out.max=unlimited&-out='+cols,'-o',str(path)],check=True)
    with path.open(encoding='utf-8',newline='') as f:
        for line in f:
            if line.startswith('----'):break
        count=0
        for r in csv.reader(f, delimiter='\t'):
            if not r:continue
            assert len(r)==len(cols.split(','))
            count+=1
            yield [v.strip() for v in r]
        assert count==total,(table,count,total)
def cepheids():
    ds=[]
    for source,ra,dec,kind,fundamental,first,mag,freq,mode in rows('cepheids-freq'):
        # Keep original IDs as strings. They exceed 2**53.
        ds.append([source,round(float(ra),8),round(float(dec),8),kind,
                   round(float(fundamental or first),7) if fundamental or first else None,
                   {'FUNDAMENTAL':'F','FIRST_OVERTONE':'1O','NOT_APPLICABLE':'NA',
                    'UNDEFINED':'','MULTI':'MULTI'}[mode], round(float(mag),5) if mag else None,
                   round(float(freq),9) if freq else None])
    ds.sort()
    (OUT/'cepheids.json').write_text(json.dumps(ds,separators=(',',':'))+'\n')
    print('Gaia DR3 vari_cepheid',len(ds))
def packed(name,ra,dec,v):
    # The source designation is retained beside the coordinates, including
    # negative zero-hour zones. Offset the declination's digits by one.
    text=name.replace('.','')
    assert len(text)==16 and text[8] in '+-'
    digits=int(text[9:])+1
    return struct.pack('<iiIii',round(float(ra)*1e6),round(float(dec)*1e6),v,
                       int(text[:8]),digits if text[8]=='+' else -digits)
def near():
    # Suppress close angular matches with the primary list, not with each other.
    cell=math.radians(1/60)
    def grid(p):return tuple(math.floor(x/cell) for x in p)
    index=defaultdict(list)
    for row in json.loads((OUT/'galaxies.json').read_text()):
        r=math.hypot(*row[2:5])
        p=tuple(x/r for x in row[2:5])
        index[grid(p)].append(p)
    delta=list(itertools.product((-1,0,1),repeat=3))
    buf=bytearray()
    for key,ra,dec,vel,kmag,cat in sorted(rows('2mrsall')):
        if not vel or int(vel)<1000:continue
        a,b=math.radians(float(ra)),math.radians(float(dec))
        p=project(math.cos(a)*math.cos(b),math.sin(a)*math.cos(b),math.sin(b))
        x,y,z=grid(p)
        if any(math.dist(p,q)<cell for i,j,k in delta for q in index.get((x+i,y+j,z+k),())):continue
        buf.extend(packed(key,ra,dec,int(vel)))
    (OUT/'2mrs.bin').write_bytes(buf)
    print('2MRS extra redshift samples',len(buf)//20)
def deep():
    # Deterministic 1-in-12 sample in designation order. Reject missing z.
    buf=bytearray()
    for key,ra,dec,z in sorted(rows('dr16q'))[::12]:
        if not z or not 0.04<=float(z)<=7.5:continue
        buf.extend(packed(key,ra,dec,round(float(z)*1e6)))
    (OUT/'dr16q.bin').write_bytes(buf)
    print('SDSS DR16Q',len(buf)//20)
if __name__=='__main__':
    cepheids()
    near()
    deep()
