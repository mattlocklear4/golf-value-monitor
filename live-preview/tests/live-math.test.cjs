const assert=require('node:assert/strict');const M=require('../live-tournament-math.js');
const holes=Array.from({length:18},(_,i)=>({hole:i+1,par:4,avg_score:4.1,n:100,bob_pct:20,par_pct:55,bogey_plus_pct:25,morning_wave:{avg_score:3.9,n:50,bob_pct:30,par_pct:55,bogey_plus_pct:15},afternoon_wave:{avg_score:4.3,n:50,bob_pct:10,par_pct:55,bogey_plus_pct:35}}));
const fixture={event_name:"Fixture Open",event_id:1,last_updated:"2026-11-28T10:00:00Z",courses:[{course_key:"Course A",rounds:[{round_num:1,holes}]}]};
const p=M.parseHoleFeed(fixture),rows=M.mergeWaves(p.rows),g=w=>rows.filter(r=>r.wave===w),near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
assert.equal(p.rows.length,54);assert.ok(rows.every(x=>x.course==="Course A"));assert.ok(rows.every(x=>x.round===1));near(M.metrics(g("Overall")).delta,1.8);near(M.metrics(g("AM")).delta,-1.8);near(M.metrics(g("PM")).delta,5.4);near(M.metrics(g("Overall")).bob,3.6);near(M.metrics(g("Overall")).pars,9.9);near(M.metrics(g("Overall")).bogey,4.5);near(M.metrics(g("AM"),1,9).delta,-.9);assert.equal(M.metrics(g("AM").slice(0,17)).delta,null);assert.equal(M.parseHoleFeed({courses:[{course_key:"A",rounds:[{round_num:1,holes:[{hole:1,par:4,avg_score:4,n:0}]}]}]}).rows.length,0);assert.equal(M.parseHoleFeed({foo:"bar"}).rows.length,0);assert.equal(M.parseLeaderboard({data:[{player_name:"Test",current_pos:"T1",current_score:-4,R1:68,win:0.123}]} )[0].score,-4);assert.equal(M.parseLeaderboard({error:"not live"}).length,0);near(M.metrics(M.mergeWaves(rows.filter(x=>x.wave!=="Overall")).filter(x=>x.wave==="Overall")).delta,1.8);console.log('16 nested feed fixture assertions passed');
assert.equal(M.formatFinishPercent(0.12345),"12.35%");assert.equal(M.formatFinishPercent("0.42%"),"0.42%");assert.equal(M.formatFinishPercent(0),"0.00%");assert.equal(M.formatFinishPercent(1),"100.00%");assert.equal(M.formatFinishPercent(null),"—");assert.equal(M.formatFinishPercent(""),"—");assert.equal(M.formatFinishPercent("N/A"),"—");assert.equal(M.formatFinishPercent(101),"—");assert.equal(M.formatFinishPercent(.23),"23.00%");assert.equal(M.percentValue("9.2%"),9.2);assert.equal(M.formatFinishPercent(.52),"52.00%");assert.equal(M.formatFinishPercent("0.94"),"94.00%");assert.equal(M.formatFinishPercent(.99),"99.00%");assert.equal(M.formatFinishPercent("100%"),"100.00%");assert.equal(M.formatFinishPercent(1.01),"—");assert.equal(M.formatFinishPercent(0.00005),"0.01%");assert.equal(M.percentValue("0.21"),21);assert.equal(M.formatFinishPercent("1e-4"),"0.01%");assert.equal(M.formatFinishPercent(-.1),"—");const chart=M.holeChartSeries(rows,1,"Course A",["AM","PM"]);assert.equal(chart.length,2);assert.equal(chart[0].holes.length,18);near(chart[0].holes[0],-.1);near(chart[1].holes[0],.3);assert.equal(M.holeChartSeries(rows.filter(x=>x.wave!=="PM"),1,"Course A",["AM","PM"])[1].holes[0],null);assert.equal(M.holeChartSeries(rows,2,"Course A",["AM"])[0].holes[0],null);console.log("25 chart and probability formatting assertions passed");

const liveHole={hole:1,par:4,total:{avg_score:4.026,birdies:30,bogeys:22,doubles_or_worse:8,eagles_or_better:2,pars:94,players_thru:156},morning_wave:{avg_score:3.885,birdies:19,bogeys:6,doubles_or_worse:3,eagles_or_better:1,pars:49,players_thru:78},afternoon_wave:{avg_score:4.167,birdies:11,bogeys:16,doubles_or_worse:5,eagles_or_better:1,pars:45,players_thru:78}};
const liveFeed={current_round:3,event_name:"BMW Australian PGA Championship",last_update:"2026-11-28 2:45 PM",courses:[{course_code:"LK",course_key:"lakes gc",rounds:[{round_num:3,holes:Array.from({length:18},(_,i)=>({...structuredClone(liveHole),hole:i+1}))}]}]};
const live=M.parseHoleFeed(liveFeed),liveRows=M.mergeWaves(live.rows),liveTotal=liveRows.filter(r=>r.wave==="Overall"),liveMetric=M.metrics(liveTotal);
assert.equal(live.rows.length,54);assert.equal(live.event,"BMW Australian PGA Championship");assert.equal(live.updated,"2026-11-28 2:45 PM");assert.equal(liveTotal[0].n,156);near(liveTotal[0].bob,100*32/156);near(liveTotal[0].pars,100*94/156);near(liveTotal[0].bogey,100*30/156);near(liveMetric.delta,.468);near(liveMetric.bob,18*32/156);assert.equal(liveMetric.observations,2808);
const actualTime=M.retrievalTimestamp({fetched_at:"2026-11-28T13:52:08.356Z"});assert.equal(actualTime,"2026-11-28T13:52:08.356Z");assert.equal(M.retrievalTimestamp({fetched_at:live.updated}),null);
const stored={};assert.equal(M.collectSnapshots(stored,liveRows,"euro",live.event,actualTime,live.updated,3),3);assert.equal(M.collectSnapshots(stored,liveRows,"euro",live.event,"2026-11-28T13:57:08.356Z",live.updated,3),0);assert.equal(M.collectSnapshots(stored,liveRows,"euro",live.event,"2026-11-28T14:02:08.356Z","2026-11-28 2:50 PM",3),3);assert.equal(Object.keys(stored).length,3);assert.equal(Object.values(stored)[0].samples.length,2);
const missing=structuredClone(liveFeed);missing.courses[0].rounds[0].holes[0].total.players_thru=0;assert.equal(M.parseHoleFeed(missing).rows.filter(r=>r.wave==="Overall").length,17);
const inconsistent=structuredClone(liveFeed);inconsistent.courses[0].rounds[0].holes[0].total.pars=95;assert.equal(M.parseHoleFeed(inconsistent).rows.find(r=>r.hole===1&&r.wave==="Overall").bob,null);
console.log("19 live feed and snapshot assertions passed");

const snapshots=[{at:"2026-11-28T10:00:00Z",delta:1},{at:"2026-11-28T10:05:00Z",delta:1},{at:"2026-11-28T10:10:00Z",delta:2},{at:"2026-11-28T10:15:00Z",delta:1}];assert.equal(M.compactSnapshots(snapshots).length,3);assert.equal(M.courseDisplayName("pga","The RSM Classic","776"),"Sea Island — Seaside");assert.equal(M.courseDisplayName("pga","The RSM Classic","889"),"Sea Island — Plantation");assert.equal(M.courseDisplayName("pga","Other","776"),"Course 776");assert.equal(M.courseDisplayName("pga","Other","5",[{course_id:"5",course_name:"Verified GC",tour:"pga"}]),"Verified GC");assert.equal(M.courseDisplayName("euro","Australian PGA","lakes gc"),"The Lakes GC");console.log("6 course and deduplication assertions passed");

assert.equal(M.displayPlayerName("Von Dellingshausen, Nicolai"),"Nicolai Von Dellingshausen");
assert.equal(M.displayPlayerName("Lee, Min Woo"),"Min Woo Lee");
assert.equal(M.displayPlayerName("Scott, Adam"),"Adam Scott");
assert.equal(M.displayPlayerName("Adam Scott"),"Adam Scott");
assert.equal(M.displayPlayerName("  Noren, Alex  "),"Alex Noren");
assert.equal(M.displayPlayerName("Smith, John, Jr."),"Smith, John, Jr.");
assert.equal(M.parseLeaderboard({data:[{player_name:"Scott, Adam",win:.25} ]})[0].name,"Scott, Adam");
console.log("7 display-name assertions passed");

assert.equal(M.americanFromHolePercent(50),-100);
assert.equal(M.americanFromHolePercent(25),300);
assert.equal(M.americanFromHolePercent(75),-300);
assert.equal(M.americanFromHolePercent(5.8),1624);
assert.equal(M.americanFromHolePercent(63.8),-176);
assert.equal(M.americanFromHolePercent(30.4),229);
assert.equal(M.formatHoleProbability(17.4),"17.4% (+475)");
assert.equal(M.formatHoleProbability(0),"0.0% (—)");
assert.equal(M.formatHoleProbability(100),"100.0% (—)");
assert.equal(M.formatHoleProbability(null),"—");
assert.equal(M.formatHoleProbability(undefined),"—");
assert.equal(M.formatHoleProbability(-1),"—");
assert.equal(M.formatHoleProbability(101),"—");
assert.equal(M.formatHoleProbability(NaN),"—");
assert.equal(M.formatHoleProbability(5.83),"5.8% (+1615)");
console.log("15 hole probability and American odds assertions passed");
