import { pose, deform } from '../opening-stage3/player.mjs';
import { orbit, raster } from '../opening-stage3/render.mjs';
import { halo } from '../opening-stage2/arena.mjs';
import { sample } from './timeline.mjs';

function path(g,inset){
  const k=inset,b=1020-k,r=720-k,n=34;
  g.beginPath();
  g.moveTo(k+n,k);g.lineTo(r,k);g.lineTo(r,b-n);g.lineTo(r-n,b);
  g.lineTo(k,b);g.lineTo(k,k+n);g.closePath();
}

function gradient(g,end,stops){
  const fill=g.createLinearGradient(...end);
  stops.forEach(([step,c])=>fill.addColorStop(step,c));
  return fill;
}

// Keep high contrast against both white and dark shirts. The portrait
// study uses the kit palette without changing the actual draw grade.
function colours(palette,kit){
  if(!kit)return palette;
  const tint=(hex,target,weight)=>'#'+[1,3,5].map(i=>
    Math.round(parseInt(hex.slice(i,i+2),16)*(1-weight)+target*weight).toString(16).padStart(2,'0')).join('');
  return {accent:tint(kit.accent,255,.57),warm:kit.second,ink:tint(kit.main,9,.56)};
}

function caption(g,name){
  g.fillStyle='#ffffff';g.font='italic 900 108px Arial,sans-serif';
  if(g.measureText(name).width<=1010){
    g.fillText(name,42,905,622);return;
  }
  // Prefer a word boundary near the middle. A long unspaced name can
  // still wrap at a grapheme boundary without splitting a surrogate pair.
  const chars=typeof Intl.Segmenter==='function'
    ?Array.from(new Intl.Segmenter().segment(name),p=>p.segment):Array.from(name);
  const centre=Math.floor(chars.length/2);
  let cut=centre;
  for(let i=0;i<=Math.floor(chars.length/4);i++){
    if(chars[centre+i]===' '){cut=centre+i;break;}
    if(chars[centre-i]===' '){cut=centre-i;break;}
  }
  g.font='italic 900 58px Arial,sans-serif';
  g.fillText(chars.slice(0,cut).join(''),48,854,616);
  g.fillText(chars.slice(cut).join('').trimStart(),48,917,616);
}

function print(makeCanvas,model,palette,portrait,profile,crest){
  const {accent,warm,ink}=colours(palette,profile?.kit);
  const canvas=makeCanvas(720,1020),g=canvas.getContext('2d');
  const foil=gradient(g,[0,0,580,1020],[[0,'#fffde6'],[.19,accent],[.38,ink],[.54,'#fffdeb'],[.76,warm],[1,accent]]);
  path(g,0);g.fillStyle=foil;g.fill();
  path(g,8);g.clip();
  g.fillStyle=gradient(g,[0,0,720,800],[[0,'#050b19'],[.5,ink],[1,'#061022']]);
  g.fillRect(0,0,720,1020);
  halo(g,454,366,519,warm,.94);
  g.save();g.translate(448,373);g.rotate(-.35);
  for(let j=0;j<96;j++){
    g.rotate(Math.PI/48);
    g.fillStyle=j%8===0?accent+'3d':accent+'21';
    g.fillRect(100,0,725,j%8===0?10:2);
  }
  for(let j=0;j<10;j++){
    g.lineWidth=j===3?12:2;g.strokeStyle=accent+(j===3?'a8':'66');
    g.beginPath();g.arc(0,0,208+34*j,-1.2+j*.17,4.67+j*.17);g.stroke();
  }
  g.restore();
  g.fillStyle='#06101d97';g.beginPath();g.moveTo(0,0);g.lineTo(322,0);g.lineTo(132,701);g.lineTo(0,701);g.fill();
  if(portrait){
    g.drawImage(portrait,0,0,720,1020);
  }else{
    const camera=orbit(720,1020,-.34,3.8,1.54),project=camera.project;
    camera.project=(...v)=>{
      const [x,y,d]=project(...v);
      return [x+84,y+99,d];
    };
    camera.rimLight=[1,3,5].map(i=>parseInt(accent.slice(i,i+2),16));
    raster(g,camera,deform(model,pose(model)),{layer:makeCanvas(1,1)});
  }
  g.fillStyle=gradient(g,[0,530,0,807],[[0,'#04091a00'],[.62,'#060d20e8'],[1,'#040a18']]);
  g.fillRect(0,530,720,500);
  const position=profile?profile.position:'OVR';
  const rating=profile?profile.rating:sample.ovr;
  const number=profile?profile.number:null;
  const title=profile?profile.club:palette.name;
  g.fillStyle=accent;g.font='bold 42px Arial,sans-serif';
  if(position)g.fillText(position,57,96,235);
  if(Number.isInteger(rating)&&rating>0){
    g.fillStyle='#ffffff';g.font='italic 900 169px Arial,sans-serif';
    g.fillText(String(rating),39,239,260);
    g.fillStyle=accent;g.fillRect(57,265,72,7);
  }
  if(crest){
    g.save();g.shadowColor='#00071a';g.shadowBlur=11;crest(g);g.restore();
  }
  g.textAlign='right';g.font='italic 900 49px Arial,sans-serif';
  if(!profile)g.fillText('XI',663,97);
  else if(Number.isInteger(number)&&number>=0&&number<=99){
    // A light secondary fabric can put the halo directly behind the digits.
    g.fillStyle='#031021dc';g.fillRect(550,43,132,71);
    g.fillStyle=accent;g.fillText('#'+number,665,97,99);
  }
  g.textAlign='left';g.font='bold 53px Arial,sans-serif';
  if(profile?.grade){
    g.fillStyle=palette.accent;g.font='bold 42px Arial,sans-serif';
    g.fillText(profile.grade.toUpperCase(),55,718,601);
    g.fillStyle=accent;g.font='bold 49px Arial,sans-serif';
  }
  if(title)g.fillText(title.toUpperCase(),55,784,601);
  if(profile){
    const name=profile.name?.trim();
    if(name)caption(g,name);
  }else{
    g.fillStyle='#ffffff';g.font='italic 900 108px Arial,sans-serif';
    g.fillText(sample.name,42,905,622);
  }
  g.fillStyle=foil;g.fillRect(53,941,606,4);
  for(let i=0;i<5;i++){
    const x=312+i*24;
    g.beginPath();g.moveTo(x,959);g.lineTo(x+6,967);g.lineTo(x,975);g.lineTo(x-6,967);g.fill();
  }
  path(g,19);g.strokeStyle=accent+'b5';g.lineWidth=2;g.stroke();
  return canvas;
}

export function createCard(makeCanvas,portrait=null,profile=null,crest=null){
  const cache=new WeakMap();
  return (g,model,palette,{x,y,w,h,alpha})=>{
    if(alpha<=0)return;
    if(cache.get(model)?.palette!==palette){
      cache.set(model,{palette,art:print(makeCanvas,model,palette,portrait,profile,crest)});
    }
    g.save();g.globalAlpha=alpha;
    g.shadowColor='#000614e0';g.shadowBlur=.055*h;g.shadowOffsetY=.016*h;
    g.imageSmoothingQuality='high';
    g.drawImage(cache.get(model).art,x,y,w,h);
    g.restore();
  };
}
