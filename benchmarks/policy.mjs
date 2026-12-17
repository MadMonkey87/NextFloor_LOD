// Replay a fixed motion trace through the real viewer hooks. All timing
// inputs are simulated. Only the resulting placement counts are measured.
import {mock} from "node:test";
import {configure,patchLiveViewer,viewerStatus} from "../NextFloor_LOD_v1.3.2.js";

function makeViewer(render){
 const matrix=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
 const floor={id:"synthetic",elevation:0,furniture:Array.from({length:64},(_,i)=>{
  const size=i%2 ? .2 : .36;
  return {id:"item"+i,type:"own_model",mesh:"model"+i,x:(i%8-3.5)*.24,z:0,
   mount_y:(Math.floor(i/8)-3.5)*.24-size/2,w:size,h:size,d:.1};
 })};
 const v={building:{floors:[floor]},floors:[{floor}],plain:false,size:{w:1000,h:1000},
  camera:{projectionMatrix:{elements:matrix()},matrixWorldInverse:{elements:matrix()}},
  render,setBuilding(){this.rebuild()},dispose(){},invalidate(){},setPacks(){},setPlain(p){this.plain=p;this.rebuild()},
  setMeshSource(fn){this.source=fn},withoutFurniture(f){return f},
  placeMeshes(){this.placed=this.floors[0].floor.furniture.length},
  rebuild(){this.withoutFurniture(floor);this.placeMeshes()}};
 if(!patchLiveViewer(v,[]))throw Error("Synthetic viewer patch failed");
 v.setBuilding();
 return v;
}
export async function replayPolicy(profile,{cost=26,gap=34,targetFrameMs=0,check}={}){
 configure({schemaVersion:1,adaptive:{enabled:true,profile,targetFrameMs}});
 let now=0;
 mock.timers.enable({apis:["setTimeout"]});
 mock.method(performance,"now",()=>now);
 const advance=ms=>{now+=ms;mock.timers.tick(ms)};
 let v,other;
 try{
  v=makeViewer(()=>advance(cost));
  for(let i=0;i<48;i++){
   v.camera.matrixWorldInverse.elements[12]=(i%2?.01:-.01);
   v.render();
   advance(gap-cost);
  }
  const moving=viewerStatus(v);
  advance(600);
  advance(3000);
  const settled=viewerStatus(v);
  if(check){
   other=makeViewer(()=>{});
   await check(v,other);
  }
  return {profile,step:settled.adaptive.policy.step??0,limit:settled.adaptive.policy.downloadLimit??4,
   movingChanges:moving.adaptive.changes,settledChanges:settled.adaptive.changes,detailModels:v.placed};
 }finally{
  v?.dispose();other?.dispose();
  mock.timers.reset();mock.restoreAll();
 }
}
