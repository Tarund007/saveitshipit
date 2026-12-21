"""Generate the bookmark mark and a reproducible, runtime-only Edge ZIP."""
from pathlib import Path
import re,json,struct,zlib,zipfile,hashlib,sys
root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1] if len(sys.argv)>1 else 'release')
out.mkdir(parents=True,exist_ok=True)
manifest=json.loads((root/'manifest.json').read_text())
def icon(n):
    def chunk(kind,data):
        return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data))
    def segment(x,y,a,b,c,d):
        u,v=c-a,d-b
        t=min(1,max(0,((x-a)*u+(y-b)*v)/(u*u+v*v)))
        return (a+t*u-x)**2+(b+t*v-y)**2<=1.25**2
    def sample(x,y):
        if max(0,abs(x-16)-8)**2+max(0,abs(y-16)-8)**2>64:return 0
        if 9<=x<=23 and 7<=y<=21+abs(16-x)*.63:
            if not(segment(x,y,12.6,14.6,15,17) or segment(x,y,15,17,19.7,12.3)):return 1
        return 2
    raw=bytearray()
    for j in range(n):
        raw.append(0)
        for i in range(n):
            count=[0,0,0]
            for k in range(16):
                count[sample((i+(k%4+.5)/4)*32/n,(j+(k//4+.5)/4)*32/n)]+=1
            a,b=count[1:]
            raw.extend((a*x+b*y)//max(1,a+b) for x,y in zip((17,59,46),(186,242,118)))
            raw.append(round((a+b)*255/16))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b'')
paths='popup.html style.css check.js check.html vault.js vault-ui.js backup.js quick.js history.js pdf.js duplicates.js dist/worker.js dist/consent.js dist/popup.js dist/locate.js dist/exclusions.js dist/capture.js'.split()
files={p:(root/p).read_bytes() for p in paths}
for name,source in files.items():
    if not name.endswith('.js'): continue
    for dep in re.findall(r"""(?:from\s*|import\s*\(?\s*)['"](\./[^'"]+\.js)['"]""",source.decode()):
        if (Path(name).parent/dep).as_posix() not in files:
            raise ValueError(f'Missing runtime dependency for {name}: {dep}')
manifest['icons']={str(n):f'icons/{n}.png' for n in [16,32,48,128]}
manifest['action']['default_icon']=manifest['icons']
for n,path in manifest['icons'].items():files[path]=icon(int(n))
files['manifest.json']=json.dumps(manifest,indent=2).encode()
(out/'saveitshipit-logo.png').write_bytes(icon(300))
archive=out/('saveitshipit-edge-'+manifest['version']+'.zip')
with zipfile.ZipFile(archive,'w') as z:
    for name,data in sorted(files.items()):
        z.writestr(zipfile.ZipInfo(name),data,compress_type=zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    assert set(z.namelist())==set(files)
    if '--extract' in sys.argv:z.extractall(out/'extension')
print(archive,hashlib.sha256(archive.read_bytes()).hexdigest())
