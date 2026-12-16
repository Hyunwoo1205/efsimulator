import * as THREE from 'three';

// Studio XI stage, in metres. Local +X reads left to right from behind the
// athlete. The two blue shield centres anchor the rear camera composition.
export function createArch(scene){
  const group=new THREE.Group();
  group.name='Studio XI / gate';
  group.position.z=8;
  group.rotation.y=Math.PI;
  scene.add(group);
  const clock={value:0},power={value:0};
  function add(geometry,material,x=0,y=0,z=0){
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);group.add(mesh);return mesh;
  }
  const basic=color=>new THREE.MeshBasicMaterial({color,toneMapped:false});
  const paint=(fragment,glow=false)=>new THREE.ShaderMaterial({
    uniforms:{clock,power},side:THREE.DoubleSide,toneMapped:false,
    transparent:glow,depthWrite:!glow,blending:glow?THREE.AdditiveBlending:THREE.NormalBlending,
    vertexShader:`
      varying vec3 local;
      void main(){
        local=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 local;
      uniform float clock,power;
      // Filter thin details at the far end of a camera move.
      float strip(float distance,float width){
        float aa=.52*fwidth(distance)+.001;
        return 1.-smoothstep(width-aa,width+aa,abs(distance));
      }
      float rails(float x,float width){
        float stepSize=fwidth(x);
        return mix(strip(fract(x+.5)-.5,width),2.*width,smoothstep(.13,.49,stepSize));
      }
      const vec3 green=vec3(.075,1.,.27),mint=vec3(.48,1.,.81),ice=vec3(.92,1.,.97);
      void main(){
        vec3 col;
        ${fragment}
        gl_FragColor=vec4(max(col,vec3(0.)),1.);
        #include <colorspace_fragment>
      }`
  });

  // Each row of the cross section is swept around the same centre. A deep
  // recessed screen, beveled lips and a flared mouth produce real parallax.
  const profile=[
    [0,-1.84],[3.20,-1.84],[3.92,-.64],[4.13,-.63],
    [4.33,-.31],[4.53,-.29],[4.60,-.12],[4.92,-.12],
    [5.03,-.26],[5.57,-.26],[5.79,-.55],[5.93,-.55],
    [6.00,-.63],[6.00,-1.90]
  ];
  const portal=new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),180);
  portal.rotateX(Math.PI/2);
  add(portal,paint(`
    if(local.y< -2.49)discard;
    float r=length(local.xy),angle=atan(local.y,local.x),u=angle/6.2831853;
    float wave=.5+.5*cos(angle*4.-clock*1.61);
    float arc=smoothstep(.18,.96,wave);
    float step=rails(36.*u,.046);
    float lines=rails(96.*u,.092);
    float pixel=rails(local.y*9.,.11);
    float spec=pow(.5+.5*sin(angle*7.-.65*clock),5.);
    col=vec3(.001,.006,.011)+vec3(.006,.024,.026)*wave;
    if(r<3.2){
      col*=.18;
      col+=vec3(.004,.092,.061)*pow(r/3.2,3.);
      col+=vec3(.011,.21,.077)*strip(r-3.04,.018);
      col+=vec3(.0,.105,.084)*strip(r-2.82,.054)*(1.-step);
      col+=vec3(.0,.034,.026)*lines*smoothstep(1.90,2.82,r);
    }else if(r<3.92){
      col+=vec3(.0,.11,.064)*arc;
      col+=green*(.23+.6*arc)*strip(r-3.28,.039);
      col+=green*.28*lines;
      col+=mint*strip(r-3.74,.037);
    }else if(r<4.33){
      col+=vec3(.0,.052,.025)+ice*.36*spec;
      col+=mint*strip(r-4.01,.041)+green*.6*strip(r-4.29,.023);
    }else if(r<4.6){
      col=mix(green,ice,.36+.62*arc)*(1.-.94*step);
    }else if(r<4.92){
      col+=vec3(.0,.028,.017)+mint*.17*rails(72.*u,.22)*(.44+spec);
      col+=ice*.88*strip(r-4.84,.023);
    }else if(r<5.57){
      col=mix(vec3(.001,.32,.065),vec3(.61,1.,.09),.17+.75*arc);
      col*=.88+.12*cos(22.*r);
      col*=1.-.95*step;
    }else{
      col+=vec3(.0,.14,.06)*wave+mint*.17*spec;
      col+=ice*.93*strip(r-5.82,.026);
      col+=green*.76*strip(r-5.95,.025);
    }
    col*=1.-.22*pixel;
    col*=.07+.93*power;
  `),0,2.5);
  // Directional green light wash with a white core along the trim.
  add(new THREE.PlaneGeometry(14.8,10.4),paint(`
    vec2 p=local.xy+vec2(0.,2.70);
    float r=length(p);
    float band=.13*exp(-2.8*abs(r-4.43))+.112*exp(-1.77*abs(r-5.38));
    band*=1.-smoothstep(6.12,7.35,r);
    col=vec3(.023,.88,.29)*band*power*smoothstep(-5.2,-4.9,local.y);
  `,true),0,5.2,-.085);

  // Bent LED wings recede towards the tips. The front silhouette is cut
  // into layered arrowheads on the outside, with chevrons flowing inward.
  const wing=paint(`
    float x=abs(local.x),y=local.y-3.25;
    float h=y+.23*max(0.,x-9.);
    float edge=1.56-.087*max(0.,x-9.);
    float d=edge-abs(h);
    float tail=15.42-x-.92*abs(h);
    if(d<0.||tail<0.)discard;
    float a=1.25*x+1.03*abs(h)+clock*.88;
    float k=rails(a,.094);
    float energy=.5+.5*cos(1.88*x+clock*1.22);
    col=vec3(.001,.021,.034)+vec3(.0,.073,.063)*energy;
    col+=green*(.128+.69*energy)*k*smoothstep(8.74,9.18,x);
    col+=green*.32*strip(d-.43,.11)+ice*.85*strip(d-.19,.027);
    col+=mint*.88*strip(min(d,tail)-.033,.026);
    col+=mint*.72*strip(tail-.21,.046);
    col*=1.-.26*rails(y*8.,.13);
    col*=.08+.92*power;
  `);
  for(const sign of [-1,1]){
    const geom=new THREE.BufferGeometry();
    const vertices=[];
    for(const x of [4.41,8.92,15.48]){
      for(const y of [0,5.2])vertices.push(sign*x,y,-.93-.29*Math.max(0,x-8.92));
    }
    geom.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geom.setIndex([0,2,1,1,2,3,2,4,3,3,4,5]);
    add(geom,wing);
  }

  // Chamfered custom letterforms. No font, external logo or image needed.
  const porcelain=basic(0xf2fff9),bevel=basic(0x3caa9c),edge=basic(0x091624);
  const path=points=>new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  const glyphs=[
    [[-.02,.65],[-.42,1.09],[-1.58,1.09],[-2.04,.63],[-2.04,-.61],[-1.58,-1.07],[-.38,-1.07],[-.02,-.69],[-.02,.15],[-1.12,.15],[-1.12,-.27],[-.58,-.27],[-.58,-.45],[-.74,-.59],[-1.31,-.59],[-1.48,-.40],[-1.48,.42],[-1.30,.61],[-.72,.61],[-.55,.44]],
    [[.21,1.09],[.79,1.09],[.79,.22],[1.52,1.09],[2.20,1.09],[1.26,.04],[2.17,-1.07],[1.46,-1.07],[.79,-.25],[.79,-1.07],[.21,-1.07]]
  ];
  for(const points of glyphs){
    const shape=path(points.map(([x,y])=>[x+.15*y,y]));
    // Dark lip separates the top of the K from the passing white highlights.
    add(new THREE.ExtrudeGeometry(shape,{depth:.055,bevelThickness:.015,bevelSize:.074,bevelSegments:1}),edge,0,4.65,-.35);
    add(new THREE.ExtrudeGeometry(shape,{depth:.13,bevelEnabled:false}),[porcelain,bevel],0,4.65,-.277);
  }

  const shields=new THREE.Group();
  group.add(shields);
  const blue=basic(0x145bee),indigo=basic(0x10299e),cyan=basic(0x69dbff);
  for(const x of [-7.8,7.8]){
    const crest=[[-1.15,1.03],[0,1.39],[1.15,1.03],[1.05,-.47],[.79,-.89],[0,-1.44],[-.79,-.89],[-1.05,-.47]];
    function layer(pts,scale,z,material){
      const shape=path(pts.map(([a,b])=>[a*scale,b*scale]));
      const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.033,bevelEnabled:false}),[material,bevel]);
      mesh.position.set(x,3.25,z-.033);shields.add(mesh);
    }
    layer(crest,1.10,-.16,edge);
    layer(crest,1.04,-.12,porcelain);
    layer(crest,.96,-.08,blue);
    layer([[0,1.39],[1.15,1.03],[1.05,-.47],[.79,-.89],[0,-1.44]],.96,-.04,indigo);
    for(const sign of [-1,1]){
      const winglet=[[.07,.25],[.87,.70],[.82,.35],[.22,.02],[.53,-.48],[.10,-.29]];
      layer(winglet.map(([a,b])=>[sign*a,b]),1,0,porcelain);
    }
    layer([[0,-.40],[.20,-.66],[0,-.94],[-.20,-.66]],1,.037,cyan);
  }
  const ramp=t=>{const a=Math.min(1,Math.max(0,t));return a*a*(3-2*a);};
  function update(s){
    clock.value=s-5.4;
    power.value=ramp((s-5.40)/.17);
    const show=ramp((s-11.84)/.22);
    shields.visible=show>0;
    shields.scale.set(1,.3+.7*show,1);
    shields.position.y=3.25*(1-shields.scale.y);
  }
  update.group=group;
  update(5.4);
  return update;
}
