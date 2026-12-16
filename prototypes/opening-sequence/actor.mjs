import * as THREE from 'three';
import { deform } from '../opening-stage3/player.mjs';
import { ease, WIDE_AT } from './camera.mjs';
import { aisleJets } from './fountains.mjs';
import { aisleSpill } from './pitch.mjs';

// Bind-space detail stays attached to the material as the shirt flexes.
// Dark side panels, bright piping and the white print are independent.
function finish(name,rgb,positions,fabric,offset){
  const kit=/^(kit|sleeve|collar|sock)/.test(name);
  const cloth=kit||name==='shorts',shoe=name.startsWith('boot.');
  const skin=/^(leg|arm|hand|thumb|pinky|ring|index|middle|head|ear|neck|lip)/.test(name);
  for(let i=0;i<positions.length;i+=3){
    const x=Math.abs(positions[i]),y=positions[i+1],z=positions[i+2];
    const green=rgb[i+1];
    if(kit&&green<100){
      const v=ease(23,78,green),sock=name.startsWith('sock.');
      rgb.set([3+12*v,(sock?40:62)+123*v,(sock?57:72)+89*v],i);
    }
    // Bake contact darkening under the jaw, at cuffs and along seams.
    let ao=1;
    if(name==='neck')ao=.54+.34*ease(1.57,1.50,y);
    if(name==='kit')ao-=.25*ease(1.39,1.49,y)*ease(.13,.045,x);
    if(name==='shorts')ao-=.26*ease(.93,1.015,y)+.18*ease(.10,.01,x);
    if(name.startsWith('leg.'))ao-=.24*ease(.61,.689,y);
    if(name.startsWith('arm.'))ao-=.19*ease(1.22,1.29,y);
    if(name.startsWith('sock.'))ao-=.21*ease(.19,.098,y);
    // Attribute flags are constant over a triangle. Woven stripes use
    // model coordinates rather than the ever-changing screen footprint.
    const j=2*(offset+i);
    fabric.set([x+.22*z,y,cloth?1:0,skin?1:0,shoe?1:0,ao],j);
  }
}

export function createActor(model){
  const geometry=new THREE.BufferGeometry(),cache=[];
  const size=model.parts.reduce((n,p)=>n+p.positions.length,0);
  const color=new Float32Array(size),fabric=new Float32Array(2*size),index=[];
  const points=new THREE.BufferAttribute(new Float32Array(size),3).setUsage(THREE.DynamicDrawUsage);
  const normals=new THREE.BufferAttribute(new Float32Array(size),3).setUsage(THREE.DynamicDrawUsage);
  let offset=0;
  for(const {rgb,name,positions,indices} of model.parts){
    finish(name,rgb,positions,fabric,offset);
    for(let i=0;i<rgb.length;i++)color[offset+i]=rgb[i]/255;
    for(const j of indices)index.push(j+offset/3);
    offset+=rgb.length;
  }
  const surface=new THREE.InterleavedBuffer(fabric,6);
  geometry.setAttribute('pattern',new THREE.InterleavedBufferAttribute(surface,3,0));
  geometry.setAttribute('finish',new THREE.InterleavedBufferAttribute(surface,3,3));
  geometry.setAttribute('position',points);geometry.setAttribute('normal',normals);
  geometry.setAttribute('color',new THREE.BufferAttribute(color,3));geometry.setIndex(index);
  const u={gain:{value:new THREE.Vector3()},ball:{value:new THREE.Vector3()},
    key:{value:new THREE.Vector3()},spill:{value:0}};
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,vertexColors:true,uniforms:u,
    vertexShader:`
      attribute vec3 pattern,finish;
      varying vec3 P,N,albedo,tex,surface;
      void main(){
        N=normal;P=position;albedo=color;tex=pattern;surface=finish;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 P,N,albedo,tex,surface;
      uniform vec3 gain,ball,key;
      uniform float spill;
      float ripple(float phase){
        return cos(phase)*(1.-smoothstep(1.1,3.25,fwidth(phase)));
      }
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P);
        float skin=surface.x,boot=surface.y;
        // Broad diagonal chevrons, ribbing and a fine knit. Filter each
        // frequency separately to avoid shimmer during the overhead pullback.
        float chevron=tex.y+.34*tex.x;
        float weave=.040*ripple(74.*chevron)+.020*ripple(517.*tex.x)
                    +.035*ripple(1320.*tex.x)*ripple(1080.*tex.y);
        vec3 dye=albedo*surface.z*(1.+tex.z*weave);
        vec3 delta=ball-P;
        float depth=dot(key,delta);
        vec3 axis=delta-key*depth;
        float occult=smoothstep(.0,.085,depth)*(1.-smoothstep(.05,.154+.12*max(depth,0.),length(axis)));
        float nl=dot(n,key);
        float wrap=.18+.14*skin;
        float diffuse=max(0.,(nl+wrap)/(1.+wrap));
        float sky=.5+.5*n.y;
        float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
        float back=max(0.,dot(n,normalize(vec3(.64,.44,-.78))));
        float side=max(0.,dot(n,normalize(vec3(-.84,.29,-.48))));
        float gate=max(0.,dot(n,normalize(vec3(.28,.30,.93))));
        float highlight=max(0.,dot(n,normalize(key+v)));
        float beam=exp(-4.8*abs(P.y-gain.z));
        float contact=smoothstep(.0,.106,P.y);
        float keyGain=gain.x*(1.-.69*occult);
        vec3 fill=mix(vec3(.105,.192,.159),vec3(.25,.31,.43),sky);
        vec3 warm=vec3(1.,.935,.87)*(.82+.065*skin);
        vec3 light=fill*(.46+.55*gain.x)+warm*diffuse*keyGain;
        light+=vec3(.17,.56,.43)*gate*(.9-.65*gain.x);
        light+=vec3(.135,.34,.41)*back+vec3(.11,.21,.27)*side;
        light+=vec3(.19,.40,.36)*beam;
        vec3 col=dye*light;
        float sheen=pow(highlight,36.+boot*32.)*(.066+.14*boot+.036*skin);
        col+=sheen*vec3(1.,.96,.86)*keyGain;
        vec3 rim=vec3(.29,.96,.66)*(.27+back+gate*.54)+vec3(.48,.74,1.)*side;
        col+=rim*gain.y*(edge*.56+tex.z*.028);
        // Rainbow spill is strongest on outward-facing sleeves, boots and
        // calves. Keep the centre of the shirt clear for the printed number.
        float facing=abs(n.x);
        vec3 bounce=mix(vec3(.27,.10,.63),vec3(.55,.032,.33),
          smoothstep(-.62,.48,n.z));
        bounce+=vec3(.05,.52,.72)*max(0.,-n.y);
        col+=bounce*spill*facing*(.17+.68*edge);
        col+=vec3(.13,.032,.009)*skin*max(0.,-nl)*edge*gain.x;
        col*=.44+.56*contact;
        // View-dependent specular is rolled off before the scene bloom pass.
        float shoulder=.71-.042*skin;
        vec3 hot=max(col-shoulder,vec3(0.));
        gl_FragColor=vec4(min(col,vec3(shoulder))+hot/(1.+hot*4.45),1.);
      }`
  });
  const player=new THREE.Mesh(geometry,material);
  player.frustumCulled=false;
  function update(frame,s,ball){
    let at=0;
    for(const part of deform(model,frame,cache)){
      points.array.set(part.positions,at);normals.array.set(part.normals,at);
      at+=part.positions.length;
    }
    points.needsUpdate=normals.needsUpdate=true;
    const walk=ease(3.08,5.8,s),foot=ease(8.55,8.96,s)*(1-ease(WIDE_AT,WIDE_AT+.17,s));
    const kick=ease(13.96,14.46,s),hero=ease(16.79,17.73,s);
    u.gain.value.set(.06+.155*walk+.56*foot+.68*kick+.096*hero,1.1-.22*foot-.38*kick+.09*hero,
      s<6.89?2.48-3.08*ease(3.33,6.65,s):s<WIDE_AT?.94-1.69*ease(8.68,10.27,s):2.4-3.1*ease(16.99,18,s));
    let spill=0;
    if(s<6.89)for(const row of aisleJets){
      const d=frame.points[1][2]-row[0];
      spill+=aisleSpill(s,row)/(1.+1.5*d*d);
    }
    u.spill.value=Math.min(spill*.64,1.);
    u.key.value.set(-.54+.24*hero,.86,.55+.24*hero).normalize();
    if(ball&&s>=8.66)u.ball.value.fromArray(ball);
    else u.ball.value.set(0,-8,0);
  }
  return {player,update};
}
