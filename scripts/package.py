"""Build deterministic runtime ZIPs; --release prepares an archive, never publishes."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import zipfile
import subprocess
root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--release', action='store_true', help='also prepare packages/vVERSION/ZIP and SHA256SUMS; refuse to replace a different archive')
args = parser.parse_args()
manifest = json.loads((root / 'manifest.json').read_text())
names = ['index.js', 'sessions.js', 'telnet.js', 'x11.js', 'xserver.js', 'x11-capture.js', 'x11-capture.py', 'x11-frames.py', 'pty-worker.py', 'manifest.json', 'workbench.html', 'viewer.html', 'README.md', 'LICENSE']
names += ['vendor/novnc.js']
names += ['package.json', 'relay/client.js', 'relay/agent.py', 'relay/profile.js']
names += [str(p.relative_to(root)) for p in (root/'communications').glob('*.js')]
names += [str(p.relative_to(root)) for p in (root / 'vendor').glob('*-LICENSE')]
runtime_names = json.loads(subprocess.check_output(['node',str(root/'scripts/runtime-files.cjs')],text=True))
if not isinstance(runtime_names, list) or any(not isinstance(name, str) or not name.startswith('node_modules/') for name in runtime_names):
    raise SystemExit('Production dependencies must be installed beneath this checkout: run npm ci here before packaging')
names += runtime_names
if len(names) > 256:
    raise SystemExit(f'{len(names)} runtime files exceeds host limit')
files = {}
seen = set()
for name in names:
    name = name.replace('\\', '/')
    clean = name.split('/')
    if any(not part or part.startswith('.') or ':' in part for part in clean) or name.casefold() in seen:
        raise SystemExit('Invalid or duplicate ZIP entry: ' + name)
    source = root.joinpath(*clean)
    if source.resolve() != source or not source.is_file():
        raise SystemExit('ZIP payload must be a regular file inside this checkout: ' + name)
    seen.add(name.casefold())
    files[name] = source
buffer = io.BytesIO()
with zipfile.ZipFile(buffer, 'w') as archive:
    for name, source in sorted(files.items()):
        item = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
        item.compress_type = zipfile.ZIP_DEFLATED
        item.external_attr = 0o100644 << 16
        archive.writestr(item, source.read_bytes())
raw = buffer.getvalue()
dist = root / 'dist'
dist.mkdir(exist_ok=True)
name = f'aide-pkg-{manifest["id"]}-v{manifest["version"]}-candidate.zip'
(dist / name).write_bytes(raw)
(dist / 'SHA256SUMS-candidate').write_text(hashlib.sha256(raw).hexdigest() + '  ' + name + '\n')
print(name, len(raw), 'bytes, SHA-256', hashlib.sha256(raw).hexdigest())
if args.release:
    directory = root / 'packages' / ('v' + manifest['version'])
    directory.mkdir(parents=True, exist_ok=True)
    published_name = f'aide-pkg-{manifest["id"]}-v{manifest["version"]}.zip'
    destination = directory / published_name
    if destination.exists() and destination.read_bytes() != raw:
        raise SystemExit('refuse to replace a different versioned archive: ' + str(destination))
    destination.write_bytes(raw)
    (directory / 'SHA256SUMS').write_text(hashlib.sha256(raw).hexdigest() + '  ' + published_name + '\n')
    print('Prepared versioned archive (not published):', destination.relative_to(root))
