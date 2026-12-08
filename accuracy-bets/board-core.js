(function(root){"use strict";
const A=typeof module!=="undefined"?require("../accuracy/accuracy-math.js"):root.AccuracyMath;
const P=typeof module!=="undefined"?require("../accuracy/accuracy-probability.js"):root.AccuracyProbability;
const BOOKS=["DraftKings","FanDuel","Caesars","Fanatics"];
const defaults=metric=>metric==="gir"?{model:"hybrid",sd:2.15}:{model:"binomial",sd:2};
const nameKey=name=>A.norm(A.display(name));
const num=x=>typeof x==="number"&&Number.isFinite(x);
function parseOdds(x){const s=String(x??"").trim().replace(/[−–]/g,"-");if(/^(?:evens?|even money|evs)$/i.test(s))return 100;if(!/^[+-]?\d+$/.test(s))return null;const v=Number(s);return Number.isSafeInteger(v)&&Math.abs(v)>=100&&Math.abs(v)<=1000000?v:null;}
function missing(x){return /^(?:|—|–|-|n\/a|na|no line|no odds|off|locked)$/i.test(String(x??"").trim());}
function parseTSV(input,n){
 const records=Object.create(null),errors=[],duplicates=[];let valid=0;
 for(const [i,row] of String(input??"").split(/\r?\n/).entries()){
  if(!row.trim())continue;const a=row.split("\t").map(v=>v.trim().replace(/^"|"$/g,""));
  if(i===0&&/^(player(?: name)?|name|golfer)$/i.test(a[0]))continue;
  if(a.length!==4){errors.push("Row "+(i+1)+": expected four tab-separated columns");continue;}
  const [name,lineText,o,u]=a;if(missing(lineText))continue;
  const line=Number(lineText),over=parseOdds(o),under=parseOdds(u),key=nameKey(name);
  if(!key||!Number.isFinite(line)||!Number.isInteger(line*2)||line<=0||line>=n||(!missing(o)&&over===null)||(!missing(u)&&under===null)||(over===null&&under===null)){errors.push("Row "+(i+1)+": invalid player, line or price");continue;}
  const rec={name,line,over,under};if(Object.hasOwn(records,key)){const old=records[key];if(old.line!==line||old.over!==over||old.under!==under){duplicates.push(name);continue;}else continue;}
  records[key]=rec;valid++;
 }
 return {records,valid,errors,duplicates};
}
function replaceBook(store,metric,round,book,parsed,stamp){
 if(!["fw","gir"].includes(metric)||!Number.isInteger(round)||round<1||round>4||!BOOKS.includes(book))throw Error("Invalid market scope");
 if(!parsed.valid||parsed.duplicates.length)return false;
 store[metric]??={};store[metric][round]??={};store[metric][round][book]={records:parsed.records,stamp};return true;
}
function config(metric,raw){
 const keys=["career","recent","sd","tour","op","wSmall","threshold1","wMedium","threshold2","wLarge"];
 const s={...raw,op:metric==="gir"?18:raw?.op};
 if(keys.some(k=>!num(s[k]))||s.career<0||s.career>100||s.recent<0||s.recent>100||s.tour<=0||s.tour>100||s.sd<=0||s.op<1||s.op>18||!Number.isInteger(s.op)||!Number.isInteger(s.threshold1)||!Number.isInteger(s.threshold2)||s.threshold1<1||s.threshold2<=s.threshold1||[s.wSmall,s.wMedium,s.wLarge].some(w=>w<0||w+s.career>100))throw Error("Invalid production projection settings");
 return {...s,career:s.career/100,recent:s.recent/100,tour:s.tour/100,wSmall:s.wSmall/100,wMedium:s.wMedium/100,wLarge:s.wLarge/100};
}
function criteria(common,history){if(common.historyEvent?.trim())return {event:common.historyEvent.trim(),course:common.historyCourse?.trim()||""};
 const editions=[...new Map(history.filter(r=>r.tour==="pga"&&r.B&&r.D).map(r=>{const x={year:r.B,eventId:r.event_id||"",event:r.D,courseId:r.course_num||"",course:r.L||""};return [JSON.stringify(x),x]})).values()];
 return editions.length?{editions}:common.event?{event:common.event,course:common.historyCourse?.trim()||""}:null;
}
function buildProjections({metric,round,payload,archive,history=[],board={}}){
 if(!payload?.settings?.[metric]||!payload?.common)return {rows:[],n:metric==="gir"?18:null,coverage:"No saved projections",missing:[]};
 const raw=payload.settings[metric],s=config(metric,raw),common=payload.common,players=payload.players||[],from=Number(common.from),to=Number(common.to);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(common.cutoff||"")||!Number.isInteger(from)||!Number.isInteger(to)||from<2004||to<from||to>2100)throw Error("Invalid history range or cutoff");
 const years=Array.from({length:to-from+1},(_,i)=>i+from),loaded=years.filter(y=>archive.has(y)),missing=years.filter(y=>!archive.has(y));
 const rs=A.summarize(loaded.flatMap(y=>archive.get(y).rows),players,common.cutoff,criteria(common,history),metric),w=raw.waves?.[round-1]||{},fallback=new Map();
 // Explicit round manual tee-time overrides, then DataGolf field, then scoring CSV.
 if(!payload.fieldMeta||A.norm(payload.fieldMeta.event)===A.norm(common.event))for(const p of board.rounds?.[String(round)]?.players||[])if(p.name)fallback.set(nameKey(p.name),p.teeTime||p.tee||"");
 const rows=rs.map(r=>{const player=players.find(p=>r.dg_id&&String(p.dg_id)===String(r.dg_id))||players.find(p=>nameKey(p.name)===nameKey(r.name));const manual=A.manualTee?A.manualTee(board,round,r.name):"",direct=player?.teeTimes?.[round],shared=A.tournamentTee?A.tournamentTee(board,round,r.name,r.dg_id,payload.fieldMeta,direct):"",tee=A.teeMinutes(manual)!==null?manual:A.teeMinutes(shared)!==null?shared:A.teeMinutes(direct)!==null?direct:fallback.get(nameKey(r.name))||direct||"";const override=w.overrides?.[r.dg_id?"id:"+r.dg_id:"name:"+nameKey(r.name)]||"";const selected=A.waveForecast(raw,round-1,tee,override);return {...r,tee,wave:selected.wave,...A.project(r.stats,s,selected.forecast,s.op)};});
 return {rows,n:s.op,coverage:loaded.length+"/"+years.length+" selected archive years",missing,loaded:loaded.length};
}
function makeRows(players,markets){
 const map=new Map(),ambiguous=new Set();
 for(const p of players){const k=nameKey(p.name);if(map.has(k)){ambiguous.add(k);map.get(k).ambiguous=true;}else map.set(k,{...p,key:k,offers:{}});}
 for(const book of BOOKS)for(const [k,r] of Object.entries(markets?.[book]?.records||{})){if(!map.has(k))map.set(k,{name:r.name,key:k,hits:null,tee:"",wave:"Unknown",pending:true,offers:{}});map.get(k).offers[book]=r;}
 return [...map.values()];
}
function price(row,offer,n,cfg){
 if(!offer)return {status:"no-line"};
 if(row.ambiguous||row.pending||!num(row.hits)||!num(n))return {status:"pending",reason:row.ambiguous?"Ambiguous player":row.pending?"Awaiting field match":"Awaiting projection"};
 if(row.capped||row.hits<=0||row.hits>=n)return {status:"review",reason:"Boundary projection"};
 if(offer.line<=0||offer.line>=n)return {status:"review",reason:"Line outside course opportunities"};
 try{const q=P.quote({n,mean:row.hits,model:cfg.model,sd:cfg.sd,line:offer.line,overOdds:offer.over,underOdds:offer.under});
 if(q.reviewRequired)return {status:"review",reason:"Infeasible variance"};
 return q;}catch(e){return {status:"review",reason:e.message};}
}
function collectBest({round,payload,archive,history,board,bet,includeNonPositive=false}){
 const out=[];let partial=false;
 for(const metric of ["fw","gir"]){const market=bet?.store?.[metric]?.[round];if(!market||!Object.values(market).some(b=>Object.keys(b?.records||{}).length))continue;const proj=buildProjections({metric,round:Number(round),payload,archive,history,board});if(proj.missing.length){partial=true;continue;}const d=defaults(metric),saved=bet?.models?.[metric],cfg={model:saved?.model==="hybrid"||saved?.model==="binomial"?saved.model:d.model,sd:num(saved?.sd)&&saved.sd>0&&saved.sd<=9?saved.sd:d.sd};for(const row of makeRows(proj.rows,market))for(const book of BOOKS){const o=row.offers[book],q=price(row,o,proj.n,cfg);if(q.status!=="calculated")continue;for(const side of ["over","under"]){const v=q[side];if(!num(v.market?.roi)||(!includeNonPositive&&v.market.roi<=0))continue;out.push({p:{name:A.display(row.name)},prop:metric==="fw"?"Fairways Hit":"GIR",book,side:side==="over"?"Over":"Under",line:o.line,odds:o[side],fair:v.fairAmerican<0?"−"+Math.round(-v.fairAmerican):"+"+Math.round(v.fairAmerican),roi:v.market.roi});}}}
 return {rows:out,partial};
}
const api={BOOKS,defaults,nameKey,parseOdds,parseTSV,replaceBook,config,criteria,buildProjections,makeRows,price,collectBest};if(typeof module!=="undefined")module.exports=api;else root.AccuracyBoard=api;
})(globalThis);