import assert from "node:assert/strict";
import {configure,createPolicy,recordFrame,policyStatus,viewerStatus,redactedStatus} from "../NextFloor_LOD_v1.4.0.js";
import {replayPolicy} from "../benchmarks/policy.mjs";

const fixed=await replayPolicy("off");
assert.equal(fixed.detailModels,64);
const desktop=await replayPolicy("desktop",{async check(v,other){
 const gate=Promise.withResolvers(),started=[];
 for(const viewer of [v,other])viewer.setMeshSource(id=>{started.push(id);return gate.promise});
 const pending=["a","b","c","d"].map(id=>v.source(id));
 pending.push(other.source("independent"));
 await Promise.resolve();
 assert.deepEqual(started,["a","b","c","independent"]);
 assert.equal(viewerStatus(v).downloads.queued,1);
 assert.equal(redactedStatus(v).adaptive.policy.downloadLimit,3);
 assert.equal(viewerStatus(other).adaptive.policy.downloadLimit,4);
 gate.resolve(new ArrayBuffer(1));
 assert((await Promise.all(pending)).every(Boolean));
 assert.equal(started.at(-1),"d");
}});
assert.deepEqual(desktop,{profile:"desktop",step:1,limit:3,movingChanges:0,settledChanges:1,detailModels:32});
assert.equal((await replayPolicy("mobile")).step,0);
assert.equal((await replayPolicy("desktop",{targetFrameMs:40})).step,0);
assert.equal((await replayPolicy("desktop",{cost:3,gap:50})).step,0);
assert.throws(()=>configure({schemaVersion:1,adaptive:{profile:"unknown"}}),/profile/);
configure({schemaVersion:1,adaptive:{enabled:true,profile:"desktop"}});
const p=createPolicy();
let clock=0;
function frames(n,gap,cost,moving=true){
 for(let i=0;i<n;i++)recordFrame(p,clock+=gap,cost,moving);
}
frames(200,34,26,false);
frames(100,500,42);
assert.equal(p.count,0);
for(let i=0;i<40;i++){frames(6,34,26);frames(6,16,4)}
assert.equal(p.changes,0);
frames(50,34,26);
assert.equal(p.step,1);
frames(100,16,4);
assert.equal(p.step,1);
frames(300,16,4);
assert.equal(p.step,0);
frames(600,34,26);
assert.equal(p.step,3);
assert.equal(policyStatus(p).downloadLimit,1);
assert.equal(policyStatus(p).detailPixels,197);

const original=globalThis.matchMedia;
try{
 for(const matches of [true,false]){
  globalThis.matchMedia=()=>({matches});
  configure({schemaVersion:1,adaptive:{enabled:true,profile:"auto"}});
  assert.equal(createPolicy().budget,matches?33:17);
 }
}finally{
 if(original)globalThis.matchMedia=original;
 else delete globalThis.matchMedia;
}
configure({schemaVersion:1,adaptive:{enabled:true}});
assert.equal(createPolicy(),null);
