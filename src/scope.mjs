import {config} from "./configuration.mjs";
import {unversioned} from "./constants.mjs";
import {assignedLevel,meshOf,safe,choose,architectural,inferredStructure} from "./classification.mjs";
// Determine the requested view before the first geometry build, not from
// camera animation or per-frame visibility (which would load outgoing floors).
function inside(x,z,pts){
 let hit=false;
 for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const [a,b]=pts[i],[c,d]=pts[j];
  if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
 }
 return hit;
}
function touchesRoom(f,room){
 if(!room?.points?.length||![f.x,f.z].every(Number.isFinite))return false;
 if(inside(f.x,f.z,room.points))return true;
 const a=(f.rotation??0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const w=(f.w??0)/2+.10,d=(f.d??0)/2+.10;
 return [-w,0,w].some(x=>[-d,0,d].some(z=>inside(f.x+x*c-z*s,f.z+x*s+z*c,room.points)))||
  room.points.some(([x,z])=>Math.abs((x-f.x)*c+(z-f.z)*s)<=w&&Math.abs(-(x-f.x)*s+(z-f.z)*c)<=d);
}
export function loadingScope(v,component=null){
 const lazy=config.lazyLoading;
 const floors=v.building?.floors??[];
 const first=!v.floorSet&&component;
 const floorId=first?component.floorId??v.floorId:v.floorId;
 const roomId=lazy.rooms?(first?component.roomId??v.roomId:v.roomId):null;
 const ordered=[...floors].sort((a,b)=>a.elevation-b.elevation);
 const rank=ordered.findIndex(f=>f.id===floorId), stack=v.floorStack??"dim";
 const roomFloor=roomId?floors.find(f=>f.rooms?.some(r=>r.id===roomId)):null;
 const room=roomFloor?.rooms.find(r=>r.id===roomId);
 const byFloor=new Map();
 for(let i=0;i<ordered.length;i++){
  const f=ordered[i];let level="focus";
  if(lazy.enabled&&rank>=0){
   if(i>rank||(i<rank&&stack==="single"))level="hidden";
   else if(i<rank&&stack==="dim"&&lazy.dimmedFloors)level="lod";
  }
  if(lazy.enabled&&room&&level==="focus"&&f.id!==roomFloor.id)level="lod";
  byFloor.set(f.id,level);
 }
 const key=lazy.enabled?JSON.stringify([floorId??null,room?.id??null,stack,[...byFloor]]):"all";
 return {key,floorId,byFloor,room:lazy.enabled?room:null,roomFloor:roomFloor?.id,focused:lazy.enabled&&(rank>=0||!!room)};
}
export function focusLevel(scope,f,floor){
 const floorLevel=scope.byFloor.get(floor.id)??"focus";
 if(floorLevel!=="focus")return floorLevel;
 if(scope.room&&floor.id===scope.roomFloor&&!touchesRoom(f,scope.room))return "lod";
 return "focus";
}
function aliasFor(f,index){
 const mesh=meshOf(f,index);
 const alias=index.byType.get(f.type)??(mesh?index.byMesh.get(mesh)??index.byMesh.get(unversioned(mesh)):null);
 return alias&&[f.x,f.z,f.w,f.d,f.h].every(Number.isFinite)&&Math.min(f.w,f.d,f.h)>0&&(alias.sourceType===f.type||Number.isFinite(f.mount_y))?alias:null;
}
function deferredChoice(f,index){
 if(!meshOf(f,index))return {kind:"native"};
 const alias=aliasFor(f,index);
 if(alias)return {kind:"pack",alias};
 if(safe(f))return {kind:"boxes"};
 return {kind:"native"};
}
// Native selection carries only an ID. Ignore ambiguous IDs rather than
// revealing multiple models. Resolve on changes, never on camera frames.
export function inspectionTarget(viewer,state,id){
 if(id===null||state.mode==="full")return null;
 let target=null;
 for(const floor of viewer.building?.floors??[]){
  for(const f of floor.furniture??[]){
   if(f.id!==id)continue;
   if(target)return null;
   target={f,floor};
  }
 }
 if(!target||focusLevel(state.scope,target.f,target.floor)!=="focus")return null;
 const kind=choose(target.f,target.floor,state.index,state.mode).kind;
 return kind==="original"||kind==="native"?null:target;
}
export function scopedChoice(f,floor,state,scope=focusLevel(state.scope,f,floor),trace=null){
 const target=state.inspection?.target;
 if(target&&scope==="focus"&&target.f.id===f.id&&target.floor.id===floor.id)return {kind:"original",inspection:true};
 const c=choose(f,floor,state.index,state.mode);
 if(trace)trace.base=c.kind;
 if(c.kind==="hide")return c;
 // Fixed construction stays original wherever its floor is visible. Hidden
 // floors don't request GLBs; their native geometry remains available.
 if(architectural(f,floor,state.index)||(c.kind==="original"&&inferredStructure(f,state.index)))return scope==="hidden"?{kind:"structural-hidden"}:c;
 if(state.mode==="full"&&scope!=="hidden"&&state.adaptive?.items.get(f)?.override){
  return scope==="focus"?deferredChoice(f,state.index):c;
 }
 if(scope==="focus")return c;
 if(c.kind==="replacement"||c.kind==="original")return deferredChoice(f,state.index);
 return c;
}
// Only fixed categories and counts leave the placement pass. No object
// references, identifiers, matching expressions or floor names are retained.
export function countDecision(counts,f,floor,state,level,choice,base){
 let kind=choice.kind,reason="mode";
 if(level==="hidden"||kind==="structural-hidden"){
  kind="hide";reason="scope";
 }else if(choice.inspection)reason="inspection";
 else if(kind==="replacement"){
  if(state.ready.has(choice.replacement.mesh))reason="override";
  else{
   reason="pending";
   kind=state.index.byMesh.has(meshOf(f,state.index))||state.index.byType.has(f.type)?"pack":safe(f)?"boxes":"hide";
  }
 }else if(kind==="hide"){
  if(assignedLevel(f,floor,state.index)!==undefined)reason="override";
 }else if(state.adaptive?.items.get(f)?.override)reason="camera";
 else if(architectural(f,floor,state.index)||kind==="original"&&inferredStructure(f,state.index))reason="structure";
 else if(level==="lod"&&kind!==base)reason="scope";
 else if(kind==="original"&&state.mode!=="full")reason="missing";
 else if(state.mode==="full"&&config.adaptive.enabled&&Object.hasOwn(config.adaptive.objects,f.id)&&config.adaptive.objects[f.id].enabled===false)reason="override";
 else if(assignedLevel(f,floor,state.index)!==undefined)reason="override";
 const row=counts[kind]??={};
 row[reason]=(row[reason]??0)+1;
}
// NextFloor generates parked cars internally. Add them to the temporary
// mesh list ourselves, so a parked car cannot bypass the focus filter.
export function withParked(floor,parked,index){
 if(!parked?.size)return floor.furniture;
 const items=[];
 for(const f of floor.furniture){
  items.push(f);
  const type=f.type==="parking"?parked.get(f.id):null;
  const item=type&&index.items.get(type);
  if(!item||!Array.isArray(item.size))continue;
  const scale=f.scale??1,[w,d,h]=item.size.map(n=>n*scale);
  items.push({id:f.id+":vehicle",type,x:f.x,z:f.z,rotation:f.rotation,w,d,h,variant:f.variant??null,entity:null,power:null});
 }
 return items;
}
