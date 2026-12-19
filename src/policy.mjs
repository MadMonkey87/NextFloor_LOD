import {config} from "./configuration.mjs";

// A profile belongs to one viewer. Never change the shared configuration.
export function createPolicy(){
 let {profile,targetFrameMs}=config.adaptive;
 if(profile==="off")return null;
 if(profile==="auto")profile=globalThis.matchMedia?.("(pointer: coarse)")?.matches?"mobile":"desktop";
 return {profile,budget:targetFrameMs||(profile==="mobile"?33:17),step:0,
  last:null,frames:[],costs:[],count:0,frameMs:null,renderMs:null,
  streak:0,nextChange:0,changes:0};
}
export function policyStatus(policy){
 if(!policy)return {profile:"off"};
 const {profile,budget,step,frameMs,renderMs,changes}=policy;
 return {profile,targetFrameMs:budget,step,frameMs,renderMs,changes,
  detailPixels:effectivePixels(policy),downloadLimit:sourceLimit(policy)};
}
export function effectivePixels(policy,base=config.adaptive.detailPixels){
 return Math.round(base*(1+(policy?.step??0)*0.35));
}
export function sourceLimit(policy){
 return Math.max(1,config.performance.maxConcurrentDownloads-(policy?.step??0));
}
function medianMs(values){
 const sorted=[...values].sort((a,b)=>a-b);
 return Math.round((sorted[11]+sorted[12])*5)/10;
}
// Only consecutive moving frames qualify. Render cost is synchronous
// host work, not GPU time. Slow cadence alone is insufficient evidence.
export function recordFrame(p,start,cost,moving){
 // The start-to-start gap includes the preceding render call.
 const priorCost=p.lastCost;
 p.lastCost=cost;
 const gap=start-p.last,continuous=p.last!==null&&gap>0&&gap<=250;
 p.last=moving?start:null;
 if(!moving||!continuous||!Number.isFinite(priorCost)||priorCost<0)return false;
 p.frames[p.count%24]=gap;
 p.costs[p.count%24]=priorCost;
 p.count++;
 if(p.count<24||p.count%12)return false;
 p.frameMs=medianMs(p.frames);
 p.renderMs=medianMs(p.costs);
 // Require a clear majority of paired observations. A median can fall
 // between two clusters when alternating between fast and slow frames.
 let slow=0,fast=0;
 for(let i=0;i<24;i++){
  const interval=p.frames[i],work=p.costs[i];
  if(interval>p.budget*1.2&&work>p.budget*.85&&work>interval*.6)slow++;
  if(interval<p.budget*1.08&&work<p.budget*.55)fast++;
 }
 if(start<p.nextChange){p.streak=0;return false;}
 p.streak=slow>=18?Math.max(0,p.streak)+1:fast>=18?Math.min(0,p.streak)-1:0;
 const shift=p.streak>=2?1:p.streak<=-4?-1:0;
 if(!shift)return false;
 p.streak=0;
 const next=Math.max(0,Math.min(3,p.step+shift));
 if(next===p.step)return false;
 p.step=next;p.changes++;p.nextChange=start+4000;
 return true;
}
