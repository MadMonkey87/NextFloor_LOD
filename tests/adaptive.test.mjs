import {mock} from "node:test";
import assert from "node:assert/strict";
import {configure,patchLiveViewer,disableViewer,viewerStatus,redactedStatus} from "../NextFloor_LOD_v1.4.0.js";

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const model=(id,extra={})=>({id,mesh:id,type:"own_model",x:0,z:0,mount_y:-.5,w:1,h:1,d:1,...extra});
const options={enabled:true,detailHoldMs:0,idleMs:0,intervalMs:100,dwellMs:300,detailPixels:100};
function viewer(items,adaptive=options,extra={}){
 configure({schemaVersion:1,adaptive,performance:{rebuildBatchMs:0},meshLevels:{pinned:"full"}});
 const floor={id:"main",elevation:0,furniture:items};
 const v={building:{floors:[floor]},floors:[{floor}],plain:false,size:{w:1000,h:1000},
  camera:{projectionMatrix:{elements:identity()},matrixWorldInverse:{elements:identity()}},
  setPlain(on){this.plain=on;this.rebuild()},setPacks(){},invalidate(){},dispose(){},render(){return 42},
  withoutFurniture(f){return f},placeMeshes(){this.models=this.floors.flatMap(fv=>fv.floor.furniture.map(f=>f.id))},
  rebuild(){this.geometry=this.withoutFurniture(this.building.floors[0]);this.placeMeshes()},...extra};
 v.native=v.render;
 assert(patchLiveViewer(v,[]));
 return v;
}
function zoom(v,px){
 const p=v.camera.projectionMatrix.elements;
 p[0]=p[5]=px/500;
 assert.equal(v.render(),42);
}
const items=[model("static"),model("pinned"),model("bound",{entity:"demo"}),model("stairs",{type:"stairs"}),model("unsafe",{mount_y:null})];
let v=viewer(items);
zoom(v,50);
v.rebuild();
assert.deepEqual(v.models,["pinned","bound","stairs","unsafe"]);
assert.equal(v.geometry.furniture[0].mesh,undefined);
assert.equal(viewerStatus(v).floors[0].representations.boxes,1);
for(let i=0;i<80;i++)zoom(v,110);
await sleep(140);
assert.equal(viewerStatus(v).rebuilds.total,1);
zoom(v,140);
await sleep(240);
assert.equal(viewerStatus(v).rebuilds.total,2);
assert.equal(v.models.length,5);
zoom(v,90);
await sleep(140);
assert.equal(viewerStatus(v).rebuilds.total,2);
zoom(v,40);
await sleep(240);
assert.equal(v.models.length,4);
assert.equal(redactedStatus(v).adaptive.changes,2);
v.selectedFurniture="static";
v.render();
await sleep(150);
assert.equal(v.models.length,5);
v.selectedFurniture=null;
v.render();
disableViewer(v);
assert.equal(v.render,v.native);
await sleep(140);
assert.equal(viewerStatus(v).patched,false);

v=viewer([model("near",{z:-2}),model("far",{z:-20}),model("behind",{z:3}),model("outside",{x:10,z:-2})]);
v.camera.projectionMatrix.elements=[1,0,0,0,0,1,0,0,0,0,-1.002,-1,0,0,-.2,0];
v.rebuild();
assert.deepEqual(v.models,["near"]);
v.furnish=true;
v.render();
await sleep(150);
assert.equal(v.models.length,4);
v.dispose();

for(const extra of [{render:null},{camera:null},{size:{w:0,h:0}},{}]){
 v=viewer(items,Object.keys(extra).length?options:{enabled:false},extra);
 v.rebuild();
 assert.equal(v.models.length,5);
 assert.equal(viewerStatus(v).adaptive.available,false);
 v.dispose();
}
v=viewer([model("nearby",{x:1.6,w:.2,d:.2}),model("distant",{x:4})],{...options,prefetchCm:100});
v.building.floors[0].rooms=[{id:"room",points:[[-1,-1],[1,-1],[1,1],[-1,1]]}];
v.floorId="main";v.roomId="room";
v.camera.projectionMatrix.elements[0]=.2;
v.building.floors.push({id:"hidden",elevation:1,furniture:[model("upper")]});
v.floors.push({floor:v.building.floors[1]});
v.rebuild();
assert.deepEqual(v.models,["nearby"]);
assert.equal(viewerStatus(v).floors[1].hidden,1);
zoom(v,20);
v.dispose();
await sleep(140);
assert.equal(viewerStatus(v).rebuilds.total,1);
assert.throws(()=>configure({schemaVersion:1,adaptive:{intervalMs:1}}),/intervalMs/);

const coldFloor={id:"cold",elevation:0,furniture:[model("fit")]};
v=viewer([],options,{building:null,floors:[],setBuilding(building){
 this.building=building;
 this.floors=building.floors.map(floor=>({floor}));
 this.rebuild();
 this.fitCount=this.geometry.furniture.length;
}});
v.setBuilding({floors:[coldFloor]});
assert.equal(v.fitCount,1);
assert.deepEqual(v.models,[]);
v.render();
await sleep(140);
assert.deepEqual(v.models,["fit"]);
v.camera=null;
v.render();
await sleep(140);
assert.equal(viewerStatus(v).adaptive.available,false);
v.dispose();

// Simulate active motion, stationary render frames and a pending dwell.
mock.timers.enable({apis:["setTimeout"]});
let now=0;
mock.method(performance,"now",()=>now);
function advance(ms){
 now+=ms;
 mock.timers.tick(ms);
}
try{
 // One camera sample can yield different decisions and hold deadlines.
 const objects={skip:{enabled:false},small:{detailPixels:20},fast:{detailHoldMs:0},
  pinned:{detailPixels:1000},bound:{detailPixels:1000}};
 v=viewer(["normal","skip","small","fast","pinned"].map(id=>model(id)).concat(model("bound",{entity:"demo"})),
  {...options,detailHoldMs:1200,objects});
 v.rebuild();
 advance(1000);
 zoom(v,40);
 advance(100);
 assert.deepEqual(v.models,["normal","skip","small","pinned","bound"]);
 advance(1199);
 assert.equal(v.models.length,5);
 advance(1);
 assert.deepEqual(v.models,["skip","small","pinned","bound"]);
 v.dispose();
 v=viewer([model("small")],{enabled:false,objects});
 zoom(v,10);
 v.rebuild();
 assert.deepEqual(v.models,["small"]);
 v.dispose();

 v=viewer([model("idle")],{enabled:true,detailHoldMs:0,dwellMs:1500});
 v.rebuild();
 for(let i=0;i<8;i++){
  zoom(v,30+i);
  advance(100);
 }
 assert.equal(viewerStatus(v).adaptive.samples,1);
 for(let i=0;i<4;i++){v.render();advance(100);}
 advance(99);
 assert.equal(viewerStatus(v).adaptive.samples,1);
 advance(1);
 assert.equal(viewerStatus(v).adaptive.samples,2);
 assert.equal(viewerStatus(v).adaptive.changes,0);
 // The old dwell would expire at 1500. Motion at 1400 moves the
 // earliest permitted change to 2000.
 advance(100);
 zoom(v,45);
 advance(599);
 assert.equal(viewerStatus(v).rebuilds.total,1);
 advance(1);
 assert.deepEqual(v.models,[]);
 assert.equal(viewerStatus(v).adaptive.changes,1);
 advance(3000);
 assert.equal(viewerStatus(v).rebuilds.total,2);
 zoom(v,300);
 advance(300);
 zoom(v,40);
 advance(600);
 assert.equal(viewerStatus(v).rebuilds.total,2);
 zoom(v,300);
 v.dispose();
 advance(1000);
 assert.equal(viewerStatus(v).rebuilds.total,2);

 // A long-visible model gets a fresh hold after the camera settles.
 v=viewer([model("held")],{enabled:true});
 v.rebuild();
 advance(10000);
 zoom(v,40);
 advance(600);
 advance(2000);
 assert.deepEqual(v.models,["held"]);
 zoom(v,150);
 advance(600);
 advance(1000);
 assert.equal(viewerStatus(v).rebuilds.total,1);
 zoom(v,40);
 advance(600);
 advance(2999);
 assert.deepEqual(v.models,["held"]);
 advance(1);
 assert.deepEqual(v.models,[]);
 zoom(v,150);
 advance(600);
 assert.deepEqual(v.models,["held"]);
 assert.equal(viewerStatus(v).rebuilds.total,3);
 zoom(v,40);
 advance(600);
 v.dispose();
 advance(5000);
 assert.equal(viewerStatus(v).rebuilds.total,3);
}finally{
 mock.timers.reset();
 mock.restoreAll();
}
assert.throws(()=>configure({schemaVersion:1,adaptive:{idleMs:-1}}),/idleMs/);
assert.throws(()=>configure({schemaVersion:1,adaptive:{detailHoldMs:-1}}),/detailHoldMs/);
