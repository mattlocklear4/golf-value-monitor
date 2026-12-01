const assert=require("node:assert/strict"),M=require("./accuracy-probability.js");
let checks=0,cases=0;
const near=(a,b,tol=1e-9)=>{checks++;assert.ok(Math.abs(a-b)<=tol,"Expected "+b+"; got "+a);};
const eq=(a,b)=>{checks++;assert.equal(a,b);};
const throws=fn=>{checks++;assert.throws(fn);};
// Independent SciPy 1.x scipy.stats.binom / betabinom PMF reference values.
const fixtures=[
{n:13,mean:9.44,sd:2.3,model:"hybrid",expected:"beta-binomial",pmf:[0.0001110226513571009,0.0007379971224490368,0.0027467541903747035,0.007515781376538335,0.016786531492760316,0.032259531566732585,0.05493561503096087,0.08427222870508085,0.11731543265208944,0.1480826577590163,0.16761756253493992,0.16533445618360057,0.13256152251902378,0.06972290621507887]},
{n:18,mean:12.6,sd:2.3,model:"hybrid",expected:"beta-binomial",pmf:[9.683313865368301e-08,1.7206679644124942e-06,1.5459291989908068e-05,9.332355555121174e-05,0.0004243081024866125,0.0015436627786785046,0.004659992511039768,0.011945076249750278,0.02638325804175241,0.05064851206157416,0.08483236544569847,0.12388576586450557,0.1568823556758565,0.1703320293035387,0.15548895639864477,0.11551432467654706,0.06600794946218604,0.026000672495309074,0.0053401705837717]},
{n:14,mean:8.4,sd:1,model:"hybrid",expected:"binomial",pmf:[2.6843545600000047e-06,5.6371445760000024e-05,0.000549621596160001,0.0032977295769600016,0.013603134504960007,0.04080940351487998,0.09182115790847999,0.15740769927168008,0.20659760529407983,0.20659760529407986,0.15494820397056008,0.08451720216576002,0.03169395081215997,0.007313988648960001,0.0007836416409599996]},
{n:13,mean:9.44,sd:2.3,model:"binomial",expected:"binomial",pmf:[4.8706440664296376e-08,1.679004044472597e-06,2.6713142999698823e-05,0.00025972778736785816,0.0017217909499667012,0.008218166242088258,0.029055988511353225,0.07704734032224012,0.1532289801914212,0.22573058255415365,0.23942659542822592,0.17315018341489677,0.0765233020335498,0.015608901711251318]}
];
for(const f of fixtures){const d=M.distribution(f);eq(d.model,f.expected);d.pmf.forEach((v,k)=>near(v,f.pmf[k],2e-12));}
for(const n of [1,2,10,11,12,13,14,15,16,17,18])for(const p of [0,1e-8,.001,.01,.1,.25,.5,.7,.9,.99,.999,1-1e-8,1])for(const sd of [0,1,1.8,2,2.15,2.3,2.45,2.6,2.8,4,10])for(const model of ["hybrid","binomial"]){
 const d=M.distribution({n,mean:n*p,sd,model});cases++;
 near(d.pmf.reduce((s,v)=>s+v,0),1);
 checks++;assert.ok(d.pmf.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
 near(d.actualMean,n*p);
 const vb=n*p*(1-p),max=n*vb,want=model==="binomial"?vb:Math.min(max,Math.max(vb,sd*sd));
 near(d.variance,want,1e-8);
 let last=1;
 for(let line=-.5;line<=n+.5;line+=.5){
  const x=M.outcomes(d,line);near(x.over.win+x.under.win+x.push,1);
  near(x.over.win,x.under.loss);near(x.under.win,x.over.loss);
  if(!Number.isInteger(line))near(x.push,0);
  checks++;assert.ok(x.over.win<=last+1e-12);last=x.over.win;
  if(x.over.status==="priced"){near(x.over.conditional+x.under.conditional,1);if(x.over.fairAmerican!==null)near(M.evaluate(x.over,x.over.fairAmerican).roi,0);}
 }
}
const fw=M.quote({n:13,mean:9.44,line:9.5,overOdds:110,underOdds:-140});
near(fw.over.win,.5352364474526405);near(fw.under.win,.4647635525473595);near(fw.distribution.effectiveSd,2.3);
near(fw.over.market.roi,.5352364474526405*1.1-.4647635525473595);
const gir=M.quote({n:18,mean:12.6,line:12.5});near(gir.over.win,.5386841029200136);
const whole=M.quote({n:18,mean:12.6,line:13,overOdds:100,underOdds:100});near(whole.push,.1703320293035387);near(whole.over.win,.3683520736167164);near(whole.under.win,.4613158970799865);near(whole.over.market.roi,whole.over.win-whole.under.win);
const cap=M.quote({n:13,mean:12.8,sd:2.3,line:12.5});eq(cap.distribution.model,"endpoint-limit");eq(cap.distribution.varianceStatus,"variance-ceiling");eq(cap.reviewRequired,true);near(cap.distribution.effectiveSd,1.6);
const allpush=M.quote({n:13,mean:13,line:13,overOdds:-110});eq(allpush.over.status,"all-push");eq(allpush.over.fairAmerican,null);near(allpush.over.market.roi,0);
const zero=M.quote({n:13,mean:0,line:.5});eq(zero.over.status,"impossible");eq(zero.under.status,"certain");eq(zero.under.fairAmerican,null);
eq(M.quote({n:13,mean:null,line:9.5}).status,"pending");eq(M.quote({n:13,mean:9.44,line:null}).reason,"missing-line");
near(M.americanDecimal(-110),1+100/110);near(M.americanDecimal(150),2.5);near(M.fairAmerican(.5),-100);
for(const bad of [null,NaN,Infinity,"9",undefined,-1,14])throws(()=>M.distribution({n:13,mean:bad}));
for(const n of [0,19,1.5,"13"])throws(()=>M.distribution({n,mean:0}));
for(const sd of [-1,NaN,Infinity,"2.3"])throws(()=>M.distribution({n:13,mean:9,sd}));
throws(()=>M.distribution({n:13,mean:9,model:"unknown"}));
for(const line of [NaN,Infinity,9.25,"9.5"])throws(()=>M.outcomes(fw.distribution,line));
for(const odds of [0,99,-99,NaN,Infinity,"-110"])throws(()=>M.americanDecimal(odds));
console.log("Accuracy probability engine: "+cases+" distribution configurations, "+checks+" assertions passed.");