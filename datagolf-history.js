// DataGolf history adapter; pure functions, also usable in Node tests.
(function(root){
const norm=v=>String(v??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const n=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?'':Number(v);
const fraction=v=>{if(typeof v==='string'&&v.endsWith('%')){const x=n(v.slice(0,-1));return x===''||x<0||x>100?'':x/100;}const x=n(v);return x===''||x<0||x>100?'':x>1?x/100:x;};
const count=v=>{const x=n(v);return Number.isInteger(x)&&x>=0&&x<=18?x:'';};
const sum=(a,b)=>a===''||b===''?'':a+b;
const name=v=>String(v??'').includes(',')?String(v).split(',').map(x=>x.trim()).reverse().join(' '):String(v??'');

// Final position is authoritative; never choose the lowest partial or missed-cut score.
function winningScore(rows,fullEvent=false){
 const winnerRows=rows.filter(r=>/^(?:1|T1|1T)$/i.test(String(r.J??'').trim()));
 if(!winnerRows.length)return null;
 const maxRound=fullEvent?Math.max(0,...rows.map(r=>Number(r.K)).filter(k=>Number.isInteger(k)&&k>=1&&k<=4)):4;
 if(maxRound<2||maxRound>4)return null;
 const players=new Map();
 for(const r of winnerRows){
  const key=r.dg_id!=null&&String(r.dg_id).trim()?'id:'+r.dg_id:'name:'+norm(r.H);
  if(key==='name:')return null;
  if(!players.has(key))players.set(key,{name:r.H,rounds:new Map()});
  const p=players.get(key),k=Number(r.K),q=n(r.Q),par=n(r.N),delta=n(r.R);
  if(!Number.isInteger(k)||k<1||k>maxRound||!Number.isInteger(q)||q<=0||!Number.isInteger(par)||par<=0||delta!==q-par)return null;
  const prior=p.rounds.get(k);if(prior&&(prior.q!==q||prior.par!==par))return null;
  p.rounds.set(k,{q,par});
 }
 const winners=[];
 for(const p of players.values()){
  if(p.rounds.size!==maxRound||!Array.from({length:maxRound},(_,i)=>p.rounds.has(i+1)).every(Boolean))return null;
  const strokes=[...p.rounds.values()].reduce((sum,r)=>sum+r.q,0),par=[...p.rounds.values()].reduce((sum,r)=>sum+r.par,0);
  winners.push({name:String(p.name||''),strokes,score:strokes-par});
 }
 if(!winners.every(p=>p.score===winners[0].score&&p.strokes===winners[0].strokes))return null;
 return {score:winners[0].score,strokes:winners[0].strokes,rounds:maxRound};
}
function historyEventKey(r){return JSON.stringify([r.tour||'',String(r.B||r.C||''),r.event_id!=null&&String(r.event_id).trim()?'id:'+r.event_id:'name:'+norm(r.D)]);}
function eventWinningScores(allRows,selectedRows){
 const selected=new Map();for(const r of selectedRows){const key=historyEventKey(r);if(!selected.has(key))selected.set(key,{event:r.D,year:r.B||r.C,tour:r.tour||''});}
 const buckets=new Map();for(const r of allRows){const key=historyEventKey(r);if(!selected.has(key))continue;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(r);}
 return [...selected].map(([key,event])=>{
  const rows=buckets.get(key)||[],stored=rows.map(r=>r.event_winning_score).filter(v=>v&&Number.isInteger(v.score)&&Number.isInteger(v.strokes)&&v.strokes>0&&Number.isInteger(v.rounds)&&v.rounds>=2&&v.rounds<=4);
  const verified=stored.length&&stored.every(v=>v.score===stored[0].score&&v.strokes===stored[0].strokes&&v.rounds===stored[0].rounds)?stored[0]:null;
  const computed=winningScore(rows);
  const result=stored.length?(verified&&(!computed||(computed.score===verified.score&&computed.strokes===verified.strokes&&computed.rounds===verified.rounds))?verified:null):computed;
  return {...event,result};
 });
}

function map(payload,meta,lookup=[]){
const players=Array.isArray(payload)?payload:payload?.scores;
if(!Array.isArray(players))throw Error('Unrecognized DataGolf rounds response');
const rows=[];
for(const p of players)for(let k=1;k<=4;k++){
const r=p['round_'+k];if(!r||typeof r!=='object')continue;
const q=n(r.round_score),par=n(r.course_par);if(q===''||q<=0||!p.player_name)continue;
const year=n(payload.year??meta.year),course=String(r.course_name??'');const id=String(r.course_num??'');
const matches=lookup.filter(x=>(x.course_id&&String(x.course_id)===id&&(!x.tour||x.tour===meta.tour)||!x.course_id&&norm(x.course)===norm(course))&&(!x.year||Number(x.year)===year)).sort((a,b)=>Number(!!b.year)-Number(!!a.year)||Number(!!b.course_id)-Number(!!a.course_id));
const fw=matches.length&&Number.isInteger(Number(matches[0].fairways))&&Number(matches[0].fairways)>=1&&Number(matches[0].fairways)<=18?Number(matches[0].fairways):'';
const da=fraction(r.driving_acc),gir=fraction(r.gir),e=count(r.eagles_or_better??r.eagles_plus),b=count(r.birdies),pa=count(r.pars),bo=count(r.bogies??r.bogeys),d=count(r.doubles_or_worse??r.double_bogeys_or_worse??r.doubles_plus);
const totalBob=sum(e,b),remaining=totalBob!==''&&pa!==''&&totalBob+pa<=18?18-totalBob-pa:'';const resolvedBogey=bo===''&&remaining!==''&&d!==''&&d<=remaining?remaining-d:bo;const totalBogey=sum(resolvedBogey,d);const bogeyPlus=totalBogey!==''&&remaining!==''&&totalBogey!==remaining?'':totalBogey!==''?totalBogey:remaining;
rows.push({B:year,C:n(payload.season??meta.season),D:String(payload.event_name??meta.event_name??''),H:name(p.player_name),J:p.fin_text??'',K:k,L:course,N:par,P:r.teetime??'',Q:q,R:par===''?'':q-par,Z:da,AA:da===''||fw===''?'':Math.round(da*fw),AB:gir,AC:gir===''?'':Math.round(gir*18),AI:e,AJ:b,AK:totalBob,AL:pa,AM:resolvedBogey,AN:d,AO:bogeyPlus,dg_id:p.dg_id,course_num:id,tour:meta.tour,event_id:meta.event_id});
}const winner=winningScore(rows,true);if(winner)for(const row of rows)row.event_winning_score=winner;return rows;
}
function parseLookup(s){const lines=s.trim().split(/\r?\n/).filter(Boolean);const split=l=>[...l.matchAll(/(?:^|,)\s*(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m=>(m[1]??m[2]).replace(/""/g,'"').trim());const h=split(lines.shift()??'').map(norm);const rows=lines.map(split).map(a=>Object.fromEntries(h.map((k,i)=>[k,a[i]??'']))).map(x=>({course:x['course name']||x.course,course_id:x['course id']||x['course num'],tour:x.tour,year:x.year,fairways:Number(x.fairways)}));if(!rows.length||rows.some(x=>!(x.course||x.course_id)||!Number.isInteger(x.fairways)||x.fairways<1||x.fairways>18))throw Error('CSV needs Course Name or Course ID and Fairways (1–18).');return rows;}
const api={norm,map,parseLookup,winningScore,eventWinningScores};if(typeof module!=='undefined')module.exports=api;else root.DGHistory=api;
})(globalThis);
