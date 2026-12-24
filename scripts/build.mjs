// Bundle this project's static named imports/exports without network installs.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
const modules = new Map();
async function collect(id) {
  if (modules.has(id)) return;
  let text = await readFile(path.join(root, id), 'utf8');
  const deps = [];
  const exports = [];
  text = text.replace(/^import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"];?\s*$/gm, (_, names, ref) => {
    const dep = path.posix.normalize(path.posix.join(path.posix.dirname(id), ref));
    if (!ref.startsWith('./') || dep.startsWith('../')) throw Error('Unsupported import: ' + ref);
    deps.push(dep);
    return 'const {' + names + '} = load(' + JSON.stringify(dep) + ');';
  });
  text = text.replace(/^export\s+function\s+(\w+)/gm, (_, name) => {
    exports.push(name); return 'function ' + name;
  });
  if (/^\s*(?:import|export)\s/m.test(text)) throw Error('Unsupported module syntax in ' + id);
  modules.set(id, 'function(load){\n' + text + '\nreturn {' + exports.join(',') + '};\n}');
  for (const dep of deps) await collect(dep);
}
await collect('index.js');
const bundle = '(function(){\n"use strict";\nconst modules={' +
  [...modules].map(([id, body])=>JSON.stringify(id)+': '+body).join(',\n') +
  '};\nconst cache={}; function load(id){ if(!Object.prototype.hasOwnProperty.call(cache,id)) cache[id]=modules[id](load); return cache[id]; }\nload("index.js");\n})();\n';
await mkdir(new URL('../dist',import.meta.url),{recursive:true});
await writeFile(new URL('../dist/index.js',import.meta.url),bundle);
