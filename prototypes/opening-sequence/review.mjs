import { playerGrade } from '../../services/efsimulator-app/lib/catalog-order.mjs';
import { batchCases } from './review-batches.mjs';
import { createBatchResults } from './batch-results.mjs';
import { createBatchOpening, createSingleOpening } from './single-result.mjs';
import { createCardFace } from './card-face.mjs';
import { createStagePicker } from './stage.mjs';
import { snapshotUniform } from './uniforms.mjs';

// A deterministic, read-only test harness. No simulator engine, catalogue
// refresh, payment or acknowledgement is reachable from this module.
export function reviewCases({packs,teams,prints,observedAt}){
  const cases=new Map();
  for(const snapshot of packs){
    for(const player of snapshot.players){
      const id=player.id;
      const batch=Object.freeze({
        id:'review:'+id,commandId:'review:'+id,roundId:'review',roundNumber:1,
        count:1,coinCost:100,createdAt:observedAt,acknowledged:false,
        results:Object.freeze([Object.freeze({kind:'special',cardId:id})])
      });
      const metadata={[id]:{...teams[id],...prints[id]}};
      const grade=playerGrade(player).label;
      const decorate=p=>({...p,grade,cardId:id,playerType:player.playerType});
      // A synchronous fallback can be shown on Escape even before WebGL
      // exists. It is based on the same row as the asynchronous image path.
      const fallback=decorate(snapshotUniform(snapshot,batch.results[0],{metadata}));
      cases.set(id,{snapshot,batch,fallback,metadata});
    }
  }
  return cases;
}

export function createReview(data,dom=document,{readImage}={}){
  const $=id=>dom.getElementById(id);
  const cases=reviewCases(data),select=$('reviewCard');
  for(const pack of data.packs){
    const group=dom.createElement('optgroup');
    group.label=pack.packTitle;
    for(const player of pack.players){
      const option=dom.createElement('option');
      option.value=player.id;
      option.textContent=player.name+' · '+player.position+' '+player.overallRating;
      group.append(option);
    }
    select.append(group);
  }
  select.value=cases.has('106800804376628')?'106800804376628':cases.keys().next().value;
  const size=$('reviewSize'),group=$('reviewBatch');
  const batches=new Map(batchCases(data).map(example=>[example.id,example]));
  for(const example of batches.values()){
    const option=dom.createElement('option');
    option.value=example.id;option.textContent=example.label;
    group.append(option);
  }
  size.value=batches.has(data.initialBatch)?'10':'1';
  group.value=batches.has(data.initialBatch)?data.initialBatch:batches.keys().next().value;
  // Only successful samples belong to an immutable archive row. Never retain
  // image bytes, a pending reader or an opening session across replays.
  const colours=new WeakMap();
  let active=null,profile=null,changed,repaint,stage;
  const face=createCardFace(dom,()=>repaint?.());
  const gallery=createBatchResults(dom,face);
  const multi=()=>size.value==='10'&&batches.has(group.value);

  function show(value,reset=false){
    profile=value;
    const {kit,source,number,grade,cardId}=profile;
    const entry=active.entry;
    const n=entry.ordered?.filter(item=>item.result.kind==='standard').length??0;
    $('reviewTitle').textContent=multi()?'10장 개봉 · 고정 예시':'단일 개봉';
    $('reviewPack').textContent=entry.snapshot.packTitle;
    $('reviewGrade').textContent=value.standard?'일반 10장':grade;
    $('reviewIdentity').hidden=$('reviewDetails').hidden=$('reviewTools').hidden=!!value.standard;
    $('standardTools').hidden=!n;
    $('reviewId').textContent=cardId??'';
    if(kit){
      const team=cases.get(cardId).metadata[cardId].team;
      $('reviewTeam').textContent=team===kit.club||!kit.club?team:team+' → '+kit.club;
      $('reviewKit').textContent=[kit.label,source==='card'?'카드 색상':source==='default'?'기본 색상':'',
        number==null?'등번호 미확인':'25/26 등번호 '+number].filter(Boolean).join(' · ');
      $('reviewColour').style.background='linear-gradient(115deg,'+kit.main+' 50%,'+kit.second+' 50%)';
    }else{
      $('reviewKit').textContent=$('reviewTeam').textContent='';
    }
    changed?.(value,reset);
  }
  function begin(reset=false){
    active?.finish('cancel');
    const ten=multi();
    const {snapshot,batch}=ten?batches.get(group.value):cases.get(select.value);
    const metadata=Object.fromEntries(snapshot.players.map(p=>{
      const info=cases.get(p.id).metadata[p.id],cached=colours.get(p);
      return [p.id,cached?{...info,color:cached.sampled}:info];
    }));
    const start=ten?createBatchOpening:createSingleOpening;
    const result=$('result');
    const run=start(snapshot,batch,{metadata,readImage,onFinish:event=>{
      // An intermediate diagnostic replay finishes its fixed result silently.
      if(event.reason==='cancel'||event.reason==='repeat'||active!==run)return;
      result.dataset.card=event.cardId??'';
      result.dataset.reason=event.reason;
      result.textContent=event.player?[profile.name,profile.position,'OVR '+profile.rating,profile.grade].join(' · '):
        event.mode==='standard'?'일반 선수 10장':'특수 선수 정보 미확인';
      result.hidden=false;
      if(ten)gallery.reveal(event);
    }});
    active=run;
    const {cardId,player}=run.entry;
    const cached=colours.get(player);
    const prepared=cached??cases.get(cardId)?.fallback??{standard:true};
    result.hidden=true;
    result.dataset.card=result.dataset.reason='';
    face.select(player??null);
    gallery.select(ten?run.entry:null);
    show(prepared,reset);
    // A fresh run still prepares and finishes independently. Its metadata
    // already contains the sample, so keep the displayed card attribution
    // and avoid a second repaint that would interrupt playback measurement.
    const pending=run.prepare();
    if(cached)return;
    pending.then(value=>{
      if(!value||run!==active||run.phase!=='playing')return;
      if(value.source==='card'){
        colours.set(player,value);
        show(value);
      }else{
        profile=value;
      }
    });
  }
  function cancel(){
    active?.finish('cancel');
    active=profile=null;
    face.select(null);
    gallery.select(null);
    $('result').dataset.card=$('result').dataset.reason='';
  }
  function controls(enabled){
    size.hidden=!enabled||!batches.size;
    select.hidden=!enabled||multi();
    group.hidden=!enabled||!multi();
    $('reviewInfo').hidden=!enabled;
    $('fitting').hidden=$('playerSelect').hidden=enabled;
    $('reviewMode').hidden=false;
    $('reviewMode').textContent=enabled?'유니폼 편집':multi()?'10장 개봉':'단일 개봉';
  }
  begin();
  return {
    get profile(){return profile;},
    get preview(){return stage?.value;},
    get finished(){return active?.phase==='finished';},
    finish:reason=>active?.finish(reason),
    replay(){if(active)begin();},
    place(s,view,width,aspect){
      gallery.place(s,width,aspect);
      return face.place(s,view,width,aspect);
    },
    setReplay:gallery.setReplay,
    showStill(){
      gallery.setReplay(false);
      $('standardHero').hidden=true;
      face.showStill();
    },
    connect(update,edit,invalidate,compare){
      repaint=invalidate;
      changed=update;
      stage=createStagePicker(dom,compare);
      controls(true);
      select.onchange=()=>{stage.reset();begin();};
      size.onchange=group.onchange=()=>{stage.reset();controls(true);begin(true);};
      $('reviewMode').onclick=()=>{
        stage.reset();
        if(active){cancel();controls(false);edit(multi());}
        else{controls(true);begin(multi());}
      };
      return profile;
    }
  };
}
