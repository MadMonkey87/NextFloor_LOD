import test from "node:test";
import assert from "node:assert/strict";
import {configure,config,patchLiveViewer,disableViewer,setDisplayMode,viewerStatus,redactedStatus,VIEW} from "../NextFloor_LOD_v1.4.0.js";

const item=(id,x=0)=>({id,type:"own_model",mesh:id+"-model",x,z:0,w:1,d:1,h:1,mount_y:0});
function fixture(options={},extra={}){
 configure({schemaVersion:1,inspectSelected:true,debugOverlay:true,performance:{rebuildBatchMs:0},
  objectLevels:{privateA:"full",privateB:"details"},meshReplacements:[{id:"privateB",mesh:"small"}],...options});
 const main={id:"main",elevation:0,furniture:[item("privateA"),item("privateB"),item("outside",10)],
  rooms:[{id:"room",points:[[-2,-2],[2,-2],[2,2],[-2,2]]}]};
 const upper={id:"upper",elevation:3,furniture:[item("hidden")]};
 const floors=[main,upper];
 const v={building:{floors},floors:floors.map(floor=>({floor})),floorId:"main",roomId:"room",plain:true,
  selectedFurniture:null,render(){return 17;},invalidate(){this.invalidations++;},invalidations:0,
  setPacks(){},dispose(){},setFloor(id){this.floorId=id;},selectRoom(id){this.roomId=id;},
  setPlain(p){if(p!==this.plain){this.plain=p;this.rebuild();}},
  withoutFurniture(f){return f;},placeMeshes(){this.models=this.floors.flatMap(fv=>fv.floor.furniture.map(f=>f.mesh));},
  rebuild(){this.geometry=this.withoutFurniture(main).furniture;this.placeMeshes();},...extra};
 const native=v.render;
 assert(patchLiveViewer(v,[]));
 v.rebuild();
 return {v,main,native};
}
const select=(v,id)=>{v.selectedFurniture=id;assert.equal(v.render(),17);};
test("inspection temporarily reveals only the selected item without changing the display mode",async()=>{
 const {v,main,native}=fixture();
 const original=JSON.stringify(main);
 assert.deepEqual(v.models,["small"]);
 select(v,"privateA");
 for(let i=0;i<50;i++)v.render();
 await Promise.resolve();
 assert.deepEqual(v.models,["privateA-model","small"]);
 assert.equal(v.geometry[0],main.furniture[0]);
 assert.equal(viewerStatus(v).mode,"details");
 assert.equal(viewerStatus(v).rebuilds.total,2);
 assert.equal(v[VIEW].debugCounts.original.inspection,1);
 assert.equal(redactedStatus(v).inspection.active,true);
 assert.doesNotMatch(JSON.stringify(redactedStatus(v)),/privateA/);
 for(let i=0;i<50;i++)v.render();
 await Promise.resolve();
 assert.equal(viewerStatus(v).rebuilds.total,2);
 select(v,"privateB");
 await Promise.resolve();
 assert.deepEqual(v.models,["privateB-model"]);
 assert.equal(v.geometry[0],main.furniture[1]);
 setDisplayMode(v,"floorplan");
 assert.deepEqual(v.models,["privateB-model"]);
 select(v,null);
 await Promise.resolve();
 assert.deepEqual(v.models,[]);
 assert.equal(viewerStatus(v).inspection.active,false);
 assert.equal(JSON.stringify(main),original);
 assert.equal(v.plain,true);
 disableViewer(v);
 assert.equal(v.render,native);
});

test("selection obeys scope and coalesces with focus changes",async()=>{
 const {v}=fixture();
 for(const id of ["hidden","outside","missing",null]){
  select(v,id);
  await Promise.resolve();
 }
 assert.equal(viewerStatus(v).rebuilds.total,1);
 select(v,"privateA");
 select(v,"outside");
 v.selectRoom(null);
 await Promise.resolve();
 assert.equal(viewerStatus(v).rebuilds.total,2);
 assert.deepEqual(v.models,["small","outside-model"]);
 v.selectRoom("room");
 await Promise.resolve();
 assert.deepEqual(v.models,["small"]);
 assert.equal(viewerStatus(v).inspection.active,false);
 v.dispose();
});

test("selection at first build, duplicate IDs, rollback and disposal",async()=>{
 const {v,main,native}=fixture({}, {selectedFurniture:"privateA"});
 assert.deepEqual(v.models,["privateA-model","small"]);
 main.furniture.push(item("privateA"));
 v.rebuild();
 assert.deepEqual(v.models,["small"]);
 select(v,"privateB");
 disableViewer(v,"test",false);
 await Promise.resolve();
 assert.equal(v.invalidations,0);
 assert.equal(v.render,native);
 const second=fixture().v;
 select(second,"privateA");
 second.dispose();
 await Promise.resolve();
 assert.equal(second.invalidations,0);
 assert.equal(second[VIEW].inspection,null);
});

test("off by default, safe without render, and independent of adaptive Full",async()=>{
 configure({schemaVersion:1});
 assert.equal(config.inspectSelected,false);
 for(const [options,extra] of [[{inspectSelected:false},{}],[{},{render:null}],[{},{invalidate:null}]]){
  const {v,native}=fixture(options,extra);
  assert.equal(v.render,native);
  assert.equal(viewerStatus(v).inspection.available,false);
  v.dispose();
 }
 const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
 const {v}=fixture({adaptive:{enabled:true}},{size:{w:1000,h:1000},camera:{
  projectionMatrix:{elements:identity},matrixWorldInverse:{elements:identity}
 }});
 assert(v[VIEW].adaptive);
 setDisplayMode(v,"full");
 const before=viewerStatus(v).rebuilds.total;
 select(v,"privateA");
 await Promise.resolve();
 assert.equal(viewerStatus(v).rebuilds.total,before);
 assert.equal(viewerStatus(v).inspection.active,false);
 setDisplayMode(v,"furniture");
 assert.deepEqual(v.models,["privateA-model"]);
 v.dispose();
});
