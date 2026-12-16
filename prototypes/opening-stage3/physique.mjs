// Rest-pose tailoring in millimetres, before computing normals and weights.
// The proportions are an artistic fit to the supplied view, not body scans.
function ramp(a,b,y){
  const t=Math.max(0,Math.min(1,(y-a)/(b-a)));
  return t*t*(3-2*t);
}

export function shapeAthlete(name,positions,profile){
  if(profile?.id!=='yamal')return;
  const region=name.split('.')[0];
  for(let i=0;i<positions.length;i+=3){
    const x=positions[i],y=positions[i+1],z=positions[i+2],sign=x<0?-1:1;
    let cx=0,cz=0,width,depth;
    switch(region){
      case 'print': case 'kit': case 'collar': {
        // Keep the waist under both palms and the original neck opening.
        // Graphics follow exactly the same field as the shirt beneath.
        const ribs=ramp(1110,1290,y)*ramp(1510,1380,y);
        width=.102*ribs;
        depth=.135*ribs;
        break;
      }
      case 'arm': case 'sleeve': {
        // Draw the fabric and skin towards the local arm axis, leaving
        // the wrist and the upper cap where the ball rebounds unchanged.
        const below=Math.max(0,1196-y),above=Math.max(0,y-1196);
        cx=sign*(312+.15*below-.17*above-.00047*above*above);
        cz=-8-sign*12+(65+sign*12)*below/252;
        const forearm=ramp(975,1080,y),upper=ramp(1180,1270,y);
        width=(.106*forearm+.052*upper)*ramp(1460,1350,y);
        depth=width*1.08;
        break;
      }
      case 'leg': case 'sock': case 'shorts': {
        // Taper around each leg without moving the knees or ankles.
        // Return to a common axis before the two shorts panels meet.
        const below=Math.max(0,512-y),above=Math.max(0,y-512);
        const separate=ramp(815,735,y);
        cx=sign*(156+.09*below-.15*above)*separate;
        const knee=sign>0?3:84,ankle=sign>0?-56:52;
        cz=(knee+(ankle-knee)*ramp(512,210,y)-.118*above)*separate;
        width=(.089*ramp(115,302,y)+.018*ramp(545,640,y))*ramp(978,768,y);
        depth=width*.90;
        break;
      }
      default:return;
    }
    positions[i]=x-(x-cx)*width;
    positions[i+2]=z-(z-cz)*depth;
  }
}
