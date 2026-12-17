import {MODES,unversioned,record} from "./constants.mjs";
import {validateConfiguration} from "./schemas.mjs";
// The files are fetched once before use. All regexes and lookup tables are
// compiled once, never fetched or parsed during rendering.
export let config=null, GEOMETRY=null, meshAliases=null;
export const modesOk=x=>MODES.includes(x);
const MAPS=["kindByType","kindByMesh","kindLevels","objectLevels","typeLevels","meshLevels"];
const RULES=["structuralRules","levelRules","meshReplacements","fallbackRules"];
export function defaultConfiguration(){
 return {schemaVersion:1,language:"auto",classification:"auto",
  ...Object.fromEntries(MAPS.map(k=>[k,{}])),
  ...Object.fromEntries(RULES.map(k=>[k,[]])),
  defaultFurnitureRule:null,defaultColor:"#55585b",
  adaptive:{enabled:false,profile:"off",targetFrameMs:0,detailPixels:96,hysteresisPercent:20,dwellMs:600,detailHoldMs:3000,idleMs:600,intervalMs:200,prefetchCm:0},
  lazyLoading:{enabled:true,rooms:true,dimmedFloors:true,showProgress:true,pendingTimeoutSeconds:90},
  performance:{maxConcurrentDownloads:4,rebuildBatchMs:70,downloadRetries:1,retryDelayMs:500}};
}
export function defaultGeometry(){return {schemaVersion:1,geometries:{}};}

function compileRule(rule){
 if(!record(rule))throw Error("Invalid LOD rule");
 const compiled={...rule};
 for(const key of ["idPattern","excludeIdPattern","typePattern","meshPattern","lightIdPattern"]){
  if(rule[key]!==undefined)compiled[key]=new RegExp(rule[key]);
 }
 return compiled;
}
export function configure(c=defaultConfiguration(),g=defaultGeometry()){
 // Validate and compile before committing, so a bad update cannot corrupt
 // a previously working runtime configuration.
 validateConfiguration(c,g);
 const classification=c.classification??"auto";
 const defaults=defaultConfiguration();
 const next={...defaults,...c,classification,
  adaptive:{...defaults.adaptive,...c.adaptive},
  performance:{...defaults.performance,...c.performance},
  lazyLoading:{...defaults.lazyLoading,...c.lazyLoading}};
 // Copy assignment maps so the runtime does not mutate caller-owned maps.
 for(const k of MAPS) next[k]={...next[k]};
 for(const k of RULES)next[k]=next[k].map(compileRule);
 next.defaultFurnitureRule=next.defaultFurnitureRule?compileRule(next.defaultFurnitureRule):null;
 const aliases=Object.fromEntries(Object.entries(next.kindByMesh).map(([k,v])=>[unversioned(k),v]));
 config=next;GEOMETRY=g.geometries;meshAliases=aliases;
 return config;
}
