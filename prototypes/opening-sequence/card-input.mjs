// Display-only input for a single confirmed card. Keep the simulator's
// immutable nine-field snapshot and its acquisition order untouched.
const positions=new Set(['GK','CB','LB','RB','DMF','CMF','AMF','LMF','RMF','LWF','RWF','SS','CF']);
export const isPosition=value=>positions.has(value);
const cardId=value=>typeof value==='string'&&/^\d+$/.test(value);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);

function label(value,limit){
  if(typeof value!=='string')return '';
  const text=value.normalize('NFC').replace(/\s+/gu,' ')
    .replace(/[\p{Cc}\p{Cf}\p{Cs}<>]/gu,'').trim();
  return Array.from(text).slice(0,limit).join('').trimEnd();
}

function integer(value,max){
  if(typeof value==='string'&&/^\d{1,3}$/.test(value.trim()))value=Number(value.trim());
  return Number.isSafeInteger(value)&&value>=0&&value<=max?value:null;
}

// Build-time projection of the existing research sample. A card may show
// a national team or a previous club. Never resolve by player name or pack.
export function cardMetadata(source){
  const table={},conflicting=new Set();
  for(const observation of Array.isArray(source?.observations)?source.observations:[]){
    const players=observation?.verified_fields?.players_payload;
    if(!Array.isArray(players))continue;
    for(const player of players){
      const id=player?.id,team=label(player?.team,64);
      if(!cardId(id)||!team||team==='$undefined'||conflicting.has(id))continue;
      if(Object.hasOwn(table,id)&&table[id].team!==team){
        conflicting.add(id);
        delete table[id];
      }else table[id]={team};
    }
  }
  return table;
}

// Metadata is a sparse card-id dictionary of {team,number,shirtName,color}.
// There is no fallback from a card ID, OVR or squad order to a shirt number.
export function playerInput(player,metadata={}){
  if(!object(player))return null;
  const name=label(player.name,48);
  if(!name)return null;
  const id=player.id;
  const extra=cardId(id)&&object(metadata)&&Object.hasOwn(metadata,id)?metadata[id]:null;
  const position=label(player.position,12).toUpperCase();
  const color=extra?.color??player.color;
  const shirt=label(extra?.shirtName??player.shirtName,36)||name;
  return {
    name,shirtName:label(shirt.toUpperCase(),36),
    position:isPosition(position)?position:null,
    rating:integer(player.overallRating??player.rating,200),
    club:label(extra?.team??player.team??player.club,64),
    number:integer(extra?.number??player.number,99),
    color:typeof color==='string'&&/^#[a-f\d]{6}$/i.test(color)?color.toLowerCase():null
  };
}

export function fromSnapshot(snapshot,result,metadata={}){
  if(result?.kind!=='special'||!cardId(result.cardId)||!Array.isArray(snapshot?.players))return null;
  const matches=snapshot.players.filter(player=>player?.id===result.cardId);
  return matches.length===1?playerInput(matches[0],metadata):null;
}
