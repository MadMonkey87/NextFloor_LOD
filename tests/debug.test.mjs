import test from "node:test";
import assert from "node:assert/strict";
import {configure,connect,disableViewer,setDisplayMode,VIEW,viewerStatus} from "../NextFloor_LOD_v1.4.0.js";

const model=(id,extra={})=>({id,type:"own_model",mesh:"private_mesh",x:0,z:0,w:1,d:1,h:1,mount_y:0,...extra});
function fixture(options={},language="en"){
 configure({schemaVersion:1,lazyLoading:{showProgress:false},performance:{rebuildBatchMs:0},...options});
 const floor={id:"private_floor",elevation:0,furniture:[
  model("private_static"),model("private_unsafe",{mount_y:null}),model("private_stairs",{type:"stairs"}),
  model("private_swap"),model("private_hidden")
 ]};
 const upper={id:"private_upper",elevation:3,furniture:[model("private_other")]};
 const floors=[floor,upper],boxes=new Set();
 const stage={ownerDocument:{createElement(){return {style:{},setAttribute(){},remove(){boxes.delete(this);}};}},
  append(box){box.parentNode=this;boxes.add(box);}};
 const viewer={plain:true,building:{floors},floorId:floor.id,floors:floors.map(floor=>({floor})),meshes:[],
  withoutFurniture(f){return f;},placeMeshes(){},dispose(){},setPacks(){},
  setPlain(value){if(this.plain!==value){this.plain=value;this.rebuild();}},
  rebuild(){this.withoutFurniture(floor);this.placeMeshes();}};
 const el={viewer,packs:[],hass:{language},renderRoot:{querySelector:()=>stage}};
 assert.equal(connect(el),true);
 return {viewer,el,boxes,stage};
}
test("debug overlay is opt-in and rejects non-boolean values",()=>{
 const {viewer,boxes}=fixture();
 assert.equal(boxes.size,0);
 assert.equal(viewer[VIEW].debugCounts,undefined);
 viewer.dispose();
 assert.throws(()=>configure({schemaVersion:1,debugOverlay:"true"}),/debugOverlay/);
});
test("anonymous counts track actual decisions, replacement placement and mode changes",()=>{
 const {viewer,el,boxes}=fixture({debugOverlay:true,objectLevels:{private_hidden:"full"},
  meshReplacements:[{id:"private_swap",mesh:"private_replacement"}]});
 const [box]=boxes;
 assert.equal(boxes.size,1);
 assert.match(box.textContent,/Boxes 2/);
 assert.match(box.textContent,/Replacement pending/);
 assert.match(box.textContent,/No safe fallback/);
 assert.match(box.textContent,/Structure/);
 assert.match(box.textContent,/Hidden 2/);
 assert.match(box.textContent,/Floor\/room/);
 assert.match(box.textContent,/Override/);
 assert.doesNotMatch(box.textContent+JSON.stringify(viewer[VIEW].debugCounts),/private/);
 viewer.meshes=[{furnitureId:"private_swap"}];
 viewer.rebuild();
 assert.match(box.textContent,/Replacement 1 · Override/);
 assert.doesNotMatch(box.textContent,/pending/);
 setDisplayMode(viewer,"full");
 assert.match(box.textContent,/LOD · Full/);
 assert.match(box.textContent,/Original 5/);
 const before=viewerStatus(viewer).rebuilds.total;
 connect(el);
 assert.equal(viewerStatus(viewer).rebuilds.total,before);
 assert.equal(boxes.size,1);
 disableViewer(viewer);
 assert.equal(boxes.size,0);
});
test("localized debug UI is isolated per viewer and removed on disposal",()=>{
 const a=fixture({debugOverlay:true},"de-CH"),b=fixture({debugOverlay:true});
 assert.match([...a.boxes][0].textContent,/Kein sicherer Ersatz/);
 a.viewer.dispose();
 assert.equal(a.boxes.size,0);
 assert.equal(b.boxes.size,1);
 b.viewer.dispose();
 assert.equal(b.boxes.size,0);
});
