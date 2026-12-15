import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { assemble, inlineViewer } from '../opening-stage3/build.mjs';
import { encodeGLB } from '../opening-stage3/export.mjs';
import { entrance, steps } from './motion.mjs';

export function buildEntrance(low=false) {
  const model=assemble(low);
  model.clips=[entrance(model.bones)];
  return encodeGLB(model);
}
export const buildViewer=files=>inlineViewer(files,true);

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dir=new URL('../../artifacts/stage4/',import.meta.url);
  await mkdir(dir,{recursive:true});
  const models=[],files=[buildEntrance(),buildEntrance(true)];
  for (const [i,bytes] of files.entries()){
    const name=i?'StudioXI_Walk_Lite.glb':'StudioXI_Walk.glb';
    await writeFile(new URL(name,dir),bytes);
    models.push({name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
  const manifest={author:'eFsimulator / Studio XI',task:'T059 C122',units:'m, s',steps,models};
  await writeFile(new URL('StudioXI_Walk.json',dir),JSON.stringify(manifest,null,2)+'\n');
  console.log(manifest);
  if(process.argv.includes('--viewer')) {
    await writeFile(new URL('eFsimulator_Stage4.html',dir),await buildViewer(files));
  }
}
