import { playerGrade } from '../../services/efsimulator-app/lib/catalog-order.mjs';
import { createSingleOpening } from './single-result.mjs';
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

export function createReview(data,dom=document){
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
  const colours=new Map();
  let active=null,profile=null,changed,repaint,stage;
  const face=createCardFace(dom,()=>repaint?.());
  function show(value){
    profile=value;
    const {kit,source,number,grade,cardId}=profile;
    $('reviewPack').textContent=cases.get(cardId).snapshot.packTitle;
    $('reviewId').textContent=cardId;
    const team=cases.get(cardId).metadata[cardId].team;
    $('reviewTeam').textContent=team===kit.club||!kit.club?team:team+' → '+kit.club;
    $('reviewGrade').textContent=grade;
    $('reviewKit').textContent=[kit.label,source==='card'?'카드 색상':source==='default'?'기본 색상':'',
      number==null?'등번호 미확인':'25/26 등번호 '+number].filter(Boolean).join(' · ');
    $('reviewColour').style.background='linear-gradient(115deg,'+kit.main+' 50%,'+kit.second+' 50%)';
    changed?.(value);
  }
  function begin(){
    active?.finish('cancel');
    const {snapshot,batch,fallback,metadata}=cases.get(select.value);
    const prepared=colours.get(select.value)??fallback;
    const run=createSingleOpening(snapshot,batch,{metadata,color:prepared.sampled,onFinish:e=>{
      if(e.reason==='cancel'||active!==run)return;
      const result=$('result');
      result.dataset.card=e.cardId;
      result.dataset.reason=e.reason;
      result.textContent=[profile.name,profile.position,'OVR '+profile.rating,profile.grade].join(' · ');
      result.hidden=false;
    }});
    active=run;
    $('result').hidden=true;
    $('result').dataset.card=$('result').dataset.reason='';
    face.select(run.entry.player);
    show(prepared);
    // The colour reader is independent of the displayed card artwork.
    run.prepare().then(value=>{
      if(!value||run!==active||run.phase!=='playing')return;
      if(value.source==='card'){
        colours.set(value.cardId,value);
        show(value);
      }else if(prepared===fallback){
        // The synchronous and prepared club profiles are visually identical.
        // Retain the confirmed profile without triggering another render.
        profile=value;
      }
    });
  }
  function cancel(){
    active?.finish('cancel');
    active=profile=null;
    face.select(null);
    $('result').dataset.card=$('result').dataset.reason='';
  }
  function controls(enabled){
    select.hidden=$('reviewInfo').hidden=!enabled;
    $('fitting').hidden=$('playerSelect').hidden=enabled;
    $('reviewMode').hidden=false;
    $('reviewMode').textContent=enabled?'유니폼 편집':'단일 개봉';
  }
  begin();
  return {
    get profile(){return profile;},
    get preview(){return stage?.value;},
    get finished(){return active?.phase==='finished';},
    finish:reason=>active?.finish(reason),
    replay(){if(active)begin();},
    place:face.place,
    showStill:face.showStill,
    connect(update,edit,invalidate,compare){
      repaint=invalidate;
      changed=update;
      stage=createStagePicker(dom,compare);
      controls(true);
      select.onchange=()=>{stage.reset();begin();};
      $('reviewMode').onclick=()=>{
        stage.reset();
        if(active){cancel();controls(false);edit();}
        else{controls(true);begin();}
      };
      return profile;
    }
  };
}
