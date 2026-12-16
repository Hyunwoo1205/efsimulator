// Small, deterministic colour samples from an sRGB ImageData. This module
// never fetches an image and does not need a DOM or an image decoder.
const channel=Array.from({length:256},(_,i)=>{
  const c=i/255;
  return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
});

function oklab([red,green,blue]){
  const r=channel[red],g=channel[green],b=channel[blue];
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,
    1.9779984951*l-2.428592205*m+.4505937099*s,
    .0259040371*l+.7827717662*m-.808675766*s];
}

const parse=hex=>typeof hex==='string'&&/^#[\da-f]{6}$/i.test(hex)
  ?oklab([1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))):null;
const distance=(a,b,light=1)=>((a[0]-b[0])*light)**2+(a[1]-b[1])**2+(a[2]-b[2])**2;

// Keep the palette order for ties. Unknown data cannot select a shirt.
export function nearestShirt(hex,hexPalette){
  const colour=parse(hex);
  if(!colour||!Array.isArray(hexPalette))return null;
  let result=null,best=Infinity;
  for(const candidate of hexPalette){
    const target=parse(candidate);
    if(!target)continue;
    const delta=distance(colour,target);
    if(delta<best){best=delta;result=candidate;}
  }
  return result;
}

// Approximate the dominant cloth colour. Portrait crops, off-centre
// players, tan cloth and nearly even stripes can be ambiguous. Supply
// a tighter [left,top,width,height] in 0..1 for these.
// Explicit crops take priority over the automatic border and skin checks.
export function sampleShirt(image,box=null){
  const {data,width,height}=image??{};
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||
    !data||data.length!==width*height*4)return null;
  // T034 places the OVR and position above the torso and the name around
  // y=267 on a 340-high card. Avoid those labels and the decorative frame.
  const rect=box??[.29,.345,.47,.355];
  if(!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isFinite))return null;
  const [x,y,w,h]=rect;
  if(x<0||y<0||w<=0||h<=0||x+w>1+1e-9||y+h>1+1e-9)return null;
  const cols=Math.min(40,Math.floor(w*width)),rows=Math.min(40,Math.floor(h*height));
  if(cols<3||rows<3)return null;

  // Vote by area, never by brightness or saturation. Uniform white and
  // black kits should win over a small, brightly coloured crest or number.
  const groups=new Map();
  let coverage=0;
  function vote(u,v,weight,border){
    const offset=4*(Math.floor(v*height)*width+Math.floor(u*width));
    if(data[offset+3]<160)return;
    const rgb=[data[offset],data[offset+1],data[offset+2]];
    const [r,g,b]=rgb;
    if(!border){
      // Reduce the influence of exposed forearms and the lower face.
      const warm=r>g+12&&g>b+3&&g>.45*r&&g<.9*r&&b>.46*g&&b<.84*r;
      if(!box&&warm)weight*=.09;
      coverage+=weight;
    }
    // Coarse bins bound the work even for high-resolution screenshots.
    const key=(r>>4)*256+(g>>4)*16+(b>>4);
    if(!groups.has(key))groups.set(key,{sum:[0,0,0],votes:0,edge:0});
    const group=groups.get(key);
    if(border){group.edge++;return;}
    for(let k=0;k<3;k++)group.sum[k]+=weight*rgb[k];
    group.votes+=weight;
  }
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const u=(i+.5)/cols,v=(j+.5)/rows;
    vote(x+w*u,y+h*v,box?1:1-.44*((u-.5)**2+(v-.5)**2),false);
  }
  const size=cols*rows;
  if(coverage<Math.max(5,.105*size))return null;
  if(!box)for(let j=0;j<rows;j++){
    const v=y+h*(j+.5)/rows;
    for(const u of [.09,.17,.84,.92])vote(u,v,1,true);
  }

  const bins=[];
  for(const bin of groups.values())if(bin.votes){
    bin.lab=oklab(bin.sum.map(v=>Math.round(v/bin.votes)));
    bins.push(bin);
  }
  // Merge nearby shades of the same fabric. Allow more variation along
  // the lightness axis so a fold or a patch of shade keeps its vote.
  let best=0,chosen=null;
  for(const centre of bins){
    let area=0,edge=0;
    const sum=[0,0,0];
    for(const bin of bins){
      const k=1-distance(centre.lab,bin.lab,.54)/(.084**2);
      if(k<=0)continue;
      area+=k*bin.votes;
      edge+=k*bin.edge;
      for(let i=0;i<3;i++)sum[i]+=k*bin.sum[i];
    }
    // Four matching margin samples per row reduce the score fivefold.
    const score=area/(1+edge/rows);
    if(area>=.075*size&&score>best){
      best=score;
      chosen=sum.map(c=>Math.round(c/area));
    }
  }
  return chosen?'#'+chosen.map(v=>v.toString(16).padStart(2,'0')).join(''):null;
}
