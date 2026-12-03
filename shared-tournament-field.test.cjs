const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),A=require('./accuracy/accuracy-math.js');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const take=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);if(i<0||j<0)throw Error('Missing '+a);return html.slice(i,j);};
const ctx=vm.createContext({});
vm.runInContext("let current='1',state={},WORKSPACE=null;const aliases={'benjamin james':'ben james'};const BOOKS=['DraftKings','FanDuel','Caesars','Fanatics'];"+take('const clean=','const aliases=')+take('function parseTeeTime(','function moneyOdds(')+"\nthis.api={normalizeTournamentField,teeFieldCount,propBoardPlayers,set:(b,w,r,p,t)=>{state=b;WORKSPACE=w;current=r;sharedTeeField=p;sharedTeeFieldCheckedAt=t}};",ctx);
const M=ctx.api,player={name:'Joe Dean',dg_id:'1',teeTimes:{1:'2026-12-03 10:51',2:'12:25',3:'25:00'},startHoles:{2:10}},date='2026-12-03';
for(const tour of ['pga','euro']){
 const meta={tour,event_name:'Test Event',event_year:2026,start_date:date,event_id:'99'},raw={tour,event:'Test Event',start_date:date,event_id:'99',players:[player]};
 const f=M.normalizeTournamentField(raw,meta,'2026-12-02T20:00:00Z');assert.equal(f.players[0].teeTimes[1],'10:51 AM');assert.equal(M.teeFieldCount(f,2),1);assert.equal(M.teeFieldCount(f,3),0);assert.equal(M.normalizeTournamentField(raw,{...meta,tour:tour==='pga'?'euro':'pga'}),null);assert.equal(M.normalizeTournamentField(raw,{...meta,event_year:2025}),null);assert.equal(M.normalizeTournamentField(raw,{...meta,event_name:'Wrong'}),null);
 const d={players:[],books:{DraftKings:{'Joe Dean':{line:'68.5'}}}};M.set({tournamentField:f},meta,'1',null,'');assert.equal(M.propBoardPlayers(d,d.books)[0].teeTime,'10:51 AM');assert.equal(M.propBoardPlayers(d,d.books)[0].oddsOnly,true);
 const csv={players:[{name:'Joe Dean',dg:40,teeTime:'7:30 AM'}],books:{}};assert.equal(M.propBoardPlayers(csv,{})[0].teeTime,'10:51 AM');
 const manual={...csv,manualTeeTimes:[{name:'Joe Dean',teeTime:'9:00 AM'}]};assert.equal(M.propBoardPlayers(manual,{})[0].teeTime,'9:00 AM');
 M.set({tournamentField:f},meta,'2',null,'');assert.equal(M.propBoardPlayers(csv,{})[0].teeTime,'12:25 PM *');
 M.set({tournamentField:f},meta,'1',[{name:'Joe Dean',teeTimes:{1:'11:11'}}],'2026-12-02T21:00:00Z');assert.equal(M.propBoardPlayers(csv,{})[0].teeTime,'11:11 AM');
 const board={rounds:{tournamentField:f}};assert.equal(A.tournamentTee(board,2,'Joe Dean','1',null,''),'12:25 PM *');assert.equal(A.tournamentTee(board,1,'Joe Dean','1',{checkedAt:'2026-12-02T21:00:00Z'},'11:11'),'');assert.equal(A.tournamentTee(board,3,'Joe Dean','1',null,''),'');
}
assert.match(html,/saveTournamentField\(next,result.data.checked_at\)/);assert.match(html,/functions.invoke\('golf-accuracy-field-preview',\{body:\{tour,refresh\}\}\)/);assert.match(html,/id="refreshSharedField"/);console.log('Shared tournament field validation, PGA and DPWT, before scoring import, manual priority, round isolation, accuracy priority and hole 10 passed.');