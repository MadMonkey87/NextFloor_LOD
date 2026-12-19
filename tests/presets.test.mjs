import test from "node:test";
import assert from "node:assert/strict";
import {configure,config,deviceClass,resolvePreset,savePreset,PRESET_STORE,STORE,patchLiveViewer,viewerStatus,redactedStatus,disableViewer} from "../NextFloor_LOD_v1.4.0.js";
import {mapDevice,updatePreset} from "../src/editor-presets.mjs";

const draft={schemaVersion:1,adaptive:{enabled:true,objects:{demo:{detailPixels:64}},idleMs:230},
 performance:{maxConcurrentDownloads:3},lazyLoading:{rooms:true},
 presets:{compact:{adaptive:{profile:"mobile",detailHoldMs:0},performance:{maxConcurrentDownloads:2},lazyLoading:{rooms:false}},
  normal:{adaptive:{enabled:false}}},
 devicePresets:{phone:"compact",tablet:"normal"}};
const device=(width,height,coarse=true)=>({screen:{width,height},matchMedia:()=>({matches:coarse})});

test("selection uses the short screen edge, with a safe base fallback",()=>{
 assert.equal(deviceClass(device(390,844)),"phone");
 assert.equal(deviceClass(device(844,390)),"phone");
 assert.equal(deviceClass(device(600,1024)),"tablet");
 assert.equal(deviceClass(device(420,800,false)),"desktop");
 assert.equal(resolvePreset(draft,device(420,800,false)),null);
 assert.equal(resolvePreset(draft,device(0,0)),null);
 assert.equal(resolvePreset(draft,{}),null);
 assert.deepEqual(resolvePreset(draft,{...device(820,1024),get localStorage(){throw Error();}}),{source:"tablet",name:"normal"});
 assert.equal(resolvePreset(draft,{...device(320,640),localStorage:{getItem:()=>"removed"}}).name,"compact");
 assert.equal(resolvePreset(draft,{...device(320,640),localStorage:{getItem:()=>"toString"}}).name,"compact");
});

test("browser selection is independent of mode and merges once before viewer setup",()=>{
 const original=JSON.stringify(draft),saved=new Map([[STORE,"furniture"]]);
 const env={...device(800,1200),localStorage:{getItem:key=>saved.get(key),setItem:(key,v)=>saved.set(key,v),removeItem:key=>saved.delete(key)}};
 const previous=Object.fromEntries(Object.keys(env).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 try{
  for(const [key,value] of Object.entries(env))Object.defineProperty(globalThis,key,{value,configurable:true});
  assert.equal(configure(draft).adaptive.enabled,false);
  assert.throws(()=>savePreset("unknown"),/Unknown/);
  savePreset("compact");
  assert.equal(config.adaptive.enabled,false);
  const c=configure(draft);
  assert.equal(c.adaptive.enabled,true);
  assert.equal(c.adaptive.idleMs,230);
  assert.equal(c.adaptive.objects.demo.detailPixels,64);
  assert.equal(c.adaptive.detailHoldMs,0);
  assert.equal(c.performance.maxConcurrentDownloads,2);
  assert.equal(c.lazyLoading.rooms,false);
  assert.equal(c.lazyLoading.enabled,true);
  assert.equal(c.selection.source,"browser");
  const v={plain:false,building:{floors:[]},floors:[],withoutFurniture:f=>f,placeMeshes(){},setPlain(){},setPacks(){},rebuild(){}};
  assert(patchLiveViewer(v,[]));
  assert.equal(viewerStatus(v).preset.name,"compact");
  assert.doesNotMatch(JSON.stringify(redactedStatus(v)),/compact/);
  disableViewer(v);
  savePreset(null);
  assert.equal(saved.has(PRESET_STORE),false);
  assert.equal(saved.get(STORE),"furniture");
  assert.equal(configure(draft).adaptive.enabled,false);
  assert.equal(JSON.stringify(draft),original);
 }finally{
  for(const [key,desc] of Object.entries(previous)){
   if(desc)Object.defineProperty(globalThis,key,desc);
   else delete globalThis[key];
  }
 }
});

test("invalid presets and dangling mappings cannot replace valid settings",()=>{
 const previous=configure({schemaVersion:1});
 for(const invalid of [{devicePresets:{desktop:"missing"}},{presets:{unused:{performance:{maxConcurrentDownloads:0}}}},
  {presets:{x:{adaptive:{objects:{}}}}},{presets:{x:{objectLevels:{}}}},{devicePresets:{mobile:"x"}}]){
  assert.throws(()=>configure({schemaVersion:1,...invalid}));
  assert.equal(config,previous);
 }
 assert.throws(()=>updatePreset(draft,"compact",null),/unknown preset/);
 const edited=updatePreset(draft,"__proto__",{adaptive:{enabled:false}});
 const assigned=mapDevice(edited,"desktop","__proto__");
 assert.equal(resolvePreset(assigned,device(900,900,false)).name,"__proto__");
 assert.deepEqual(updatePreset(mapDevice(assigned,"desktop",""),"__proto__",null),draft);
});
