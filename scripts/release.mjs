import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const info = JSON.parse(await readFile('Info.json', 'utf8'));
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
const script = await readFile('userscript/embyLaunchPotplayer.user.js', 'utf8');
const userVersion = script.match(/^\/\/\s*@version\s+(\d+\.\d+\.\d+)\s*$/m)?.[1];
if (!/^\d+\.\d+\.\d+$/.test(info.version) ||
    info.version !== pkg.version || info.version !== lock.version ||
    info.version !== lock.packages[''].version ||
    !Number.isSafeInteger(info.ghVersion) || info.ghVersion < 1 || !userVersion ||
    info.ghRepo !== 'godmiracle/iina-jellyfin-companion') {
  throw new Error('Invalid or inconsistent release metadata');
}
const tag = 'v' + info.version;
if (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME !== tag) {
  throw new Error('Tag must match Info.json version');
}
const changelog = await readFile('CHANGELOG.md', 'utf8');
const section = changelog.split(/^## /m).slice(1).find(value => value.startsWith(tag + ' '));
if (!section || !section.includes('Userscript ' + userVersion)) {
  throw new Error('Missing bilingual changelog entry for current versions');
}
const dir = 'build/release';
await mkdir(dir, { recursive: true });
const plugin = `Jellyfin-Companion-STRM-${tag}.iinaplgz`;
const user = 'embyLaunchPotplayer.user.js';
await copyFile(join('userscript', user), join(dir, user));
const hashes = [];
for (const name of [plugin, user]) {
  hashes.push(createHash('sha256').update(await readFile(join(dir, name))).digest('hex') + '  ' + name);
}
await writeFile(join(dir, 'SHA256SUMS.txt'), hashes.join('\n') + '\n');
await writeFile(join(dir, 'release-notes.md'), '## ' + section.trim() + '\n');
console.log(tag);
