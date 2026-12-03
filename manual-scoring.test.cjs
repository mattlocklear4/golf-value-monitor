const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const html=fs.readFileSync(__dirname+"/index.html","utf8");
const take=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);if(i<0||j<0)throw Error("Missing "+a);return html.slice(i,j);};
const ctx=vm.createContext({});
vm.runInContext("let current='1',state={};const aliases={'benjamin james':'ben james','john keefer':'johnny keefer','jordan smith':'jordan l smith'};const BOOKS=['DraftKings','FanDuel','Caesars','Fanatics'];const ROUND_SCORE_SD=2.85;function roundData(){return state[current];}function getSd(){return {sd:2.85};}"+take("const clean=","const aliases=")+take("function average(","// Column F from DataGolf")+take("function playerKey(","function moneyOdds(")+take("function bobStore()","function bobRender(")+take("function parsMean(","function parsUnderProbability(")+take("function bogeyMean(","function bogeyOffer(")+take("function moneyOdds(","// V7.6:")+take("function offers(","function rowsForScreen(")+ "\nthis.api={parseManualScoring,installManualScoring,manualValid,activePlayers,scoringSource,scoringPar,projection,bobMean,bogeyMean,parsMean,offers,parsePropOdds,pendingOdds,propBoardPlayers,bookRecord,tournamentFieldNames,set:(b,r)=>{state=b;current=r}};",ctx);
const M=ctx.api;
const sample="Player Name\tFinal Prediction\tProjected Strokes\tScore to Par\nDoug Ghim\t1.247\t67.92613333\t-3.073866667\nTom Kim\t1.206\t67.96713333\t-3.032866667\nBen James\t1.124\t68.04913333\t-2.950866667";
const p=M.parseManualScoring(sample);assert.equal(p.errors.length,0);assert.equal(p.par,71);assert.equal(p.players.length,3);assert.equal(p.players[0].manualStrokes,67.92613333);
const d={par:72,field:-1.3,players:[],books:{DraftKings:{"Doug Ghim":{line:"68.5",over:"-110",under:"-110"},"Other":{line:"68.5",over:"-110",under:"-110"}}}};
const board={"1":d,"2":{par:72,field:-1,players:[{name:"Doug Ghim",dg:42}]},bob:{models:{"doug ghim":{bobIntercept:4,bobCoefficient:-.3,bogeyIntercept:3,bogeyCoefficient:.4}},odds:{}}};M.set(board,"1");
assert.equal(M.installManualScoring(d,p,"date"),true);assert.equal(M.scoringSource(d),"manual");assert.equal(M.scoringPar(d),71);assert.equal(d.par,72);assert.equal(d.field,-1.3);
let a=M.activePlayers(d);assert.equal(a.length,3);assert.equal(M.projection(a[0]),67.92613333);assert.equal(M.offers(a[0]).length,2);assert.equal(M.pendingOdds(d,d.books).length,1);
assert.ok(Math.abs(M.bobMean(a[0])-(4-.3*(67.92613333-71)))<1e-10);assert.ok(Math.abs(M.bogeyMean(a[0])-(3+.4*(67.92613333-71)))<1e-10);assert.ok(Math.abs(M.parsMean(a[0])-(18-M.bobMean(a[0])-M.bogeyMean(a[0])))<1e-10);
assert.equal(M.parsePropOdds("Benjamin James\t68.5\t-110\t-110",a).miss.length,0);
assert.equal(M.tournamentFieldNames().length,3);
const before=JSON.stringify(d.manualScoring);for(const bad of ["Doug Ghim\t1\t\t-3","A\t1\t68\t-3\nB\t1\t68\t-4","Ben James\t1\t68\t-3\nBenjamin James\t2\t69\t-2","Doug Ghim\t1\t68\t999","Doug Ghim\tabc\t68\t-3"]){const x=M.parseManualScoring(bad);assert.ok(x.errors.length);assert.equal(M.installManualScoring(d,x,"bad"),false);assert.equal(JSON.stringify(d.manualScoring),before);}
d.players=[{name:"Doug Ghim",dg:44,teeTime:"10:00 AM"},{name:"Tom Kim",dg:40}];d.scoringSource="dg";a=M.activePlayers(d);assert.equal(a.length,2);assert.ok(Math.abs(M.projection(a[0])-(72-1.3-(44-42)/4.1))<1e-10);assert.equal(JSON.stringify(d.manualScoring),before);assert.equal(Object.keys(d.books.DraftKings).length,2);
d.scoringSource="manual";a=M.activePlayers(d);assert.equal(a[0].teeTime,"10:00 AM");assert.equal(M.projection(a[0]),67.92613333);assert.equal(M.projection({name:"Unknown",dg:40}),NaN);M.set(board,"2");assert.equal(M.scoringSource(board["2"]),"dg");assert.equal(M.projection(M.activePlayers(board["2"])[0]),71);
assert.match(html,/const keepManual=manualValid\(d\.manualScoring\);d\.scoringSource='dg'/);assert.match(html,/for\(const p of activePlayers\(roundData\(\)\)\)/);assert.match(html,/id="scoringSource"/);assert.match(html,/function cloudSnapshot\(\)\{return \{rounds:state/);
// Each round stores its own source and manual data. Scores, coefficients and odds
// survive a switch or a shorter post-cut roster.
const roundOne=JSON.stringify(board["1"]);
for(const r of ["2","3","4"]){
 const score=70+Number(r)/10,parsed=M.parseManualScoring("Doug Ghim\t0.5\t"+score+"\t"+(score-71));
 board[r]??={par:71,field:-1,players:[],books:{}};
 const rd=board[r];rd.books={DraftKings:{"Doug Ghim":{line:"70.5",over:"-110",under:"-110"}}};rd.manualTeeTimes=[{name:"Doug Ghim",teeTime:"9:10 AM"}];
 const odds=JSON.stringify(rd.books),tees=JSON.stringify(rd.manualTeeTimes),csv=JSON.stringify(rd.players);
 M.set(board,r);assert.equal(M.installManualScoring(rd,parsed,"date"+r),true);assert.equal(M.scoringSource(rd,r),"manual");assert.equal(M.activePlayers(rd).length,1);assert.equal(M.projection(M.activePlayers(rd)[0]),score);assert.equal(M.scoringPar(rd),71);
 assert.equal(M.offers(M.activePlayers(rd)[0]).length,2);assert.ok(Math.abs(M.bobMean(M.activePlayers(rd)[0])-(4-.3*(score-71)))<1e-10);assert.ok(Math.abs(M.bogeyMean(M.activePlayers(rd)[0])-(3+.4*(score-71)))<1e-10);assert.ok(Number.isFinite(M.parsMean(M.activePlayers(rd)[0])));
 assert.equal(JSON.stringify(rd.books),odds);assert.equal(JSON.stringify(rd.manualTeeTimes),tees);assert.equal(JSON.stringify(rd.players),csv);assert.equal(JSON.stringify(board["1"]),roundOne);
 const manual=JSON.stringify(rd.manualScoring);rd.players=[{name:"Doug Ghim",dg:40}];rd.scoringSource="dg";assert.equal(M.scoringSource(rd),"dg");assert.equal(M.projection(M.activePlayers(rd)[0]),rd.par+rd.field);assert.equal(JSON.stringify(rd.manualScoring),manual);rd.scoringSource="manual";assert.equal(M.projection(M.activePlayers(rd)[0]),score);
}
for(const r of ["1","2","3","4"]){M.set(board,r);assert.equal(M.scoringSource(board[r]),"manual");assert.equal(M.projection(M.activePlayers(board[r])[0]),r==="1"?67.92613333:70+Number(r)/10);}
assert.match(html,/manualScoringHeading/);assert.match(html,/paste\.dataset\.round!==String\(current\)/);assert.match(html,/round\.manualScoring!==undefined&&!manualValid\(round\.manualScoring\)/);
console.log("Manual scoring source and pricing verified for all four rounds, with independent datasets, odds, tee times and switch-back.");