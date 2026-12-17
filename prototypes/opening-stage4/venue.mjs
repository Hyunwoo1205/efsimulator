// This optional offline build uses a locally supplied r0006 stadium. The same
// lens projects the GPU stadium and the original Studio XI software rasterizer.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { decode, unpackBase64 as unpack } from '../opening-stage3/player.mjs';
import { createOpening } from './scene.mjs';
import { venueCamera } from './venue-camera.mjs';
import { drawArena, halo } from '../opening-stage2/arena.mjs';
import { ease } from '../opening-stage2/camera.mjs';

const sheet=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});

export async function readVenue({decoder,stadium}){
  // A private web build already has verified binary response bodies.
  const bytes=value=>value instanceof Uint8Array?value:unpack(value);
  const manager=new THREE.LoadingManager(),files=new Map();
  for(const [name,data] of Object.entries(decoder)){
    files.set(name,URL.createObjectURL(new Blob([bytes(data)])));
  }
  manager.setURLModifier(url=>{
    if(files.has(url))return files.get(url);
    if(url.startsWith('blob:'))return url;
    throw Error('Unexpected external resource');
  });
  const draco=new DRACOLoader(manager).setWorkerLimit(2);
  try{
    const gltf=new GLTFLoader(manager).setDRACOLoader(draco);
    const source=bytes(stadium);
    const buffer=source.byteOffset||source.byteLength!==source.buffer.byteLength?source.slice().buffer:source.buffer;
    return await gltf.parseAsync(buffer,'');
  }finally{
    draco.dispose();
    for(const url of files.values())URL.revokeObjectURL(url);
  }
}

// Paint in world metres on the turf itself. The source models have separate
// grass and line surfaces up to 17 mm above the player's ground plane.
export function turf(){
  const material=new THREE.ShaderMaterial({
    uniforms:{energy:{value:1},root:{value:new THREE.Vector2()},feet:{value:Array.from({length:6},()=>new THREE.Vector3())}},
    vertexShader:`
      varying vec2 pt;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        pt=world.xz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec2 pt;
      uniform float energy;
      uniform vec2 root;
      uniform vec3 feet[6];
      float seed(vec2 p){
        vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float stroke(float d){
        float u=max(.0001,fwidth(d));
        return clamp((min(d+u*.5,.06)-max(d-u*.5,-.06))/u,0.,1.);
      }
      float area(vec2 p,float width,float depth){
        return stroke(max(p.x-width,p.y-depth)+.06);
      }
      void main(){
        vec2 p=abs(pt), q=vec2(p.x,52.5-p.y);
        float border=max(p.x-34.,-q.y);
        float radius=length(pt);
        float mark=max(stroke(border+.06),stroke(pt.y));
        mark=max(mark,stroke(radius-9.09));
        mark=max(mark,area(q,20.16,16.5));
        mark=max(mark,area(q,9.16,5.5));
        float penalty=length(q-vec2(0.,11.));
        float arc=stroke(penalty-9.09);
        if(q.y>=16.5)mark=max(mark,arc);
        mark=max(mark,stroke(length(vec2(34.-p.x,q.y))-.94));
        float dotD=min(penalty,radius);
        mark=max(mark,1.-smoothstep(.095,.12+fwidth(dotD),dotD));
        // The half-way line and penalty areas are bounded by the touch and goal lines.
        mark*=1.-smoothstep(.0,.001+fwidth(border)*.5,border);
        float stripe=step(.0,sin(pt.y*.5983986));
        float falloff=smoothstep(0.,.18,border);
        float grain=seed(floor(pt*vec2(216.,114.)))-.5;
        float coarse=seed(floor(pt*vec2(48.,31.)))-.5;
        float footprint=length(fwidth(pt));
        float textureLight=1.+.41*grain*(1.-smoothstep(.003,.025,footprint))
                             +.135*coarse*(1.-smoothstep(.015,.08,footprint));
        vec3 green=mix(vec3(.022,.157,.082),vec3(.032,.203,.107),stripe);
        green=mix(green,vec3(.016,.096,.064),falloff);
        vec3 rgb=mix(green,vec3(.78,.88,.81),mark*.91);
        float spotlight=exp(-.045*dot(pt,pt));
        float vignette=1.-.48*smoothstep(25.,67.,radius);
        float ambient=.30+.53*energy;
        rgb*=textureLight*vignette*(ambient+spotlight*(.33+.38*energy));
        rgb*=1.-.42*exp(-2.3*dot(pt-root,pt-root));
        for(int i=0;i<6;i++){
          vec2 delta=(pt-feet[i].xz)*vec2(10.,8.);
          rgb*=1.-.83*exp(-dot(delta,delta))*(1.-smoothstep(.0,.19,feet[i].y));
        }
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  });
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(81,115),material);
  plane.rotation.x=-Math.PI/2;
  return plane;
}

function goalEnds(scene){
  // Retain both original nets, braces and goal locations. The original
  // crossbar is octagonal and opens at 2.458 m. Use a 12 cm round section.
  const mat=new THREE.MeshBasicMaterial({color:0xe0f2ff});
  const bar=new THREE.CylinderGeometry(.06,.06,7.44,20);
  const post=new THREE.CylinderGeometry(.06,.06,2.5,20);
  for(const z of [-52.44,52.44]){
    for(const x of [-3.72,3.72]){
      const m=new THREE.Mesh(post,mat);
      m.position.set(x,1.25,z);scene.add(m);
    }
    const m=new THREE.Mesh(bar,mat);
    m.rotation.z=Math.PI/2;
    m.position.set(0,2.50,z);scene.add(m);
  }
}

function prepare(gltf){
  const world=gltf.scene,trim=[],lights=[],materials=new Map();
  const lamps=[],points=[],colours=[];
  world.updateMatrixWorld(true);
  const field=turf();
  // Names in the glTF JSON retain spaces, unlike Three's escaped node names.
  world.traverse(o=>{
    if(!o.isMesh)return;
    const id=gltf.parser.associations.get(o)?.nodes;
    const name=gltf.parser.json.nodes[id]?.name??o.name.replaceAll('_',' ');
    if(/^(Grass |Regulation pitch |Goal_Frame_White)/.test(name)){o.visible=false;return;}
    if(/^(Goal_Net|Goal_Rear)/.test(name))o.position.z-=Math.sign(o.position.z)*.06;
    if(/^(Roof|Upper radial|Lower radial|Flying struts|Suspended|Speaker|Floodlight|Structural|Secondary|Membrane|Blue roof|Inner roof)/.test(name))trim.push(o);
    // Pick a single light source per 5 m roof segment. Use the actual
    // positions instead of a screen-space light strip that follows the lens.
    if(name==='Floodlight lenses'){
      const bins=new Set(),pos=o.geometry.attributes.position;
      for(let i=0;i<pos.count;i++){
        const v=new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
        const id=Math.floor(Math.atan2(v.x,v.z)*80/(2*Math.PI));
        if(!bins.has(id)){lamps.push(v.toArray());bins.add(id);}
      }
    }
    // Fixed, faint pinpoints among seats. No flashing or random changes
    // between frames. Keep inspection views free of opening effects.
    if(name.startsWith('Seat shells')){
      const pos=o.geometry.attributes.position;
      for(let i=0;i<pos.count;i+=157){
        const v=new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
        points.push(v.x,v.y+.68,v.z);
        const k=.14+.86*(i%19)/18;
        colours.push(k*.63,k*.83,k);
      }
    }
    if(!materials.has(o.material)){
      const src=o.material,led=src.name==='LED sapphire',lamp=src.name==='Floodlight diffuser';
      const m=new THREE.MeshLambertMaterial({
        color:src.color,emissive:src.emissive,emissiveIntensity:src.emissiveIntensity,
        map:src.map,emissiveMap:src.emissiveMap,side:src.side,opacity:src.opacity,
        transparent:src.transparent,depthWrite:!src.transparent
      });
      if(led){m.emissive.setRGB(.014,.33,.58);m.color.setRGB(.01,.18,.31);}
      if(lamp||led||src.name.includes('illumination'))lights.push([m,lamp?2.6:led?.85:.6,led]);
      if(src.name==='Concrete pale warm')m.color.multiplyScalar(.43);
      materials.set(o.material,m);
    }
    o.material=materials.get(o.material);
  });
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geom.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  const glints=new THREE.Points(geom,new THREE.PointsMaterial({
    size:.24,vertexColors:true,transparent:true,opacity:.58,blending:THREE.AdditiveBlending,depthWrite:false
  }));
  world.add(field,glints);goalEnds(world);
  const sky=new THREE.HemisphereLight(0xc5e0ff,0x798da9,1.38);
  const sun=new THREE.DirectionalLight(0xf2fcff,1.13);
  sun.position.set(-29,49,21);
  world.add(sky,sun);
  world.background=new THREE.Color(0x09182e);
  world.fog=new THREE.FogExp2(0x142948,.0044);
  return {world,trim,field,sky,sun,lights,lamps,glints};
}

function display(gltf,renderer){
  const {world,trim,field,sky,sun,lights,lamps,glints}=prepare(gltf);
  const uniforms=field.material.uniforms;
  const camera=new THREE.PerspectiveCamera(50,1,.08,460);
  const canvas=renderer.domElement;
  return (g,C)=>{
    const {w,h,eye,shot,f,cx,cy,view,t,soles,root}=C;
    const top=view==='top';
    const energy=C.cue?.energy??(view==='arena'?.30+.70*ease(.08,3.3,t):1);
    for(const o of trim)o.visible=!top;
    glints.visible=view==='arena'&&(!C.cue||C.cue.points>0);
    glints.material.opacity=C.cue?C.cue.points*.96:.58;
    world.fog.density=top?0:.0044;
    sky.intensity=.86+.52*energy;
    sun.intensity=.25+.88*energy;
    for(const [m,k,led] of lights){
      if(led&&C.cue){
        m.emissive.set(C.cue.palette.accent);
        m.color.set(0x071120);
        m.emissiveIntensity=C.cue.band*(.86+.32*C.cue.pulse);
      }else m.emissiveIntensity=k*(.33+.67*energy);
    }
    uniforms.energy.value=energy;
    uniforms.root.value.set(root[0],root[2]);
    soles.forEach((p,i)=>uniforms.feet.value[i].fromArray(p));
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);
    camera.position.fromArray(eye);
    camera.lookAt(0,shot.aim,0);
    camera.aspect=w/h;
    camera.near=top?75:Math.max(.075,shot.height*.035);
    camera.fov=360/Math.PI*Math.atan(h/(2*f));
    camera.updateProjectionMatrix();
    const P=camera.projectionMatrix.elements;
    P[8]=1-2*cx/w;P[9]=2*cy/h-1;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    renderer.render(world,camera);
    g.drawImage(canvas,0,0);
    if(view==='arena'){
      for(const source of lamps){
        const [x,y,d]=C.project(...source);
        if(d<15||x<-.3*h||x>w+.3*h||y<-.35*h||y>h)continue;
        const r=Math.min(.38*h,17*f/d);
        halo(g,x,y,r,'#81cdff',energy*.33);
        halo(g,x,y,r*.36,'#efffff',energy*.86,.31);
      }
    }
    if(!top){
      const shade=g.createRadialGradient(w*.5,h*.5,h*.2,w*.5,h*.5,.58*Math.hypot(w,h));
      shade.addColorStop(0,'#02081500');shade.addColorStop(1,'#01081991');
      g.fillStyle=shade;g.fillRect(0,0,w,h);
    }
  };
}

function warn(){
  const note=document.getElementById('venueWarning')??document.getElementById('fallback');
  note.textContent='3D 경기장을 불러오지 못해 같은 크기의 간소화 경기장을 표시합니다.';
  note.hidden=false;
  document.getElementById('venueName').textContent='간소화 경기장';
  document.getElementById('venueDetail').textContent='2D 배경';
}

export async function start(mount,data,createScene=createOpening){
  try{
    const models=data.models.map(m=>decode(unpack(m)));
    const venue={...data.venue,camera:venueCamera,draw:drawArena};
    const canvas=sheet(16,16);
    const context=canvas.getContext('webgl2',{antialias:true,alpha:false});
    if(context && typeof WebAssembly!=='undefined'){
      try{
        const renderer=new THREE.WebGLRenderer({canvas,context,antialias:true});
        const scene=await readVenue(data);
        venue.draw=display(scene,renderer);
        canvas.addEventListener('webglcontextlost',()=>{venue.draw=drawArena;warn();});
      }catch(error){console.error(error);}
    }
    mount(models,createScene(sheet,venue),venue);
    if(venue.draw===drawArena)warn();
  }catch(error){
    (document.getElementById('venueLoading')??document.getElementById('loading')).hidden=true;
    const failure=document.getElementById('failure');
    failure.hidden=false;
    failure.textContent='개봉 파일을 읽지 못했습니다. HTML 파일을 다시 열어 주세요.';
    console.error(error);
  }
}
