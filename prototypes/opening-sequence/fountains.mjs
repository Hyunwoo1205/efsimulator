import * as THREE from 'three';
import {ease} from './camera.mjs';

// Reconstruct each ember at an absolute show time. No simulation state to
// rewind, and a newly ignited jet has to rise from the ground when seeking.
export function createFountains(scene){
  const clock={value:0},power={value:0},elapsed={value:0};
  const material=new THREE.ShaderMaterial({
    uniforms:{clock,power,elapsed},transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,toneMapped:false,
    vertexShader:`
      uniform float clock,elapsed;
      attribute vec3 origin;
      attribute vec4 path;
      attribute vec4 brush;
      varying vec2 local;
      varying vec3 light;
      varying float haze;
      void main(){
        local=position.xy;
        haze=brush.w;
        float age=fract(path.w+elapsed*path.z);
        vec3 p=origin;
        vec2 axis=vec2(0.,1.);
        vec2 radius=brush.xy;
        float heat=smoothstep(0.,.12,elapsed);
        if(haze<.5){
          // With apex H, lifetime T = sqrt(8 H / g). The local velocity
          // sets both the foreshortening and the direction of the hot tail.
          float k=4.*origin.y;
          float rise=k*age*(1.-age);
          float vy=k*(1.-2.*age);
          float wind=.42*sin(2.2*clock+origin.z+origin.x*.31);
          p.y=.18+rise;
          p.xz+=path.xy*age;
          p.x+=wind*age*age;
          vec3 v=(modelViewMatrix*vec4(path.x+2.*wind*age,vy,path.y,0.)).xyz;
          vec3 c=(modelViewMatrix*vec4(p,1.)).xyz;
          vec2 speed=(v.xy+v.z*c.xy/max(.05,-c.z))*path.z;
          axis=normalize(speed+vec2(.00001));
          radius.y+=min(.48,length(speed)*brush.y);
          float fade=(1.-smoothstep(.29,.73,age))*step(age,elapsed*path.z);
          float hot=1.-smoothstep(.04,.58,age);
          vec3 gold=vec3(1.,.41,.095);
          vec3 white=vec3(1.,.98,.88);
          light=mix(gold,white,mix(hot,1.,.23*path.w))*brush.z*fade;
          if(fade<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
        }else{
          float warmth=.94+.06*sin(clock*4.+path.w*6.);
          light=brush.z*vec3(1.,.76,.48)*warmth*heat;
          if(haze>1.5){
            p.xz+=local*radius*vec2(1.,-1.);
            radius=vec2(0.);
          }
        }
        vec4 center=modelViewMatrix*vec4(p,1.);
        center.xy+=axis*(local.y*radius.y)+vec2(axis.y,-axis.x)*(local.x*radius.x);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      uniform float power;
      varying vec2 local;
      varying vec3 light;
      varying float haze;
      void main(){
        float r=dot(local,local);
        float halo=max(0.,1.-r);
        float core=max(0.,1.-2.4*r);
        float alpha=haze>.5?halo*halo:(core+.2*halo*halo)*(.78+.67*local.y);
        gl_FragColor=vec4(light,power*alpha);
      }`
  });

  let seed=613;
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function layer(layout){
    const origins=[],paths=[],brushes=[],mounts=[];
    function plume(x,z,height,count,spread){
      mounts.push([x,z]);
      for(let i=0;i<count;i++){
        const u=random(),v=random();
        const apex=height*(.08+.73*(1-u*u)+.24*v);
        const width=spread*(.13+.83*v*v);
        const angle=random()*Math.PI*2;
        const life=Math.sqrt(8*apex/9.81);
        origins.push(x+(random()-.5)*.09,apex,z+(random()-.5)*.11);
        paths.push(width*Math.cos(angle)+Math.sign(x)*.74,width*Math.sin(angle),1/life,random());
        brushes.push(.025+.053*random(),.009+.024*random(),.95+random()*2.1,0);
      }
      // A reflection on the turf and short hot cores sit at each emitter.
      origins.push(x,.008,z);
      paths.push(0,0,0,random());
      brushes.push(1.22,1.95,.56,2);
      for(const [h,w,l,k] of [[.25,.74,.41,1.25],[.67,.57,.64,.55],[1.65,1.33,1.63,.11]]){
        origins.push(x,h,z);
        paths.push(0,0,0,random());
        brushes.push(w,l,k,1);
      }
    }
    for(const [x,...params] of layout){
      plume(-x,...params);
      plume(x,...params);
    }
    const g=new THREE.InstancedBufferGeometry();
    g.setIndex([0,1,2,2,3,0]);
    g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
    g.setAttribute('origin',new THREE.InstancedBufferAttribute(new Float32Array(origins),3));
    g.setAttribute('path',new THREE.InstancedBufferAttribute(new Float32Array(paths),4));
    g.setAttribute('brush',new THREE.InstancedBufferAttribute(new Float32Array(brushes),4));
    const mesh=new THREE.Mesh(g,material);
    mesh.frustumCulled=false;
    const base=new THREE.InstancedMesh(new THREE.CylinderGeometry(.10,.20,.17,10),
      new THREE.MeshBasicMaterial({color:0x19282b}),mounts.length);
    mounts.forEach(([x,z],i)=>base.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,.085,z)));
    mesh.add(base);
    scene.add(mesh);
    return mesh;
  }
  const gate=layer([[5.63,6.5,8.6,605,4.2],[10.8,6.5,11.1,683,5.7],[13,4,7.4,410,5.4]]);
  const reverse=layer([[3.6,-5.5,4.8,218,3.8]]);
  function update(s){
    clock.value=s;
    const back=ease(4.94,5.11,s)*(1-ease(6.82,6.89,s))
      +ease(11.45,11.82,s)*(1-ease(14.05,14.18,s));
    const front=ease(14.26,14.56,s)*(1-ease(15.37,15.8,s))
      +ease(17.25,17.53,s)*(1-ease(21.75,22,s));
    gate.visible=back>0;
    reverse.visible=front>0;
    elapsed.value=Math.max(0,s-(s<6.89?4.94:s<14.2?10.65:s<16?14.26:17.25));
    power.value=back+.38*front;
  }
  update(3);
  return update;
}
