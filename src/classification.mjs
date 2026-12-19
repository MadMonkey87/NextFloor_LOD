import {STRUCTURAL,STRUCTURAL_EXACT,FIXTURE,FURNITURE,GERMAN_FURNITURE,ACCESSORY,FURNITURE_COMPOUND,FIXTURE_COMPOUND,ACCESSORY_COMPOUND,BUILTIN_KITCHEN_PACK} from "./localization.mjs";
import {config,GEOMETRY,meshAliases,modesOk} from "./configuration.mjs";
import {MODES,normalizeMode,ALIAS,has,unversioned,record,own} from "./constants.mjs";
// Exact native types are more reliable than textual guesses.
const NATIVE_PLAN=new Set("stairs stairwell kitchen kitchen_wall kitchen_tall island worktop sink stove dishwasher fridge fridge_smart bathtub shower wc washbasin parking".split(" "));
const NATIVE_FURNITURE=new Set("sofa armchair stool coffee_table tv_board sideboard shelf rug table table_round chair bench corner_bench bar_stool bed bunk_bed nightstand wardrobe dresser desk office_chair tall_cabinet coat_rack".split(" "));
// Match item-level identifiers and multilingual names, NOT a whole pack ID
// or a room-bearing object ID (e.g. bedroom_clock is not a bed).
const tokens=value=>String(value??"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");
function itemIdentifiers(f,item){
 const id=String(f.type??"").startsWith("pack:")?String(f.type).split(":").slice(2).join(":"):null;
 const names=record(item?.name)?[item.name.en,item.name.de]:[item?.name];
 const primary=tokens(item?.id??id??unversioned(f.mesh??item?.mesh??""));
 const secondary=[f.name,...names].filter(x=>typeof x==="string"&&x).map(tokens);
 return [primary,...secondary].filter(Boolean);
}
function classifyIdentifier(x,t){
 if(ACCESSORY_COMPOUND.test(x))return 2;
 if(FIXTURE_COMPOUND.test(x))return 0;
 if(FURNITURE_COMPOUND.test(x))return 1;
 if(ACCESSORY.test(x))return 2;
 if(STRUCTURAL_EXACT.test(x)||STRUCTURAL.test(x))return 0;
 // Built-in NextFloor kitchen modules have terse IDs; do not apply this
 // pack convention to other packs or to a similarly named room.
 if(BUILTIN_KITCHEN_PACK.test(t)&&/^(?:base|drawer|wall|tall|row|island|range_cooker)(?:_|$)/.test(x))return 0;
 if(FIXTURE.test(x))return 0;
 if(FURNITURE.test(x)||GERMAN_FURNITURE.test(x))return 1;
 return null;
}
export function inferredStructure(f,index){
 if(config.classification!=="auto")return false;
 const item=packItemFor(f,index),t=f.type??"";
 if(t!=="own_model"&&!t.startsWith("pack:"))return false;
 if(item?.vehicle||item?.pet||item?.cover||item?.climate||item?.gangs||item?.household||item?.air)return false;
 for(const x of itemIdentifiers(f,item)){
  const level=classifyIdentifier(x,t);
  if(level!==null)return level===0&&(STRUCTURAL_EXACT.test(x)||STRUCTURAL.test(x));
 }
 return false;
}
export function autoLevel(f,item=null){
 const t=f.type??"";
 if(NATIVE_PLAN.has(t))return 0;
 if(NATIVE_FURNITURE.has(t))return 1;
 if(t!=="own_model"&&!t.startsWith("pack:"))return 2;
 // Reliable functional metadata: never mistake an EV, pet, moving
 // cover or climate unit for furniture because of its commercial name.
 if(item?.hole)return 0;
 if(item?.vehicle||item?.pet||item?.cover||item?.climate||item?.gangs||item?.household||item?.air||t.startsWith("lamp_"))return 2;
 for(const x of itemIdentifiers(f,item)){
  const level=classifyIdentifier(x,t);if(level!==null)return level;
 }
 // Unrecognised objects stay in Details, including lights not named above.
 return 2;
}
function matches(rule,f,floor,k){
 return (rule.floor===undefined||rule.floor===floor?.id)&&(rule.kind===undefined||rule.kind===k)&&
  (rule.id===undefined||rule.id===f.id)&&(rule.type===undefined||rule.type===f.type)&&
  (!rule.idPattern||rule.idPattern.test(f.id??""))&&(!rule.excludeIdPattern||!rule.excludeIdPattern.test(f.id??""))&&
  (!rule.typePattern||rule.typePattern.test(f.type??""))&&(!rule.meshPattern||rule.meshPattern.test(f.mesh??""));
}
export const kindOf=f=>own(config.kindByType,f.type)??own(config.kindByMesh,f.mesh)??own(meshAliases,unversioned(f.mesh??""));
export function packItemFor(f,index){return index?.items.get(f.type)??index?.meshItems.get(f.mesh);}
export function meshOf(f,index){return f.mesh??packItemFor(f,index)?.mesh;}
export function architectural(f,floor,index){
 return ["stairs","stairwell"].includes(f.type)||!!packItemFor(f,index)?.hole||config.structuralRules.some(r=>matches(r,f,floor,kindOf(f)));
}
export function assignedLevel(f,floor,index,k=kindOf(f)){
 const explicit=own(config.objectLevels,f.id)??own(config.typeLevels,f.type)??own(config.meshLevels,meshOf(f,index));
 if(modesOk(explicit))return MODES.indexOf(explicit);
 const kindLevel=own(config.kindLevels,k);
 if(modesOk(kindLevel))return MODES.indexOf(kindLevel);
 const rule=config.levelRules.find(r=>matches(r,f,floor,k));
 if(rule)return MODES.indexOf(rule.level);
}
export function levelFor(f,floor,index){
 const k=kindOf(f),item=packItemFor(f,index);
 if(architectural(f,floor,index))return 0;
 const assigned=assignedLevel(f,floor,index,k);
 if(assigned!==undefined)return assigned;
 const declared=MODES.indexOf(normalizeMode(f.lod_mode??item?.lod_mode));
 if(declared>=0)return declared;
 if(config.classification==="auto"){
  if(config.defaultFurnitureRule&&matches(config.defaultFurnitureRule,f,floor,k))return 1;
  return autoLevel(f,item);
 }
 if(item?.vehicle||item?.pet||item?.light||item?.cover||item?.climate||(f.type??"").startsWith("lamp_"))return 2;
 if(config.defaultFurnitureRule&&matches(config.defaultFurnitureRule,f,floor,k))return 1;
 return 2;
}
export function createPackIndex(packs){
 const originals=Array.isArray(packs)?packs.filter(p=>p&&typeof p.id==="string"&&Array.isArray(p.items)&&p.id!==ALIAS):[];
 const items=new Map(),meshItems=new Map(),byType=new Map(),byMesh=new Map(),aliases=[];
 for(const pack of originals)for(const item of pack.items){
   const type="pack:"+pack.id+":"+item.id;items.set(type,item);
   if(item.mesh){meshItems.set(item.mesh,item);meshItems.set(unversioned(item.mesh),item);}
   if(!item.mesh||!Array.isArray(item.parts)||!item.parts.some(p=>p?.shape&&!p.move)||item.hole||item.vehicle||item.pet||item.light||item.cover||item.gangs||item.climate)continue;
   const {mesh,...copy}=item, id="lod_"+aliases.length;
   aliases.push({...copy,id});
   const record={item,sourceType:type,aliasType:"pack:"+ALIAS+":"+id};
   byType.set(type,record);byMesh.set(mesh,record);byMesh.set(unversioned(mesh),record);
 }
 return {originals,items,meshItems,byType,byMesh,aliases,augmented:aliases.length?[...originals,{id:ALIAS,name:"Temporary LOD",publisher:"Local",items:aliases}]:originals};
}
export const safe=f=>[f.x,f.z,f.w,f.d,f.h,f.mount_y].every(Number.isFinite)&&Math.min(f.w,f.d,f.h)>0;
const solid=c=>[[0,0,1,1,0,1,c]];
function normalized(f){
 const k=kindOf(f);
 if(has(GEOMETRY,k))return GEOMETRY[k];
 const rule=config.fallbackRules.find(r=>matches(r,f,null,k));
 if(rule?.geometry)return GEOMETRY[rule.geometry];
 return solid(f.color??(rule?.lightIdPattern?.test(f.id??"")?rule.lightColor:rule?.color)??config.defaultColor??"#55585b");
}
export function simplifiedParts(f){
 if(!safe(f))return [];
 const a=(f.rotation??0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),mx=f.mirror?-1:1;
 return normalized(f).map(([x,z,w,d,y,h,color])=>{
  const dx=x*f.w*mx,dz=z*f.d;
  return {id:f.id,name:f.name,type:"own_model",x:f.x+dx*c-dz*s,z:f.z+dx*s+dz*c,rotation:f.rotation??0,w:w*f.w,d:d*f.d,h:h*f.h,mount_y:f.mount_y+y*f.h,color,variant:null,entity:"none",marker:"never"};
 });
}
export function choose(f,floor,index,mode){
 mode=normalizeMode(mode);
 if(mode==="full")return {kind:"original"};
 if(architectural(f,floor,index))return {kind:"original"};
 if(levelFor(f,floor,index)>MODES.indexOf(mode))return {kind:"hide"};
 const substitute=config.meshReplacements.find(r=>matches(r,f,floor,kindOf(f)));
 if(substitute)return {kind:"replacement",replacement:substitute};
 // An inferred structural mesh should not become a solid placeholder
 // (e.g. a modelled stair flight). Explicit replacement rules still win.
 if(inferredStructure(f,index))return {kind:"original"};
 const mesh=meshOf(f,index);
 // Already native primitives; don't replace working interactive pack types.
 if(!mesh)return {kind:"native"};
 const alias=index.byType.get(f.type)??index.byMesh.get(mesh)??index.byMesh.get(unversioned(mesh));
 if(alias&&[f.x,f.z,f.w,f.d,f.h].every(Number.isFinite)&&Math.min(f.w,f.d,f.h)>0&&(alias.sourceType===f.type||Number.isFinite(f.mount_y)))return {kind:"pack",alias};
 if(safe(f))return {kind:"boxes"};
 // Unknown future implicit mount: retain native model rather than moving it.
 return {kind:"original"};
}
export function representation(f,floor,index,mode){return choose(f,floor,index,mode).kind;}
export function aliasFurniture(f,alias){
 const {mesh,...copy}=f;
 if(config.meshReplacements.some(r=>r.kind&&r.kind===kindOf(f)&&r.color===null))copy.color=null;
 return {...copy,type:alias.aliasType};
}
export function replacementFallback(f,index){
 const alias=index.byMesh.get(meshOf(f,index))??index.byType.get(f.type);
 return alias?[aliasFurniture(f,alias)]:simplifiedParts(f);
}

// Camera adaptation is deliberately narrower than manual simplification.
export function cameraCandidate(f,floor,index){
 if(!safe(f)||f.tilt_x||f.tilt_z||!meshOf(f,index)||architectural(f,floor,index)||inferredStructure(f,index))return false;
 const item=packItemFor(f,index);
 if(f.type!=="own_model"&&!item)return false;
 if([f,item].some(o=>o&&(o.entity&&o.entity!=="none"||o.power||o.vehicle||o.pet||o.light||o.cover||o.gangs||o.climate||o.household||o.air||o.interactive||o.parts?.some(p=>p.move))))return false;
 const k=kindOf(f);
 return !(f.lod_mode||item?.lod_mode||own(config.objectLevels,f.id)||own(config.typeLevels,f.type)||
  own(config.meshLevels,meshOf(f,index))||own(config.kindLevels,k)||
  config.levelRules.some(r=>matches(r,f,floor,k))||config.meshReplacements.some(r=>matches(r,f,floor,k)));
}
