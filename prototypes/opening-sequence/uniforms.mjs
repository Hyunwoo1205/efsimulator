// Home colour studies. The optional club artwork is indexed by kit ID.
// A preset describes dyes and cutting patterns only. No player data or meshes.
import { playerInput, fromSnapshot } from './card-input.mjs';
import { sampleShirt, nearestShirt } from './shirt-colour.mjs';

const white='#f6f8ff',dark='#121b31',gold='#ffd261';
function textOn(hex){
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
    .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.335?dark:white;
}

// Patterns are drawn in the same local coordinates for every garment.
function home(id,label,club,aliases,pattern,main,second,accent,shorts,socks,ink=textOn(main)){
  return Object.freeze({id,label,club,aliases,pattern,main,second,accent,shorts,socks,ink});
}
const originalKits=[
  home('BAR','바르셀로나','FC Barcelona','Barcelona|Barça|Barca|FC 바르셀로나','blau','#173f9b','#af163c',gold,'#13265b','#183782',gold),
  home('RMA','레알 마드리드','Real Madrid','Madrid Chamartin B|Real Madrid CF|레알 마드리드 CF','piping',white,'#393083','#e0b25a',white,white),
  home('ATM','아틀레티코 마드리드','Atlético Madrid','Madrid Rosas RB|Atletico de Madrid|아틀레티코','stripes','#d51630',white,'#103773','#123b94','#cf1d31','#142d64'),
  home('VIL','비야레알','Villarreal CF','Villarreal A|Villarreal','piping','#ffe033','#18458e','#15396c','#ffe033','#ffe033'),
  home('ARS','아스널','Arsenal FC','Arsenal|Arsenal R|아스날','sleeves','#ed1933',white,'#182646',white,'#ed1933'),
  home('CHE','첼시','Chelsea FC','Chelsea B|Chelsea','ripple','#1649bc','#233c92','#fb8b42','#143fa9',white),
  home('LIV','리버풀','Liverpool FC','Liverpool R|Liverpool','threads','#c11430','#9d0d23',gold,'#c11430','#c11430'),
  home('MCI','맨체스터 시티','Manchester City','Manchester B|Manchester City FC|Man City|맨시티','sash','#7dc9f4','#f7fbff','#183966',white,'#7dc9f4',dark),
  home('MUN','맨체스터 유나이티드','Manchester United','Manchester R|Man Utd|Manchester United FC|맨유','chevron','#d91d2a',dark,white,white,dark),
  home('TOT','토트넘 홋스퍼','Tottenham Hotspur','Tottenham WB|Tottenham Hotspur FC|Tottenham|토트넘','sleeves',white,'#111d42','#263974','#111d42',white),
  home('NEW','뉴캐슬 유나이티드','Newcastle United','Newcastle WB|Newcastle United FC|뉴캐슬','stripes','#151925',white,'#19bdd0','#171923','#171923'),
  home('AVL','아스톤 빌라','Aston Villa','Aston RB|Aston Villa FC|애스턴 빌라','sleeves','#811c42','#98d6f4',gold,white,'#98d6f4'),
  home('BHA','브라이턴','Brighton & Hove Albion','Brighton WB|Brighton|브라이튼','stripes','#1661cd',white,'#e4bc4d','#1651b3',white,dark),
  home('MIL','AC 밀란','AC Milan','Milano RN|Milano NR|Milan|AC밀란','stripes','#cf1e36','#141722',white,white,'#131520'),
  home('INT','인테르','Inter Milan','Lombardia NA|Internazionale Milano|FC Internazionale Milano|Inter|인터 밀란|인테르 밀란','stripes','#1544bb','#111623','#6ae3f5','#101520','#101520','#6ae3f5'),
  home('JUV','유벤투스','Juventus','Piemonte BN|Juventus FC','thin',white,'#10131c','#ffb1d1',white,white,dark),
  home('ROM','AS 로마','AS Roma','Roma|Roma GR|로마','bands','#8f1c2f','#ad2734','#ffa72d',white,'#87112c',gold),
  home('NAP','나폴리','SSC Napoli','Napoli|Napoli A','piping','#148eea','#0555b0',white,white,'#148eea',white),
  home('LAZ','라치오','S.S. Lazio','Lazio|SS Lazio','chevron','#85cffa',white,'#244074',white,'#80c6e9'),
  home('BAY','바이에른 뮌헨','FC Bayern München','Munchen RW|München RW|Bayern Munich|FC Bayern Munich|Bayern München|뮌헨','ripple','#e22238','#9c1129',white,'#d91e30','#de2039'),
  home('BVB','도르트문트','Borussia Dortmund','BVB|보루시아 도르트문트|Dortmund','slant','#ffda17','#171b22','#171b22','#171b22','#ffda17'),
  home('B04','레버쿠젠','Bayer Leverkusen','Bayer 04 Leverkusen|바이어 레버쿠젠','bands','#191a1e','#292b31','#e12e34','#151820','#191a1e'),
  home('PSG','파리 생제르맹','Paris Saint-Germain','PSG|Paris Saint Germain FC|Paris SG|파리 생제르망','centre','#132553','#d8223e',white,'#132553','#132553'),
  home('OM','마르세유','Olympique de Marseille','Marseille|올랭피크 드 마르세유','piping',white,'#1fbae2','#1c94ce',white,white,'#113a65'),
  home('OL','리옹','Olympique Lyonnais','Lyon|올랭피크 리옹','offset',white,'#d11f36','#16419a',white,white),
  home('BEN','벤피카','SL Benfica','Benfica|SL 벤피카','piping','#e51c31',white,gold,white,'#d41223'),
  home('SCP','스포르팅','Sporting CP','Sporting Clube de Portugal|스포르팅 CP','hoops','#088651',white,gold,dark,'#088651',dark),
  home('POR','포르투','FC Porto','Porto|FC 포르투','stripes','#194bba',white,gold,'#133985',white,'#122250'),
  home('AJA','아약스','Ajax','AFC Ajax|Ajax Amsterdam','panel',white,'#ce1637','#a51833',white,white,white),
  home('PSV','PSV 에인트호번','PSV Eindhoven','PSV|에인트호번','thin','#df1626',white,dark,dark,white,dark),
  home('FEY','페예노르트','Feyenoord','Feyenoord Rotterdam','split','#d31e2d',white,dark,dark,dark,'#132135'),
  home('GAL','갈라타사라이','Galatasaray SK','Galatasaray','split','#b71532','#f99b22',gold,'#a1122b','#f99821'),
  home('FEN','페네르바체','Fenerbahçe SK','Fenerbahce','stripes','#112752','#fed72a',white,white,'#142344'),
  home('FLA','플라멩구','CR Flamengo','Flamengo','hoops','#d91832','#14151d',white,white,'#171820'),
  home('MIA','인터 마이애미','Inter Miami CF','Inter Miami','piping','#ffaacb','#211d29','#30242b','#ffaacb','#ffaacb'),
  home('NSR','알 나스르','Al Nassr','Al Nassr FC|알나스르','bands','#ffe030','#234ab6','#124baf','#2354af','#ffe030')
];

// Keep the original private atlas usable without guessing which clubs it covers.
export const legacyKitIds=Object.freeze(originalKits.map(k=>k.id));
export const clubKits=Object.freeze([
  ...originalKits,
  home('AMD','아메드스포르','Amed SK','Amed SFK|Amedspor|Amed Sportif Faaliyetler','stripes','#008442','#d32632','#e6bb43','#008442','#008442','#fffefd'),
  home('BJK','베식타시','Beşiktaş JK','Besiktas JK|Beşiktaş|Besiktas Istanbul','piping','#fbfbfd','#191b20','#cc1722','#fbfbfd','#fbfbfd','#121619'),
  home('BRU','클뤼프 브뤼허','Club Brugge KV','Brugge BZ|Club Brugge|브뤼헤|클럽 브뤼헤','pins','#101319','#083566','#1587dc','#101319','#101319','#f7f8ff'),
  home('GEN','제노아','Genoa CFC','Genova RB|Genoa|Genoa Cricket and Football Club','split','#aa2138','#0e2641','#f5cd48','#0e2641','#0e2641','#f5cd48'),
  home('KAS','카슴파샤','Kasımpaşa SK','Kasimpasa SK|Kasımpaşa|Kasimpasa','stripes','#214792','#f6f8ff','#0f2956','#f6f8ff','#f6f8ff','#0f2956'),
  home('NFO','노팅엄 포레스트','Nottingham Forest','Nottingham RW|Nottingham Forest FC|노팅엄 포리스트','pins','#d6162f','#ae0d20','#f6f8ff','#f6f8ff','#d6162f','#f6f8ff'),
  home('PFC','파리 FC','Paris FC','Paris Football Club','threads','#0a1930','#1e3955','#97d3fc','#0a1930','#0a1930','#f6f8ff'),
  home('RSO','레알 소시에다드','Real Sociedad','Vasco Gipuzkoa AB|Real Sociedad de Fútbol|Real Sociedad San Sebastián','stripes','#2187da','#f6f8ff','#102447','#f6f8ff','#f6f8ff','#102447'),
  home('TRA','트라브존스포르','Trabzonspor','Trabzonspor SK','stripes','#79203b','#83c3e6','#690e34','#83c3e6','#79203b','#f6f8ff'),
  home('VAL','발렌시아','Valencia CF','Valencia BN|Valencia|Valencia Club de Fútbol','piping','#f7f8fc','#e8ecf3','#191b20','#191b20','#191b20','#18191d'),
  home('VEN','베네치아','Venezia FC','Venezia ANV|Venezia|Venezia Football Club','venice','#10182c','#184333','#f56f23','#121318','#121318','#f6f8ff'),
  home('FCT','FC 도쿄','FC Tokyo','FC TOKYO|ＦＣ東京','centre','#17398e','#dd193b','#171c38','#17398e','#df1936','#f9fafc'),
  home('FAG','파지아노 오카야마','Fagiano Okayama','Fagiano Okayama FC|ファジアーノ岡山','sleeves','#b40738','#f9fafa','#23346a','#b40738','#b40738','#f9fafc'),
  home('KAW','가와사키 프론탈레','Kawasaki Frontale','Kawasaki Frontale FC|川崎フロンターレ','threads','#38b4e8','#101723','#15639b','#10151e','#10151e','#10151e'),
  home('SHI','시미즈 S펄스','Shimizu S-Pulse','Shimizu S Pulse|시미즈 에스펄스|清水エスパルス','ripple','#ff8917','#f46009','#172a52','#ff8917','#ff8917','#172a52'),
  home('URA','우라와 레즈','Urawa Red Diamonds','Urawa Reds|浦和レッズ','piping','#dd102a','#171820','#f7f8fe','#f7f8fe','#14161c','#f9fafc'),
  home('VIS','비셀 고베','Vissel Kobe','ヴィッセル神戸','sash','#920b32','#360e1b','#ba2441','#920b32','#920b32','#f9fafc'),
  home('BOT','보타포구','Botafogo FR','Botafogo de Futebol e Regatas|Botafogo','stripes','#101117',white,white,'#101117','#96989d',dark),
  home('CHA','샤페코엔시','Associação Chapecoense de Futebol','Chapecoense AF|Chapecoense|AA Chapecoense','stripes','#068541','#087d40',white,'#068541','#068541',white),
  home('CRU','크루제이루','Cruzeiro EC','Cruzeiro Esporte Clube|Cruzeiro','sleeves','#1143ad',white,white,white,white,white),
  home('FLU','플루미넨시','Fluminense FC','Fluminense Football Club|Fluminense','stripes','#751b39','#006443',white,white,white,white),
  home('PAL','파우메이라스','SE Palmeiras','Sociedade Esportiva Palmeiras|Palmeiras','piping','#006437','#005738',white,white,'#006437',white),
  home('SAO','상파울루','São Paulo FC','Sao Paulo F.C.|São Paulo Futebol Clube|São Paulo','tricolor',white,'#d8112c','#11131b',white,white,dark)
]);

const colours=[
  ['화이트','#f2f3ee'],['실버','#b5bdc9'],['차콜','#474e59'],['블랙','#171820'],
  ['레드','#e72032'],['크림슨','#ac1632'],['버건디','#711a36'],['코랄','#fa5a56'],
  ['오렌지','#fa7822'],['골드','#f5ae27'],['옐로','#ffe03a'],['라임','#aad938'],
  ['그린','#149459'],['포레스트','#095536'],['민트','#66e4bc'],['틸','#08786f'],
  ['시안','#11b9cc'],['스카이','#80c8ef'],['블루','#225cd6'],['로열 블루','#183b99'],
  ['네이비','#142852'],['퍼플','#6434ac'],['라벤더','#b0a0ea'],['핑크','#f365aa']
];
const swatches=colours.map(([,hex])=>hex);
export const solidKits=Object.freeze(colours.map(([label,main],i)=>{
  const ink=textOn(main);
  return home('solid-'+i,label,'','','plain',main,main,ink,main,main,ink);
}));
const byId=new Map([...clubKits,...solidKits].map(k=>[k.id,k]));
const normal=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const byName=new Map();
for(const kit of clubKits)for(const n of [kit.club,kit.label,...kit.aliases.split('|')]){
  const key=normal(n);
  if(byName.has(key)&&byName.get(key)!==kit)throw Error('Duplicate club name: '+n);
  byName.set(key,kit);
}
export function findClub(name){
  return typeof name==='string'?byName.get(normal(name))??null:null;
}

// Retain existing badge artwork when the raw club has an atlas match.
// Palette-only kits deliberately have no badge or sponsor substitute.
export function withCatalogKit(profile,kit){
  if(!kit)return profile;
  const base=findClub(profile.club);
  const {club,pattern,main,second,accent,shorts,socks}=kit;
  const ink=base?.id==='BAR'||base?.id==='POR'?base.ink:textOn(main);
  const outfit=home(base?.id??'CAT',club,club,'',pattern,main,second,accent,shorts,socks,ink);
  return {...profile,club,source:'catalog',kit:outfit};
}

export function resolveUniform(input,{kitId,image,box,metadata}={}){
  const player=playerInput(input,metadata);
  if(!player)return null;
  const manual=byId.get(kitId);
  let kit=manual||findClub(player.club),source=manual?'manual':'club',sampled=null;
  if(!kit){
    sampled=sampleShirt(image,box);
    source=sampled?'card':player.color?'color':'default';
    const colour=nearestShirt(sampled||player.color,swatches);
    kit=solidKits[swatches.indexOf(colour)]??solidKits[15];
  }
  return {...player,club:kit.club||player.club,kit,source,sampled};
}

// Read only the selected card. Do not request a new player list, invent a
// number, or consume a draw when the matching snapshot is unavailable.
export function snapshotUniform(snapshot,result,options={}){
  const player=fromSnapshot(snapshot,result,options.metadata);
  return player?resolveUniform(player,{...options,metadata:undefined}):null;
}

// Name, shirt and gate tests. The first example follows the supplied still.
// Other examples are fictional, independent of the live draw and current roster.
export const samples=Object.freeze([
  {name:'Lamine Yamal',club:'FC Barcelona',number:10,position:'RWF',rating:88},
  {name:'STUDIO XI',club:'',number:11,position:'GK',rating:96,color:'#08786f'},
  {name:'Álex Novera',shirtName:'NOVERA',club:'Real Madrid',number:8,position:'CMF',rating:90},
  {name:'Eli Park',shirtName:'PARK',club:'Arsenal FC',number:7,position:'LWF',rating:87},
  {name:'Luca Ferro',shirtName:'FERRO',club:'Inter Milan',number:23,position:'CB',rating:85},
  {name:'J. Morel',shirtName:'MOREL',club:'Paris Saint-Germain',number:19,position:'CF',rating:91},
  {name:'한이준',club:'Studio Athletic',number:27,position:'AMF',rating:83,color:'#f28324'}
]);
