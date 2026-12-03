// Pure live-scoring adapter. Missing or ambiguous measurements remain null.
(function(root){
"use strict";
const number=v=>v===null||v===undefined||v===""||typeof v==="boolean"||!Number.isFinite(Number(v))?null:Number(v);
const pick=(o,keys)=>{for(const k of keys)if(o[k]!==undefined&&o[k]!==null&&o[k]!=="")return o[k];return null;};
const waveOf=s=>({am:"AM",pm:"PM",overall:"Overall",all:"Overall",total:"Overall",morning:"AM",afternoon:"PM",morning_wave:"AM",afternoon_wave:"PM",am_wave:"AM",pm_wave:"PM"})[String(s??"").toLowerCase()]||null;
const roundOf=s=>{const m=String(s??"").match(/^(?:r(?:ound)?[_ -]?)?([1-4])$/i);return m?Number(m[1]):null;};
const label=s=>String(s??"").trim();
const positiveInt=v=>{let n=number(v);return n!==null&&n>=0&&Number.isInteger(n)?n:null;};
const sum=a=>a.every(x=>x!==null)?a.reduce((a,b)=>a+b,0):null;
function parseHoleFeed(payload){
 const rows=[],issues=[];const event=label(pick(payload||{},["event_name","event","tournament_name"]));const eventId=label(pick(payload||{},["event_id","tournament_id"]));const updated=label(pick(payload||{},["last_updated","updated_at","last_update","timestamp"]));
 function walk(o,ctx={},depth=0){
  if(!o||typeof o!=="object"||depth>12)return;
  if(Array.isArray(o)){for(const x of o)walk(x,ctx,depth+1);return;}
  const round=roundOf(pick(o,["round","round_num","round_number"]))??ctx.round;
  const wave=waveOf(pick(o,["wave","tee_time_wave","tee_wave"]))??ctx.wave;
  const course=label(pick(o,["course_name","course","course_key","course_code","course_id","course_num"]))||ctx.course||"";
  const hole=positiveInt(pick(o,["hole","hole_num","hole_number"]))??ctx.hole;const par=positiveInt(pick(o,["par","hole_par"]))??ctx.par;const effectiveWave=wave||(hole>=1&&hole<=18?"Overall":null);const isHole=pick(o,["hole","hole_num","hole_number"])!==null||ctx.waveNode===true;
  if(isHole&&hole>=1&&hole<=18&&round&&effectiveWave){
   let delta=number(pick(o,["score_to_par","avg_to_par","scoring_avg_to_par","average_to_par","scoring_average_to_par"]));
   const absolute=number(pick(o,["avg_score","average_score","scoring_average","scoring_avg"]));
   // Never infer whether a generic average is absolute or relative when it is ambiguous.
   if(delta===null&&par!==null&&absolute!==null&&absolute>=1.5&&absolute<=10)delta=absolute-par;
   if(delta!==null&&Math.abs(delta)>5)delta=null;
   const n=positiveInt(pick(o,["n","count","num_scores","num_players","holes_played","sample_size","num_rounds","players_thru"]));
   let bob=number(pick(o,["birdie_or_better_pct","bob_pct","birdie_plus_pct"])),pars=number(pick(o,["par_pct","pars_pct"])),bogey=number(pick(o,["bogey_or_worse_pct","bogey_plus_pct"]));
   const b=positiveInt(pick(o,["birdie_or_better_count","bob_count"])),p=positiveInt(pick(o,["par_count","pars_count","pars"])),g=positiveInt(pick(o,["bogey_or_worse_count","bogey_plus_count"]));
   const eagle=positiveInt(pick(o,["eagle_or_better_count","eagles_count","eagles_or_better"])),birdie=positiveInt(pick(o,["birdie_count","birdies_count","birdies"])),bogeys=positiveInt(pick(o,["bogey_count","bogeys_count","bogeys"])),double=positiveInt(pick(o,["double_or_worse_count","doubles_count","doubles_or_worse"]));
   if(n>0){if([eagle,birdie,p,bogeys,double].every(x=>x!==null)&&eagle+birdie+p+bogeys+double!==n){issues.push("Score counts do not match players through.");}else{if(bob===null){const t=b??sum([eagle,birdie]);if(t!==null)bob=100*t/n;}if(pars===null&&p!==null)pars=100*p/n;if(bogey===null){const t=g??sum([bogeys,double]);if(t!==null)bogey=100*t/n;}}}
   if([bob,pars,bogey].some(x=>x!==null&&(x<0||x>100))||([bob,pars,bogey].every(x=>x!==null)&&Math.abs(bob+pars+bogey-100)>1)){bob=pars=bogey=null;issues.push("Unrecognized distribution units.");}
   if(n!==0&&(delta!==null||bob!==null||pars!==null||bogey!==null))rows.push({round,wave:effectiveWave,course,hole,par,n,delta,bob,pars,bogey});
  }
  for(const [k,v] of Object.entries(o))if(v&&typeof v==="object"){
   const child={round:roundOf(k)??round,wave:waveOf(k)??wave,course,hole,par,waveNode:!!waveOf(k)};
   walk(v,child,depth+1);
  }
 }
 walk(payload);
 const unique=new Map();for(const r of rows){const k=[r.round,r.wave,r.course,r.hole].join("|");if(unique.has(k)){issues.push("Duplicate hole rows; ambiguous groups excluded.");unique.set(k,null);}else unique.set(k,r);}
 return {event,eventId,updated,rows:[...unique.values()].filter(Boolean),issues:[...new Set(issues)],keys:Object.keys(payload||{})};
}
function mergeWaves(rows){
 const groups=new Map();for(const r of rows){const k=[r.round,r.course,r.hole].join("|");if(!groups.has(k))groups.set(k,{});groups.get(k)[r.wave]=r;}
 const out=[...rows];for(const x of groups.values()){if(x.Overall||!x.AM||!x.PM)continue;const a=x.AM,b=x.PM;if(!(a.n>0&&b.n>0)||a.par!==b.par)continue;const n=a.n+b.n,avg=k=>a[k]===null||b[k]===null?null:(a[k]*a.n+b[k]*b.n)/n;out.push({...a,wave:"Overall",n,delta:avg("delta"),bob:avg("bob"),pars:avg("pars"),bogey:avg("bogey")});}return out;
}
function metrics(rows,first=1,last=18){
 const selected=rows.filter(x=>x.hole>=first&&x.hole<=last);
 const holes=new Set(selected.map(x=>x.hole));const complete=holes.size===last-first+1&&selected.length===holes.size;
 const total=k=>complete&&selected.every(x=>x[k]!==null)?selected.reduce((a,x)=>a+x[k],0):null;
 const rate=k=>{const t=total(k);return t===null?null:t/100;};
 return {coverage:holes.size,expectedHoles:last-first+1,delta:total("delta"),bob:rate("bob"),pars:rate("pars"),bogey:rate("bogey"),observations:complete&&selected.every(x=>x.n!==null)?selected.reduce((a,x)=>a+x.n,0):null};
}
function history(rows,course,round){const a=rows.filter(r=>String(r.L??"").trim().toLowerCase()===course.trim().toLowerCase()&&Number(r.K)===round);const avg=k=>{const values=a.map(x=>number(x[k])).filter(x=>x!==null);return values.length?values.reduce((a,b)=>a+b,0)/values.length:null;};return {n:a.length,delta:avg("R"),bob:avg("AK"),pars:avg("AL"),bogey:avg("AO")};}
function displayPlayerName(name){const raw=String(name??"").trim(),parts=raw.split(",").map(s=>s.trim());return parts.length===2&&parts.every(Boolean)?parts[1]+" "+parts[0]:raw;}
function parseLeaderboard(payload){const a=Array.isArray(payload)?payload:payload?.data??payload?.players??payload?.predictions;return Array.isArray(a)?a.filter(p=>p&&typeof p.player_name==="string").map(p=>({name:p.player_name,pos:p.current_pos??p.pos??p.position??null,score:p.current_score??p.score??null,today:p.today??null,thru:p.thru??null,rounds:[p.R1??null,p.R2??null,p.R3??null,p.R4??null],win:p.win??null,top5:p.top_5??null,top10:p.top_10??null,top20:p.top_20??null,cut:p.make_cut??p.mc??null})):[];}
// DataGolf in-play percent format returns unmarked probability fractions (0..1).
// An explicit % suffix is already in percentage points; never guess units from individual values.
function percentValue(v){
 if(typeof v!=="number"&&typeof v!=="string")return null;
 const raw=String(v).trim(),marked=raw.endsWith("%"),s=marked?raw.slice(0,-1).trim():raw;
 if(!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s))return null;
 const n=Number(s);if(!Number.isFinite(n)||n<0||n>(marked?100:1))return null;
 return marked?n:n*100;
}
// Hole distributions are already percentage points (0–100), unlike finish probabilities.
function americanFromHolePercent(v){if(typeof v!=="number"||!Number.isFinite(v)||v<=0||v>=100)return null;return v>=50?-Math.round(100*v/(100-v)):Math.round(100*(100-v)/v);}
function formatHoleProbability(v){if(typeof v!=="number"||!Number.isFinite(v)||v<0||v>100)return "—";const odds=americanFromHolePercent(v);return v.toFixed(1)+"% ("+(odds===null?"—":odds>0?"+"+odds:String(odds))+")";}
function formatFinishPercent(v){const n=percentValue(v);return n===null?"—":n.toFixed(2)+"%";}
function holeChartSeries(rows,round,course,waves){return waves.map(w=>({wave:w,holes:Array.from({length:18},(_,i)=>{const x=rows.find(r=>r.round===round&&r.course===course&&r.wave===w&&r.hole===i+1);return x&&Number.isFinite(x.delta)?x.delta:null;})}));}

 // Use the server retrieval timestamp, not the unzoned DataGolf source timestamp.
function retrievalTimestamp(feed){const s=feed?.fetched_at;if(typeof s!=="string"||!/(?:Z|[+-]\\d\\d:\\d\\d)$/i.test(s)||!Number.isFinite(Date.parse(s)))return null;return new Date(s).toISOString();}
function snapshotKey(tour,event,at,course,round,wave){return at&&event&&course&&round&&wave?JSON.stringify([tour,event,at.slice(0,4),course,round,wave]):null;}
function collectSnapshots(saved,rows,tour,event,at,sourceUpdated,currentRound){
 if(!at||!event)return 0;let added=0;const groups=new Map();
 for(const r of rows){const k=snapshotKey(tour,event,at,r.course,r.round,r.wave);if(!k)continue;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
 for(const [k,g] of groups){const m=metrics(g);if(m.delta===null)continue;const rec=saved[k]??={samples:[]};const last=rec.samples.at(-1);const sample={at,sourceUpdated:sourceUpdated||null,delta:m.delta,bob:m.bob,pars:m.pars,bogey:m.bogey,observations:m.observations};
 if(last&&Date.parse(at)<=Date.parse(last.at))continue;
 const unchanged=last&&["delta","bob","pars","bogey","observations"].every(k=>last[k]===sample[k]);
 if(unchanged&&(g[0].round!==currentRound||last.sourceUpdated===sample.sourceUpdated))continue;
 rec.samples.push(sample);rec.samples=rec.samples.slice(-300);added++;
 }return added;
}

function compactSnapshots(samples){const fields=["delta","bob","pars","bogey","observations"];return samples.slice().sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).filter((s,i,a)=>i===0||fields.some(k=>(s[k]??null)!==(a[i-1][k]??null)));}
function courseDisplayName(tour,event,id,library=[],feedCourses=[]){
 const key=String(id??"");if(!key)return "Unspecified course";
 const raw=feedCourses.find(c=>String(c.course_key??c.course_code??c.course_id??c.course_num??c.course)===key);
 const feedName=raw?.course_name??raw?.name;if(typeof feedName==="string"&&feedName.trim()&&!/^\d+$/.test(feedName.trim()))return feedName.trim();
 const matches=[...new Set(library.filter(c=>String(c.course_id)===key&&c.tour===tour).map(c=>c.course_name).filter(Boolean))];if(matches.length===1)return matches[0];
 if(tour==="pga"&&/rsm classic/i.test(event||"")){if(key==="776")return "Sea Island — Seaside";if(key==="889")return "Sea Island — Plantation";}
 if(/^\d+$/.test(key))return "Course "+key;
 return key==="lakes gc"?"The Lakes GC":key;
}

// Never show the previous tournament under the current workspace. Validate each feed independently.
function eventName(v){return typeof v==="string"?v.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/ in (?:honour|honor) of gary player$/,""):"";}
function feedIdentity(payload,kind){const meta=kind==="predictions"?(payload?.info||{}):{};return {event:label(meta.event_name??meta.tournament_name??meta.event??payload?.event_name??payload?.tournament_name??payload?.event),updated:label(meta.last_update??meta.last_updated??meta.updated_at??payload?.last_update??payload?.last_updated??payload?.updated_at??payload?.timestamp),startDate:label(meta.start_date??meta.event_start_date??payload?.start_date??payload?.event_start_date)};}
function liveFeedGate(feed,expected){
 const h=feed?.holes?.ok?feedIdentity(feed.holes.data,"holes"):null,p=feed?.predictions?.ok?feedIdentity(feed.predictions.data,"predictions"):null;
 const valid=x=>{if(!x)return false;if(!expected?.event)return true;if(!x.event||eventName(x.event)!==eventName(expected.event))return false;
  const d=String(expected.startDate||"").match(/^\d{4}-\d{2}-\d{2}$/)?.[0],s=x.startDate.match(/^\d{4}-\d{2}-\d{2}/)?.[0],u=x.updated.match(/^\d{4}-\d{2}-\d{2}/)?.[0];if(d&&s&&s!==d)return false;
  // A timestamp before the tournament week is not valid for this edition.
  if(d&&u&&Date.parse(u)<Date.parse(d)-3*86400000)return false;return true;};
 const holes=valid(h),predictions=valid(p)&&(!holes||!h.event||!p.event||eventName(h.event)===eventName(p.event));
 const rejected=[["hole scoring",h,holes],["leaderboard",p,predictions]].filter(([,x,ok])=>x&&!ok).map(([k,x])=>k+": "+(x.event||"unidentified event")+(x.updated?" ("+x.updated+")":""));
 return {holes,predictions,rejected,received:[...new Set([h?.event,p?.event].filter(Boolean))],waiting:!!expected?.event&&(!holes||!predictions)};
}
const api={eventName,feedIdentity,liveFeedGate,americanFromHolePercent,formatHoleProbability,displayPlayerName,compactSnapshots,courseDisplayName,retrievalTimestamp,snapshotKey,collectSnapshots,parseHoleFeed,mergeWaves,metrics,history,parseLeaderboard,percentValue,formatFinishPercent,holeChartSeries};if(typeof module!=="undefined")module.exports=api;else root.GolfLiveMath=api;
})(globalThis);
