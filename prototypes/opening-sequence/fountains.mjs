import * as THREE from 'three';
import {ease} from './camera.mjs';

// One instanced layer for each direction of view. Only one can be active.
// The display clock drives the trajectories directly, also when scrubbing.
export function createFountains(scene){
  const clock={value:0}, power={value:0};
  const material=new THREE.ShaderMaterial({
    uniforms:{clock,power},transparent:true,depthTest:true,depthWrite:false,
    blending:THREE.AdditiveBlending,toneMapped:false,
    vertexShader:`
      uniform float clock;
      attribute vec3 origin;
      attribute vec4 path;
      attribute vec4 brush;
      varying vec2 local;
      varying vec3 light;
      varying float haze;
      void main(){
        local=position.xy;
        haze=brush.w;
        float a=fract(path.w+clock*path.z);
        float slope=1.-2.*a;
        vec3 p=origin;
        vec2 axis=vec2(0.,1.);
        vec2 radius=brush.xy;
        if(haze<.5){
          float h=4.*origin.y;
          p.y=.045+h*a*(1.-a);
          p.xz+=path.xy*a;
          p.x+=a*a*(.49*sin(origin.x+2.*clock-6.*a)+.11*cos(7.*clock+origin.z-15.*a));
          vec3 v=(modelViewMatrix*vec4(path.x,h*slope,path.y,0.)).xyz;
          vec3 c=(modelViewMatrix*vec4(p,1.)).xyz;
          axis=normalize(v.xy+v.z*c.xy/max(.05,-c.z)+vec2(.00001));
          radius.y=radius.x+radius.y*abs(slope);
          float fade=1.-smoothstep(.48,.99,a);
          float flicker=.88+.12*cos(24.*clock+53.*path.w);
          light=mix(vec3(.78,.98,1.),vec3(1.,.96,.78),path.w)*brush.z*fade*flicker;
        }else{
          light=brush.z*vec3(.55,1.,.89)*(.96+.04*sin(clock*15.+path.w*9.));
        }
        if(haze>1.5){
          p.xz+=local*radius*vec2(1.,-1.);
          radius=vec2(0.);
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
        float core=max(0.,1.-4.*r);
        float alpha=haze>.5?halo*halo:core+.21*halo*halo;
        gl_FragColor=vec4(light,power*alpha);
      }`
  });

  let seed=613;
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function layer(layout,extra){
    const origins=[],paths=[],brushes=[];
    function plume(x,z,height,count,spread){
      for(let i=0;i<count;i++){
        const u=random(),v=random();
        const apex=height*(.15+.72*(1-u*u)+.17*v);
        const width=spread*(.08+.84*v*v);
        const angle=random()*Math.PI*2;
        const life=Math.sqrt(apex)*(.69+.13*random());
        origins.push(x+(random()-.5)*.23,apex,z+(random()-.5)*.41);
        paths.push(width*Math.cos(angle),width*Math.sin(angle),1/life,random());
        brushes.push(.04+.079*random(),.14+.66*random(),.88+random()*1.95,0);
      }
      // Local scattering around the brightest parts of each plume.
      origins.push(x,.035,z);
      paths.push(0,0,0,random());
      brushes.push(1.7,2.25,.73,2);
      for(const [h,w,l,k] of [[.061,.98,.075,1.6],[.18,1.05,.22,.84],[.43,1.64,.44,.33],[.72,2.12,.43,.15]]){
        origins.push(x,h*height,z);
        paths.push(0,0,0,random());
        brushes.push(w,l*height,k,1);
      }
    }
    for(const [x,...params] of layout){
      plume(-x,...params);
      plume(x,...params);
    }
    const paired=origins.length/3;
    if(extra)plume(...extra);
    const g=new THREE.InstancedBufferGeometry();
    g.setIndex([0,1,2,2,3,0]);
    g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
    g.setAttribute('origin',new THREE.InstancedBufferAttribute(new Float32Array(origins),3));
    g.setAttribute('path',new THREE.InstancedBufferAttribute(new Float32Array(paths),4));
    g.setAttribute('brush',new THREE.InstancedBufferAttribute(new Float32Array(brushes),4));
    const mesh=new THREE.Mesh(g,material);
    mesh.frustumCulled=false;
    scene.add(mesh);
    return (visible,intro=false)=>{
      mesh.visible=visible;
      g.instanceCount=intro?origins.length/3:paired;
    };
  }
  // The low, off-axis opening crop sees just one side of the arch.
  // Frame the other edge with a shorter plume that ends on the first cut.
  const gate=layer([[5.6,6.5,8.6,740,3.8],[10.8,6.5,11.1,790,5.7],[13,4,7.4,640,5]],
    [-.76,6.5,6.4,427,3.2]);
  const reverse=layer([[2.2,-3.8,5.9,218,2.8]]);
  function update(s){
    clock.value=s;
    const back=ease(5.41,5.53,s)*(1-ease(6.82,6.89,s))
      +ease(11.45,11.9,s)*(1-ease(14.08,14.2,s));
    const front=ease(14.2,14.35,s)*(1-ease(15.66,15.85,s))
      +ease(17.2,17.59,s)*(1-ease(21.9,22,s));
    gate(back>0,s<6.89);
    reverse(front>0);
    power.value=back+.23*front;
  }
  update(5.4);
  return update;
}
