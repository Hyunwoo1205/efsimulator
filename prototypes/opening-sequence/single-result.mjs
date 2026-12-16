import { playerGrade } from '../../services/efsimulator-app/lib/catalog-order.mjs';
import { orderSimulatorResults } from '../../services/efsimulator-app/lib/simulator/result-order.mjs';
import { resolveOpening } from './card-uniform.mjs';
import { playerInput } from './card-input.mjs';

const decimalId=id=>typeof id==='string'&&/^\d+$/.test(id);

// The caller supplies the same, already committed batch and immutable snapshot
// as SimulatorResults. Do not take an active roster, a pack or an engine here.
function select(snapshot,batch){
  const entry={snapshot,batch};
  const results=batch?.results;
  if(!Array.isArray(results)||results.length!==batch.count)return [entry,'invalid'];
  if(batch.count===10)return [entry,'multiple'];
  if(batch.count!==1)return [entry,'invalid'];
  const [result]=results;
  entry.result=result;
  entry.acquisitionIndex=0;
  if(result?.kind==='standard'&&!Object.hasOwn(result,'cardId'))return [entry,'standard'];
  if(result?.kind!=='special'||!decimalId(result.cardId)){
    return [entry,'invalid'];
  }
  entry.cardId=result.cardId;
  const players=snapshot?.players;
  const matches=Array.isArray(players)?players.filter(p=>p?.id===entry.cardId):[];
  // A duplicate is ambiguous. Do not let a last-write-wins map select one.
  if(matches.length!==1)return [entry,'missing'];
  const [display]=orderSimulatorResults(results,matches);
  if(typeof display.player.name!=='string'||!display.player.name.trim())return [entry,'missing'];
  return [{...entry,...display},null];
}

function selectTen(snapshot,batch){
  const invalid=()=>[{snapshot,batch,mode:'invalid',ordered:Object.freeze([])},'invalid'];
  const results=batch?.results;
  if(batch?.count!==10||!Array.isArray(results)||results.length!==10)return invalid();
  const ids=new Set();
  // A committed draw is without replacement. Anonymous standards can repeat,
  // but each special must have its own exact decimal string ID.
  for(const result of results){
    if(!result||typeof result!=='object'||Array.isArray(result)||!Object.hasOwn(result,'kind'))return invalid();
    if(result.kind==='standard'&&Object.keys(result).length===1&&!Object.hasOwn(result,'cardId'))continue;
    if(result.kind!=='special'||Object.keys(result).length!==2||!Object.hasOwn(result,'cardId')||
      !decimalId(result.cardId)||ids.has(result.cardId))return invalid();
    ids.add(result.cardId);
  }

  // Ambiguous snapshot rows are a display issue, not a malformed acquisition.
  // Drop every candidate for that ID before the roster's last-write-wins map.
  const rows=new Map();
  if(ids.size&&Array.isArray(snapshot?.players)){
    for(const player of snapshot.players){
      const id=player?.id;
      if(ids.has(id))rows.set(id,rows.has(id)?null:player);
    }
  }
  const players=[...rows.values()].filter(row=>row&&playerInput(row));
  const ordered=Object.freeze(orderSimulatorResults(results,players).map(Object.freeze));
  const entry={snapshot,batch,ordered};
  if(!ids.size)return [{...entry,mode:'standard'},null];
  const first=ordered[0];
  if(!first.player)return [{...entry,mode:'missing'},'missing'];
  return [{...entry,mode:'special',...first,cardId:first.result.cardId},null];
}

export function createSingleOpening(snapshot,batch,options={}){
  return playback(select(snapshot,batch),options);
}

export function createBatchOpening(snapshot,batch,options={}){
  return playback(selectTen(snapshot,batch),options);
}

// One instance per playback, including a replay of the same batch. Keep the
// instance in each callback so a late completion cannot finish a newer run.
function playback([item,fallback],{onFinish,signal,...options}){
  const entry=Object.freeze(item);
  const controller=new AbortController();
  let phase='preparing',pending,profile=null;
  const cancel=()=>finish('cancel');

  function finish(reason='complete'){
    if(phase==='finished')return false;
    // Abort and notification can each synchronously re-enter finish.
    phase='finished';
    signal?.removeEventListener('abort',cancel);
    controller.abort();
    onFinish?.(Object.freeze({...entry,profile,reason}));
    return true;
  }

  async function load(){
    if(phase==='finished')return null;
    if(fallback){finish(fallback);return null;}
    if(entry.mode==='standard'){
      profile=Object.freeze({standard:true});
      phase='playing';
      return profile;
    }
    let value;
    try{
      // Only the selected row is needed for its own print and optional image.
      value=await resolveOpening({players:[entry.player]},entry.result,{...options,signal:controller.signal});
    }catch{
      finish('error');
      return null;
    }
    if(phase==='finished')return null;
    if(!value){finish('missing');return null;}
    profile=Object.freeze({...value,cardId:entry.cardId,playerType:entry.player.playerType,
      grade:playerGrade(entry.player).label});
    phase='playing';
    return profile;
  }

  function prepare(){
    if(phase==='finished')return Promise.resolve(null);
    // Publish the shared promise before invoking even a synchronous reader.
    return pending??=Promise.resolve().then(load);
  }
  if(signal?.aborted)cancel();
  else signal?.addEventListener('abort',cancel,{once:true});
  return Object.freeze({entry,prepare,finish,get phase(){return phase;}});
}
