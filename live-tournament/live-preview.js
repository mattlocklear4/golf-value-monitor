(()=>{
"use strict";
const M=window.GolfLiveMath,$=id=>document.getElementById(id),S="golf-live-preview-snapshots-v2";let feed=null,parsed=null,rows=[],players=[],busy=false,sequence=0,last=0,saved={};try{saved=JSON.parse(localStorage.getItem(S)||"{}")||{}}catch{}
const params=new URLSearchParams(location.search),requestedTour=params.get("tour"),requestedEvent=params.get("event")?.trim(),expected=["pga","euro"].includes(requestedTour)&&requestedEvent?{tour:requestedTour,event:requestedEvent,startDate:params.get("start_date")||""}:null;
if(expected){$("tour").value=expected.tour;$("tour").disabled=true;$("event").textContent=expected.event;$("workspaceScope").textContent="Following selected tournament workspace. Switch workspaces to change tournament.";}
const fmt=(v,d=2,sign=false)=>Number.isFinite(v)?(sign&&v>0?"+":"")+v.toFixed(d):"—";
const val=v=>v==null||v===""?"—":typeof v==="object"?"—":String(v);
const cell=(tr,v)=>{const td=document.createElement("td");td.textContent=val(v);tr.append(td);return td;};
function table(id,records){const b=$(id);b.replaceChildren();for(const record of records){const tr=document.createElement("tr");record.forEach(v=>cell(tr,v));b.append(tr);}}
let courseLibrary=[];function courseLabel(v){return M.courseDisplayName($("tour").value,parsed?.event,v,courseLibrary,feed?.holes?.data?.courses||[]);}function options(id,list,wanted){const e=$(id);e.replaceChildren(...list.map(v=>new Option(id==="course"?courseLabel(v):String(v),String(v))));if(list.map(String).includes(String(wanted)))e.value=String(wanted);}
const round=()=>Number($("round").value),course=()=>$("course").value,wave=()=>$("wave").value;
const group=(r,w)=>rows.filter(x=>x.round===r&&x.course===course()&&x.wave===w);
const metric=(r,w)=>M.metrics(group(r,w)),diff=(a,b)=>a!==null&&b!==null?a-b:null;
function timestamp(){return M.retrievalTimestamp(feed);}
function scope(){return M.snapshotKey($("tour").value,parsed?.eventId||parsed?.event,timestamp(),course(),round(),wave());}
function persist(){try{localStorage.setItem(S,JSON.stringify(saved));return true;}catch{return false;}}
function capture(){if(!parsed)return;const n=M.collectSnapshots(saved,rows,$("tour").value,parsed.eventId||parsed.event,timestamp(),parsed.updated,Number(feed?.holes?.data?.current_round));if(n)persist();}
function svg(tag,attrs,content){const e=document.createElementNS("http://www.w3.org/2000/svg",tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));if(content!==undefined)e.textContent=content;return e;}
function drawHoleChart(){
 const el=$("chart"),split=$("splitWaves").checked,series=M.holeChartSeries(rows,round(),course(),split?["AM","PM"]:[wave()]);
 const width=split?1080:720,height=230,base=110,left=35,right=10,step=(width-left-right)/18;
 $("chartWrap").classList.toggle("split",split);$("chartLegend").hidden=!split;el.setAttribute("viewBox","0 0 "+width+" "+height);el.setAttribute("aria-label",split?"AM and PM hole scoring averages compared with par":"Hole scoring averages compared with par, "+wave());el.replaceChildren();
 const d=series.flatMap(s=>s.holes).filter(Number.isFinite);
 if(!d.length){el.append(svg("text",{x:width/2,y:115,fill:"#9fb1c7","text-anchor":"middle"},"No validated "+(split?"AM/PM":"hole")+" averages"));return;}
 const scale=85/Math.max(.5,...d.map(Math.abs));el.append(svg("line",{x1:left,y1:base,x2:width-right,y2:base,stroke:"#6c8098"}));
 for(let h=0;h<18;h++){
  const center=left+(h+.5)*step;el.append(svg("text",{x:center,y:220,fill:"#9fb1c7","font-size":11,"text-anchor":"middle"},h+1));
  series.forEach((s,i)=>{const v=s.holes[h],bw=split?step*.40:step*.70,x=split?center+(i===0?-bw-1:1):center-bw/2,cx=x+bw/2;
   if(v===null){if(split)el.append(svg("text",{x:cx,y:base-5,fill:"#9fb1c7","font-size":9,"text-anchor":"middle"},"—"));return;}
   const fill=split?(i===0?"#38b884":"#509cde"):(v>0?"#d66b72":"#38b884");
   const bar=svg("rect",{x,y:base-Math.max(0,v)*scale,width:bw,height:Math.max(1,Math.abs(v)*scale),fill,rx:2});
   bar.append(svg("title",{},s.wave+" · Hole "+(h+1)+": "+fmt(v,2,true)));el.append(bar);
   el.append(svg("text",{x:cx,y:v>=0?base-v*scale-5:base-v*scale+12,fill:"#dceafa","font-size":9,"text-anchor":"middle"},fmt(v,2,true)));
  });
 }
}
const ET=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"});
const et=t=>Number.isFinite(Date.parse(t))?ET.format(new Date(t)):"—";
let cloud={},cloudStatus="Not requested",cloudRequest=0;
function waveKey(w){return M.snapshotKey($("tour").value,parsed?.eventId||parsed?.event,timestamp(),course(),round(),w);}
function trendSamples(w){const key=waveKey(w),local=saved[key]?.samples||[],remote=cloud[key]||[];if(!remote.length)return M.compactSnapshots(local);
 const out=[...remote];for(const s of local){if(Date.parse(s.at)<Date.parse(remote[0].at))out.push(s);else if(Date.parse(s.at)>Date.parse(remote.at(-1).at)&&["delta","bob","pars","bogey","observations"].some(k=>s[k]!==remote.at(-1)[k]))out.push(s);}
 return M.compactSnapshots(out);}
async function loadCloud(){
 const n=++cloudRequest,key=scope(),event=parsed?.eventId||parsed?.event,at=timestamp();if(!key||!event||!at){cloudStatus="No identified round";return;}
 cloudStatus="Loading cloud history…";render();try{
 const {data,error}=await window.golfPagesAuth.client.from("golf_live_preview_snapshots").select("wave,observed_at,source_updated,delta,bob,pars,bogey,observations").eq("tour",$("tour").value).eq("event_key",event).eq("season",Number(at.slice(0,4))).eq("course",course()).eq("round_num",round()).order("observed_at",{ascending:false}).limit(900);
 if(n!==cloudRequest)return;if(error)throw error;
 for(const w of ["Overall","AM","PM"])cloud[waveKey(w)]=(data||[]).filter(s=>s.wave===w).reverse().map(s=>({at:s.observed_at,sourceUpdated:s.source_updated,delta:s.delta,bob:s.bob,pars:s.pars,bogey:s.bogey,observations:s.observations}));
 cloudStatus="Cloud history loaded";render();
 }catch{if(n===cloudRequest){cloudStatus="Cloud history unavailable; local fallback";render();}}
}
function drawTrend(rec){
 const el=$("trend"),split=$("trendWaves").checked,waves=split?["AM","PM"]:[wave()],colors=split?["#50e3a4","#65a9ef"]:["#50e3a4"];
 const series=waves.map((w,i)=>({w,color:colors[i],samples:trendSamples(w),forecast:saved[waveKey(w)]?.forecast}));
 const selected=trendSamples(wave()),latest=selected.at(-1),forecast=rec?.forecast,live=metric(round(),wave()).delta;
 $("trendCurrent").textContent=fmt(live??latest?.delta,2,true);$("trendForecast").textContent=fmt(forecast,2,true);$("trendDiff").textContent=fmt(diff(live??latest?.delta??null,Number.isFinite(forecast)?forecast:null),2,true);
 $("trendScope").textContent=wave()+" · Round "+(round()||"—");$("trendLegend").textContent=split?"Green: AM · Blue: PM · Dashed: saved wave forecast":"Green: "+wave()+" · Gold dashed: saved forecast";
 el.replaceChildren();const samples=series.flatMap(s=>s.samples).filter(s=>Number.isFinite(s.delta)&&Number.isFinite(Date.parse(s.at))),values=[...samples.map(s=>s.delta),...series.map(s=>s.forecast).filter(Number.isFinite)];
 if(!values.length){el.append(svg("text",{x:360,y:106,fill:"#9fb1c7","text-anchor":"middle","font-size":13},"No qualifying snapshots yet"));return;}
 const min=Math.min(...values),max=Math.max(...values),raw=Math.max(.2,(max-min)/4),step=[.1,.2,.25,.5,1,2,2.5,5,10,20,50,100].find(x=>x>=raw)||Math.ceil(raw/100)*100;
 const lo=Math.floor((min-step*.3)/step)*step,hi=Math.ceil((max+step*.3)/step)*step;
 const start=samples.length?Math.min(...samples.map(s=>Date.parse(s.at))):0,end=samples.length?Math.max(...samples.map(s=>Date.parse(s.at))):0;
 const left=60,right=695,top=18,bottom=174,x=t=>end===start?(left+right)/2:left+(Date.parse(t)-start)/(end-start)*(right-left),y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
 for(let v=lo;v<=hi+step*.01;v+=step){const z=Math.abs(v)<1e-8?0:v;el.append(svg("line",{x1:left,x2:right,y1:y(z),y2:y(z),stroke:"#7e94ae","stroke-opacity":z===0?.55:.20}));el.append(svg("text",{x:left-8,y:y(z)+4,fill:"#9fb1c7","font-size":10,"text-anchor":"end"},fmt(z,2,true)));}
 for(const s of series){
 if(Number.isFinite(s.forecast)){const line=svg("line",{x1:left,x2:right,y1:y(s.forecast),y2:y(s.forecast),stroke:split?s.color:"#e5b267","stroke-width":1.5,"stroke-dasharray":"6 4"});line.append(svg("title",{},s.w+" saved forecast "+fmt(s.forecast,2,true)));el.append(line);}
 if(s.samples.length>1)el.append(svg("polyline",{points:s.samples.map(p=>x(p.at)+","+y(p.delta)).join(" "),fill:"none",stroke:s.color,"stroke-width":2,"stroke-linejoin":"round"}));
 for(const p of s.samples){const point=svg("circle",{cx:x(p.at),cy:y(p.delta),r:3.5,fill:s.color,tabindex:0,"aria-label":s.w+" "+fmt(p.delta,2,true)+" at "+et(p.at)});point.append(svg("title",{},s.w+" · "+fmt(p.delta,3,true)+" · "+et(p.at)+(p.observations!=null?" · "+p.observations+" hole scores":"")));const show=()=>{$("trendHover").textContent=s.w+" "+fmt(p.delta,3,true)+" · "+et(p.at);};point.addEventListener("mouseenter",show);point.addEventListener("focus",show);el.append(point);}
 if(s.samples.length){const p=s.samples.at(-1);el.append(svg("text",{x:Math.min(right-4,x(p.at)+8),y:y(p.delta)-8,fill:s.color,"font-size":11,"text-anchor":x(p.at)>right-45?"end":"start"},fmt(p.delta,2,true)));}
 }
 if(samples.length){const times=end===start?[start]:[start,start+(end-start)/2,end];times.forEach((t,i)=>{const stamp=new Date(t).toISOString();el.append(svg("text",{x:x(stamp),y:197,fill:"#9fb1c7","font-size":10,"text-anchor":times.length===1?"middle":i===0?"start":i===2?"end":"middle"},et(stamp)));});}
 $("trendHover").textContent=latest?"Latest selected-wave observation: "+et(latest.at):"Hover or focus a point for details.";
}
function render(){const r=round(),w=wave(),o=metric(r,"Overall"),a=metric(r,"AM"),p=metric(r,"PM"),m=metric(r,w),f=M.metrics(group(r,w),1,9),b=M.metrics(group(r,w),10,18);const cards=[["Overall",o.delta],["AM",a.delta],["PM",p.delta],["PM − AM",diff(p.delta,a.delta)],["Front 9",f.delta],["Back 9",b.delta],["BoB / 18",m.bob],["Bogey+ / 18",m.bogey]];$("metrics").replaceChildren(...cards.map(([name,v],i)=>{const e=document.createElement("div");e.className="metric";const s=document.createElement("small");s.textContent=name;const t=document.createElement("strong");t.textContent=fmt(v,2,i<6);if(i<6&&v!==null)t.className=v>0?"bad":v<0?"good":"";e.append(s,t);return e;}));$("coverage").textContent=w+" • "+m.coverage+"/18 holes • "+(m.observations??"unknown")+" score observations. Full-round estimates require all 18 holes.";
table("rounds",[1,2,3,4].map(n=>{const o=metric(n,"Overall"),a=metric(n,"AM"),p=metric(n,"PM");return ["R"+n,fmt(o.delta,2,true),fmt(a.delta,2,true),fmt(p.delta,2,true),fmt(diff(p.delta,a.delta),2,true),fmt(o.bob),fmt(o.pars),fmt(o.bogey)];}));
table("holes",Array.from({length:18},(_,i)=>{const h=i+1,z=group(r,w).find(x=>x.hole===h),o=group(r,"Overall").find(x=>x.hole===h),a=group(r,"AM").find(x=>x.hole===h),p=group(r,"PM").find(x=>x.hole===h);return [h,z?.par??o?.par,fmt(o?.delta,2,true),fmt(a?.delta,2,true),fmt(p?.delta,2,true),M.formatHoleProbability(z?.bob),M.formatHoleProbability(z?.pars),M.formatHoleProbability(z?.bogey)];}));drawHoleChart();const key=scope(),rec=key?saved[key]:null;$("save").disabled=!key;$("save").title=key?"Save forecast for selected round and wave":"Requires identified event, course, round and server retrieval time";$("export").disabled=!trendSamples(w).length;if($("forecast").dataset.scope!==(key||"")||document.activeElement!==$("forecast")&&!$("forecast").dataset.dirty){$("forecast").value=Number.isFinite(rec?.forecast)?rec.forecast:"";$("forecast").dataset.scope=key||"";delete $("forecast").dataset.dirty;}$("difference").textContent=Number.isFinite(rec?.forecast)?"Saved forecast "+fmt(rec.forecast,2,true)+" · saved "+et(rec.forecastAt)+" · live minus forecast "+fmt(diff(m.delta,rec.forecast),2,true)+" (not verified pre-round).":"No forecast saved for this event/round/wave.";$("snapshotStatus").textContent=trendSamples(w).length+" plotted observations · "+(cloud[waveKey(w)]?.length||0)+" cloud observations · "+cloudStatus+". Times shown in Eastern Time; CSV timestamps remain UTC. No historical backfill.";drawTrend(rec);}
function renderPlayers(){const q=$("search").value.toLowerCase(),s=$("sort").value;let list=players.filter(p=>p.name.toLowerCase().includes(q)||M.displayPlayerName(p.name).toLowerCase().includes(q));if(s==="name")list.sort((a,b)=>M.displayPlayerName(a.name).localeCompare(M.displayPlayerName(b.name)));if(s==="win")list.sort((a,b)=>(M.percentValue(b.win)??-1)-(M.percentValue(a.win)??-1));if(s==="pos")list.sort((a,b)=>(parseInt(String(a.pos).replace(/^T/,""))||999)-(parseInt(String(b.pos).replace(/^T/,""))||999));table("players",list.map(p=>[M.displayPlayerName(p.name),p.pos,p.score,p.today,p.thru,...p.rounds,...[p.win,p.top5,p.top10,p.top20,p.cut].map(M.formatFinishPercent)]));$("playerStatus").textContent=list.length+" players · finish probabilities shown to two decimal places (DataGolf probability fractions converted to percentages).";}
function diagnostics(){return {tour:feed?.tour,fetched_at:feed?.fetched_at,holes:feed?.holes,predictions:feed?.predictions};}
function download(data,name,type){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
async function loadCourseLabels(){try{const tour=$("tour").value;const {data,error}=await window.golfPagesAuth.client.from("golf_dg_course_library").select("course_id,course_name,tour").eq("tour",tour).limit(1000);if(!error&&tour===$("tour").value){courseLibrary=data||[];options("course",[...new Set(groupCourses())],course());}}catch{}}
function apply(p){
 feed=p;const gate=M.liveFeedGate(p,expected);
 parsed=gate.holes?M.parseHoleFeed(p.holes.data):null;
 const pred=gate.predictions?p.predictions.data:null;
 const holeEvent=parsed?.event||"",predEvent=pred?M.feedIdentity(pred,"predictions").event:"";
 rows=parsed?M.mergeWaves(parsed.rows):[];players=M.parseLeaderboard(pred);
 const rs=[...new Set(rows.map(x=>x.round))].sort((a,b)=>a-b);options("round",rs,rs.includes(round())?round():rs.at(-1));options("course",[...new Set(groupCourses())],course());
 $("event").textContent=expected?.event||holeEvent||predEvent||"Event identity unavailable";
 const issue=gate.rejected.length?"DataGolf returned a different or unverified tournament ("+gate.rejected.join("; ")+"). Those data are hidden. ":"";
 $("status").textContent=issue+(gate.waiting?"Waiting for DataGolf to publish both feeds for "+expected.event+". ":"")+rows.length+" recognized hole-wave rows · "+players.length+" leaderboard rows · source update "+(parsed?.updated||M.feedIdentity(pred,"predictions").updated||"not supplied")+" · retrieved "+new Date(p.fetched_at).toLocaleString()+(p.cache_hit?" (cached)":" (fresh request)")+". Feed availability does not confirm play is in progress.";
 $("diag").textContent=JSON.stringify({expected,gate,apiDiagnostic:p.diagnostic,cacheHit:p.cache_hit,holeStatus:p.holes?.ok?"received":p.holes?.status,holeKeys:parsed?.keys,issues:parsed?.issues,recognizedRows:rows.length,firstNormalizedRow:rows[0],predictionStatus:p.predictions?.ok?"received":p.predictions?.status,predictionKeys:Object.keys(pred||{}),firstPlayer:players[0]},null,2);
 $("diagExport").disabled=false;cloudRequest++;cloudStatus=parsed?"Not requested":"Waiting for matching event";if(parsed)capture();render();renderPlayers();if(parsed){loadCloud();loadCourseLabels();}
}
function groupCourses(){return rows.filter(r=>r.round===round()).map(r=>r.course);}
async function refresh(force=false){if(busy||!document.body.classList.contains("golf-auth-ready"))return;busy=true;last=Date.now();const n=++sequence,tour=$("tour").value;$("refresh").disabled=true;$("status").textContent="Requesting DataGolf "+tour+" feeds"+(expected?" for "+expected.event:"")+"…";try{const {data,error}=await window.golfPagesAuth.client.functions.invoke("golf-live-model",{body:{tour,refresh:force===true}});if(n!==sequence||tour!==$("tour").value)return;if(error)throw Error("Request failed ("+(error.context?.status||error.message)+")");if(data?.tour!==tour)throw Error("Unexpected tour response");apply(data);}catch(e){if(n===sequence)$("status").textContent=e.message+" · prior data, if shown, is stale.";}finally{busy=false;$("refresh").disabled=false;if(tour!==$("tour").value)refresh();}}
$("refresh").onclick=()=>refresh(true);$("tour").onchange=()=>{sequence++;cloudRequest++;cloudStatus="Not requested";courseLibrary=[];feed=parsed=null;rows=[];players=[];options("round",[]);options("course",[]);$("event").textContent="Changing tour";$("diag").textContent="";$("diagExport").disabled=true;render();renderPlayers();refresh();};$("round").onchange=()=>{options("course",[...new Set(groupCourses())],course());render();loadCloud();};$("course").onchange=()=>{render();loadCloud();};$("wave").onchange=render;$("trendWaves").onchange=render;$("splitWaves").onchange=drawHoleChart;$("search").oninput=$("sort").onchange=renderPlayers;$("forecast").oninput=()=>{$("forecast").dataset.dirty="1";};$("save").onclick=()=>{const k=scope(),v=Number($("forecast").value);if(!k||!$("forecast").value.trim()||!Number.isFinite(v))return;const r=saved[k]??={samples:[]};r.forecast=v;r.forecastAt=new Date().toISOString();delete $("forecast").dataset.dirty;persist();render();};$("export").onclick=()=>{const samples=trendSamples(wave());if(!samples.length)return;download(["Timestamp,ScoreToPar,BoB,Pars,BogeyPlus",...samples.map(s=>[s.at,s.delta,s.bob??"",s.pars??"",s.bogey??""].join(","))].join("\n"),"live-scoring-snapshots.csv","text/csv");};$("diagExport").onclick=()=>{if(feed)download(JSON.stringify(diagnostics(),null,2),"datagolf-live-"+$("tour").value+".json","application/json");};
render();renderPlayers();const start=()=>{if(!last)refresh();};if(document.body.classList.contains("golf-auth-ready"))start();else{const ob=new MutationObserver(()=>{if(document.body.classList.contains("golf-auth-ready")){ob.disconnect();start();}});ob.observe(document.body,{attributes:true,attributeFilter:["class"]});}setInterval(()=>{if(!document.hidden&&(!window.frameElement||window.frameElement.getClientRects().length&&window.frameElement.offsetHeight>0)&&$("auto").checked&&Date.now()-last>=300000)refresh();},15000);
})();