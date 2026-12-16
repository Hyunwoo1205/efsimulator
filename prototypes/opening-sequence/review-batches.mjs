// Fixed playback examples from the 2026-10-25 archive. They do not describe
// purchase options or an actual draw (including the Dortmund and POTW sets).
// Each slot is an exact card ID in acquisition order, or an anonymous Standard.
// The viewer chooses its representative with the app's result ordering.
const dribblers="Magical Dribblers 22 Oct '26";
const groups=[
  {
    id:'mixed',label:'특수 3 · 일반 7',title:dribblers,
    slots:[null,'105896176926765',null,null,'105896176893674',
      null,null,'106800804376628',null,null]
  },
  {
    id:'special',label:'도르트문트 10장',title:'Borussia Dortmund Pack 26-27',
    slots:['105891076647836','105891076652937','105891076647837','105891076644042','105891076607840',
      '105891076647663','105891076647661','105891076664168','106802146570881','105891076665540']
  },
  {
    id:'trend',label:'POTW 10장',title:"POTW 22 Oct '26",
    slots:['52904333545669','52904333571536','52904333551882','52904333532168','52904333576000',
      '52904333546402','52904333457355','52904333527391','52904333584293','52904333543847']
  },
  {id:'standard',label:'일반 10장',title:dribblers,slots:Array(10).fill(null)}
];

export function batchCases(data){
  const cases=[];
  if(!Array.isArray(data?.packs))return cases;
  for(const {id,label,title,slots} of groups){
    const matches=data.packs.filter(pack=>pack?.packTitle===title);
    const [snapshot]=matches;
    if(matches.length!==1||!Array.isArray(snapshot.players)||!snapshot.players.length)continue;
    // Never borrow a row from another pack, or turn a missing special into
    // an extra Standard when reviewing a partial archive.
    const ids=new Set(snapshot.players.map(player=>player?.id));
    if(ids.size!==snapshot.players.length||ids.has(undefined)||
       slots.some(cardId=>cardId!==null&&!ids.has(cardId)))continue;
    const results=slots.map(cardId=>Object.freeze(cardId===null?{kind:'standard'}:{kind:'special',cardId}));
    const batch=Object.freeze({
      id:'review:'+id,commandId:'review:'+id,roundId:'review',roundNumber:1,
      count:10,coinCost:900,createdAt:data.observedAt,acknowledged:false,
      results:Object.freeze(results)
    });
    cases.push({id,label,snapshot,batch});
  }
  return cases;
}
