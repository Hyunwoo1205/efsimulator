// A renderer owns its offscreen context. It never owns the result dialog,
// the visible canvas, or a preload shared with another opening.
const cancelled=()=>new DOMException('Opening cancelled','AbortError');
const attempt=fn=>{try{fn();}catch{/* One invalid GPU handle must not strand the rest. */}};

function collect(root,resources){
  const seen=new Set();
  function texture(value){
    if(Array.isArray(value))value.forEach(texture);
    else if(value?.isTexture)resources.add(value);
  }
  root.traverse(object=>{
    if(object.geometry)resources.add(object.geometry);
    if(object.isInstancedMesh)resources.add(object);
    const list=Array.isArray(object.material)?object.material:[object.material];
    for(const material of list){
      if(!material||seen.has(material))continue;
      seen.add(material);
      resources.add(material);
      for(const value of Object.values(material))texture(value);
      for(const uniform of Object.values(material.uniforms??{}))texture(uniform?.value);
    }
  });
}

function release(resources){
  const images=new Set();
  for(const resource of resources){
    if(resource.isTexture&&resource.image?.close)images.add(resource.image);
    attempt(()=>resource.dispose());
  }
  for(const image of images)attempt(()=>image.close());
  resources.clear();
}

export async function managedScene(canvas,signal,makeRenderer,build){
  if(signal?.aborted)throw cancelled();
  const renderer=makeRenderer();
  let reason=null,interrupt;
  const stopped=new Promise((_,reject)=>{interrupt=reject;});
  const roots=new Set(),resources=new Set();
  function check(){if(reason)throw reason;}
  function own(root){
    // Capture original GLTF materials before the stadium replaces them.
    // The worker can also deliver a scene after cancellation or a sibling
    // decoder failure. In that case release it without adding it to the cast.
    collect(root,resources);
    if(reason)release(resources);
    else roots.add(root);
    return root;
  }
  function close(error,lost=false){
    if(reason)return;
    reason=error||cancelled();
    signal?.removeEventListener('abort',dispose);
    renderer.domElement.removeEventListener('webglcontextlost',onLoss);
    interrupt(reason);
    // Include nodes created lazily after setup, such as the empty stage.
    for(const root of roots)attempt(()=>collect(root,resources));
    roots.clear();
    release(resources);
    attempt(()=>renderer.dispose());
    if(!lost)attempt(()=>renderer.forceContextLoss());
  }
  function dispose(){close(cancelled());}
  function onLoss(){
    if(reason)return;
    close(Error('WebGL context lost'),true);
    canvas.dispatchEvent(new Event('contextlost'));
  }
  renderer.domElement.addEventListener('webglcontextlost',onLoss);
  signal?.addEventListener('abort',dispose,{once:true});
  if(signal?.aborted)dispose();
  try{
    // Reject promptly even when a shared download or GLTF decoder is busy.
    const ready=Promise.resolve().then(()=>{
      check();
      return build({renderer,own,check,get closed(){return !!reason;}});
    });
    const render=await Promise.race([stopped,ready]);
    check();
    render.dispose=dispose;
    return render;
  }catch(error){
    close(error);
    throw error;
  }
}
