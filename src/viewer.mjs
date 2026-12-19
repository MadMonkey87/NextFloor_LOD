import {policyStatus} from "./policy.mjs";
import {selectedId,outsideCamera,prepareCamera,watchCamera,stopCamera} from "./adaptive.mjs";
import {VIEW,MODES,normalizeMode,LOG,TESTED_VERSION,has} from "./constants.mjs";
import {config} from "./configuration.mjs";
import {blockedViewers,checkCompatibility,patchMethods} from "./compatibility.mjs";
import {createPackIndex,aliasFurniture,simplifiedParts,meshOf,levelFor,replacementFallback} from "./classification.mjs";
import {inspectionTarget,countDecision,loadingScope,scopedChoice,focusLevel,withParked} from "./scope.mjs";
import {setDemand,enqueueDownload,downloadStatus,reportProgress} from "./downloads.mjs";
export function errorMessage(e){return e instanceof Error?e.message:String(e);}
export function rememberBlocked(v,reason,compat=null){
 if(v&&typeof v==="object"){
  if(!blockedViewers.has(v))console.warn(LOG,"Native view: "+reason);
  blockedViewers.set(v,{ok:false,reason,version:compat?.version??null,testedVersion:TESTED_VERSION,verifiedVersion:false});
 }
}
function clearDebug(state){
 try{state.debugBox?.remove();}catch{}
 state.debugBox=null;state.onDebug=null;state.debugCounts=null;
}
export function disableViewer(v,reason="Manually disabled",rebuildNative=true){
 const state=v?.[VIEW];
 if(!state||state.disabled)return false;
 clearDebug(state);
 state.disabled=true;state.disposed=true;stopCamera(state);setDemand(state,new Map());
 if(state.rebuildTimer!==null)clearTimeout(state.rebuildTimer);
 if(state.timer!==null)clearTimeout(state.timer);
 state.rebuildTimer=null;state.timer=null;state.onProgress=null;
 // Restore only our overrides and leave other instance/prototype methods alone.
 for(const [key,desc] of state.descriptors){
  try{if(desc)Object.defineProperty(v,key,desc);else delete v[key];}catch(e){console.warn(LOG,"Restore "+key,errorMessage(e));}
 }
 delete v[VIEW];
 rememberBlocked(v,reason,state.compatibility);
 try{state.onDisable?.(reason);}catch(e){console.warn(LOG,errorMessage(e));}
 state.onDisable=null;
 // Do not clear shared NextFloor cache or replace the global source:
 // existing source wrappers bypass limiting when state.disabled is true.
 if(rebuildNative&&!v.disposed&&v.building){
  if(!!v.plain!==state.nativePlain)v.setPlain(state.nativePlain);
  else v.rebuild();
  v.invalidate?.();
 }
 return true;
}
export function patchLiveViewer(v,packs,component=null){
 if(!v||v[VIEW]||blockedViewers.has(v))return false;
 let compatibility;
 try{compatibility=checkCompatibility(v,component);}catch(e){rememberBlocked(v,errorMessage(e));return false;}
 if(!compatibility.ok){rememberBlocked(v,compatibility.reason,compatibility);return false;}
 const {withoutFurniture,placeMeshes,setPlain,rebuild,setPacks,setMeshSource,dispose}=v;
 let state;
 try{
 state={index:createPackIndex(packs),mode:v.plain?"details":"full",managed:false,active:false,
  component,compatibility,nativePlain:!!v.plain,descriptors:new Map(patchMethods.map(key=>[key,Object.getOwnPropertyDescriptor(v,key)])),
  scope:loadingScope(v,component),ready:new Set(),wanted:new Set(),placed:new Set(),failed:new Set(),requestedAt:new Map(),progress:{total:0,ready:0,failed:0,delayed:0,pending:0},timer:null,queued:false,disposed:false,disabled:false,
  inRebuild:0,immediateDepth:0,rebuildTimer:null,rebuilds:0,batchedCallbacks:0,coalescedCallbacks:0};
 Object.defineProperty(v,VIEW,{value:state,configurable:true});
 function recover(viewer,error,rebuildNative=true){
  // Native errors still propagate if the same operation fails after rollback.
  console.error(LOG,error);
  disableViewer(viewer,errorMessage(error),rebuildNative);
 }
 function registerOnly(viewer,packList){
  const b=viewer.building;try{viewer.building=null;return setPacks.call(viewer,packList);}finally{viewer.building=b;}
 }
 // Known synchronous rebuild callers in NextFloor 0.39.6 must retain their
 // immediate semantics (setBuilding calls fit() on the rebuilt geometry).
 function immediately(fn){
  state.immediateDepth++;try{return fn();}finally{state.immediateDepth--;}
 }
 v.setPacks=function(packs,...args){
  try{state.index=createPackIndex(packs);}catch(e){recover(this,e,false);return setPacks.call(this,packs,...args);}
  return immediately(()=>setPacks.call(this,packs,...args));
 };
 for(const name of ["setBuilding","setGateStates","setParked","setPaintedWalls","setFurnitureColors"]){
  const original=v[name];if(typeof original!=="function")continue;
  v[name]=function(...args){
   if(name==="setBuilding"&&state.adaptive)state.adaptive.building=null;
   return immediately(()=>original.apply(this,args));};
 }
 // Wrap the host's source, not the internal loadMesh() or parser.
 if(typeof setMeshSource==="function")v.setMeshSource=function(source,...args){
  const wrapped=typeof source==="function"?id=>enqueueDownload(source,id,state):source;
  return setMeshSource.call(this,wrapped,...args);
 };
 function filteredFurniture(floor,...args){
  const base=withoutFurniture.call(this,floor,...args);
  if(!Array.isArray(floor?.furniture))return base;
  const output=[];
  for(const f of floor.furniture){
   const c=scopedChoice(f,floor,state);
   if(c.kind==="hide")continue;
   if(c.kind==="replacement"){
    if(!state.ready.has(c.replacement.mesh))output.push(...replacementFallback(f,state.index));
   }else if(c.kind==="pack"&&state.active)output.push(aliasFurniture(f,c.alias));
   else if(c.kind==="pack"||c.kind==="boxes"){
    const parts=simplifiedParts(f);output.push(...(parts.length?parts:[f]));
   }else output.push(f);
  }
  return {...base,furniture:output};
 }
 v.withoutFurniture=function(floor,...args){
  try{return filteredFurniture.call(this,floor,...args);}
  catch(e){if(state.inRebuild)throw e;recover(this,e,false);return withoutFurniture.call(this,floor,...args);}
 };
 function filteredMeshes(...args){
  const counts=config.debugOverlay?{}:null,trace=counts?{}:null;
  const restore=[],idMap=new Map(),replacementIds=new Map(),priorities=new Map(),parked=this.parked;
  try{
   for(const fv of this.floors??[]){
    const original=fv.floor;if(!Array.isArray(original?.furniture))continue;
    const keep=[];
    for(const f of withParked(original,parked,state.index)){
     const level=focusLevel(state.scope,f,original);
     const c=scopedChoice(f,original,state,level,trace);
     if(counts)countDecision(counts,f,original,state,level,c,trace.base);
     const otherFloor=state.scope.focused&&!state.scope.room&&state.scope.floorId!==original.id;
     function want(id){
      const rank=level==="lod"?2:otherFloor||outsideCamera(state,f,original)?1:0;
      priorities.set(id,Math.min(rank,priorities.get(id)??3));
      idMap.set(f.id,id);
     }
     if(c.kind==="replacement"){
      const r=c.replacement;
      keep.push({...f,type:"own_model",mesh:r.mesh,color:has(r,"color")?r.color:f.color});
      replacementIds.set(f.id,r.mesh);want(r.mesh);
     }else if(c.kind==="original"||c.kind==="native"){
      const mesh=meshOf(f,state.index);
      // A deferred implicit-mount/native object may have a GLB; don't
      // accidentally download it from another room or hidden floor.
      if(mesh&&(level==="hidden"||c.kind==="native"&&level!=="focus"))continue;
      keep.push(f);
      if(mesh)want(mesh);
     }
    }
    restore.push([fv,original]);fv.floor={...original,furniture:keep};
   }
   if(parked instanceof Map)this.parked=new Map();
   setDemand(state,priorities);
   const wanted=state.wanted;
   for(const id of state.requestedAt.keys())if(!wanted.has(id))state.requestedAt.delete(id);
   for(const id of wanted)if(!state.requestedAt.has(id))state.requestedAt.set(id,Date.now());
   const result=placeMeshes.apply(this,args);
   const placed=new Set();
   for(const m of this.meshes??[]){
    const id=idMap.get(m.furnitureId);if(id)placed.add(id);
    const replacement=replacementIds.get(m.furnitureId);if(replacement)state.ready.add(replacement);
   }
   state.placed=placed;reportProgress(state);
   if(counts&&!state.disposed){
    state.debugCounts=counts;
    state.onDebug?.();
   }
   return result;
  }finally{
   if(parked instanceof Map)this.parked=parked;
   for(const [fv,floor] of restore)fv.floor=floor;
  }
 }
 v.placeMeshes=function(...args){
  try{return filteredMeshes.apply(this,args);}
  catch(e){if(state.inRebuild)throw e;recover(this,e,true);return;}
 };
 function cancelBatch(){
  if(state.rebuildTimer!==null){clearTimeout(state.rebuildTimer);state.rebuildTimer=null;}
 }
 function syncInspection(viewer){
  const inspection=state.inspection;
  if(!inspection)return false;
  const id=state.mode==="full"?null:selectedId(viewer);
  const previous=inspection.target;
  inspection.id=id;
  inspection.target=inspectionTarget(viewer,state,id);
  return previous?.f!==inspection.target?.f||previous?.floor!==inspection.target?.floor;
 }
 function performRebuild(viewer,args){
  if(state.disposed||viewer.disposed)return;
  state.scope=loadingScope(viewer,state.component);
  syncInspection(viewer);
  prepareCamera(viewer,state);
  const index=state.index,wasReady=state.ready.size;
  let result;
  state.rebuilds++;
  if(!viewer.building||!index.aliases.length||(state.mode==="full"&&!state.scope.focused&&!state.adaptive?.items.size))result=rebuild.apply(viewer,args);
  else try{registerOnly(viewer,index.augmented);state.active=true;result=rebuild.apply(viewer,args);}
  finally{state.active=false;registerOnly(viewer,index.originals);}
  // Keep the original replacement fallback -> real mesh transition atomic.
  if(state.ready.size>wasReady)return performRebuild(viewer,args);
  return result;
 }
 state.rebuildNow=(viewer,...args)=>{
  cancelBatch();state.inRebuild++;
  try{return performRebuild(viewer,args);}
  catch(e){return recover(viewer,e,true);}
  finally{state.inRebuild--;}
 };
 v.rebuild=function(...args){
  const delay=config.performance.rebuildBatchMs;
  if(state.disposed||this.disposed)return;
  if(!delay||state.immediateDepth||!this.building)return state.rebuildNow(this,...args);
  // The only unguarded internal rebuild in NextFloor 0.39.6 is the
  // asynchronous GLB-completion callback. Fixed window, not trailing
  // debounce: sustained loading cannot starve updates indefinitely.
  state.batchedCallbacks++;
  if(state.rebuildTimer!==null){state.coalescedCallbacks++;return;}
  const viewer=this;
  state.rebuildTimer=setTimeout(()=>{
   state.rebuildTimer=null;
   if(state.disposed||viewer.disposed)return;
   try{state.rebuildNow(viewer,...args);viewer.invalidate?.();}catch(e){console.error(LOG,"Native rebuild failed",e);}
  },delay);
 };
 v.setPlain=function(on,...args){
  if(!state.managed)state.mode=on?"details":"full";
  return immediately(()=>setPlain.call(this,state.mode!=="full",...args));
 };
 // Coalesce floor, room and selection changes in a single UI update. No polling or
 // rebuilding per camera frame, and no mutation of the original plan.
 function schedule(viewer){
  if(state.queued||!viewer.building||state.disposed)return;
  state.queued=true;
  queueMicrotask(()=>{
   state.queued=false;if(state.disposed||viewer.disposed||!viewer.building)return;
   try{
    if(loadingScope(viewer,state.component).key!==state.scope.key||syncInspection(viewer)){
     state.rebuildNow(viewer);
     if(!state.disposed)viewer.invalidate?.();
    }
   }catch(e){
    if(!state.disabled)recover(viewer,e,true);else console.error(LOG,"Native rebuild failed",e);
   }
  });
 }
 for(const method of ["setFloor","selectRoom","setFloorStack"]){
  const original=v[method];if(typeof original!=="function")continue;
  v[method]=function(...args){const r=original.apply(this,args);schedule(this);return r;};
 }
 if(typeof dispose==="function")v.dispose=function(...args){
  clearDebug(state);
  state.disposed=true;stopCamera(state);setDemand(state,new Map());cancelBatch();if(state.timer)clearTimeout(state.timer);state.timer=null;state.onProgress=null;
  return dispose.apply(this,args);
 };
 watchCamera(v,state,schedule);
 return true;
 }catch(e){
  if(v[VIEW])disableViewer(v,errorMessage(e),false);else rememberBlocked(v,errorMessage(e),compatibility);
  return false;
 }
}

export function setDisplayMode(v,mode){
 mode=normalizeMode(mode);
 if(!mode||!v?.[VIEW])return false;
 const state=v[VIEW],changed=state.mode!==mode,oldPlain=!!v.plain;
 state.managed=true;state.mode=mode;
 v.setPlain(mode!=="full");
 if(!state.disabled&&changed&&oldPlain===(mode!=="full")&&v.building){state.rebuildNow(v);v.invalidate?.();}
 return !state.disabled&&changed;
}
export function viewerStatus(v){
 const s=v?.[VIEW];if(!s)return {patched:false,compatibility:v?blockedViewers.get(v)??checkCompatibility(v):checkCompatibility(v)};
 const counts=(v.building?.floors??[]).map(floor=>{
  const n={floorplan:0,furniture:0,details:0,full:0,visible:0,lod:0,original:0,hidden:0};
  const scope=s.scope.byFloor.get(floor.id)??"focus";
  let replacementFallbacks=0;
  const representations={native:0,original:0,pack:0,boxes:0,replacement:0,hide:0,"structural-hidden":0};
  for(const f of withParked({...floor,furniture:floor.furniture??[]},v.parked,s.index)){
   n[MODES[levelFor(f,floor,s.index)]]++;
   const choice=scopedChoice(f,floor,s),k=choice.kind;
   if(k==="replacement"&&!s.ready.has(choice.replacement.mesh))replacementFallbacks++;
   representations[k]++;
   if(k==="hide"||scope==="hidden")n.hidden++;else{n.visible++;if(["pack","boxes","replacement"].includes(k))n.lod++;else n.original++;}
  }
  return {floor:floor.id,scope,replacementFallbacks,representations,...n};
 });
 const memory=v.renderer?.info?.memory;
 const resources={geometries:memory?.geometries??null,textures:memory?.textures??null};
 const adaptive={policy:policyStatus(s.adaptive?.policy),enabled:config.adaptive.enabled,available:!!s.adaptive?.data,candidates:s.adaptive?.items.size??0,samples:s.adaptive?.samples??0,changes:s.adaptive?.changes??0};
 return {patched:true,inspection:{enabled:config.inspectSelected,available:!!s.inspection,active:!!s.inspection?.target},preset:config.selection?{...config.selection}:null,adaptive,resources,compatibility:s.compatibility,mode:s.mode,progress:s.progress,downloads:downloadStatus(),rebuilds:{total:s.rebuilds,callbacks:s.batchedCallbacks,coalesced:s.coalescedCallbacks,pending:s.rebuildTimer!==null},scope:s.scope?.key??null,drawCalls:v.renderer?.info?.render?.calls??null,triangles:v.renderer?.info?.render?.triangles??null,floors:counts};
}

// Copy only known numeric fields and plugin enums. Never include host
// strings, scope keys, floor IDs, source keys, URLs or exception messages.
export function redactedStatus(v){
 const s=viewerStatus(v);
 if(!s.patched)return {patched:false};
 const numbers=obj=>Object.fromEntries(Object.entries(obj).filter(([,value])=>Number.isFinite(value)));
 return {patched:true,mode:s.mode,inspection:s.inspection,verifiedVersion:s.compatibility.verifiedVersion,
  adaptive:s.adaptive,downloads:numbers(s.downloads),progress:numbers(s.progress),rebuilds:numbers(s.rebuilds),
  resources:numbers(s.resources),render:numbers({drawCalls:s.drawCalls,triangles:s.triangles}),
  floors:s.floors.map(({floor,representations,...counts})=>({...counts,representations}))};
}
