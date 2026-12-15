import { CUT, REVEAL, ease, mix } from '../opening-stage2/camera.mjs';
import { framing4 } from './scene.mjs';

// The pitch lies in the XZ plane, with the 105 m axis along Z. The same
// off-axis pinhole projection drives both the 3D venue and the player layer.
function lens(C,shot,f,cx=C.cx,cy=C.cy){
  const {angle,distance,height,aim}=shot;
  const s=Math.sin(angle),c=Math.cos(angle);
  const tilt=Math.atan2(aim-height,distance),u=Math.sin(tilt),v=Math.cos(tilt);
  const eye=[distance*s,height,distance*c];
  function project(x,y,z) {
    const depth=distance-x*s-z*c, up=y-height;
    const d=depth*v+up*u, k=f/Math.max(.02,d);
    return [cx+(x*c-z*s)*k,cy-(up*v-depth*u)*k,d];
  }
  return {...C,shot,eye,project,f,cx,cy,horizon:cy+f*u/v};
}

function overview(C,view) {
  const {w,h,portrait}=C;
  let angle,distance,height,aim,f;
  if(view==='top'){
    // A tiny horizontal offset keeps the camera's vertical axis unambiguous.
    angle=portrait?0:Math.PI/2;
    distance=.001;height=140;aim=0;
    f=.89*height*Math.min(w/(portrait?68:105),h/(portrait?105:68));
  }else if(view==='circle'){
    angle=-.55;distance=17.4;height=7.3;aim=.05;
    f=Math.min(h*.99,w*.81);
  }else if(view==='bowl'){
    angle=-1.38;distance=59.4;height=27.8;aim=1.5;
    f=Math.min(h*.68,w*.68);
  }else throw Error('Unknown venue view');
  const fov=360/Math.PI*Math.atan(.5*h/f);
  return lens({...C,reveal:0,slide:0},{angle,distance,height,aim,fov},f,w/2,h/2);
}

export function venueCamera(w,h,t,path='A',side='left',view='arena'){
  const C=framing4(w,h,t,path,side);
  if(view!=='arena')return overview(C,view);
  t=C.t;
  if(t>=REVEAL)return C;
  const base=C.shot;
  if(path==='B' && t<CUT){
    const step=ease(0,CUT,t);
    return lens(C,{...base,distance:mix(4.65,3.6,step),height:mix(.24,.97,step),
      aim:mix(.81,.93,step)},C.f);
  }

  // Wide approach to the first step in A. B cuts at the second heel strike
  // and then pushes back in from a high view of the entire centre circle.
  const a=path==='A';
  if(a && t>=2.84)return C;
  const far=a?1-ease(0,1.42,t):1-ease(CUT,REVEAL,t);
  const retreat=a?ease(1.56,2.84,t):1;
  const near=mix(3.55,base.distance,retreat);
  const fov=mix(base.fov,47,far);
  // Interpolate log distance for a smooth change in apparent player scale.
  const distance=near*((a?25.7:28)/near)**far;
  const elevation=mix(Math.atan2(mix(.44,base.height,retreat),near),a?.405:.464,far);
  const height=distance*Math.tan(elevation);
  const aim=mix(mix(.895,base.aim,retreat),.6,far);
  const wideF=.5*h*Math.min(.945,w/h*1.05)/Math.tan(47*Math.PI/360);
  const f=mix(C.f,wideF,far);
  return lens(C,{angle:base.angle,distance,height,aim,fov},f);
}
