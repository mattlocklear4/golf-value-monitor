(function(root){
const norm=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const display=v=>String(v??"").includes(",")?String(v).split(",").map(x=>x.trim()).reverse().join(" "):String(v??"").trim();
const valid=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1;
function monthBefore(date,n){const d=new Date(date+"T00:00:00Z");if(!Number.isFinite(+d))return "";const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-n);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.toISOString().slice(0,10);}
function tournamentWeight(n,settings){return n===0?0:n<settings.threshold1?settings.wSmall:n<settings.threshold2?settings.wMedium:settings.wLarge;}
function weights(n,s){const t=tournamentWeight(n,s),left=1-s.career-t;if(left< -1e-9)throw Error("Career and tournament weights exceed 100%");return [s.career,Math.max(0,left)*(1-s.recent),Math.max(0,left)*s.recent,t];}
function project(stats,s,forecast,opportunities){const original=weights(stats[3].n,s);const available=original.map((v,i)=>valid(stats[i].avg)&&stats[i].n>0?v:0);const total=available.reduce((a,b)=>a+b,0);const applied=available.map(v=>total?v/total:0);const weighted=total?applied.reduce((a,b,i)=>a+b*(valid(stats[i].avg)?stats[i].avg:0),0):null;const factor=valid(forecast)&&s.tour>0&&s.tour<=1?forecast/s.tour:null;const raw=weighted!==null&&factor!==null?weighted*factor:null;const accuracy=raw===null?null:Math.min(1,Math.max(0,raw));return {weights:applied,weighted,factor,raw,accuracy,hits:accuracy===null?null:accuracy*opportunities,sd:s.sd,capped:raw!==null&&raw>1};}
function historyMatch(row,criteria){
 if(!criteria)return false;
 const [,,event,eventName,course,courseName,date]=row;
 if(criteria.editions?.length)return criteria.editions.some(x=>String(x.year)===date.slice(0,4)&&(x.eventId?String(x.eventId)===event:norm(x.event)===norm(eventName))&&(!x.courseId&&!x.course|| (x.courseId?String(x.courseId)===course:norm(x.course)===norm(courseName))));
 return !!criteria.event&&(norm(eventName)===norm(criteria.event)||String(event)===criteria.event)&&(!criteria.course||(String(course)===criteria.course||norm(courseName)===norm(criteria.course)));
}
function summarize(rows,players,cutoff,criteria,metric){
 const ix=metric==="gir"?9:8,lo6=monthBefore(cutoff,6),lo2=monthBefore(cutoff,2),byId=new Map(),byName=new Map(),seen=new Set();
 for(const r of rows){if(!Array.isArray(r)||!r[6]||r[6]>=cutoff||!valid(r[ix]))continue;const key=[r[0],r[2],r[6].slice(0,4),r[7]].join("|");if(seen.has(key))continue;seen.add(key);if(!byId.has(r[0]))byId.set(r[0],[]);byId.get(r[0]).push(r);const n=norm(display(r[1]));if(!byName.has(n))byName.set(n,new Set());byName.get(n).add(r[0]);}
 return players.map(p=>{const ids=byName.get(norm(display(p.name))),id=p.dg_id?String(p.dg_id):ids?.size===1?[...ids][0]:null,rs=byId.get(id)||[],buckets=[rs,rs.filter(r=>r[6]>=lo6),rs.filter(r=>r[6]>=lo2),rs.filter(r=>historyMatch(r,criteria))];return {name:p.name,dg_id:id||"",stats:buckets.map(b=>({n:b.length,avg:b.length?b.reduce((s,r)=>s+r[ix],0)/b.length:null}))};});
}
// Tee times are course-local wall-clock values, never converted using browser timezone.
// A zoned timestamp cannot be interpreted safely without a verified course timezone.
function teeMinutes(value){
 const raw=String(value??"").trim().replace(/[\u00a0\u202f]/g," ").replace(/^\s*(?:[●•]\s*)/,"").replace(/\s*\*$/,"").trim().replace(/^(?:\d{1,2}\/\d{1,2}\/\d{4})[ ,]+/,"");
 const match=raw.match(/^(?:\d{4}-\d{2}-\d{2}[T ,]+)?(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?$/i);
 if(!match)return null;
 let h=Number(match[1]),min=Number(match[2]);const suffix=match[3]?.toLowerCase()[0];
 if(min>59||h>23||(suffix&&(h<1||h>12)))return null;
 if(suffix)h=h%12+(suffix==="p"?12:0);
 return 60*h+min;
}
function teeLabel(value){const n=teeMinutes(value);if(n===null)return "—";const h=Math.floor(n/60);return (h%12||12)+":"+String(n%60).padStart(2,"0")+(h>=12?" PM":" AM")+(String(value).trim().endsWith("*")?" *":"");}
function waveAssignment(tee,cutoff,override){if(override==="AM"||override==="PM")return override;const time=teeMinutes(tee),boundary=teeMinutes(cutoff);return time===null||boundary===null?"Unknown":time<boundary?"AM":"PM";}
function forecastValue(v){return v==null||String(v).trim()===""||!valid(Number(v)/100)?null:Number(v)/100;}
function waveForecast(settings,round,tee,override){
 const split=settings.waves?.[round]||{},wave=waveAssignment(tee,split.cutoff||"12:00",override);
 if(!split.enabled)return {wave,forecast:forecastValue(settings.pred?.[round]),source:"Overall"};
 return {wave,forecast:wave==="AM"?forecastValue(split.am):wave==="PM"?forecastValue(split.pm):null,source:wave==="Unknown"?"Missing tee time":wave};
}
function manualTee(board,round,name){
 const aliases={"benjamin james":"ben james","john keefer":"johnny keefer","jordan smith":"jordan l smith","hao tong li":"haotong li",...(board?.aliases||{})};
 const key=x=>{const k=norm(display(x));return Object.hasOwn(aliases,k)?aliases[k]:k;};
 const k=key(name),rows=board?.rounds?.[String(round)]?.manualTeeTimes;
 if(!k||!Array.isArray(rows))return "";
 const hits=rows.filter(p=>key(p?.name)===k&&teeMinutes(p?.teeTime)!==null);
 return hits.length===1?hits[0].teeTime:"";
}
function tournamentTee(board,round,name,id,accuracyField,accuracyTime){
 const f=board?.rounds?.tournamentField;
 if(!f||!Array.isArray(f.players))return "";
 const aliases={"benjamin james":"ben james","john keefer":"johnny keefer","jordan smith":"jordan l smith","hao tong li":"haotong li",...(board?.aliases||{})};
 const key=x=>{const k=norm(display(x));return Object.hasOwn(aliases,k)?aliases[k]:k;};
 const byId=id?f.players.filter(p=>p.dg_id&&String(p.dg_id)===String(id)):[],hits=byId.length?byId:f.players.filter(p=>key(p.name)===key(name));
 if(hits.length!==1)return "";
 const p=hits[0],raw=p.teeTimes?.[round];if(teeMinutes(raw)===null)return "";
 if(teeMinutes(accuracyTime)!==null&&(Date.parse(accuracyField?.checkedAt||accuracyField?.updated||'')||0)>(Date.parse(f.checkedAt||'')||0))return "";
 return teeLabel(raw).replace(/\s*\*$/,"")+(String(p.startHoles?.[round])==="10"||String(raw).trim().endsWith("*")?" *":"");
}
const api={tournamentTee,manualTee,norm,display,valid,monthBefore,tournamentWeight,weights,project,historyMatch,summarize,teeMinutes,teeLabel,waveAssignment,forecastValue,waveForecast};if(typeof module!=="undefined")module.exports=api;else root.AccuracyMath=api;
})(globalThis);