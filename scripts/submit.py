"""Package a student's own PDF and project files using Python 3."""
from pathlib import Path
import hashlib, re, sys, zipfile
root = Path(__file__).resolve().parents[1]
roll = sys.argv[1] if len(sys.argv)>1 else input('Roll number: ').strip()
if not re.fullmatch(r'[A-Za-z0-9_-]+',roll):
    sys.exit('Use letters, numbers, underscores or hyphens for the file name.')
report = root/'Report.pdf'
if not report.is_file() or not report.read_bytes().startswith(b'%PDF-'):
    sys.exit('Save your own report as Report.pdf beside package.json first.')
out = root.parent/(roll+'.zip')
allowed = set('src web data scripts tests ops evidence .github .dockerignore .gitignore README.md BACKEND.md WORK-RECORD.md SUBMISSION.md Report.pdf history.bundle Dockerfile compose.yaml package.json package-lock.json tsconfig.json'.split())
manifest=[]
with zipfile.ZipFile(out,'x',zipfile.ZIP_DEFLATED) as z:
    for folder in sorted(allowed):
        item=root/folder
        for path in sorted(item.rglob('*')) if item.is_dir() else [item]:
            rel=path.relative_to(root)
            if not path.is_file() or path.is_symlink() or any(p in {'node_modules','__pycache__','.git','dist','public'} for p in rel.parts) or path.name.startswith('.env') or path.suffix in {'.pyc','.log','.pem','.key','.sqlite','.zip'}:
                continue
            data=path.read_bytes()
            manifest.append(hashlib.sha256(data).hexdigest()+'  '+rel.as_posix())
            z.write(path,'Umbra/'+rel.as_posix())
    z.writestr('Umbra/MANIFEST.sha256','\n'.join(manifest)+'\n')
with zipfile.ZipFile(out) as z:
    assert z.testzip() is None and 'Umbra/Report.pdf' in z.namelist()
print('Ready to inspect:',out)
