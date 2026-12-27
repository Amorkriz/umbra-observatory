"""Build UMBRA's public catalogs with Python 3, no dependencies.
Usage: python3 tools/build_catalog.py [directory for the three upstream CSVs]
Distances in light years. The adapted catalog data (not the software) is
CC BY-SA 4.0. See DATA.md.
"""
import csv
import hashlib
import io
import json
import math
import pathlib
import re
import struct
import sys
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
SITE = HERE.parent / 'dist' if (HERE.parent / 'dist' / 'index.html').is_file() else HERE.parent
OUT = SITE / 'assets'
CACHE = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / 'catalog-input'
PC = 3.26156378
SOURCES = {
    'hyg.csv': ('astronexus/HYG-Database/c7f7f883fe678cc7680169a50ccd7dcc49b060ce/hyg/CURRENT/hygdata_v41.csv',
                'd9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd'),
    'ngc.csv': ('mattiaverga/OpenNGC/d839b002484f4de9b3c3ead060df2bf12bc1e072/database_files/NGC.csv',
                'e78523ee0cf278d6e6baa74ea967b2e128f5a4567912d7be56620f860b93f63c'),
    'dwarf.csv': ('apace7/local_volume_database/bf062cd32c926241e64ec98e15a84917f2ae1493/data/dwarf_all.csv',
                  '207a5129dd21396181fb16cad2435959989a84962d23d7b57c3d82d630367891')
}


def table(name, delimiter=','):
    source, expected = SOURCES[name]
    path = CACHE / name
    if path.exists():
        data = path.read_bytes()
    else:
        with urllib.request.urlopen('https://raw.githubusercontent.com/' + source, timeout=120) as request:
            data = request.read()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f'Unexpected {name}, check the upstream revision')
    if not path.exists():
        CACHE.mkdir(exist_ok=True, parents=True)
        path.write_bytes(data)
    return csv.DictReader(io.StringIO(data.decode('utf-8-sig')), delimiter=delimiter)


def project(x, y, z):
    # Heliocentric ICRS to Galactic, first two axes simultaneously reversed.
    return (0.0548755604*x + 0.8734370902*y + 0.4838350155*z,
            -0.4941094279*x + 0.4448296300*y - 0.7469822445*z,
            -0.8676661490*x - 0.1980763734*y + 0.4559837762*z)


def position(ra, dec, ly):
    a, b = math.radians(ra), math.radians(dec)
    return tuple(round(i) for i in project(ly*math.cos(b)*math.cos(a),
                                            ly*math.cos(b)*math.sin(a),
                                            ly*math.sin(b)))


def angle(text):
    deg, minute, sec = map(float, text.lstrip('+-').split(':'))
    return (-1 if text.startswith('-') else 1) * (deg + minute/60 + sec/3600)


def write(name, data):
    (OUT / name).write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False) + '\n', encoding='utf8')


def stars():
    names = []
    output = bytearray()
    for row in table('hyg.csv'):
        distance = float(row['dist'])
        if not 0 < distance < 99999 or row['proper'] in ('Cygnus X-1', '3C 273'):
            continue
        ids = [int(row[k] or '0') for k in ('id', 'hip', 'hd')]
        xyz = project(*(float(row[k]) * PC for k in ('x', 'y', 'z')))
        mv = round(float(row['mag']) * 100)
        bv = max(-127, min(127, round(float(row['ci']) * 40))) if row['ci'] else -128
        sp = re.search(r'([OBAFGKMLTYWDC])([0-9]?)', row['spect'])
        code = 0 if not sp else 10 * ('OBAFGKMLTYWDC'.index(sp[1])+1) + int(sp[2] or 0)
        if row['proper']:
            names.append([len(output)//28, row['proper'], row['spect']])
        output.extend(struct.pack('<IIIfffhbB', *ids, *xyz, mv, bv, code))
    (OUT / 'stars.bin').write_bytes(output)
    write('names.json', names)
    print(len(output)//28, 'HYG stars,', len(names), 'with proper names')


# Adopted rounded distances (million ly), NASA Hubble Messier catalog,
# https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/
# For M87 we use ESO's rounded EHT value for consistency with M87*.
MESSIER = {
    31: 2.5, 32: 2.5, 33: 3, 49: 60, 51: 31, 58: 62, 59: 60, 60: 54, 61: 55,
    63: 27, 64: 17, 65: 35, 66: 35, 74: 32, 77: 45, 81: 11.6, 82: 12, 83: 15,
    84: 60, 85: 60, 86: 52, 87: 55, 88: 63, 89: 50, 90: 59, 91: 60, 94: 16,
    95: 33, 96: 35, 98: 44, 99: 55, 100: 56, 101: 25, 104: 28, 105: 32,
    106: 24, 108: 46, 109: 60, 110: 2.7
}


# Published distances in millions of light years from NASA, details in DATA.md.
NEAR = {'NGC0253':13, 'NGC5128':11, 'NGC5866':44}

def galaxies():
    rows, used = [], set()
    for g in table('ngc.csv', ';'):
        if g['Type'] != 'G':
            continue
        klass = g['Hubble'] or ''
        n = int(g['M'] or 0)
        z = float(g['Redshift'] or 0)
        if n in MESSIER:
            dist = MESSIER[n] * 1e6
        elif g['Name'] in NEAR:
            dist = NEAR[g['Name']] * 1e6
        elif 0.003 <= z <= 0.15:
            dist = z * 299792.458 / 70 * 1e6 * PC
        else:
            continue
        p = position(angle(g['RA'])*15, angle(g['Dec']), dist)
        name = re.sub(r'^(NGC|IC)0*', r'\1 ', g['Name'])
        size = round(dist * math.radians(float(g['MajAx'] or 0)/60))
        rows.append([name, n, *p, size, klass, z, g['Const']])
        used.add(name)
        if n:
            used.add('M ' + str(n))

    for d in table('dwarf.csv'):
        if d['confirmed_galaxy'] != '1' or not d['distance'] or d['name'] in used:
            continue
        dist = float(d['distance'])*1000*PC
        if dist > 12e6:
            continue
        p = position(float(d['ra']), float(d['dec']), dist)
        # 4 x projected half-light radius used ONLY to size the rendering.
        size = round(float(d['rhalf_physical'] or 0)*PC*4)
        rows.append([d['name'], -1, *p, size, 'd', 0, ''])
        used.add(d['name'])
    rows.sort(key=lambda g: sum(c*c for c in g[2:5]))
    write('galaxies.json', rows)
    print(len(rows), 'galaxies including', sum(g[1] == -1 for g in rows), 'from LVDB')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    stars()
    galaxies()
