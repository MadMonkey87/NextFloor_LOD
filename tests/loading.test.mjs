import assert from "node:assert/strict";
import {configure,patchLiveViewer,redactedStatus,viewerStatus,disableViewer} from "../NextFloor_LOD_v1.4.0.js";

configure({schemaVersion:1,performance:{maxConcurrentDownloads:1,rebuildBatchMs:0,downloadRetries:0}});
const floors=["lower","upper"].map((id,i)=>({id:"private-"+id,elevation:i*3,
 furniture:[1,2].map(n=>({type:"own_model",mesh:id+n,id:"secret"+id+n,x:0,z:0,w:1,d:1,h:1,mount_y:0}))}));
function viewer(floorId){
 const v={building:{floors},floors:floors.map(floor=>({floor})),floorId,floorStack:"all",plain:false,
  setFloor(id){this.floorId=id},setMeshSource(fn){this.source=fn},setPacks(){},setPlain(){},
  withoutFurniture(f){return f},placeMeshes(){},rebuild(){this.placeMeshes()},dispose(){}};
 assert(patchLiveViewer(v,[]));
 v.rebuild();
 return v;
}
const v=viewer(floors[0].id);
const order=[],gate=Promise.withResolvers();
v.setMeshSource(id=>{order.push(id);return id==="block"?gate.promise:new ArrayBuffer(1)});
const work=["block","unused","lower1","lower2","upper1","upper2"].map(id=>v.source(id));
v.setFloor(floors[1].id);
await Promise.resolve();
const snapshot=redactedStatus(v);
assert.equal(snapshot.downloads.focusQueued,2);
assert.equal(snapshot.downloads.visibleQueued,2);
assert.equal(snapshot.downloads.staleQueued,1);
assert.equal(snapshot.downloads.staleActive,1);
assert.doesNotMatch(JSON.stringify(snapshot),/private|secret|lower|upper|unused/);
gate.resolve(new ArrayBuffer(1));
assert((await Promise.all(work)).every(Boolean));
assert.deepEqual(order,["block","upper1","upper2","lower1","lower2","unused"]);
const other=viewer(floors[0].id);
v.floorStack="single";
v.rebuild();
assert.equal(viewerStatus(v).floors[0].representations.boxes,2);
assert.equal(viewerStatus(v).floors[0].hidden,2);
const hold=Promise.withResolvers();
v.setMeshSource(id=>id==="busy"?hold.promise:order.push(id));
const pending=["busy","stale","lower2"].map(id=>v.source(id));
assert.equal(viewerStatus(v).downloads.focusQueued,1);
disableViewer(v);
assert.equal(viewerStatus(other).downloads.focusQueued,1);
hold.resolve(true);
await Promise.all(pending);
assert.deepEqual(order.slice(-2),["lower2","stale"]);
other.dispose();
assert.deepEqual(redactedStatus({}),{patched:false});
