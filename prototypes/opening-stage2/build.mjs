import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

// Bundle only the four local modules, in dependency order. The result works
// from file:// without module fetches, a local server or a network connection.
const read = async file => (await readFile(new URL(file,import.meta.url),'utf8')).replaceAll('\r\n','\n');
export async function buildViewer() {
  const parts = [];
  for(const name of ['camera','figure','arena','scene']) {
    const source = await read(name + '.mjs');
    const exports = [...source.matchAll(/^export (?:function|const) (\w+)/gm)].map(m=>m[1]);
    const body = source
      .replace(/^import (\{[^\n]+\}) from '\.\/(\w+)\.mjs';/gm,'const $1 = $2;')
      .replace(/^export /gm,'');
    parts.push('const '+name+' = (()=>{\n'+body+'\nreturn {'+exports.join(',')+'};\n})();');
  }
  return (await read('viewer.html')).replace('/* MODULES */',()=>parts.join('\n'));
}

if(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const destination = fileURLToPath(new URL('../../artifacts/eFsimulator_Stage2.html',import.meta.url));
  await mkdir(dirname(destination),{recursive:true});
  await writeFile(destination,await buildViewer());
  console.log(destination);
}
