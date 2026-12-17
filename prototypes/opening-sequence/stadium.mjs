import * as THREE from 'three';
import {ease,sample} from './camera.mjs';
import {stageTints} from './stage.mjs';
import {grades} from '../opening-stage5/timeline.mjs';

// Draw the interior of the 1:1 venue. Keep the original roof, fascia,
// luminaires and goal frames. The turf is supplied by the sequence.
export function createStadium(scene,gltf){
  const world=gltf.scene,pts=[],cols=[],lamps=[],bins=new Set();
  world.updateMatrixWorld(true);
  const solid=color=>new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,toneMapped:false});
  const trim=solid(0x152934),panel=solid(0x07141f),shadow=solid(0x050a11);
  const rim=solid(0x5c9da6),lamp=solid(0xc2ebff);
  const clock={value:0},gain={value:0},high={value:0};
  const lights=stageTints('ledBase','ledGlow','stars','halos');
  const {ledBase,ledGlow}=lights.uniforms;
  const trendLamp=new THREE.Color(grades[3].accent),trendRim=new THREE.Color(grades[3].warm);
  // Moving patches of light pass around the stands in world space. The
  // lights remain attached to the actual LED fascia as the camera tracks.
  const led=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,
    uniforms:{clock,gain,high,ledBase,ledGlow},
    vertexShader:`
      varying vec3 point;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        point=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 point;
      uniform float clock,gain,high;
      uniform vec3 ledBase,ledGlow;
      void main(){
        float az=atan(point.x,point.z);
        float w=.5+.5*cos(az*8.+clock*2.8-point.y*.16);
        float strip=.7+.3*smoothstep(.08,.25,abs(sin(az*146.)));
        vec3 tint=mix(ledBase,ledGlow,w*w*w);
        tint+=vec3(.022,.31,.13)*high;
        gl_FragColor=vec4(tint*strip*gain,1.);
      }`
  });
  const v=new THREE.Vector3();
  world.traverse(o=>{
    if(!o.isMesh)return;
    const id=gltf.parser.associations.get(o)?.nodes;
    const name=gltf.parser.json.nodes[id]?.name??o.name.replaceAll('_',' ');
    const pos=o.geometry.attributes.position;
    if(name.startsWith('Seat shells')){
      for(let i=0;i<pos.count;i+=29){
        v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
        pts.push(v.x,v.y+.65,v.z);
        const k=.061+.94*((i%53)/52)**5;
        const warm=i%11===0;
        cols.push(k*(warm?1.:.59),k*.88,k*(warm?.58:1.));
      }
    }
    if(name==='Floodlight lenses'){
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
        const key=Math.floor(Math.atan2(v.x,v.z)*84/(2*Math.PI));
        if(!bins.has(key)){lamps.push(v.x*.99,v.y-.4,v.z*.99);bins.add(key);}
      }
      o.material=lamp;
    }else if(/^(Blue roof|Inner roof)/.test(name))o.material=rim;
    else if(o.material.name==='LED sapphire')o.material=led;
    else if(/^(Roof opaque|Roof glass|Hospitality glazing)/.test(name))o.material=panel;
    else if(/^(Roof|Upper radial|Lower radial|Flying struts|Structural|Secondary|Membrane|Goal_Frame)/.test(name))o.material=trim;
    else if(/^(Floodlight|Deep tier|Concourse soffit|Continuous glazed|Podium interior)/.test(name))o.material=shadow;
    else o.visible=false;
  });
  // Pinpoints are fixed to seat positions. Larger halos are centred on
  // clusters of actual roof fittings and attenuate in perspective.
  function glints(points,colors,size){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    if(colors)g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const m=new THREE.ShaderMaterial({
      vertexColors:!!colors,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      uniforms:{clock,strength:{value:1},glintTint:colors?lights.uniforms.stars:lights.uniforms.halos},
      vertexShader:`
        varying vec3 tint;
        uniform float clock;
        uniform vec3 glintTint;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          tint=${colors?'color*glintTint':'glintTint'};
          float wave=.5+.5*cos(clock*1.75+position.x*.25-position.z*.16);
          tint*=.71+.29*wave;
          // Emphasise banks of light without rapidly blinking individual dots.
          gl_PointSize=clamp(${size.toFixed(1)}*projectionMatrix[1][1]/max(1.,-p.z),1.2,92.);
        }`,
      fragmentShader:`
        varying vec3 tint;
        uniform float strength;
        void main(){
          vec2 p=gl_PointCoord-.5;
          float d=dot(p,p);
          float gloss=${colors?'1.17*exp(-d*18.)':`
            .42*exp(-d*18.)+1.12*exp(-d*168.)+2.3*exp(-d*1620.)
            +.52*exp(-p.y*p.y*1330.-p.x*p.x*21.)`};
          gl_FragColor=vec4(tint*strength*gloss,1.);
        }`
    });
    world.add(new THREE.Points(g,m));
    return m;
  }
  const stars=glints(pts,cols,92),halos=glints(lamps,null,1960);
  // A travelling ring rises from the stands through the roof opening.
  // The slopes specify apparent elevation at midfield, in world metres/metre.
  const sweep=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.BackSide,blending:THREE.AdditiveBlending,
    uniforms:{clock:{value:0},gain:{value:0},height:{value:0},width:{value:0}},
    vertexShader:`
      varying vec3 pt;
      void main(){pt=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec3 pt;
      uniform float clock,gain,height,width;
      float line(float d,float w){return 1.-smoothstep(w,w+.018,abs(d));}
      void main(){
        float a=atan(pt.x,pt.z);
        float t=clock-14.8;
        float y=(pt.y-height)/width+.24*sin(4.*a-3.*t);
        float pulse=.5+.5*cos(12.*a-6.*t);
        float tile=smoothstep(.04,.19,abs(sin(a*92.)));
        float band=line(y,.63)*(.79+.21*tile)*(.78+.22*pulse);
        float core=line(y+.69,.035)+line(y-.82,.057)+line(y-1.17,.019);
        float glow=exp(-1.8*abs(y));
        vec3 c=vec3(.063,.51,.078)*(band+.23*glow)+vec3(.29,.72,.38)*core;
        c+=vec3(.047,.48,.096)*line(y+1.23,.14)*tile*pulse;
        gl_FragColor=vec4(c*gain,1.);
      }`
  });
  const ring=new THREE.Mesh(new THREE.CylinderGeometry(36,36,52,112,1,true).translate(0,26,0),sweep);
  world.add(ring);
  scene.add(world);
  const peaks=[[14.4,.09],[14.78,.20],[14.86,.24],[15.09,.34],[15.267,.47],[15.489,.26],[15.71,.20],[15.83,.10],[16.1,.03]];
  return (s,trend=false)=>{
    lights.select(trend);
    world.visible=s<6.89||s>=8.66;
    if(!world.visible)return;
    const flare=ease(14.49,14.78,s)*(1-ease(15.81,16.05,s));
    ring.visible=flare>0;
    const u=sweep.uniforms;
    const [slope]=sample(peaks,s);
    u.clock.value=s;u.gain.value=flare;
    u.height.value=36*slope+1.15;
    // Leave dark spacing above and below the high-angle LED wall.
    u.width.value=2.45*(1+slope*slope)*(1+1.5*ease(14.81,15.17,s)*(1-.59*ease(15.39,15.70,s)));
    const rise=.25+.75*ease(3.,4.22,s);
    const accent=ease(16.8,17.7,s);
    clock.value=s;
    gain.value=rise*(.44+.18*flare+.42*accent+.30*ease(8.70,10.52,s)*(1-ease(12.54,12.72,s)));
    high.value=flare;
    if(trend===true){
      lamp.color.copy(trendLamp).multiplyScalar(rise);
      rim.color.copy(trendRim).multiplyScalar(.29*rise);
    }else{
      lamp.color.setRGB(.52,.81,1.).multiplyScalar(rise);
      rim.color.setRGB(.026,.132+.24*flare,.18+.11*flare).multiplyScalar(rise);
    }
    const pulledBack=ease(12.08,12.72,s)*(1-ease(13.87,14.18,s));
    halos.uniforms.strength.value=rise*(.63-.16*flare+.24*pulledBack);
    stars.uniforms.strength.value=rise*(.87-.32*flare+.12*accent+.37*pulledBack);
  };
}
