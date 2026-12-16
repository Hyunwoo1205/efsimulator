import { drawMark } from './marks.mjs';
import * as THREE from 'three';
import { positionLabel, positionWord } from './position-glyphs.mjs';

// Studio XI stage in metres. The two shield centres anchor the wide view.
export function createArch(scene,marks=new Map()){
  const group=new THREE.Group();
  group.name='Studio XI / gate';
  group.position.z=8;
  group.rotation.y=Math.PI;
  scene.add(group);
  const clock={value:0},power={value:0},wide={value:0},opacity={value:1};
  function add(geometry,material,x=0,y=0,z=0){
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);group.add(mesh);return mesh;
  }
  const basic=color=>new THREE.MeshBasicMaterial({color,toneMapped:false,transparent:true});
  const metal=0x152231;
  const paint=(fragment,glow=false)=>new THREE.ShaderMaterial({
    uniforms:{clock,power,wide,opacity},side:THREE.DoubleSide,toneMapped:false,
    transparent:true,forceSinglePass:true,depthWrite:!glow,blending:glow?THREE.AdditiveBlending:THREE.NormalBlending,
    vertexShader:`
      varying vec3 local;
      void main(){
        local=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 local;
      uniform float clock,power,wide,opacity;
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
        gl_FragColor=vec4(max(col,vec3(0.)),opacity);
        ${glow?'':'#include <colorspace_fragment>'}
      }`
  });

  // Each row of the cross section is swept around the same centre. A deep
  // recessed screen, beveled lips and a flared mouth produce real parallax.
  const section=[
    [0,-6.8],[2.48,-6.8],[2.63,-4.9],[2.78,-3.35],[3.2,-1.84],
    [3.44,-1.79],[3.92,-.64],[4.13,-.63],
    [4.33,-.31],[4.53,-.29],[4.60,-.12],[4.92,-.12],
    [5.03,-.26],[5.57,-.26],[5.79,-.55],[5.93,-.55],
    [6.00,-.63],[6.00,-1.90]
  ];
  const portal=new THREE.LatheGeometry(section.map(([x,y])=>new THREE.Vector2(x,y)),180);
  portal.rotateX(Math.PI/2);
  add(portal,paint(`
    if(local.y< -2.49)discard;
    float r=length(local.xy),angle=atan(local.y,local.x),u=angle/6.2831853;
    float wave=.5+.5*cos(angle*4.-clock*1.61);
    float arc=smoothstep(.18,.96,wave);
    float rib=rails(36.*u,.044);
    float lines=rails(96.*u,.088);
    float spec=pow(.5+.5*sin(angle*7.-.65*clock),5.);
    // Two moving banks of reflected light slide across the machined lips.
    float sheen=pow(.5+.5*cos(2.*angle+clock*2.24),9.);
    float radial=pow(.5+.5*cos(angle*3.-clock*1.63),16.);
    float ignition=smoothstep(.03,.36,power-.48*max(0.,local.y/max(.001,r)));
    col=vec3(.001,.004,.008)+vec3(.003,.008,.011)*wave;
    if(r<3.20){
      // Ribbed tunnel recedes more than six metres behind the letter faces.
      float dist=max(0.,-local.z-1.84);
      float rail=rails(dist*.96,.037)*smoothstep(2.46,2.52,r);
      float wash=exp(-.53*dist);
      col*=.2;
      col+=vec3(.001,.036,.034)*pow(r/3.2,4.);
      col+=wash*(vec3(.001,.025,.021)*lines+mint*.15*rail);
      col+=green*.47*strip(r-3.15,.018);
      col+=vec3(.009,.072,.05)*exp(-abs(local.y+2.18)*1.8);
    }else if(r<3.92){
      col+=vec3(.003,.017,.017)+vec3(.02,.12,.085)*arc;
      col+=green*(.27+.59*arc)*strip(r-3.28,.051);
      col+=green*(.06+.27*sheen)*lines;
      col+=mint*strip(r-3.74,.04);
    }else if(r<4.33){
      col+=vec3(.012,.038,.04)+ice*(.26*spec+.5*sheen)*(.4+.6*cos(r*31.));
      col+=mint*.8*strip(r-4.01,.041)+green*.6*strip(r-4.29,.023);
    }else if(r<4.6){
      col=mix(green,ice,.12+.61*arc+.23*wide)*(1.-.96*rib)*(.64+.48*radial);
    }else if(r<4.92){
      col+=vec3(.002,.017,.019)+mint*.14*rails(72.*u,.18)*(.24+spec);
      col+=ice*.74*strip(r-4.84,.024);
    }else if(r<5.57){
      col=mix(vec3(.001,.08,.025),vec3(.13,.78,.08),.13+.72*arc);
      col+=mint*.35*radial;
      col*=(.75+.25*cos(22.*r))*(1.-.98*rib)*(1.-.19*rails(146.*u,.119));
    }else{
      col+=vec3(.001,.038,.026)*wave+mint*.13*spec;
      col+=ice*.84*strip(r-5.82,.029+.043*wide);
      col+=green*.68*strip(r-5.95,.025);
    }
    // Preserve a luminous rim inside a darker shell as the camera approaches.
    // On the pullback the gate occupies much less of the sensor.
    float trim=strip(r-4.33,.024)+strip(r-3.28,.028)+strip(r-5.95,.021);
    col*=mix(.125+.16*trim,1.03,wide);
    col*=1.-.18*rails(local.y*9.,.11);
    col*=.018+.982*ignition;
  `),0,2.5);
  // Directional green light wash with a white core along the trim.
  add(new THREE.PlaneGeometry(14.8,10.4),paint(`
    vec2 p=local.xy+vec2(0.,2.70);
    float r=length(p);
    float band=.29*exp(-3.9*abs(r-4.43))+.18*exp(-1.75*abs(r-5.38));
    float hot=pow(.5+.5*cos(2.*atan(p.y,p.x)+clock*2.24),21.);
    band+=hot*.47*exp(-2.4*abs(r-4.01));
    band+=.09*exp(-2.*abs(r-3.45));
    band*=1.-smoothstep(6.12,7.35,r);
    col=vec3(.023,.88,.29)*band*power*smoothstep(-5.2,-4.9,local.y)*mix(.26,.88,wide);
  `,true),0,5.2,-.085).renderOrder=1;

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
    col+=green*.32*strip(d-.43,.11)+ice*.85*strip(d-.19,.027+.034*wide);
    col+=mint*.88*strip(min(d,tail)-.033,.026);
    col+=mint*.72*strip(tail-.21,.046);
    col*=1.-.26*rails(y*8.,.13);
    col*=(.08+.92*power)*mix(.17,1.04,wide);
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
  const porcelain=paint(`
    float roll=.5+.5*cos(local.x*.028+local.y*.016-clock*2.2);
    float sweep=pow(roll,8.);
    vec3 base=mix(vec3(.29,.42,.47),vec3(.95,1.,1.),smoothstep(-52.,17.,local.y));
    col=(base+vec3(.36,.44,.45)*sweep)*(.003+.997*smoothstep(.35,.92,power));
    col*=mix(.49,1.,wide);
  `),bevel=basic(0x337870),edge=basic(metal);
  const path=points=>new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  // Build the geometry once per character. A change of player reuses
  // the same three slots, face materials and bevels for the next word.
  const font=new Map();
  function character({key,outline,holes}){
    if(!font.has(key)){
      const slant=points=>path(points.map(([x,y])=>[x+.15*(y-50),y-50]));
      const shape=slant(outline);
      for(const hole of holes)shape.holes.push(slant(hole));
      font.set(key,{
        border:new THREE.ExtrudeGeometry(shape,{depth:.055,bevelThickness:.015,bevelSize:2.1,bevelSegments:1}),
        face:new THREE.ExtrudeGeometry(shape,{depth:.13,bevelEnabled:false})
      });
    }
    return font.get(key);
  }
  const slots=[];
  let active;
  function setPosition(position){
    const label=positionLabel(position);
    if(active===label)return;
    const {letters,y,scaleX,scaleY}=positionWord(label);
    for(let i=0;i<letters.length;i++){
      const letter=letters[i],{border,face}=character(letter);
      if(!slots[i])slots.push([add(border,edge,0,0,-.35),add(face,[porcelain,bevel],0,0,-.277)]);
      for(const [part,mesh] of slots[i].entries()){
        mesh.geometry=part?face:border;
        mesh.position.x=letter.x;mesh.position.y=y;
        mesh.scale.set(scaleX,scaleY,1);
        mesh.visible=true;
      }
    }
    if(letters.length===2&&slots[2])for(const mesh of slots[2])mesh.visible=false;
    active=label;
  }

  // Both screens share one small crest texture. Update its pixels only
  // on a change of club. An unbranded kit leaves the LED arrows visible.
  const shields=new THREE.Group();
  group.add(shields);
  const badge=document.createElement('canvas');
  badge.width=badge.height=320;
  const ctx=badge.getContext('2d'),map=new THREE.CanvasTexture(badge);
  map.colorSpace=THREE.SRGBColorSpace;
  const screen=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  const panel=new THREE.PlaneGeometry(3.34,3.34);
  for(const x of [-7.8,7.8]){
    const image=new THREE.Mesh(panel,screen);
    image.position.set(x,3.25,.04);
    image.renderOrder=2;
    shields.add(image);
  }
  let logo;
  function selectCrest(art){
    if(logo===art)return;
    logo=art;
    if(!art)return;
    ctx.clearRect(0,0,320,320);
    ctx.save();
    ctx.shadowColor='#001427';ctx.shadowBlur=16;ctx.shadowOffsetY=4;
    ctx.fillStyle='#04121de0';ctx.beginPath();ctx.arc(160,160,151,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#abffe3';ctx.lineWidth=3;ctx.stroke();
    ctx.shadowColor='#dfffee88';ctx.shadowBlur=9;ctx.shadowOffsetY=0;
    drawMark(ctx,art,'crest',160,160,245,245);
    ctx.restore();
    map.needsUpdate=true;
  }
  const ramp=t=>{const a=Math.min(1,Math.max(0,t));return a*a*(3-2*a);};
  function update(s,profile=null){
    setPosition(profile?.position);
    selectCrest(marks.get(profile?.kit?.id));
    // Use the opposite end during the action. Relocate only while the
    // isolated ball occupies the frame, never during the continuous dolly.
    const front=s>=8.66;
    group.position.z=front?-8:8;
    group.rotation.y=front?0:Math.PI;
    opacity.value=1-ramp((s-13.93)/.35);
    for(const m of [screen,bevel,edge])m.opacity=opacity.value;
    clock.value=s-3;
    power.value=front?.05+.95*ramp((s-10.55)/1.47):ramp((s-3.04)/1.18);
    wide.value=ramp((s-11.42)/.82);
    bevel.color.setHex(0x337870).multiplyScalar(.06+.94*power.value);
    edge.color.setHex(metal).multiplyScalar(.14+.86*power.value);
    const show=ramp((s-11.76)/.36);
    shields.visible=!!logo&&show>0;
    shields.scale.set(1,show,1);
    shields.position.y=3.25*(1-shields.scale.y);
  }
  update.group=group;
  update(3);
  return update;
}
