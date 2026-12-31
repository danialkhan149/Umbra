from pathlib import Path
from hashlib import sha256
root=Path(__file__).resolve().parents[1]
files=[]
for p in sorted(root.rglob('*')):
    rel=p.relative_to(root)
    if any(part in {'.git','node_modules','public','dist','coverage','exports','__pycache__'} for part in rel.parts):
        continue
    if not p.is_file() or p.name=='MANIFEST.sha256' or p.name.startswith('.env') or '.sqlite' in p.name or p.suffix in {'.log','.zip'}:
        continue
    files.append(sha256(p.read_bytes()).hexdigest()+'  '+rel.as_posix())
(root/'MANIFEST.sha256').write_text('\n'.join(files)+'\n',encoding='utf-8')
