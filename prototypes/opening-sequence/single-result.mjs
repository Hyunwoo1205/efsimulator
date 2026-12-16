import { playerGrade } from '../../services/efsimulator-app/lib/catalog-order.mjs';
import { orderSimulatorResults } from '../../services/efsimulator-app/lib/simulator/result-order.mjs';
import { resolveOpening } from './card-uniform.mjs';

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
  if(result?.kind!=='special'||typeof result.cardId!=='string'||!/^\d+$/.test(result.cardId)){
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

// One instance per playback, including a replay of the same batch. Keep the
// instance in each callback so a late completion cannot finish a newer run.
export function createSingleOpening(snapshot,batch,{onFinish,signal,...options}={}){
  const [item,fallback]=select(snapshot,batch);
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
