"""Reproduce UMBRA's static epoch from the NASA/JPL Horizons API.

Run with python3 tools/horizons.py [raw JSON cache directory]. Requests are
serial, per JPL's fair-use policy. Time scale is TDB. The public site serves
the baked snapshot and does not need an API key. No orbital interpolation.
https://ssd-api.jpl.nasa.gov/doc/horizons.html
"""
import json, math, sys, urllib.parse, urllib.request, time, subprocess
from datetime import datetime, timedelta
from pathlib import Path
BASE = Path(__file__).resolve().parent.parent
ROOT = BASE / 'dist' if (BASE/'dist/index.html').exists() else BASE
CACHE = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent/'catalog-input'/'horizons'
EPOCH = datetime(2026, 12, 27)
URL = 'https://ssd.jpl.nasa.gov/api/horizons.api'
# Data interval in days roughly spans one orbit. Never force the ends to meet.
PLAN = [
    ('mercury', '199', 87.969), ('venus', '299', 224.701),
    ('earth', '399', 365.256), ('mars', '499', 686.980),
    ('jupiter', '599', 4332.59), ('saturn', '699', 10759.22),
    ('uranus', '799', 30688.5), ('neptune', '899', 60182),
    ('pluto', '999', 90560), ('moon', '301', 27.321661),
]
def query(name,code,period):
    center='500@399' if name=='moon' else '500@10'
    date=lambda dt:dt.strftime('%Y-%m-%d %H:%M')
    start=EPOCH-timedelta(days=period/2) if name=='pluto' else EPOCH
    body=dict(COMMAND=code,OBJ_DATA='NO',MAKE_EPHEM='YES',EPHEM_TYPE='VECTORS',CENTER=center,
              START_TIME=date(start),STOP_TIME=date(start+timedelta(days=period)),STEP_SIZE='240',
              OUT_UNITS='AU-D',REF_PLANE='FRAME',REF_SYSTEM='ICRF',VEC_TABLE='1',CSV_FORMAT='YES',VEC_CORR='NONE')
    url=URL+'?format=json&'+urllib.parse.urlencode({k:"'"+v+"'" for k,v in body.items()})
    CACHE.mkdir(parents=True,exist_ok=True)
    raw=CACHE/(name+'-'+code+'.json')
    for attempt in range(3):
        try:
            if raw.exists():
                obj=json.loads(raw.read_text())
                if obj['url']!=url: raise ValueError('Saved query differs from requested time or frame')
                data=obj['response']
            else:
                data=json.loads(subprocess.check_output(['curl','-sSfL','--max-time','40',url]))
                if '$$SOE' in data.get('result',''):
                    raw.write_text(json.dumps(dict(url=url,response=data)))
                time.sleep(.4)
            break
        except (subprocess.CalledProcessError,json.JSONDecodeError):
            if attempt==2:raise
            time.sleep(3)
    if '$$SOE' not in data.get('result',''):
        raise ValueError(data.get('error',data.get('result',''))[:600])
    text=data['result']
    if 'ICRF' not in text or '2026-Dec-27 00:00:00' not in text or '('+code+')' not in text:raise ValueError(text[:800])
    rows=[line.split(',') for line in text.split('$$SOE')[1].split('$$EOE')[0].strip().splitlines()]
    positions=[[round(float(v),11) for v in row[2:5]] for row in rows]
    assert len(positions)==241 and all(len(p)==3 for p in positions)
    index=120 if name=='pluto' else 0
    assert '2026-Dec-27 00:00:00' in rows[index][1]
    print(name,len(positions),'vectors in AU', math.dist(positions[index],[0,0,0]),flush=True)
    return dict(id=code,center=center,fromTDB=date(start),toTDB=body['STOP_TIME'],epochIndex=index,path=positions)
if __name__=='__main__':
    bodies={}
    for k,c,p in PLAN:
        try: bodies[k]=query(k,c,p)
        except Exception as ex: print('FAILED',k,ex,flush=True)
    if len(bodies)!=len(PLAN):sys.exit(1)
    (ROOT/'ephemeris.js').write_text('// NASA/JPL Horizons · geometric ICRF, AU, TDB · see tools/horizons.py\nexport const tracks='+json.dumps(bodies,separators=(',',':'))+';\n')
