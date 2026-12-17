import * as THREE from 'three';
import { ease, START, standardLens, standardTime } from './camera.mjs';
import { stageTints } from './stage.mjs';

// The empty arena shares the stadium but has its own midfield projection.
// The foreground card lives outside WebGL for both Standard and Trend.
export function createEmptyStage(scene,stadium){
  const group=new THREE.Group();
  scene.add(group);
  const clock={value:0},rise={value:0},pulse={value:0};
  const lights=stageTints('beam','flare','grassA','grassB','distanceTint');
  function surface(width,height,fragmentShader,glow=false){
    const material=new THREE.ShaderMaterial({
      uniforms:{clock,rise,pulse,...lights.uniforms},side:THREE.DoubleSide,forceSinglePass:true,
      transparent:glow,depthWrite:!glow,blending:glow?THREE.AdditiveBlending:THREE.NormalBlending,
      vertexShader:`
        varying vec2 p;
        void main(){
          p=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 p;
        uniform float clock,rise,pulse;
        uniform vec3 beam,flare,grassA,grassB,distanceTint;
        ${fragmentShader}`
    });
    const surface=new THREE.Mesh(new THREE.PlaneGeometry(width,height),material);
    group.add(surface);
    return surface;
  }

  // Project a light chase directly onto the pitch. Its radius is in metres,
  // so the camera sees a receding ellipse as it lowers to the touchline.
  const floor=surface(81,115,`
    float stripe(float d,float r){
      float aa=max(.002,.48*fwidth(d));
      return (1.-smoothstep(r-aa,r+aa,abs(d)))*min(1.,r/aa);
    }
    void main(){
      float r=length(p),angle=atan(p.y,p.x);
      float fine=fract(52.982*fract(dot(floor(p*31.),vec2(.067,.0058))));
      float grain=mix(fine,.5,smoothstep(.04,.22,fwidth(p.y)));
      float mow=smoothstep(-.04,.04,sin(p.y*.5984));
      float marks=max(stripe(p.y,.055),stripe(r-9.09,.055));
      vec3 grass=mix(grassA,grassB,mow);
      grass=mix(grass,flare*.29,marks)*(.85+.28*grain);
      float bank=.5+.5*cos(3.*angle+clock*1.63);
      float pool=exp(-r*r*.09);
      float ring=stripe(r-3.38,.042)+.39*stripe(r-3.61,.023);
      float rim=exp(-7.*abs(r-3.38))*(.31+.33*grain);
      float front=exp(-2.2*abs(r-(1.85+6.3*clock)))*(1.-smoothstep(.7,2.1,clock));
      vec3 col=grass*(.55+rise*.5+pool*.9);
      col+=beam*(rim+.45*front)*(.3+.7*rise);
      col+=mix(beam,flare,bank)*ring*(.31+.66*bank)*rise;
      col+=flare*pool*(.17+.26*pulse)*rise;
      // The backlights meet the turf at z=2.6. Widen their broken
      // reflections toward the viewer to join the haze at ground level.
      vec2 lamp=vec2(abs(p.x)-4.15,p.y+2.6);
      float spot=exp(-1.6*lamp.x*lamp.x-.32*lamp.y*lamp.y);
      float streak=exp(-12.*lamp.x*lamp.x-.066*lamp.y*lamp.y);
      col+=mix(beam,flare,.48)*rise*(.65+.6*grain)*(.5*spot+.38*streak);
      gl_FragColor=vec4(mix(col,distanceTint,smoothstep(5.,57.,r)*.78),1.);
    }`);
  floor.rotation.x=-Math.PI/2;

  // Luminous haze behind the card and two pairs of sweeping uplights.
  const haze=surface(32,18,`
    void main(){
      float h=p.y+9.,x=abs(p.x);
      float v=h/18.;
      float width=.14+h*.155;
      float path=x-4.15-h*(.39+.19*sin(.95*clock));
      float cone=exp(-2.9*pow(abs(path)/width,2.));
      float shaft=exp(-4.*pow(abs(x-7.8+h*(.54-.13*cos(clock)))/width,2.));
      vec2 lamp=vec2(x-4.15,h-.04);
      float glow=exp(-dot(lamp,lamp)*1.5)+1.4*exp(-dot(lamp,lamp)*31.);
      vec2 d=vec2(x,h-2.65);
      float halo=exp(-dot(d,d)*.095);
      float lateral=exp(-h*.56-x*.11)*smoothstep(0.,.45,h);
      vec3 col=flare*(glow+shaft*.23)+beam*(cone*.36+.22*lateral);
      col*=rise*(1.-smoothstep(.17,.96,v))*(1.-smoothstep(13.,16.,x));
      col+=mix(flare,beam,.56)*halo*(.17+.38*pulse)*rise*smoothstep(0.,.75,h);
      gl_FragColor=vec4(col,1.);
    }`,true);
  haze.position.set(0,9,2.6);

  function update(s,trend=false){
    const t=standardTime(s);
    // Stay within the stadium's uninterrupted 3–6.89 second cue. This
    // avoids the cut to a dark studio used by the special-card sequence.
    lights.select(trend);
    stadium(START+.56+.75*t,trend);
    clock.value=t;
    rise.value=.14+.86*ease(0,.95,t);
    pulse.value=ease(.54,1.13,t)*(1-ease(1.13,1.98,t));
    return standardLens(s);
  }
  return {group,update};
}
