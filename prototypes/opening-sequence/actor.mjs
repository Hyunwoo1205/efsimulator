import { printUniform,sheetSize } from './printing.mjs';
import * as THREE from 'three';
import { expression, animateFace } from './expression.mjs';
import { deform } from '../opening-stage3/player.mjs';
import { ease, WIDE_AT } from './camera.mjs';
import { aisleJets } from './fountains.mjs';
import { aisleSpill } from './pitch.mjs';

// Bind-space detail stays attached to the material as the shirt flexes.
// Dark side panels, bright piping and the white print are independent.
function finish(name,positions,fabric,offset){
  const kit=/^(kit|sleeve|collar|sock)/.test(name);
  const cloth=kit||name==='shorts',shoe=name.startsWith('boot.');
  const skin=/^(leg|arm|hand|thumb|pinky|ring|index|middle|head|ear|neck|lip)/.test(name);
  for(let i=0;i<positions.length;i+=3){
    const x=Math.abs(positions[i]),y=positions[i+1],z=positions[i+2];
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

function surfaceBuffers(parts){
  const geometry=new THREE.BufferGeometry(),cache=[];
  const size=parts.reduce((n,p)=>n+p.positions.length,0);
  const rest=new Float32Array(size),regions=new Float32Array(size/3);
  const color=new Float32Array(size),fabric=new Float32Array(2*size),index=[];
  const points=new THREE.BufferAttribute(new Float32Array(size),3).setUsage(THREE.DynamicDrawUsage);
  const normals=new THREE.BufferAttribute(new Float32Array(size),3).setUsage(THREE.DynamicDrawUsage);
  let offset=0;
  for(const {rgb,name,positions,indices} of parts){
    rest.set(positions,offset);
    const region=['','head','hair','eye','kit','sleeve','sock','neck','lip','brow','ear','shorts','collar'].indexOf(name.split('.')[0]);
    regions.fill(region,offset/3,(offset+positions.length)/3);
    // Keep the GLB palette intact for card portraits and repeated construction.
    finish(name,positions,fabric,offset);
    for(let i=0;i<rgb.length;i++)color[offset+i]=rgb[i]/255;
    for(const j of indices)index.push(j+offset/3);
    offset+=rgb.length;
  }
  geometry.setAttribute('reference',new THREE.BufferAttribute(rest,3));
  geometry.setAttribute('surfaceID',new THREE.BufferAttribute(regions,1));
  const surface=new THREE.InterleavedBuffer(fabric,6);
  geometry.setAttribute('pattern',new THREE.InterleavedBufferAttribute(surface,3,0));
  geometry.setAttribute('finish',new THREE.InterleavedBufferAttribute(surface,3,3));
  geometry.setAttribute('position',points);geometry.setAttribute('normal',normals);
  geometry.setAttribute('color',new THREE.BufferAttribute(color,3));geometry.setIndex(index);
  function poseSurface(frame,m,state){
    let at=0,i=0;
    for(const part of deform({parts},frame,cache)){
      animateFace(part,parts[i++],m,state);
      points.array.set(part.positions,at);normals.array.set(part.normals,at);
      at+=part.positions.length;
    }
    points.needsUpdate=normals.needsUpdate=true;
  }
  return {geometry,poseSurface};
}

export function createActor(model){
  const skin=surfaceBuffers(model.parts);
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=sheetSize;
  const wardrobe=new THREE.CanvasTexture(sheet);
  wardrobe.flipY=false;
  wardrobe.anisotropy=4;
  const bone=name=>model.bones.findIndex(b=>b.name===name);
  const head=bone('head'),left=bone('hand.L'),right=bone('hand.R');
  const u={clock:{value:0},chin:{value:new THREE.Vector3()},
    leftHand:{value:new THREE.Vector3()},rightHand:{value:new THREE.Vector3()},gain:{value:new THREE.Vector3()},ball:{value:new THREE.Vector3()},
    key:{value:new THREE.Vector3()},spill:{value:0},wardrobe:{value:wardrobe},
    shirt:{value:new THREE.Vector3()},trim:{value:new THREE.Vector3()},sleeve:{value:new THREE.Vector3()},
    stockings:{value:new THREE.Vector3()},trunks:{value:new THREE.Vector3()},style:{value:0},sleeveInk:{value:0}};
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,vertexColors:true,uniforms:u,
    vertexShader:`
      attribute vec3 pattern,finish,reference;
      attribute float surfaceID;
      varying float region;varying vec3 rest,eye;
      varying vec3 P,N,albedo,tex,surface;
      void main(){
        rest=reference;region=surfaceID;
        N=normal;P=position;albedo=color;tex=pattern;surface=finish;
        eye=cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 P,N,albedo,tex,surface,rest,eye;
      varying float region;
      uniform vec3 gain,ball,key,chin,leftHand,rightHand;
      uniform float spill,clock,style,sleeveInk;
      uniform sampler2D wardrobe;
      uniform vec3 shirt,trim,sleeve,stockings,trunks;
      // Project in the rest pose, so the same ink moves with every fold.
      // Atlas coordinates are fixed even as the mesh turns or bends.
      vec3 uniformDye(float id,vec3 p){
        if(id==4.){
          vec2 uv=vec2(p.z<0.?768.-p.x:256.+p.x,1560.-p.y);
          vec3 c=texture2D(wardrobe,uv/1024.).rgb;
          return mix(shirt,c,smoothstep(3.,19.,abs(p.z)));
        }
        if(id==11.){
          vec3 c=trunks;
          if(p.z>35.)c=texture2D(wardrobe,vec2(256.+p.x,1680.-p.y)/1024.).rgb;
          if(style>0.){
            float outer=abs(p.x)+.09*abs(p.z);
            c=mix(c,shirt,smoothstep(192.,201.,outer));
            if((outer>197.&&outer<201.)||(p.y<697.&&p.y>690.))c=trim;
          }
          return c;
        }
        if(id==5.){
          vec3 c=sleeve;
          if(style==2.)c=p.x>0.?shirt:sleeve;
          if(sleeveInk>.5&&p.x>265.&&abs(p.z+6.)<67.&&abs(p.y-1385.)<31.){
            vec2 uv=vec2(768.-p.z-6.,828.+1385.-p.y);
            c=texture2D(wardrobe,uv/1024.).rgb;
          }
          if(style==3.)c=mix(shirt,sleeve,smoothstep(62.,69.,abs(p.z)));
          if(style>0.){
            if(p.y<1329.)c=shirt*.72;
            if(p.y>1315.&&p.y<1323.)c=trim;
            if(p.y>1430.&&abs(p.z+7.)<6.)c=trim;
          }
          return c;
        }
        if(id==6.){
          if(style>0.&&((p.y>415.&&p.y<422.)||(p.y>429.&&p.y<434.)))return trim;
          return stockings*(.89+.11*smoothstep(100.,291.,p.y));
        }
        if(style>0.&&p.y+34.*pow(max(0.,p.z/95.),7.)<1514.)return trim;
        return shirt*.78;
      }
      float ripple(float phase){
        return cos(phase)*(1.-smoothstep(1.1,3.25,fwidth(phase)));
      }
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.11369,.13787,.09987));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float noise2(vec2 p){
        vec2 cell=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),
          mix(hash(cell+vec2(0,1)),hash(cell+1.),f.x),f.y)-.5;
      }
      float spot(vec2 p,vec2 c,vec2 r){
        vec2 d=(p-c)/r;
        return exp(-dot(d,d));
      }
      void main(){
        vec3 n=normalize(N),v=normalize(eye-P);
        vec3 ink=albedo;
        float skin=surface.x,boot=surface.y,cloth=tex.z;
        vec2 xy=vec2(abs(rest.x),rest.y);
        vec2 uv=rest.xy+vec2(.46,.24)*rest.z;
        float grain=noise2(uv*565.)*(1.-smoothstep(.0013,.004,length(fwidth(uv))));
        float ao=surface.z;
        float satin=0.;
        float id=floor(region+.5);
        bool face=id==1.,hair=id==2.,eyes=id==3.;
        if(cloth>.5){
          ink=uniformDye(id,rest*1000.);
          // Diagonal stress folds along the waist and seam. Bend their normals
          // across the torso as the centre of pressure changes sides.
          float side=rest.x<0.?-1.:1.;
          float phase=clock*3.7+side*.85;
          float waist=spot(xy,vec2(.143,1.088),vec2(.075,.125));
          float a=tex.y+.31*xy.x+.004*sin(phase+xy.x*12.);
          float b=tex.y-.29*xy.x+.006*cos(phase*.67+xy.x*19.);
          float creases=.58*ripple(127.*a)+.36*ripple(180.*b)+.18*ripple(272.*a);
          float sleeve=id==5.?1.:0.;
          float sock=id==6.?1.:0.;
          float fold=waist*creases+.24*sleeve*ripple(146.*b);
          float yoke=tex.x+.04*ripple(tex.y*14.);
          float knit=.027*ripple(695.*tex.x)*ripple(1098.*tex.y)+.018*ripple(408.*yoke)
                    +sock*(.048*ripple(646.*tex.x)+.029*ripple(276.*a));
          ink*=1.+.12*fold+knit+.035*grain;
          n=normalize(n+vec3(.061*side,.20,.08)*fold);
          satin=.012+.015*knit;
          float hands=min(length(P-leftHand),length(P-rightHand));
          ao*=.66+.34*smoothstep(.036,.123,hands);
          if(id==4.){
            ao*=1.-.24*spot(xy,vec2(.204,1.326),vec2(.045,.096));
            ao*=1.-.13*spot(xy,vec2(.046,1.428),vec2(.072,.057));
          }
        }
        if(skin>.5){
          ink*=vec3(1.01,.976,.954)*(1.+.040*grain+.027*noise2(uv*69.));
          if(face&&rest.z>.02){
            float jaw=(1.-smoothstep(1.615,1.664,rest.y-.30*xy.x))*smoothstep(.02,.066,rest.z);
            float beard=jaw*(1.-spot(xy,vec2(.0,1.625),vec2(.031,.014)));
            ink*=1.+beard*(.105*grain-.058);
            ink*=1.-.19*spot(xy,vec2(.024,1.744),vec2(.064,.014));
            ink*=1.-.14*spot(xy,vec2(.013,1.646),vec2(.011,.005));
            satin=.036+.057*spot(xy,vec2(.0,1.67),vec2(.016,.03));
          }
          if(id==7.)ao*=.76+.24*smoothstep(.031,.126,length(chin-P));
        }
        if(hair){
          float grainAngle=rest.x-.34*rest.y-.31*rest.z;
          float strands=.15*ripple(817.*grainAngle)+.17*ripple(1389.*grainAngle+5.*sin(113.*rest.z));
          ink*=.82+strands+.25*grain;
          satin=.025+.042*strands;
        }
        if(boot>.5){
          float rib=ripple(471.*rest.z+27.*sin(15.*rest.x));
          ink*=.95+.032*rib+.023*grain;
          satin=.085;
        }
        float k=dot(n,key);
        float floorShade=smoothstep(.0,.116,P.y);
        float faceLight=face?1.:0.;
        float wrap=.105+.26*skin;
        float lambert=max(0.,(k+wrap)/(1.+wrap));
        float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
        float back=max(0.,dot(n,normalize(vec3(.79,.45,-.68))));
        float sideLight=max(0.,dot(n,normalize(vec3(-.77,.31,-.6))));
        float gate=max(0.,dot(n,normalize(vec3(.28,.30,.93))));
        vec3 incoming=ball-P;
        float depth=dot(key,incoming);
        float penumbra=length(incoming-key*depth);
        float shadow=smoothstep(0.,.10,depth)*(1.-smoothstep(.065,.14+.09*max(0.,depth),penumbra));
        float keyPower=gain.x*(1.-.78*shadow);
        vec3 sky=mix(vec3(.14,.194,.211),vec3(.35,.38,.47),n.y*.5+.5);
        vec3 fill=sky*(.53+.35*gain.x);
        vec3 keyColor=vec3(1.,.94,.89);
        vec3 illumination=fill+keyColor*lambert*keyPower*(.85+.045*skin);
        illumination+=vec3(.112,.31,.239)*gate*(1.-.7*gain.x)*(1.-.58*skin);
        illumination+=vec3(.088,.22,.39)*back+vec3(.098,.24,.27)*sideLight;
        illumination+=vec3(.19,.34,.35)*exp(-5.9*abs(P.y-gain.z));
        // Warm cheek and ear terminators. Keep the shadow side of the face
        // perceptible against an unlit stadium without tinting it green.
        illumination+=vec3(.16,.054,.019)*skin*exp(-6.*k*k)*keyPower;
        illumination+=vec3(.103,.078,.061)*faceLight;
        // Soft fill from the opposite stand reaches the ear and cheek on
        // the unlit side. Keep a soft roll-off across the lip contours.
        if(face||id==8.||id==7.||id==10.){
          illumination+=vec3(.33,.238,.188)*max(0.,n.x)*gain.x;
        }
        // A soft rear lamp catches the shirt lettering before the ground insert.
        float entry=1.-smoothstep(5.14,6.59,clock);
        illumination+=vec3(.38,.34,.30)*entry*max(0.,-n.z);
        // A soft box above the print table balances the rear inspection.
        if(gain.z < -1.9)illumination+=vec3(.58,.43,.29)*max(0.,-n.z);
        vec3 col=ink*illumination*ao;
        float halfDot=max(0.,dot(n,normalize(key+v)));
        float sheen=pow(halfDot,32.+boot*31.+skin*28.)*(.026+satin+.018*skin);
        col+=keyColor*sheen*keyPower*ao;
        vec3 rim=vec3(.22,.82,.64)*(.27+back+gate*.54)+vec3(.39,.61,.94)*sideLight;
        col+=rim*gain.y*(edge*(.55-.21*skin)+cloth*.030);
        // A second, grazing bank separates the outline of the neck, hair and
        // skin from the bowl. Leave the midtones warm and keep the eyes clear.
        float kick=pow(max(0.,dot(n,normalize(vec3(.93,.42,-.14)))),4.);
        col+=vec3(.23,.48,.67)*kick*(.22+.50*edge)*(skin+(hair?.86:0.))*gain.x;
        if(id==7.)col+=vec3(.052,.039,.03)*max(0.,n.z);
        if(hair)col+=vec3(.063,.089,.098)*pow(halfDot,10.);
        vec3 bounce=mix(vec3(.27,.10,.63),vec3(.55,.032,.33),smoothstep(-.62,.48,n.z));
        bounce+=vec3(.05,.52,.72)*max(0.,-n.y);
        col+=bounce*spill*abs(n.x)*(.18+.74*edge);
        if(eyes){
          col=mix(col,albedo,albedo.g>.92?.95:.41);
          if(albedo.g<.92)col*=.84;
        }
        col*=.38+.62*floorShade;
        float shoulder=.68-.068*skin;
        vec3 hot=max(col-shoulder,vec3(0.));
        gl_FragColor=vec4(min(col,vec3(shoulder))+hot/(1.+hot*3.64),1.);
      }
      `
  });
  const player=new THREE.Mesh(skin.geometry,material);
  player.frustumCulled=false;
  const dye=(uniform,hex)=>uniform.value.fromArray([1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
  function select(profile,art){
    const {kit:k}=profile;
    printUniform(sheet,profile,art);
    u.sleeveInk.value=art?.sleeve?1:0;
    wardrobe.needsUpdate=true;
    const split=k.pattern==='blau'||k.pattern==='split';
    const striped=['stripes','thin','hoops'].includes(k.pattern);
    u.style.value=k.pattern==='plain'?0:split?2:striped?3:1;
    dye(u.shirt,k.main);
    dye(u.trim,k.accent);
    dye(u.sleeve,k.pattern==='sleeves'||striped||split?k.second:k.main);
    dye(u.stockings,k.socks);
    dye(u.trunks,k.shorts);
  }
  function update(frame,s,ball,inspect=false){
    const state=expression(s);
    u.clock.value=s;
    u.leftHand.value.fromArray(frame.points[left]);
    u.rightHand.value.fromArray(frame.points[right]);
    const m=frame.skin[head];
    const locate=k=>m[k+1]*1.585+m[k+2]*.063+m[k+3];
    u.chin.value.set(locate(0),locate(4),locate(8));
    skin.poseSurface(frame,m,state);
    const walk=ease(3.08,5.8,s),foot=ease(8.55,8.96,s)*(1-ease(WIDE_AT-.44,WIDE_AT+.25,s));
    const kick=ease(13.96,14.46,s),hero=ease(16.79,17.73,s);
    const centre=ease(12.16,12.72,s)*(1-kick);
    u.gain.value.set(.075+.17*walk+.55*foot+.44*centre+.54*kick+.035*hero,1.1-.22*foot-.38*kick+.09*hero,
      s<6.89?2.48-3.08*ease(3.33,6.65,s):.94-1.69*ease(8.68,10.27,s)+3.15*ease(12.16,13.56,s)-3.1*ease(16.99,18,s));
    let spill=0;
    if(s<6.89)for(const row of aisleJets){
      const d=frame.points[1][2]-row[0];
      spill+=aisleSpill(s,row)/(1.+1.5*d*d);
    }
    u.spill.value=Math.min(spill*.64,1.);
    u.key.value.set(-.61-.03*hero,.71-.09*hero,.64+.01*hero).normalize();
    if(inspect){
      u.gain.value.set(.87,.90,-2);
      u.spill.value=0;
      u.key.value.set(-.41,.54,.84).normalize();
    }
    if(ball&&s>=8.66)u.ball.value.fromArray(ball);
    else u.ball.value.set(0,-8,0);
  }
  return {player,update,select};
}
