import { cardMetadata } from './card-input.mjs';

// Personal preview only. The archived cards do not carry numbers. These
// prints refer to 2025/26 club shirts, keyed by card and observed team,
// never a live roster or a guessed match on a player's name.
const shirts=new Map([
  // https://www.realsociedad.eus/es/noticias/detalle/dorsales-definitivos
  // https://www.laliga.com/en-GB/match/temporada-2025-2026-laliga-ea-sports-real-sociedad-real-madrid-4
  ['106798388457476',['Vasco Gipuzkoa AB',10,'OYARZABAL']],
  ['52904333532168',['Vasco Gipuzkoa AB',14,'TAKE']],
  // https://www.uefa.com/newsfiles/uefacup/2026/2048141_FR.pdf#page=1
  ['106798388461815',['Nottingham RW',10,'GIBBS-WHITE']],
  // https://www.uefa.com/newsfiles/UCL/2026/2047767_LU.pdf#page=1
  ['52912655086762',['Brugge BZ',7,'TRESOLDI']],
  // https://veneziafc.it/news/serie-b-25-26-i-numeri-di-maglia
  ['52904333545669',['Venezia ANV',1,'STANKOVIĆ']],
  // https://www.valenciacf.com/valencia-cf-squad-numbers-for-the-2025-26-season
  ['105896176893674',['Valencia BN',7,'DANJUMA']],
  // https://www.uefa.com/newsfiles/UCL/2026/2047764_FR.pdf#page=1
  ['105891076647661',['Borussia Dortmund',1,'KOBEL']],
  ['105891076647663',['Borussia Dortmund',3,'ANTON']],
  ['105891076652937',['Borussia Dortmund',7,'BELLINGHAM']],
  ['106802146570881',['Borussia Dortmund',8,'NMECHA']],
  ['105891076607840',['Borussia Dortmund',9,'GUIRASSY']],
  ['105892687260495',['Borussia Dortmund',14,'BEIER']],
  ['105891076644042',['Borussia Dortmund',24,'SVENSSON']],
  ['105891076647836',['Borussia Dortmund',26,'RYERSON']],
  ['106796241006650',['Borussia Dortmund',17,'CHUKWUEMEKA']],
  ['105892687220862',['Borussia Dortmund',20,'SABITZER']],
  ['105892687251310',['Borussia Dortmund',21,'FÁBIO SILVA']],
  ['105896176957170',['Borussia Dortmund',40,'INACIO']],
  // https://www.uefa.com/newsfiles/UCL/2026/2046032_LU.pdf#page=1
  ['105891076647837',['Borussia Dortmund',4,'SCHLOTTERBECK']],
  ['105892687165161',['Borussia Dortmund',23,'CAN']],
  // https://www.uefa.com/newsfiles/UCL/2026/2046042_LU.pdf#page=1
  ['52904333527391',['Chelsea B',7,'PEDRO NETO']],
  // https://www.uefa.com/newsfiles/UCL/2026/2048074_LU.pdf#page=1
  ['52912655024346',['Arsenal FC',10,'EZE']],
  // https://www.brightonandhovealbion.com/media-article/2025-26-squad-numbers-confirmed
  ['52904333571536',['Brighton WB',25,'GOMEZ']],
  // https://www.uefa.com/newsfiles/UCL/2026/2047762_LU.pdf#page=1
  ['106798388454829',['Piemonte BN',5,'LOCATELLI']],
  ['106798656890465',['Galatasaray SK',34,'TORREIRA']],
  ['53988275907363',['Galatasaray SK',42,'BARDAKCI']],
  // https://www.uefa.com/newsfiles/uefacup/2026/2046155_FR.pdf#page=1
  ['106798656929345',['Fenerbahce SK',3,'BROWN']],
  ['53988275902638',['Fenerbahce SK',17,'KAHVECİ']],
  // https://www.sslazio.it/it/news/comunicati/serie-a-enilive-or-la-nuova-lista-dei-calciatori-biancocelesti
  ['105896176926765',['S.S. Lazio',14,'NOSLIN']],
  // https://www.acmilan.com/en/match-center/2025-26-serie-a-ac-milan-parma-g2558765
  ['106798388407327',['AC Milan',16,'MAIGNAN']],
  ['52904333457355',['AC Milan',12,'RABIOT']],
  // https://www.fcbarcelona.com/en/football/first-team/news/4354446/202526-first-team-shirt-numbers-confirmed/featured
  ['106800804376628',['FC Barcelona',11,'RAPHINHA']],
  ['52904333576000',['FC Barcelona',5,'CUBARSÍ']],
  // https://www.psg.fr/en/content/the-squad-for-psg-monaco-ligue-1-25e-journee-2025-2026
  ['52904333546402',['Paris Saint-Germain',6,'ZABARNYI']],
  ['52912655044507',['Paris Saint-Germain',17,'VITINHA']],
  ['106800804418912',['Paris Saint-Germain',14,'DOUÉ']],
  // https://www.uefa.com/newsfiles/UCL/2026/2045915_FR.pdf#page=1
  ['52904333543847',['Manchester B',9,'HAALAND']],
  ['106800804393500',['Manchester B',11,'DOKU']],
]);

const fields=['id','name','slug','position','overallRating','playingStyle','playingStyleDefensive','imageUrl','playerType'];
export function reviewData(source){
  const packs=[],teams=cardMetadata(source),prints={};
  const titles=new Map(source.observations.flatMap(row=>row.verified_fields?.packs??[]).map(p=>[p.slug,p.name]));
  const seen=new Set();
  for(const row of source.observations){
    const {pack_source_id:key,players_payload:list}=row.verified_fields??{};
    if(!key||!list?.length)continue;
    const players=list.map(p=>{
      if(!teams[p.id]||seen.has(p.id))throw Error('Missing or ambiguous review card '+p.id);
      seen.add(p.id);
      const [team,number,shirtName]=shirts.get(p.id)??[];
      if(team===teams[p.id].team)prints[p.id]={number,shirtName};
      return Object.fromEntries(fields.map(f=>[f,p[f]==='$undefined'?null:p[f]]));
    });
    packs.push({packTitle:titles.get(key)??key,players});
  }
  return {packs,teams,prints,observedAt:source.observed_at};
}
