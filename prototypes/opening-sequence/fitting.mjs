// Controls for the local study. Only a resolved set of names and colours
// crosses into the renderer. Neither the file nor its pixels enter the GLB.
import {clubKits,solidKits,samples,resolveUniform,findClub} from './uniforms.mjs';
import {nearestShirt} from './shirt-colour.mjs';

const positions=['GK','CB','LB','RB','DMF','CMF','LMF','RMF','AMF','LWF','RWF','SS','CF'];
const sources={manual:'직접 선택',club:'클럽',card:'카드에서 추출',color:'지정 색상',default:'기본 색상'};
const clamp=n=>Math.min(1,Math.max(0,n));

async function readCard(file){
  if(!/^image\/(png|jpeg|webp|avif)$/i.test(file.type))throw Error('Unsupported card format');
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    const ratio=240/Math.max(img.naturalWidth,img.naturalHeight);
    const thumbnail=document.createElement('canvas');
    thumbnail.width=Math.max(1,Math.round(img.naturalWidth*ratio));
    thumbnail.height=Math.max(1,Math.round(img.naturalHeight*ratio));
    const ctx=thumbnail.getContext('2d');
    ctx.drawImage(img,0,0,thumbnail.width,thumbnail.height);
    return ctx.getImageData(0,0,thumbnail.width,thumbnail.height);
  }finally{
    URL.revokeObjectURL(url);
  }
}

export function createFitting(changed,dom=document){
  const $=id=>dom.getElementById(id);
  const demo=$('playerSelect'),name=$('fitName'),number=$('fitNumber'),position=$('fitPosition'),club=$('fitClub');
  const image=$('fitImage'),anchor=$('fitAnchor'),file=$('fitFile'),swatches=[];
  const options=(select,items)=>items.forEach(([label,value])=>{
    const option=dom.createElement('option');
    option.value=String(value);option.textContent=label;select.append(option);
  });
  options(demo,samples.map((player,i)=>[[player.name,player.number].filter(x=>x!=null).join(' · '),i]));
  options(position,[['없음',''],...positions.map(p=>[p,p])]);
  options(club,[['기타 / 미지정',''],...clubKits.map(k=>[k.label,k.id])]);

  let sample,mode,solid,active,pixels,box,previousClub,serial=0;
  function update(notify=true){
    const invalidNumber=!/^\d{0,2}$/.test(number.value);
    number.setAttribute('aria-invalid',String(invalidNumber));
    const next=resolveUniform({
      name:name.value,number:number.value,position:position.value,rating:name.value===sample.name?sample.rating:null,
      shirtName:name.value===sample.name?sample.shirtName:undefined,
      club:mode==='club'?clubKits.find(k=>k.id===club.value)?.club:name.value===sample.name&&!findClub(sample.club)?sample.club:'',
      color:sample.color
    },{
      kitId:mode==='solid'?solid:undefined,
      image:mode==='card'?pixels:null,box
    });
    name.setAttribute('aria-invalid',String(!next));
    const error=$('fitMessage');
    error.hidden=!!next&&!invalidNumber;
    error.textContent=!next?'선수명을 입력해 주세요.':invalidNumber?'등번호는 0~99 사이 숫자로 입력하거나 비워 두세요.':'';
    if(!error.hidden)return active;
    active=next;
    const {kit,source,sampled}=next;
    $('fitStatus').textContent=kit.label+'  ·  '+sources[source]+(sampled?'  '+sampled.toUpperCase():'');
    $('fitSwatch').style.background='linear-gradient(115deg,'+kit.main+' 49%,'+kit.second+' 50%)';
    for(const swatch of swatches)swatch.setAttribute('aria-pressed',String(swatch.dataset.kit===kit.id));
    if(mode==='card'){
      $('fitCardNote').textContent=pixels
        ?sampled?'상의 색상과 가장 가까운 단색을 적용했습니다.':'상의를 눌러 색을 지정해 주세요. 지금은 '+sources[source]+'을 사용합니다.'
        :'카드 이미지를 선택하면 상의 색상과 가까운 단색을 적용합니다.';
    }
    if(notify)changed(next);
    return next;
  }
  function setMode(value){
    mode=value;
    for(const type of ['Club','Card','Solid']){
      $('fitMode'+type).setAttribute('aria-pressed',String(type.toLowerCase()===mode));
    }
    $('fitSolids').hidden=mode!=='solid';
    $('fitCards').hidden=mode!=='card';
    if(mode==='club')previousClub=club.value;
    else club.value='';
  }
  function setImage(data){
    pixels=data;box=null;
    anchor.hidden=true;
    image.width=data?.width??1;image.height=data?.height??1;
    if(data)image.getContext('2d').putImageData(data,0,0);
    $('fitImageBox').hidden=$('fitAuto').hidden=$('fitRemove').hidden=!data;
  }
  function reset(notify){
    serial++;
    sample=samples[Number(demo.value)]??samples[0];
    name.value=sample.name;number.value=String(sample.number??'');
    position.value=sample.position??'';
    previousClub=club.value=findClub(sample.club)?.id??'';
    setImage(null);
    setMode(club.value?'club':'card');
    return update(notify);
  }
  for(const field of [name,number]){
    field.oninput=e=>{if(!e.isComposing)update();};
    field.oncompositionend=()=>update();
  }
  position.onchange=()=>update();
  demo.onchange=$('fitReset').onclick=()=>reset(true);
  club.onchange=()=>{
    setMode(club.value?'club':'card');
    update();
  };
  $('fitModeClub').onclick=()=>{
    if(!club.value)club.value=previousClub;
    if(!club.value){
      club.focus();
      try{club.showPicker?.();}catch{/* The native picker requires a trusted gesture. */}
      return;
    }
    club.onchange();
  };
  $('fitModeCard').onclick=()=>{setMode('card');update();};
  $('fitModeSolid').onclick=()=>{
    const nearest=nearestShirt(active.kit.main,solidKits.map(k=>k.main));
    solid=solidKits.find(k=>k.main===nearest).id;
    setMode('solid');update();
  };
  for(const kit of solidKits){
    const button=dom.createElement('button');
    button.dataset.kit=kit.id;
    button.style.setProperty('--swatch',kit.main);
    button.style.setProperty('--tick',kit.ink);
    button.setAttribute('aria-label',kit.label);
    button.title=kit.label;
    button.onclick=()=>{solid=kit.id;update();};
    swatches.push(button);$('fitSolids').append(button);
  }
  $('fitLoad').onclick=()=>file.click();
  file.onchange=async()=>{
    const selected=file.files?.[0];
    if(!selected)return;
    file.value='';
    const ticket=++serial,note=$('fitCardNote');
    note.textContent='상의 색상을 확인하고 있습니다.';
    try{
      const data=await readCard(selected);
      if(ticket!==serial)return;
      setImage(data);
      if(mode==='card')update();
    }catch{
      if(ticket!==serial)return;
      note.textContent='이미지를 열 수 없습니다. PNG, JPG, WebP 또는 AVIF 파일을 선택해 주세요.';
    }
  };
  $('fitRemove').onclick=()=>{serial++;setImage(null);update();};
  $('fitAuto').onclick=()=>{box=null;anchor.hidden=true;update();};
  function pick(x,y){
    anchor.hidden=false;
    anchor.style.left=x*100+'%';anchor.style.top=y*100+'%';
    box=[Math.min(.9,clamp(x-.05)),Math.min(.9,clamp(y-.05)),.1,.1];
    update();
  }
  image.onclick=e=>{
    if(!pixels)return;
    const r=image.getBoundingClientRect();
    pick(clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height));
  };
  image.onkeydown=e=>{
    if(!pixels||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key))return;
    e.preventDefault();
    e.stopPropagation();
    const x=box?box[0]+.05:.5,y=box?box[1]+.05:.56;
    const dx=e.key==='ArrowLeft' ? -.05 : e.key==='ArrowRight' ? .05 : 0;
    const dy=e.key==='ArrowUp' ? -.05 : e.key==='ArrowDown' ? .05 : 0;
    pick(clamp(x+dx),clamp(y+dy));
  };
  demo.value='0';
  demo.hidden=$('fitting').hidden=false;
  return reset(false);
}
