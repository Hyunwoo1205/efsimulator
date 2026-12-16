// The optional local artwork pack has one transparent atlas. All users
// share the same bitmap. Rectangle coordinates are in source pixels.
import { clubKits, legacyKitIds } from './uniforms.mjs';

export function validateMarks(pack){
  const {version,width,height,image,clubs}=pack??{};
  const count=clubs&&Object.keys(clubs).length;
  const legacy=count===legacyKitIds.length&&legacyKitIds.every(id=>Object.hasOwn(clubs,id));
  const size=n=>Number.isInteger(n)&&n>0&&n<=4096;
  if(version!==1||!size(width)||!size(height)||typeof image!=='string'||image.length>8*1024**2||
    !/^data:image\/(png|webp);base64,[a-z0-9+/]+=*$/i.test(image)||!clubs||
    (!legacy&&count!==clubKits.length))throw Error('Invalid local kit sheet');
  for(const {id} of clubKits){
    if(legacy&&!legacyKitIds.includes(id))continue;
    const entry=clubs[id];
    if(!entry||![entry.maker,entry.partner].every(x=>typeof x==='string'&&x.trim()&&x.length<=64)){
      throw Error('Missing kit information for '+id);
    }
    for(const part of ['crest','makerLogo','sponsor','badge','back','sleeve']){
      const r=entry[part];
      if(r==null&&['badge','back','sleeve'].includes(part))continue;
      if(!Array.isArray(r)||r.length!==4||!r.every(Number.isInteger)||r[0]<0||r[1]<0||
        r[2]<1||r[3]<1||r[0]+r[2]>width||r[1]+r[3]>height)throw Error('Invalid '+id+' '+part);
    }
  }
  return pack;
}

// Keep the original aspect ratio for both the embroidery and the LEDs.
export function drawMark(ctx,art,key,x,y,w,h){
  const rect=art?.[key];
  if(!rect)return;
  const ratio=Math.min(w/rect[2],h/rect[3]),dx=rect[2]*ratio,dy=rect[3]*ratio;
  ctx.drawImage(art.atlas,...rect,x-dx/2,y-dy/2,dx,dy);
}

export async function loadMarks(pack,makeImage=()=>new Image()){
  const marks=new Map();
  if(!pack)return marks;
  validateMarks(pack);
  const atlas=makeImage();
  atlas.src=pack.image;
  await atlas.decode();
  if(atlas.naturalWidth!==pack.width||atlas.naturalHeight!==pack.height)throw Error('Wrong kit sheet size');
  for(const [id,prints] of Object.entries(pack.clubs))marks.set(id,{...prints,atlas});
  return marks;
}

// Sizes are in mm on the undeformed garment. Some clubs use a stacked
// crest and manufacturer mark, others place them on opposite sides.
const partnerWidths={
  BAR:132,RMA:252,ARS:254,MIL:257,OL:240,BEN:251,ATM:266,VIL:254,
  CHE:298,LIV:271,TOT:218,JUV:252,ROM:270,NAP:225,BAY:213,BVB:252,
  PSG:251,OM:211,PSV:236,FEN:251,GAL:260,MIA:263,FLA:252,RSO:244,BJK:181,BRU:288,VEN:282,VAL:225,GEN:278,NFO:255,KAW:228,SAO:250
};
const stars={BJK:3,SAO:5,BAY:5,BVB:2,GAL:5,JUV:3,INT:2,MIL:1,BEN:3,AJA:3};
function star(g,x,y,r){
  g.beginPath();
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,d=i%2?r*.43:r;
    g.lineTo(x+Math.sin(a)*d,y-Math.cos(a)*d);
  }
  g.closePath();g.fill();
}

export function chestPrint(g,id,art){
  g.save();
  g.imageSmoothingQuality='high';
  const stacked=id==='TOT'||id==='URA',lyon=id==='OL';
  const cx=stacked||lyon||id==='SAO'?0:105,cy=stacked?144:lyon?178:id==='SAO'?173:157;
  const width=id==='LAZ'?96:id==='TOT'?46:id==='URA'?58:76;
  const badge=art.badge?'badge':'crest';
  const mx=stacked||lyon||id==='PSV'?0:-104;
  const my=stacked?204:lyon?112:158;
  const mw=stacked?56:lyon?49:art.maker==='Nike'?73:art.maker==='Puma'?62:66;
  g.shadowColor='#02071966';g.shadowBlur=2;g.shadowOffsetY=1.4;
  drawMark(g,art,badge,cx,cy,width,lyon?67:stacked?78:81);
  drawMark(g,art,'makerLogo',mx,my,mw,45);
  const count=stars[id]??0;
  if(count){
    g.fillStyle=({BJK:'#10131b',INT:'#86e7fd',JUV:'#ffaacb',BVB:'#10131b',MIL:'#ed2738'})[id]??'#f4ca68';
    for(let i=0;i<count;i++){
      const dx=(i-(count-1)/2)*15;
      if(id==='SAO')g.fillStyle=i===0||i===4?'#e7b137':'#ce1230';
      star(g,cx+dx,cy-49+.009*dx*dx,6.8);
    }
  }
  if(id==='NAP'){
    // Scudetto on the defending champions' home shirt.
    g.save();g.beginPath();g.moveTo(-23,134);g.lineTo(23,134);
    g.lineTo(23,164);g.quadraticCurveTo(22,181,0,190);g.quadraticCurveTo(-22,181,-23,164);
    g.closePath();g.clip();g.shadowColor='transparent';
    ['#119b64','#fff','#cf1130'].forEach((c,i)=>{g.fillStyle=c;g.fillRect(-23+15.34*i,134,16,56);});
    g.restore();
  }
  const w=partnerWidths[id]??272,y=stacked||lyon||id==='SAO'?310:291;
  // Provide enough separation across strongly contrasting stripes.
  if(['RSO','BHA','NEW','PSV','JUV','FEN','SCP','POR','OL','VIL'].includes(id)){
    const h=Math.min(125,w*art.sponsor[3]/art.sponsor[2]);
    g.fillStyle=({VIL:'#ffe033',BHA:'#1661cd',NEW:'#10131a',JUV:'#10131c',FEN:'#ffdb31',POR:'#163f9d'})[id]??'#f9f9fa';
    g.fillRect(-w/2-9,y-h/2-9,w+18,h+18);
  }
  g.shadowBlur=2.3;g.shadowOffsetY=1.5;
  drawMark(g,art,'sponsor',0,y,w,id==='BAR'?137:125);
  g.restore();
}
