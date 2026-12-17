import assert from "node:assert/strict";
import {configure,createPackIndex,levelFor,representation,MODES,normalizeMode,patchLiveViewer,setDisplayMode,viewerStatus,disableViewer} from "../NextFloor_LOD_v1.3.2.js";
assert.deepEqual(MODES,["floorplan","furniture","details","full"]);
assert.equal(normalizeMode("floorplan"),"floorplan");
assert.equal(normalizeMode("furniture"),"furniture");
assert.equal(normalizeMode("toString"),null);
const assignments={schemaVersion:1,objectLevels:{a:"floorplan"},typeLevels:{table:"furniture"},meshLevels:{my_monitor:"floorplan"},kindByType:{chair:"my_kind"},kindLevels:{my_kind:"furniture"},levelRules:[{id:"b",level:"floorplan"}]};
const original=JSON.stringify(assignments);
const config=configure(assignments),index=createPackIndex([]),floor={id:"f"};
assert.equal(config.objectLevels.a,"floorplan");
assert.equal(config.typeLevels.table,"furniture");
assert.equal(config.meshLevels.my_monitor,"floorplan");
assert.equal(config.kindLevels.my_kind,"furniture");
assert.equal(config.levelRules[0].level,"floorplan");
assert.equal(JSON.stringify(assignments),original);
for(const [item,expected] of [
 [{id:"a",type:"lamp_spot"},0],
 [{id:"other",type:"table"},1],
 [{id:"monitor",type:"own_model",mesh:"my_monitor"},0],
 [{id:"chair1",type:"chair"},1],
 [{id:"b",type:"lamp_spot"},0],
 [{id:"declared",type:"lamp_spot",lod_mode:"furniture"},1],
 [{id:"new",type:"lamp_spot",lod_mode:"floorplan"},0]
])assert.equal(levelFor(item,floor,index),expected);
assert.equal(representation({id:"a",type:"lamp_spot"},floor,index,"floorplan"),"native");
assert.throws(()=>configure({schemaVersion:1,objectLevels:{a:"unsupported"}}),/config.objectLevels/);
configure({schemaVersion:1,classification:"explicit"});
assert.equal(levelFor({id:"bed",type:"bed"},floor,index),2);
configure({schemaVersion:1,classification:"auto"});
assert.equal(levelFor({id:"bed",type:"bed"},floor,index),1);
const v={plain:false,building:{floors:[]},floors:[],meshes:[],withoutFurniture:f=>f,placeMeshes(){},setPlain(p){this.plain=p},setPacks(){},rebuild(){}};
assert(patchLiveViewer(v,[]));
setDisplayMode(v,"furniture");assert.equal(viewerStatus(v).mode,"furniture");
assert(v.plain);
assert(disableViewer(v));
console.log("PASS canonical modes in rules, configuration, item metadata and public functions");
