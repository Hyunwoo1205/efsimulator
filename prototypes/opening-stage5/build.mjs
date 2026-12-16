import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inlineModules } from '../opening-stage3/build.mjs';
import { buildEntrance } from '../opening-stage4/build.mjs';
import { bundleVenue } from '../opening-stage4/build-venue.mjs';
import { grades, sample } from './timeline.mjs';

async function simple(){
  const code=await inlineModules(['../opening-stage2/camera','../opening-stage2/arena','player','render',
    '../opening-stage4/scene','../opening-stage4/venue-camera','../opening-stage5/timeline',
    '../opening-stage5/card','../opening-stage5/light','../opening-stage5/show']);
  const config={models:[false,true].map(low=>buildEntrance(low).toString('base64'))};
  return {config,code:code+`
const venueApp={start(mount,data){
  const venue={camera:venue_camera.venueCamera,draw:arena.drawArena,label:'간소화 경기장',detail:'2D 배경'};
  const models=data.models.map(s=>player.decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0))));
  const sheet=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  mount(models,show.createShow(sheet,venue),venue);
}};`};
}

export async function buildShow(source,tools,license='/usr/share/common-licenses/Apache-2.0'){
  const template=await readFile(new URL('viewer.html',import.meta.url),'utf8');
  const {config,notices,code}=source
    ?await bundleVenue(source,tools,license,new URL('entry.mjs',import.meta.url))
    :await simple();
  const info=JSON.stringify({grades,sample});
  return template.replace('/* MODULES */',()=>code)
    .replace('/* SAMPLE */',()=>info)
    .replace('/* DATA */',()=>JSON.stringify(config))
    .replace('<!-- NOTICES -->',()=>notices?'<script type="text/plain" id="licenses">'+notices.replaceAll('<','&lt;')+'</script>':'');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [source,tools,license]=process.argv.slice(2);
  if(source&&!tools)throw Error('Expected <r0006 GLB> <tools directory> [Apache-2.0 text]');
  const html=await buildShow(source,tools,license);
  const dir=new URL('../../artifacts/stage5/',import.meta.url);
  await mkdir(dir,{recursive:true});
  const out=new URL(source?'eFsimulator_Stage5.html':'eFsimulator_Stage5_Simple.html',dir);
  await writeFile(out,html);
  console.log(fileURLToPath(out),Buffer.byteLength(html));
}
