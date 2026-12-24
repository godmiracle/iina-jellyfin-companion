import { mkdir, readFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const info = JSON.parse(await readFile(path.join(root, 'Info.json'), 'utf8'));
const archive = path.join(root, 'build', 'release', `Jellyfin-Companion-STRM-v${info.version}.iinaplgz`);
await mkdir(path.dirname(archive), { recursive: true });
await rm(archive, { force: true });

// IINA's plugin CLI produces a ZIP with Info.json and the entry at its root.
// A fixed timestamp and an explicit file list avoid local metadata and secrets.
execFileSync('python3', ['-c', `
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import json, sys
root, archive = Path(sys.argv[1]), Path(sys.argv[2])
files = ['Info.json', 'LICENSE', 'README.md', 'README.en.md', 'CHANGELOG.md',
         'preferences.html', 'dist/index.js']
with ZipFile(archive, 'w') as out:
    for name in sorted(files):
        info = ZipInfo(name, (2020, 1, 1, 0, 0, 0))
        info.compress_type = ZIP_DEFLATED
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        out.writestr(info, (root / name).read_bytes(), compresslevel=9)
with ZipFile(archive) as out:
    assert out.testzip() is None
    assert set(out.namelist()) == set(files)
    info = json.loads(out.read('Info.json'))
    assert info['entry'] in out.namelist()
    assert info['preferencesPage'] in out.namelist()
`, root, archive], { stdio: 'inherit' });
console.log(archive);
