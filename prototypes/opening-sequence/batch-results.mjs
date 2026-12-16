import { cardURL, fitCardName } from './card-face.mjs';
import { playerGrade } from '../../services/efsimulator-app/lib/catalog-order.mjs';
import { ease, W, H } from './camera.mjs';

// A local replacement is a complete, anonymous card. One file governs the
// hero and every standard slot. Never associate it with a special card ID.
function standardArt(dom,redraw){
  const $=id=>dom.getElementById(id);
  const original=$('standardArt'),file=$('standardFile'),note=$('standardNote');
  let version=0,art=null;
  function use(image){
    if(art){art.remove();URL.revokeObjectURL(art.src);}
    art=image;
    original.hidden=!!image;
    if(image)$('standardHero').prepend(image);
    $('standardReset').hidden=!image;
    note.textContent=image?'내 일반 카드':'공용 카드';
    redraw();
  }
  $('standardChoose').onclick=()=>{file.value='';file.click();};
  $('standardReset').onclick=()=>{version++;use(null);};
  file.onchange=()=>{
    const local=file.files?.[0];
    if(!local)return;
    const current=++version;
    const fail=()=>{if(current===version)note.textContent='16MB 이하의 카드 이미지를 선택하세요';};
    if(!/^image\/(png|jpeg|webp|avif)$/i.test(local.type)||local.size>16*1024*1024){fail();return;}
    const pic=dom.createElement('img');
    pic.className='standardLocal';pic.alt='';
    const url=URL.createObjectURL(local);
    pic.onload=()=>{
      if(current===version)use(pic);
      else URL.revokeObjectURL(url);
    };
    pic.onerror=()=>{URL.revokeObjectURL(url);fail();};
    pic.src=url;
  };
  return ()=>{
    const copy=(art??original).cloneNode(true);
    copy.removeAttribute('id');
    return copy;
  };
}

export function createBatchResults(dom,face){
  const $=id=>dom.getElementById(id);
  const dialog=$('batchDialog'),grid=$('batchGrid'),hero=$('standardHero');
  const reopen=$('batchOpen'),retry=$('batchRetry'),again=$('batchReplay');
  let current=null,tiles=[],finished=false;
  const standard=standardArt(dom,()=>{
    for(const tile of tiles)if(tile.kind==='standard')tile.box.replaceChildren(standard());
  });

  function fit(){
    if(dialog.open)for(const tile of tiles)if(tile.name)fitCardName(tile.name);
  }
  dom.fonts?.addEventListener('loadingdone',fit);

  function updateRetry(){
    retry.hidden=!tiles.some(tile=>tile.failed);
  }
  function load(tile){
    const {box,player}=tile;
    tile.cancel?.();
    tile.failed=false;
    tile.file=face.localFile(player.id);
    const local=tile.file?URL.createObjectURL(tile.file):null;
    const url=local??cardURL(player);
    const image=dom.createElement('img');
    image.alt='';image.referrerPolicy='no-referrer';image.decoding='async';
    image.hidden=true;
    const message=dom.createElement('span');
    message.className='pendingArt';
    message.textContent=player.name;
    box.replaceChildren(message,image);
    tile.name=null;
    if(!local){
      // Reuse the same SVG as the film. Clones must never shadow the live IDs.
      const labels=$('cardLabels').cloneNode(true);
      labels.hidden=false;labels.removeAttribute('id');labels.className='tileLabels';
      for(const tag of labels.querySelectorAll('[id]'))tag.removeAttribute('id');
      labels.querySelector('.card-overall').textContent=player.overallRating??'—';
      labels.querySelector('.card-position').textContent=player.position??'—';
      tile.name=labels.querySelector('.card-name');
      tile.name.textContent=player.name;
      tile.name.removeAttribute('textLength');
      box.append(labels);
    }
    let live=true,timer;
    const dispose=()=>{
      live=false;
      if(timer!=null)dom.defaultView.clearTimeout(timer);
      image.onload=image.onerror=null;
      if(local)URL.revokeObjectURL(local);
      tile.cancel=null;
    };
    tile.cancel=()=>{dispose();image.removeAttribute('src');};
    const done=ok=>{
      if(!live)return;
      dispose();
      tile.failed=!ok;
      image.hidden=!ok;
      message.hidden=ok;
      box.dataset.state=ok?'ready':'failed';
      if(!ok)message.textContent=local?player.name:'이미지 없음';
      updateRetry();
      if(dialog.open&&tile.name)fitCardName(tile.name);
    };
    image.onerror=()=>done(false);
    image.onload=()=>done(!!image.naturalWidth&&!!image.naturalHeight&&
      (!!local||image.naturalWidth*340===image.naturalHeight*240));
    box.dataset.state='loading';
    if(!url){done(false);return;}
    timer=dom.defaultView?.setTimeout(image.onerror,12000);
    image.src=url;
  }
  function makeTile({player,result,acquisitionIndex},i){
    const box=dom.createElement('div'),kind=result.kind;
    const tile={box,kind,player};
    box.className='resultTile';
    box.setAttribute('role','img');
    box.dataset.index=String(acquisitionIndex);
    box.dataset.kind=kind;
    const label=(i+1)+'번째 카드 · ';
    if(kind==='standard'){
      box.setAttribute('aria-label',label+'일반 선수');
      box.append(standard());
    }else{
      box.dataset.card=result.cardId;
      if(player){
        box.className+=' portrait featured';
        box.setAttribute('aria-label',label+[player.name,playerGrade(player).label,player.position,
          '오버롤 '+(player.overallRating??'—')].join(' · '));
        load(tile);
      }else{
        box.className+=' unresolved';
        box.setAttribute('aria-label',label+'특수 선수 · 정보 미확인');
        box.textContent='특수 선수 · 정보 미확인';
      }
    }
    return tile;
  }
  function close(){
    if(dialog.open)dialog.close();
  }
  function select(entry){
    close();
    finished=false;reopen.hidden=true;
    if(current?.batch===entry?.batch&&current?.snapshot===entry?.snapshot)return;
    for(const tile of tiles)tile.cancel?.();
    tiles=[];current=entry;
    grid.textContent='';
    if(!entry)return;
    tiles=entry.ordered.map(makeTile);
    for(const tile of tiles)grid.append(tile.box);
    const count=tiles.filter(t=>t.kind==='special').length;
    $('batchPack').textContent=entry.snapshot.packTitle;
    $('batchCount').textContent='특수 '+count+'장 · 일반 '+(tiles.length-count)+'장';
    $('batchLeader').textContent=entry.player?'대표 선수　'+entry.player.name:count?'선수 정보 미확인':'일반 선수 10장';
    grid.dataset.batch=entry.batch.id;
    updateRetry();
  }
  function open(){
    if(!finished||dialog.open)return;
    for(const tile of tiles){
      if(tile.player&&tile.file!==face.localFile(tile.player.id))load(tile);
    }
    updateRetry();
    dialog.showModal();
    fit();
    $('batchTop').focus({preventScroll:true});
    dialog.scrollTop=0;
  }
  function dismiss(){
    close();
    reopen.focus({preventScroll:true});
  }
  retry.onclick=()=>{
    for(const tile of tiles)if(tile.failed)load(tile);
    updateRetry();fit();
  };
  $('batchTop').onclick=$('batchBottom').onclick=dismiss;
  dialog.oncancel=e=>{e.preventDefault();dismiss();};
  again.onclick=()=>{close();$('restart').click();$('play').focus({preventScroll:true});};
  reopen.onclick=open;
  return {
    select,
    reveal(entry){
      if(!current||entry.batch!==current.batch||finished)return;
      finished=true;reopen.hidden=false;
      open();
    },
    setReplay(enabled){again.hidden=!enabled;},
    // The same clip clock controls the 3D camera, card and highlight.
    place(s,width,aspect=W/H){
      const active=current?.mode==='standard'&&s>=4.05;
      hero.hidden=!active;
      if(!active)return;
      const progress=ease(4.05,4.99,s),glint=ease(4.58,5.88,s);
      const h=width/aspect;
      hero.style.height=Math.min(h*.68,width*.95)+'px';
      hero.style.opacity=String(ease(4.05,4.47,s));
      hero.style.transform='translate(-50%,-50%) perspective(950px) translateY('+((1-progress)*h*.09)+
        'px) rotateY('+(-66*(1-progress))+'deg) scale('+(.76+.24*progress)+')';
      hero.style.setProperty('--glint',(-130+glint*260)+'%');
    }
  };
}
