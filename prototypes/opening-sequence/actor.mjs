import * as THREE from 'three';
import { deform } from '../opening-stage3/player.mjs';
import { ease } from './camera.mjs';

// Adapt only this decoded instance. The printed portrait sees the same kit.
export function createActor(model){
  const geometry=new THREE.BufferGeometry(),cache=[];
  const size=model.parts.reduce((n,p)=>n+p.positions.length,0);
  const color=new Float32Array(size),index=[];
  const points=new THREE.BufferAttribute(new Float32Array(size),3).setUsage(THREE.DynamicDrawUsage);
  const normals=new THREE.BufferAttribute(new Float32Array(size),3).setUsage(THREE.DynamicDrawUsage);
  let offset=0;
  for(const {rgb,name,indices} of model.parts){
    if(/^(kit|sleeve|collar|sock)/.test(name)){
      for(let i=0;i<rgb.length;i+=3){
        const t=rgb[i+1]/45;
        if(t<2.2)rgb.set([5+6*t,44+96*t,54+72*t],i);
      }
    }
    for(let i=0;i<rgb.length;i++)color[offset+i]=rgb[i]/255;
    for(const j of indices)index.push(j+offset/3);
    offset+=rgb.length;
  }
  geometry.setAttribute('position',points);geometry.setAttribute('normal',normals);
  geometry.setAttribute('color',new THREE.BufferAttribute(color,3));geometry.setIndex(index);
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,vertexColors:true,uniforms:{fill:{value:1},rim:{value:1}},
    vertexShader:`
      varying vec3 N,V,albedo;
      void main(){
        N=normal;V=cameraPosition-position;albedo=color;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 N,V,albedo;
      uniform float fill,rim;
      void main(){
        vec3 n=normalize(N),v=normalize(V);
        vec3 l=normalize(vec3(-.54,.85,.58));
        float diffuse=max(dot(n,l),0.);
        float bounce=clamp(dot(n,vec3(.65,.44,-.29)),0.,1.);
        float fresnel=pow(1.-clamp(dot(n,v),0.,1.),3.25);
        float gloss=pow(max(0.,dot(n,normalize(l+v))),32.);
        vec3 light=vec3(.29,.34,.38)+vec3(.78,.73,.68)*diffuse+vec3(.19,.36,.39)*bounce;
        vec3 col=albedo*light*fill+vec3(.12,.87,.68)*fresnel*rim*(.64+n.y*.35);
        col+=gloss*.14*fill+pow(max(0.,dot(n,normalize(vec3(-.15,.5,-1.)+v))),18.)*vec3(.13,.28,.31)*rim;
        gl_FragColor=vec4(col,1.);
      }`
  });
  const player=new THREE.Mesh(geometry,material);
  player.frustumCulled=false;
  function update(frame,s){
    let at=0;
    for(const part of deform(model,frame,cache)){
      points.array.set(part.positions,at);normals.array.set(part.normals,at);
      at+=part.positions.length;
    }
    points.needsUpdate=normals.needsUpdate=true;
    material.uniforms.fill.value=.45+.29*ease(8.65,9.25,s)+.44*ease(13.95,14.33,s);
    material.uniforms.rim.value=s<6.9?1.5:.84;
  }
  return {player,update};
}
