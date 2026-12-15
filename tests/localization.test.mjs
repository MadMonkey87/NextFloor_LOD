import assert from "node:assert/strict";
import {configure,texts,createPackIndex,levelFor} from "../NextFloor_LOD_v1.0.0.js";
configure();
const de=texts({hass:{language:"de-CH"}});
assert.deepEqual(de.labels,["Grundriss","Möbel","Details","Full"]);
assert.equal(de.unavailable,"nicht verfügbar");
const en=texts({hass:{language:"en-US"}});
assert.deepEqual(en.labels,["Floor plan","Furniture","Details","Full"]);
assert.equal(en.unavailable,"unavailable");
const floor={id:"demo"},index=createPackIndex([]);
for(const mesh of ["oak_esstisch_v2","buerostuhl_v2","bürostuhl_v1","tv_moebel","fernsehmöbel"])
 assert.equal(levelFor({type:"own_model",mesh},floor,index),1,mesh);
assert.equal(levelFor({type:"own_model",mesh:"unknown",name:"Bürostuhl"},floor,index),1);
console.log("PASS localization and multilingual model vocabulary");
