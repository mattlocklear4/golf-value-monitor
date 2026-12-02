const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const root=fs.readFileSync(__dirname+"/index.html","utf8"),app=fs.readFileSync(__dirname+"/accuracy-bets/app.js","utf8");
const take=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0)throw Error("Missing "+a);return s.slice(i,j);};
function fixture(){
 const nodes={},prompts=[];let answer=true,saves=0;
 const $=id=>nodes[id]??=({value:"",textContent:"",events:{},addEventListener(type,fn){(this.events[type]??=[]).push(fn);},fire(type){for(const fn of this.events[type]||[])fn();}});
 const d={books:{DraftKings:{Old:{line:"69.5"}},FanDuel:{}},bookUpdated:{DraftKings:"original"}};
 const ctx=vm.createContext({$,confirm:s=>{prompts.push(s);return answer;},persist:()=>saves++,render:()=>{},updateQuality:()=>{},activePlayers:()=>[],parsePropOdds:t=>t?{ok:1,fresh:{New:{line:"70.5"}},miss:[],bad:[]}:{ok:0,fresh:{},miss:[],bad:[1]},propImportMessage:()=>"Imported",roundData:()=>d,unmatchedByRound:{},current:"2",navigator:{clipboard:{readText:async()=>""}},api:null});
 return {ctx,d,$,prompts,setAnswer:v=>answer=v,saves:()=>saves};
}
const f=fixture();
vm.runInContext(take(root,"function confirmOddsReplacement(","function pendingOdds(")+take(root,"let clipboardImportEpoch=0;","$('clear').onclick=")+"\napi={bindOddsBookChange,importCountProp};",f.ctx);
f.$("importBook").value="DraftKings";f.$("paste").value="new";f.setAnswer(false);f.$("import").onclick();
assert.equal(f.prompts.length,1);assert.match(f.prompts[0],/DraftKings already has 1 saved Round Score lines for Round 2/);assert.equal(f.d.books.DraftKings.Old.line,"69.5");assert.equal(f.d.bookUpdated.DraftKings,"original");assert.equal(f.saves(),0);assert.equal(f.$("paste").value,"new");
f.setAnswer(true);f.$("import").onclick();assert.equal(f.d.books.DraftKings.New.line,"70.5");assert.equal(f.saves(),1);assert.equal(f.d.books.DraftKings.Old,undefined);
f.$("importBook").value="FanDuel";f.$("importBook").fire("change");assert.equal(f.$("paste").value,"");assert.equal(f.$("importMsg").textContent,"");f.$("paste").value="new";f.$("import").onclick();assert.equal(f.prompts.length,2);assert.equal(f.d.books.FanDuel.New.line,"70.5");
for(const [prefix,label] of [["bob","BoB"],["bogey","Bogey+"],["pars","Pars"]]){
 const book={DraftKings:{Old:{line:"4.5"}},Caesars:{}};
 f.ctx.api.bindOddsBookChange(prefix+"Book",prefix+"Paste",prefix+"ImportMsg");
 f.$(prefix+"Book").value="DraftKings";f.$(prefix+"Paste").value="new";f.setAnswer(false);
 const prior=f.saves();f.ctx.api.importCountProp(prefix,label,()=>book,()=>{});assert.equal(book.DraftKings.Old.line,"4.5");assert.equal(f.saves(),prior);assert.ok(f.prompts.at(-1).includes(label+" lines for Round 2"));
 f.setAnswer(true);f.ctx.api.importCountProp(prefix,label,()=>book,()=>{});assert.equal(book.DraftKings.New.line,"70.5");
 f.$(prefix+"Book").value="Caesars";f.$(prefix+"Book").fire("change");assert.equal(f.$(prefix+"Paste").value,"");assert.equal(f.$(prefix+"ImportMsg").textContent,"");
 const n=f.prompts.length;f.$(prefix+"Paste").value="new";f.ctx.api.importCountProp(prefix,label,()=>book,()=>{});assert.equal(f.prompts.length,n);assert.equal(book.Caesars.New.line,"70.5");
 assert.ok(root.includes("bindOddsBookChange('"+prefix+"Book','"+prefix+"Paste','"+prefix+"ImportMsg')"));
}
const g=fixture(),store={fw:{2:{DraftKings:{records:{Old:{line:9.5}}}}},gir:{2:{DraftKings:{records:{Old:{line:12.5}}}}}};
Object.assign(g.ctx,{workspace:"event",cloudReady:true,conflict:null,store,round:2,msg:(id,s)=>g.$(id).textContent=s,importOpportunities:m=>m==="fw"?13:18,saveLocal:()=>{g.ctx.persist();return true;},B:{parseTSV:t=>({valid:t?1:0,duplicates:[],errors:[],records:{New:{line:10.5}}}),replaceBook:(store,m,r,b,p)=>{store[m][r][b]={records:p.records};}}});
vm.runInContext(take(app,"const importIds=","function clearDrafts(")+take(app,"function confirmAccuracyReplacement(","render();if(document.body.classList.contains"),g.ctx);
for(const [m,suffix,label] of [["fw","","Fairways Hit"],["gir","Gir","GIR"]]){
 const get=id=>g.$(id+suffix);get("book").value="DraftKings";get("paste").value="new";g.setAnswer(false);let prior=g.saves();get("import").onclick();assert.equal(g.saves(),prior);assert.ok(store[m][2].DraftKings.records.Old);assert.ok(g.prompts.at(-1).includes(label+" lines for Round 2"));
 g.setAnswer(true);get("import").onclick();assert.ok(store[m][2].DraftKings.records.New);assert.equal(g.saves(),prior+1);
 get("book").value="FanDuel";get("book").fire("change");assert.equal(get("paste").value,"");assert.equal(get("importStatus").textContent,"");prior=g.prompts.length;get("paste").value="new";get("import").onclick();assert.equal(g.prompts.length,prior);assert.ok(store[m][2].FanDuel.records.New);
}
console.log("All six sportsbook import handlers: book change clears its draft, first import silent, replacement confirmation, cancellation preserves data and draft, approval replaces selected scope.");