import assert from "node:assert/strict";
import {configure,patchLiveViewer,disableViewer,viewerStatus,setDisplayMode} from "../NextFloor_LOD_v1.1.0.js";
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const component=version=>({getRootNode:()=>({host:{localName:"nextfloor-panel",data:{frontendVersion:version}}})});
const floor={id:"floor",elevation:0,furniture:[{id:"table",type:"own_model",mesh:"table",x:0,z:0,w:1,d:1,h:1,mount_y:0}]};
function viewer(){
 return {plain:false,building:{floors:[floor]},floors:[{floor}],meshes:[],withoutFurniture(f){return f},placeMeshes(){},
  rebuild(){this.builds=(this.builds??0)+1;this.withoutFurniture(floor);this.placeMeshes();},
  setPacks(p){this.packs=p;},setPlain(p){if(this.plain!==p){this.plain=p;this.rebuild()}},
  setMeshSource(s){this.source=s},invalidate(){},dispose(){this.disposed=true}};
}
configure();
let v=viewer();
const warnings=[],nativeWarn=console.warn;
try{
 console.warn=(...args)=>warnings.push(args.join(" "));
 for(const version of ["0.39.1","0.40.0","0.40.0"]){
  v=viewer();
  assert(patchLiveViewer(v,[],component(version)));
  const status=viewerStatus(v);
  assert(status.patched);
  assert.equal(status.compatibility.version,version);
  assert.equal(status.compatibility.verifiedVersion,false);
  assert.equal(status.compatibility.reason,null);
  assert(disableViewer(v));
 }
 assert.equal(warnings.filter(s=>s.includes("Untested NextFloor version 0.39.1")).length,1);
 assert.equal(warnings.filter(s=>s.includes("Untested NextFloor version 0.40.0")).length,1);
 v=viewer();assert(patchLiveViewer(v,[],component("0.39.0")));assert.equal(viewerStatus(v).compatibility.verifiedVersion,true);
 assert(disableViewer(v));assert.equal(viewerStatus(v).patched,false);
 v=viewer();assert(patchLiveViewer(v,[]));assert.equal(viewerStatus(v).compatibility.version,null);assert.equal(viewerStatus(v).compatibility.verifiedVersion,false);
 assert(disableViewer(v));
 v=viewer();delete v.placeMeshes;const original=v.rebuild;
 assert(!patchLiveViewer(v,[],component("0.41.0")));assert.equal(v.rebuild,original);assert.match(viewerStatus(v).compatibility.reason,/hook missing/);
 v=viewer();Object.defineProperty(v,"rebuild",{writable:false});assert(!patchLiveViewer(v,[],component("0.41.0")));assert.match(viewerStatus(v).compatibility.reason,/not writable/);
 assert.equal(warnings.filter(s=>s.includes("Untested NextFloor version")).length,2);
}finally{console.warn=nativeWarn;}
configure({schemaVersion:1,performance:{rebuildBatchMs:0,downloadRetries:1,retryDelayMs:5,maxConcurrentDownloads:2}});
v=viewer();const originals=Object.fromEntries(["rebuild","setPlain","withoutFurniture","placeMeshes","setPacks","setMeshSource","dispose"].map(k=>[k,v[k]]));
const packs=[{id:"demo",items:[{id:"table",mesh:"table",parts:[{shape:"box"}]}]}];
v.setPacks(packs);assert(patchLiveViewer(v,packs,component("0.40.0")));
const snap=JSON.stringify(v.building);
setDisplayMode(v,"furniture");
assert(v.plain);
floor.furniture[0].mesh=42;
v.rebuild();
assert(!viewerStatus(v).patched);
for(const k in originals)assert.equal(v[k],originals[k],k);
assert.equal(v.plain,false);
assert.deepEqual(v.packs,packs);
floor.furniture[0].mesh="table";assert.equal(JSON.stringify(v.building),snap);
assert.equal(v.floors[0].floor,floor);
console.log("PASS version warnings, capability checks, native fallback and temporary pack restoration");
v=viewer();assert(patchLiveViewer(v,[]));
const calls=new Map();let active=0,peak=0;
const bytes=new ArrayBuffer(16);
v.setMeshSource(async id=>{
 calls.set(id,(calls.get(id)??0)+1);active++;peak=Math.max(peak,active);
 try{await sleep(2);
  if(id==="exhaust")return null;
  if(calls.get(id)===1){if(id==="reject")throw Error("transient");if(id==="null")return null;}
  return bytes;
 }finally{active--;}
});
const [reject,retryNull,exhaust,success]=await Promise.all(["reject","null","exhaust","success"].map(id=>v.source(id)));
assert.equal(reject,bytes);assert.equal(retryNull,bytes);assert.equal(exhaust,null);assert.equal(success,bytes);
assert.deepEqual(Object.fromEntries(calls),{reject:2,null:2,exhaust:2,success:1});
assert(peak<=2);assert.equal(viewerStatus(v).downloads.retries,3);
assert.equal(viewerStatus(v).downloads.retryWaiting,0);
const stats=viewerStatus(v).downloads;
assert.deepEqual([stats.received,stats.failed,stats.rejections,stats.nullResults],[3,1,1,3]);
configure({schemaVersion:1,performance:{downloadRetries:3,retryDelayMs:30}});
let count=0;v.setMeshSource(async()=>{count++;return null;});
const pending=v.source("stop");await sleep(5);assert.equal(viewerStatus(v).downloads.retryWaiting,1);disableViewer(v);
assert.equal(await pending,null);assert.equal(count,1,"no retry after disable");
console.log("PASS retry null/rejection, exhaustion, max concurrent downloads, and cancel retry after disabling");
