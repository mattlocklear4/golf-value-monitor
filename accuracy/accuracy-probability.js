(function(root){"use strict";
const VERSION="accuracy-count-v1";
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const sum=a=>a.reduce((s,x)=>s+x,0);
function requireNumber(x,name){if(!finite(x))throw new TypeError(name+" must be a finite number");return x;}
function distribution({n,mean,sd=2.3,model="hybrid"}={}){
 if(!Number.isInteger(n)||n<1||n>18)throw new RangeError("Opportunities must be an integer from 1 to 18");
 requireNumber(mean,"Mean");requireNumber(sd,"StDev");
 if(mean<0||mean>n||sd<0||!finite(sd*sd))throw new RangeError("Mean or StDev outside supported range");
 if(model!=="hybrid"&&model!=="binomial")throw new RangeError("Unknown probability model");
 const p=mean/n,binomialVariance=n*p*(1-p),maxVariance=n*binomialVariance,requestedVariance=sd*sd;
 let pmf=Array(n+1).fill(0),rho=0,active="binomial",varianceStatus="binomial-selected";
 if(p===0||p===1){pmf[p===0?0:n]=1;active="point-mass";varianceStatus="deterministic-boundary";}
 else{
  if(model==="hybrid"){
   if(requestedVariance<=binomialVariance||n===1){varianceStatus=requestedVariance<binomialVariance?"binomial-floor":requestedVariance>maxVariance?"variance-ceiling":"matched";}
   else if(requestedVariance>=maxVariance){rho=1;active="endpoint-limit";varianceStatus=requestedVariance>maxVariance?"variance-ceiling":"matched-limit";}
   else{rho=(requestedVariance-binomialVariance)/((n-1)*binomialVariance);active="beta-binomial";varianceStatus="matched";}
  }
  if(rho===1){pmf[0]=1-p;pmf[n]=p;}
  else{
   // Stable beta-binomial predictive recursion (Polya urn). rho=0 gives the ordinary binomial.
   // Avoids huge concentration parameters and subtraction of log-gamma terms near the binomial limit.
   let previous=[1];
   for(let j=0;j<n;j++){
    const next=Array(j+2).fill(0),denom=(1-rho)+j*rho;
    for(let k=0;k<=j;k++){
     const win=(p*(1-rho)+k*rho)/denom;
     const lose=((1-p)*(1-rho)+(j-k)*rho)/denom;
     next[k]+=previous[k]*lose;next[k+1]+=previous[k]*win;
    }
    previous=next;
   }
   const total=sum(previous);pmf=previous.map(x=>x/total);
  }
 }
 const actualMean=pmf.reduce((a,v,k)=>a+k*v,0);
 const variance=pmf.reduce((a,v,k)=>a+v*(k-actualMean)**2,0);
 return {version:VERSION,n,mean,p,requestedSd:sd,requestedModel:model,model:active,varianceStatus,binomialVariance,maxVariance,rho,actualMean,variance,effectiveSd:Math.sqrt(variance),pmf};
}
function fairAmerican(p){
 if(!finite(p)||p<0||p>1)throw new RangeError("Probability outside [0,1]");
 if(p===0||p===1)return null; // no finite fair price at either extreme
 const a=p>=.5?-100*p/(1-p):100*(1-p)/p;
 return finite(a)?a:null;
}
function americanDecimal(odds){
 requireNumber(odds,"American odds");if(Math.abs(odds)<100)throw new RangeError("American odds must be at least +100 or at most -100");
 return odds>0?1+odds/100:1+100/Math.abs(odds);
}
function outcomes(dist,line){
 requireNumber(line,"Line");if(!Number.isInteger(line*2))throw new RangeError("Only whole and half-number count lines are supported");
 if(!dist||!Array.isArray(dist.pmf)||dist.pmf.length!==dist.n+1||dist.pmf.some(x=>!finite(x)||x<0)||Math.abs(sum(dist.pmf)-1)>1e-9)throw new TypeError("Invalid distribution");
 let over=0,under=0,push=0;
 for(let k=0;k<dist.pmf.length;k++){const v=dist.pmf[k];if(k>line)over+=v;else if(k<line)under+=v;else push+=v;}
 const settle=over+under;
 // Fair odds condition on a non-push. EV uses unconditional probabilities.
 const side=(win,loss)=>{const conditional=settle>0?win/settle:null;return {win,loss,push,conditional,fairAmerican:conditional===null?null:fairAmerican(conditional),status:settle===0?"all-push":win===0?"impossible":loss===0?"certain":"priced"};};
 return {line,over:side(over,under),under:side(under,over),push};
}
function evaluate(side,odds){
 if(!side||![side.win,side.loss,side.push].every(v=>finite(v)&&v>=0&&v<=1+1e-12)||Math.abs(side.win+side.loss+side.push-1)>1e-9)throw new TypeError("Invalid settlement probabilities");
 const decimal=americanDecimal(odds),roi=side.win*(decimal-1)-side.loss;
 return {american:odds,decimal,roi,roiPercent:roi*100,breakEven:1/decimal};
}
function quote({n,mean,sd=2.3,model="hybrid",line,overOdds=null,underOdds=null}={}){
 // Missing projections or markets are pending, not zero or fabricated prices.
 if(mean==null||line==null)return {status:"pending",reason:mean==null?"missing-projection":"missing-line"};
 const d=distribution({n,mean,sd,model}),o=outcomes(d,line);
 return {status:"calculated",distribution:d,...o,over:{...o.over,market:overOdds==null?null:evaluate(o.over,overOdds)},under:{...o.under,market:underOdds==null?null:evaluate(o.under,underOdds)},reviewRequired:["point-mass","endpoint-limit"].includes(d.model)};
}
const api={VERSION,distribution,outcomes,fairAmerican,americanDecimal,evaluate,quote};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.AccuracyProbability=api;
})(globalThis);