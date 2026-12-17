import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { managedScene } from '../prototypes/opening-sequence/scene-dispose.mjs';

// Only the renderer's public lifecycle surface. No GPU or browser is needed.
function fixture(){
  const controller=new AbortController(),canvas=new EventTarget(),gl=new EventTarget();
  const log=[],signal=controller.signal;
  canvas.addEventListener('contextlost',()=>log.push('contextlost'));
  const make=()=>({
    domElement:gl,
    dispose(){log.push('renderer');},
    forceContextLoss(){
      log.push('release');
      gl.dispatchEvent(new Event('webglcontextlost'));
    }
  });
  const resource=(name,values={})=>({dispose(){log.push(name);},...values});
  const open=setup=>managedScene(canvas,signal,make,setup);
  function detached(){
    assert.equal(getEventListeners(signal,'abort').length,0);
    assert.equal(getEventListeners(gl,'webglcontextlost').length,0);
  }
  return {controller,gl,log,resource,open,detached};
}
const tree=(...nodes)=>({nodes,traverse(fn){this.nodes.forEach(fn);}});
const aborted={name:'AbortError'};

test('T059 dispose releases shared maps, uniforms, instances and replacement materials once',async()=>{
  const {controller,gl,log,resource,open,detached}=fixture();
  const image={close(){log.push('bitmap');}};
  const map=resource('colour',{isTexture:true,image});
  const shirt=resource('shirt',{isTexture:true,image});
  const geometry=resource('geometry'),material=resource('original',{map});
  const mesh=resource('instances',{isInstancedMesh:true,geometry,material});
  const root=tree(mesh);
  const render=await open(({own,check})=>{
    own(root);
    mesh.material=[resource('replacement',{uniforms:{paint:{value:[map,shirt]}}}),material];
    return ()=>check();
  });
  render();
  root.nodes.push({geometry,material:resource('late')});
  material.normalMap=resource('normal',{isTexture:true});
  render.dispose();render.dispose();controller.abort();
  gl.dispatchEvent(new Event('webglcontextlost'));
  detached();
  assert.throws(render,aborted);
  assert.deepEqual(log.slice(-2),['renderer','release']);
  assert.deepEqual(log.slice(0,-2).sort(),[
    'bitmap','colour','geometry','instances','late','normal','original','replacement','shirt'
  ]);
});

test('T059 cancellation before setup never creates a renderer',async()=>{
  const {signal}=new AbortController();
  const controller=new AbortController();
  controller.abort();
  await assert.rejects(managedScene(null,controller.signal,assert.fail,assert.fail),aborted);
  await assert.rejects(managedScene(null,signal,()=>{throw Error('No GPU');},assert.fail),/No GPU/);
  assert.equal(getEventListeners(signal,'abort').length,0);
});

test('T059 cancellation during scene load does not wait for the decoder or publish a late cast',async()=>{
  const {controller,log,resource,open,detached}=fixture();
  const decoder=Promise.withResolvers(),started=Promise.withResolvers();
  let published=false;
  const pending=open(async({own,check})=>{
    started.resolve();
    own(await decoder.promise);
    check();
    published=true;
    return ()=>{};
  });
  await started.promise;
  controller.abort();
  await assert.rejects(pending,aborted);
  detached();
  assert.deepEqual(log,['renderer','release']);
  decoder.resolve(tree({geometry:resource('late geometry')}));
  await Promise.resolve();
  assert.equal(published,false);
  assert.deepEqual(log,['renderer','release','late geometry']);
});

test('T059 a construction failure preserves its cause and still frees the context and late venue',async()=>{
  const {log,resource,open,detached}=fixture();
  const decoder=Promise.withResolvers(),failure=Error('Invalid model');
  const pending=open(async({own})=>{
    own(tree({geometry:{dispose(){throw Error('already lost');}},material:resource('material')}));
    await Promise.all([decoder.promise.then(own),Promise.reject(failure)]);
  });
  await assert.rejects(pending,error=>error===failure);
  detached();
  decoder.resolve(tree({geometry:resource('late geometry')}));
  await Promise.resolve();
  assert.deepEqual(log,['material','renderer','release','late geometry']);
});

test('T059 host abort and context loss are terminal and notify the visible canvas at most once',async()=>{
  for(const lost of [true,false]){
    const {controller,gl,log,open,detached}=fixture();
    const render=await open(({check})=>()=>check());
    if(lost)gl.dispatchEvent(new Event('webglcontextlost'));
    controller.abort();
    render.dispose();
    gl.dispatchEvent(new Event('webglcontextlost'));
    detached();
    assert.throws(render,lost?/WebGL context lost/:aborted);
    assert.deepEqual(log,['renderer',lost?'contextlost':'release']);
  }
});
