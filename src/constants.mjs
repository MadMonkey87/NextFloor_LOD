export const ID="NextFloor_LOD", LOG="[NextFloor_LOD v1.4.0]";
export const VIEW=Symbol.for("nextfloor.lod.v1.4.0.view");
export const START=Symbol.for("nextfloor.lod.v1.4.0.start");
export const PANEL=Symbol.for("nextfloor.lod.v1.4.0.panel");
export const ALIAS="nextfloor.lod.runtime.v140";
export const PRESET_STORE="nextfloor.lod.preset";
export const STORE="nextfloor.lod.display-mode";
export const TESTED_VERSION="0.39.6";
export const lifecycle={configuration:null,failed:false};
export const MODES=Object.freeze(["floorplan","furniture","details","full"]);
export function normalizeMode(mode){
 return MODES.includes(mode)?mode:null;
}
export const has=(o,k)=>Object.hasOwn(o,k), unversioned=m=>m.replace(/_v[0-9]+(?:_[0-9]+k)?$/i,"");
export const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
export const own=(o,k)=>has(o,k)?o[k]:undefined;
