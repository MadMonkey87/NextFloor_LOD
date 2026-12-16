import {TESTED_VERSION,VIEW,LOG} from "./constants.mjs";
import {config} from "./configuration.mjs";
export const blockedViewers=new WeakMap();
// Add exact frontend versions only after an incompatibility is confirmed.
const KNOWN_INCOMPATIBLE_VERSIONS=new Set();
const warnedVersions=new Set();
export function warnUntestedVersion(compatibility){
 const {ok,version,verifiedVersion,testedVersion}=compatibility;
 if(!ok||!version||verifiedVersion||warnedVersions.has(version))return;
 warnedVersions.add(version);
 console.warn(LOG,"Untested NextFloor version "+version+" (tested "+testedVersion+"). Required hooks are available; continuing with LOD enabled.");
}
export function parentHost(el){
 let node=el,seen=new Set();
 while(node&&!seen.has(node)){
  seen.add(node);
  if(node.localName==="nextfloor-panel"||node.localName==="nextfloor-card")return node;
  node=node.getRootNode?.().host;
 }
 return null;
}
export function hostVersion(component){
 try{
  // In 0.39.0 the main panel and card expose this controller getter.
  const host=parentHost(component),raw=host?.data?.frontendVersion;
  return typeof raw==="string"&&raw?raw:null;
 }catch{return null;}
}
const requiredMethods=["withoutFurniture","placeMeshes","setPlain","rebuild","setPacks"];
const optionalMethods=["setBuilding","setGateStates","setParked","setPaintedWalls","setFurnitureColors","setMeshSource","setFloor","selectRoom","setFloorStack","dispose"];
export const patchMethods=[...requiredMethods,...optionalMethods];
export function writable(v,key){
 for(let o=v;o;o=Object.getPrototypeOf(o)){
  const d=Object.getOwnPropertyDescriptor(o,key);
  if(!d)continue;
  // We only patch normal methods. Never invoke arbitrary host setters.
  return "value" in d&&d.writable&&(o===v||Object.isExtensible(v));
 }
 return Object.isExtensible(v);
}
export function checkCompatibility(v,component=null){
 const version=hostVersion(component);
 const result=(ok,reason=null)=>({ok,reason,version,testedVersion:TESTED_VERSION,verifiedVersion:version===TESTED_VERSION});
 if(!config)return result(false,"LOD configuration not loaded");
 if(!v||typeof v!=="object")return result(false,"No NextFloor viewer");
 if(KNOWN_INCOMPATIBLE_VERSIONS.has(version))return result(false,"Known incompatible NextFloor version "+version);
 if(!Object.isExtensible(v)&&!v[VIEW])return result(false,"NextFloor viewer is not extensible");
 for(const key of requiredMethods)if(typeof v[key]!=="function")return result(false,"Required NextFloor hook missing: "+key);
 for(const key of patchMethods)if(typeof v[key]==="function"&&!writable(v,key))return result(false,"NextFloor hook is not writable: "+key);
 if(!writable(v,"building"))return result(false,"NextFloor building state is not writable");
 // Version may not be exposed by an embedded viewer; require capabilities
 // in that case, and mark the result unverified in diagnostics.
 return result(true);
}
