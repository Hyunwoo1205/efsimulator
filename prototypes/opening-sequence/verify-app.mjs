// Deterministic scene integration check. Run as a standalone Node process.
// Use the real camera, poses and model. No GPU, venue file or browser required.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { uniformBody } from '../opening-stage3/build.mjs';
import { encodeGLB } from '../opening-stage3/export.mjs';

const base=fileURLToPath(new URL('.',import.meta.url));
const tools=process.argv[2];
if(!tools)throw Error('Expected <tools directory> [--dense]');
const local=createRequire(path.resolve(tools,'package.json'));
globalThis.fetch=()=>{throw Error('No network')};
function canvas(){
 const element=Object.assign(new EventTarget(),{ownerDocument:globalThis.document,clientWidth:1280,clientHeight:720,width:1280,height:720});
 const grad={addColorStop(){}};
 const ctx=new Proxy({canvas:element,measureText:s=>({width:String(s).length*22}),createLinearGradient:()=>grad,createRadialGradient:()=>grad,
 createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),getImageData:(x,y,w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)})},{get:(o,p)=>o[p]??(()=>{})});
 element.getContext=()=>ctx;return element;
}
globalThis.document=Object.assign(new EventTarget(),{createElement:canvas,createElementNS:canvas,hidden:false,defaultView:Object.assign(new EventTarget(),{devicePixelRatio:1})});
globalThis.window=document.defaultView;
globalThis.Path2D=class{constructor(){return new Proxy({},{get:()=>()=>{}})}};
let draws=0;globalThis.TestRenderer=class{
 domElement=canvas();info={render:{calls:1,triangles:1,points:1,lines:1}};
 getContext(){return {isContextLost:()=>false}}setSize(){} setClearColor(){} dispose(){} forceContextLoss(){}
 render(scene,camera){scene.updateMatrixWorld(true);assert.ok(camera.projectionMatrix.elements.every(Number.isFinite));draws++}
};
(async()=>{
 const out=await local('esbuild').build({entryPoints:[base+'/app-entry.mjs'],write:false,bundle:true,format:'cjs',platform:'node',nodePaths:[path.resolve(tools,'node_modules')],plugins:[{name:'mock',setup(b){
 b.onLoad({filter:/opening-sequence[\\/]scene\.mjs$/},({path})=>({contents:fs.readFileSync(path,'utf8').replace('new THREE.WebGLRenderer(','new globalThis.TestRenderer(')}));
 b.onLoad({filter:/opening-stage4[\\/]venue\.mjs$/},()=>({contents:'import * as THREE from "three"; export async function readVenue(){return {scene:new THREE.Group()}}'}));
 }}]});
 const mod={exports:{}};new Function('module','exports',out.outputFiles[0].text)(mod,mod.exports);
 const {start,preload,createRuntime}=mod.exports;
 const model=new Uint8Array(encodeGLB(uniformBody()));
 const prints={'9007199254740993':{shirtName:'TEST XI',number:17}};
 const runtime=createRuntime({start,preload,data:{model,prints}});
 for(const [count,type] of [[10,null],[1,7],[10,7],[1,6],[10,3]]){
 const special=type!==null,playerScene=special&&type!==3;
 const players=[{id:'9007199254740993',name:'PLAYER 07',position:'CF',playerType:type,overallRating:94}];
 const input={count,leaderId:special?players[0].id:null,players,results:Array.from({length:count},(_,i)=>special&&i===count-1?{kind:'special',cardId:players[0].id}:{kind:'standard'})};
 const layer={style:{setProperty(){}}};
 const handle=await runtime.prepare({input,canvas:canvas(),layer,signal:new AbortController().signal});
 const reveal=playerScene?(type===6?12621:14711):1050;
 const times=playerScene?[0,10,1000,2400,3800,3900,5000,5800,7000,9600,11000,11080,12000,13000,14000,14750,15000]:[0,100,1040,1060,1500,2150,3000];
 if(process.argv.includes('--dense'))times.splice(0,times.length,...Array.from({length:handle.durationMs*60/1000+1},(_,i)=>1000*i/60));
 times.push(handle.durationMs);
 for(const t of times){handle.draw(t);assert.equal(layer.style.visibility,t<reveal?'hidden':'visible')}
 handle.dispose();console.log({count,type,draws});
 }
})().catch(err=>{console.error(err.stack.slice(0,900));process.exitCode=1});
