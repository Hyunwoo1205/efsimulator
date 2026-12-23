import { chestPrint, drawMark } from './marks.mjs';
// One reusable 1024² canvas, in bind millimetres. The upper two panels
// are the front and rear. The lower left carries the shorts insignia.
export const sheetSize=1024;
const light='#f8fafc',navy='#101b31';
const contrast=hex=>{
  const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  return r*.26+g*.64+b*.10>154?navy:light;
};
function patch(g,color,points){
  g.beginPath();g.moveTo(...points[0]);
  for(const p of points.slice(1))g.lineTo(...p);
  g.closePath();g.fillStyle=color;g.fill();
}
function fabric(g,{id,pattern,main,second,accent,ink},rear){
  function rect(color,x,y,w,h){
    g.fillStyle=color;g.fillRect(x,y,w,h);
  }
  rect(main,-256,0,512,640);
  const line=(x,w,c=second)=>rect(c,x,0,w,640);
  if(pattern==='stripes'||pattern==='thin'||pattern==='blau'){
    const w=pattern==='thin'?39:pattern==='blau'?79:63;
    for(let x=-w*4+(pattern==='blau'?0:w/2);x<256;x+=w*2){
      line(x,w);line(x+2,1,'#ffffff26');line(x+w-3,1,'#00000033');
      if(id==='FLU'){line(x-4,8,accent);line(x+w-4,8,accent);}
      if(pattern==='blau'){
        const grad=g.createLinearGradient(x-w,0,x+w,0);
        grad.addColorStop(0,'#03093e72');grad.addColorStop(.5,'#ffffff0b');grad.addColorStop(1,'#08082d61');
        line(x-w,w*2,grad);
      }
    }
  }else if(pattern==='checks'||pattern==='quarters'){
    const w=pattern==='checks'?85:256,h=pattern==='checks'?89:320;
    for(let i=0;i*w<512;i++)for(let j=0;j*h<640;j++){
      if((i+j)%2===1)rect(second,i*w-256,j*h,w,h);
    }
  }else if(pattern==='diagonal'){
    patch(g,second,[[-256,590],[256,52],[256,640],[-256,640]]);
  }else if(pattern==='cross'||pattern==='nordic'){
    if(pattern==='nordic'){line(-58,116,accent);rect(accent,-256,195,512,100);}
    line(-39,78);rect(second,-256,213,512,64);
  }else if(pattern==='pins'){
    if(id==='BRU')for(let x=-188;x<200;x+=90)line(x,16,accent);
    else for(let x=-240;x<256;x+=30)line(x,2,id==='CAT'||id==='BHA'?second+'99':'#ffffff99');
  }else if(pattern==='venice'){
    for(const side of [-1,1]){
      g.save();g.scale(side,1);
      patch(g,'#008356',[[209,84],[198,211],[160,530],[122,561],[143,398]]);
      patch(g,accent,[[204,80],[201,143],[142,415],[122,561],[129,387]]);
      g.restore();
    }
  }else if(pattern==='tricolor'){
    rect(second,-256,127,512,40);
    rect(accent,-256,177,512,40);
  }else if(pattern==='hoops'){
    for(let y=41;y<630;y+=130){
      rect(second,-256,y,512,65);rect('#00000024',-256,y,512,3);
    }
  }else if(pattern==='sash'){
    patch(g,second,[[-239,117],[-182,49],[234,453],[182,534]]);
    patch(g,accent,[[-226,107],[-213,115],[217,558],[212,562]]);
  }else if(pattern==='centre'){
    line(-62,124,accent);line(-56,112,main);line(-50,100);
  }else if(pattern==='offset'){
    line(-45,45);line(0,45,accent);
  }else if(pattern==='panel'){
    line(-138,276);
  }else if(pattern==='split'){
    line(0,256);
  }else if(pattern==='bands'){
    rect(second,-256,67,512,37);rect(accent,-256,104,512,4);
  }else if(pattern==='slant'||pattern==='chevron'){
    const col=pattern==='slant'?second:second+'39';
    for(const k of [-1,1]){
      for(let i=0;i<3;i++){
        const x=123+i*36;
        patch(g,col,[[x*k,0],[(x+24)*k,0],[(x+86)*k,236],[(x+70)*k,218]]);
      }
    }
  }else if(pattern==='ripple'||pattern==='threads'){
    g.strokeStyle=pattern==='threads'?accent+'50':second+'80';
    g.lineWidth=pattern==='threads'?1.6:4;
    for(let i=-282;i<=282;i+=pattern==='threads'?38:14){
      g.beginPath();
      for(let y=0;y<640;y+=4)g.lineTo(i+(pattern==='threads'?0:11*Math.sin(y*.047+.018*i)),y);
      g.stroke();
    }
  }
  if(id==='FAG')for(let x=-252;x<256;x+=28)line(x,2,'#ffffff40');
  if(id==='VIL'){line(-5,10);line(-10,2);line(8,2);}
  if(pattern!=='plain'){
    for(const k of [-1,1]){
      g.save();g.scale(k,1);
      patch(g,pattern==='sleeves'?second:accent,[[63,27],[214,60],[224,77],[65,36]]);
      if(!['pins','venice','tricolor'].includes(pattern))patch(g,second,[[187,216],[221,186],[230,591],[133,591],[139,472],[160,389]]);
      if(!['pins','venice','tricolor'].includes(pattern))patch(g,accent,[[137,492],[141,462],[162,392],[161,412]]);
      g.restore();
    }
    rect(accent,-256,558,512,4);rect('#0c15284d',-256,565,512,19);
  }
  // A quiet field behind lettering on high-contrast, banded shirts.
  if(rear&&['stripes','thin','split','hoops','centre','panel','offset','sash','diagonal','checks','nordic','cross','quarters'].includes(pattern)){
    const base=contrast(main)===contrast(ink)?second:main;
    const grad=g.createLinearGradient(0,76,0,483);
    for(const [p,a] of [[0,'00'],[.14,'d4'],[.84,'e8'],[1,'00']])grad.addColorStop(p,base+a);
    rect(grad,-256,76,512,407);
  }
}

// Chamfered block numerals. Contours are specified once for every kit.
const numerals=[
 'M11 0H49L60 11V89L49 100H11L0 89V11ZM17 16V84H43V16Z',
 'M9 12L25 0H42V100H24V21L9 31Z',
 'M0 12L12 0H48L60 12V44L17 77V84H60V100H0V69L43 36V16H17V28H0Z',
 'M0 11L11 0H49L60 11V42L52 50L60 58V89L49 100H11L0 89V73H17V84H43V58H20V42H43V16H17V27H0Z',
 'M32 0H52V60H60V76H52V100H35V76H0V59ZM35 60V26L17 60Z',
 'M0 0H59V16H17V39H49L60 50V89L49 100H11L0 89V74H17V84H43V55H0Z',
 'M11 0H49L60 11V26H43V16H17V38H49L60 49V89L49 100H11L0 89V11ZM17 54V84H43V54Z',
 'M0 0H60V17L26 100H7L42 16H0Z',
 'M11 0H49L60 11V40L52 49L60 58V89L49 100H11L0 89V58L8 49L0 40V11ZM17 16V41H43V16ZM17 57V84H43V57Z',
 'M11 0H49L60 11V89L49 100H11L0 89V74H17V84H43V62H11L0 51V11ZM17 16V46H43V16Z'
];
function digits(g,number,x,top,h,ink){
  if(!Number.isInteger(number)||number<0||number>99)return;
  const s=String(number),step=69;
  g.save();g.translate(x,top);g.scale(h*.008,h*.01);g.translate(-30-(s.length-1)*step/2,0);
  g.strokeStyle=contrast(ink);g.fillStyle=ink;g.lineJoin='round';g.lineWidth=2.45;
  for(const n of s){
    const path=new Path2D(numerals[Number(n)]);
    g.stroke(path);g.fill(path,'evenodd');g.translate(step,0);
  }
  g.restore();
}

function nameplate(g,text,ink){
  const segments=typeof Intl.Segmenter==='function'
    ?Array.from(new Intl.Segmenter().segment(text),p=>p.segment):Array.from(text);
  const split=segments.length>18?Math.ceil(segments.length/2):0;
  const rows=split?[segments.slice(0,split),segments.slice(split)]:[segments];
  for(const [row,letters] of rows.entries()){
    g.save();
    const height=split?35:53;
    g.font='900 '+height+'px Arial,sans-serif';g.textBaseline='middle';g.textAlign='center';
    g.lineJoin='round';g.lineWidth=split?2.6:3.5;g.fillStyle=ink;g.strokeStyle=contrast(ink);
    const widths=letters.map(c=>g.measureText(c).width+3),total=widths.reduce((a,b)=>a+b,0);
    const scale=Math.min(.92,309/Math.max(total,1));
    let pen=-total*.5;
    for(let i=0;i<letters.length;i++){
      const x=(pen+.5*widths[i])*scale;
      const y=(split?106+row*36:125)+.00083*x*x;
      g.save();g.translate(x,y);g.rotate(Math.atan(.00166*x));g.scale(scale,1);
      g.strokeText(letters[i],0,0);g.fillText(letters[i],0,0);g.restore();
      pen+=widths[i];
    }
    g.restore();
  }
}

export function printUniform(canvas,{kit,shirtName,number},art){
  const g=canvas.getContext('2d');
  g.clearRect(0,0,sheetSize,sheetSize);
  for(const rear of [false,true]){
    g.save();g.translate(rear?768:256,0);g.beginPath();g.rect(-256,0,512,640);g.clip();
    fabric(g,kit,rear);
    if(rear){
      nameplate(g,shirtName,kit.ink);
      digits(g,number,0,shirtName.length>18?188:174,242,kit.ink);
      if(kit.club){g.fillStyle=kit.accent;g.fillRect(-19,59,38,4);}
      drawMark(g,art,'back',0,487,167,62);
    }else if(art){
      chestPrint(g,kit.id,art);
    }
    g.restore();
  }
  g.save();g.translate(256,640);g.fillStyle=kit.shorts;g.fillRect(-256,0,512,384);
  digits(g,number,119,236,81,contrast(kit.shorts));
  drawMark(g,art,'crest',-121,276,65,71);
  g.restore();
  // Dedicated space in the same sheet for the wearer's left sleeve.
  if(art?.sleeve){
    g.fillStyle=kit.main;g.fillRect(640,700,256,256);
    drawMark(g,art,'sleeve',768,828,105,47);
  }
}
