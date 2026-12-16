// Keep linked card art in an ordinary image layer. The stadium canvas stays
// exportable even when the image host does not grant cross-origin pixel reads.
import { H } from './camera.mjs';
import { composedCard, original } from './composition.mjs';

export function cardURL(player){
  const {id,imageUrl}=player??{};
  if(typeof id!=='string'||!/^\d+$/.test(id))return null;
  return imageUrl==='https://efimg.com/efootballhub22/images/player_cards/'+id+'_l.png'?imageUrl:null;
}

export function fitCardName(name){
  name.removeAttribute?.('textLength');
  if(name.getComputedTextLength?.()>227)name.setAttribute('textLength','227');
}

export function createCardFace(dom,redraw){
  const $=id=>dom.getElementById(id);
  const face=$('cardFace'),slot=$('cardPicture'),note=$('cardStatus');
  const retry=$('cardRetry'),restore=$('cardRestore'),picker=$('cardFile');
  // Only keep files expressly chosen for this tab. A finished card already
  // includes its own type, name and rating, unlike the catalogue background.
  const files=new Map();
  let selected=null,image=null,ready=false,staticView=false,objectURL=null;
  let timeout;
  function stopTimer(){
    if(timeout!=null)dom.defaultView.clearTimeout(timeout);
    timeout=null;
  }
  function clear(){
    stopTimer();
    ready=false;
    face.hidden=true;
    face.dataset.card='';
    if(image){
      image.onload=image.onerror=null;
      image.removeAttribute?.('src');
      image=null;
    }
    if(objectURL)URL.revokeObjectURL(objectURL);
    objectURL=null;
    slot.textContent='';
  }
  function load(){
    clear();
    const row=selected;
    if(!row)return;
    const local=files.get(row.id);
    restore.hidden=!local;
    retry.hidden=true;
    note.textContent='카드 이미지 불러오는 중';
    note.dataset.state='loading';
    const next=image=dom.createElement('img');
    next.alt='';
    next.referrerPolicy='no-referrer';
    next.decoding='async';
    next.onerror=()=>{
      if(image!==next)return;
      clear();
      note.textContent=local?'선택한 이미지를 열 수 없습니다':'원본 연결 실패 · 대체 카드 표시';
      note.dataset.state='failed';
      retry.hidden=!!local||!cardURL(row);
      redraw();
    };
    next.onload=()=>{
      if(image!==next)return;
      if(!next.naturalWidth||!next.naturalHeight||(!local&&next.naturalWidth*340!==next.naturalHeight*240)){
        next.onerror();return;
      }
      stopTimer();
      if(local){
        URL.revokeObjectURL(objectURL);objectURL=null;
      }
      slot.append(next);
      $('cardLabels').hidden=!!local;
      $('cardOverall').textContent=row.overallRating??'—';
      $('cardPosition').textContent=row.position??'—';
      const name=$('cardName');
      name.textContent=row.name;
      name.removeAttribute?.('textLength');
      ready=true;
      face.dataset.card=row.id;
      note.textContent=local?'내 카드 이미지':'원본 카드';
      note.dataset.state=local?'local':'ready';
      if(staticView){face.hidden=false;fitName();}
      redraw();
    };
    const url=local?(objectURL=URL.createObjectURL(local)):cardURL(row);
    if(url){
      timeout=dom.defaultView?.setTimeout(next.onerror,12000);
      next.src=url;
    }else next.onerror();
  }
  retry.onclick=()=>{load();redraw();};
  restore.onclick=()=>{if(selected){files.delete(selected.id);load();redraw();}};
  $('cardChoose').onclick=()=>{
    const row=selected;
    picker.value='';
    picker.onchange=()=>{
      const file=picker.files?.[0];
      if(!file||!row||row!==selected)return;
      if(!/^image\/(png|jpeg|webp|avif)$/i.test(file.type)||file.size>16*1024*1024){
        note.textContent='16MB 이하의 PNG, JPG, WebP 또는 AVIF를 선택하세요';
        return;
      }
      files.set(row.id,file);load();redraw();
    };
    picker.click();
  };
  function fitName(){
    const name=$('cardName');
    if(!ready||files.has(selected.id)||face.hidden)return;
    fitCardName(name);
  }
  // Start both embedded faces before the first reveal, even on an early
  // skip. Measure the current row again when a late font replaces fallback.
  if(dom.fonts){
    for(const font of ['400 47px eFootballStencil','800 28.125px eFootballSans']){
      dom.fonts.load(font).catch(()=>{}); // A disabled webfont still permits the site fallback stack.
    }
    dom.fonts.ready.then(fitName);
    dom.fonts.addEventListener('loadingdone',fitName);
  }
  return {
    localFile(id){return files.get(id);},
    select(row){
      if(selected===row)return;
      selected=row;
      load();
    },
    showStill(){
      staticView=true;
      $('cardStill').append(face);
      face.style.transform='';
      face.style.opacity='1';
      face.hidden=!ready;
      fitName();
    },
    // CSS uses the same centred "contain" rectangle as the film, including
    // letterboxing in portrait and full-screen layouts. No extra clock.
    place(s,view,width,aspect=original){
      const visible=ready&&view==='film'&&s>=17.711;
      const wasHidden=face.hidden;
      face.hidden=!visible;
      if(!visible)return !!selected&&note.dataset.state==='loading';
      const c=composedCard(s,aspect),span=H*aspect,scale=width/span;
      const frame=$('cardWindow');
      frame.style.width=width+'px';
      frame.style.height=H*scale+'px';
      face.style.transform='translate('+((c.x-span/2)*scale)+'px,'+((c.y-H/2)*scale)+'px) rotate('+c.roll+'deg) scale('+(c.w*scale/240)+')';
      face.style.opacity=String(c.opacity);
      if(wasHidden)fitName();
      return true;
    }
  };
}
