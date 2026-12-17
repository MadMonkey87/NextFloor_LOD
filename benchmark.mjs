import {performance} from "node:perf_hooks";
import {configure,createPackIndex,representation,simplifiedParts,MODES} from "./NextFloor_LOD_v1.3.2.js";
configure();
const pack={id:"demo",items:[{id:"oak_table",mesh:"oak_table",parts:[{shape:"box",w:1,d:1,h:.05}]}]};
const index=createPackIndex([pack]),floor={id:"benchmark"};
const mix=[{type:"stairs"},{type:"own_model",mesh:"kitchen_island"},{type:"pack:demo:oak_table"},{type:"own_model",mesh:"wooden_chair"},{type:"desk"},{type:"own_model",mesh:"speaker"},{type:"own_model",mesh:"monitor"},{type:"own_model",mesh:"car"}];
const items=Array.from({length:1000},(_,i)=>({id:"item_"+i,x:i%25,z:Math.floor(i/25),w:1,d:.8,h:1.2,mount_y:0,rotation:0,...mix[i%mix.length]}));
function pass(mode){
 const counts={native:0,original:0,pack:0,boxes:0,replacement:0,hide:0};
 let parts=0;
 for(const f of items){const kind=representation(f,floor,index,mode);counts[kind]++;if(kind==="boxes")parts+=simplifiedParts(f).length;}
 return {visible:items.length-counts.hide,...counts,boxParts:parts};
}
const rows=[];
for(const mode of MODES){
 for(let i=0;i<10;i++)pass(mode);
 const times=[];for(let i=0;i<30;i++){const start=performance.now();pass(mode);times.push(performance.now()-start);}
 times.sort((a,b)=>a-b);rows.push({mode,...pass(mode),medianMs:Number(times[15].toFixed(3)),p90Ms:Number(times[27].toFixed(3))});
}
console.log("1,000 synthetic objects; CPU classification + box generation only; no GPU, network or GLB parsing.");
console.table(rows);

const {replayPolicy}=await import("./benchmarks/policy.mjs");
console.log("Synthetic 64-model camera replay. Simulated 34 ms frame intervals and 26 ms render work. Counts only.");
const traces=[];
for(const profile of ["off","desktop","mobile"])traces.push(await replayPolicy(profile));
console.table(traces);
