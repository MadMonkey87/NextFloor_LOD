import {MODES} from "./constants.mjs";
// JSON Schema draft-07. This source is also used to generate editor schemas.
// Runtime validation supports only the keywords intentionally used below.
const schemaBase="http://json-schema.org/draft-07/schema#";
const color={type:"string",pattern:"^#[0-9a-fA-F]{6}$"};
const nonempty={type:"string",minLength:1};
const mode={enum:[...MODES],description:"Use floorplan, furniture, details or full."};
const integer=(minimum,maximum,def,description)=>({type:"integer",minimum,maximum,default:def,description});
const bool=(def,description)=>({type:"boolean",default:def,description});
const object=(properties,required=[])=>({type:"object",properties,additionalProperties:false,...(required.length?{required}:{})});
const mapOf=value=>({type:"object",additionalProperties:value});
const ruleMatch={floor:nonempty,kind:nonempty,id:nonempty,type:nonempty,
  idPattern:{type:"string",format:"regex"},excludeIdPattern:{type:"string",format:"regex"},
  typePattern:{type:"string",format:"regex"},meshPattern:{type:"string",format:"regex"}};
const rulesArray=items=>({type:"array",items});
const tuning={
  adaptive:object({
   enabled:bool(false,"Adapt static models in Full mode to the camera."),
   objects:mapOf(object({
    enabled:{type:"boolean",description:"Set false to skip camera adaptation for this object ID. Global adaptive mode must still be enabled."},
    detailPixels:{type:"integer",minimum:8,maximum:4096,description:"Override the base projected size in CSS pixels."},
    detailHoldMs:{type:"integer",minimum:0,maximum:60000,description:"Override the delay before simplifying this object in milliseconds."}
   })),
   profile:{enum:["off","auto","desktop","mobile"],default:"off",description:"Optional frame budget policy in adaptive Full mode."},
   targetFrameMs:integer(0,100,0,"Override the profile budget in milliseconds. Zero uses the profile default."),
   detailPixels:integer(8,4096,96,"Target projected model size in CSS pixels."),
   hysteresisPercent:integer(1,75,20,"Percentage margin around the detail threshold."),
   dwellMs:integer(100,10000,600,"Minimum time between representation changes."),
   detailHoldMs:integer(0,60000,3000,"Keep detail after the camera first requests a simpler representation. Zero disables the extra delay."),
   idleMs:integer(0,5000,600,"Wait after the last camera movement before adapting detail. Zero restores interval-only updates."),
   intervalMs:integer(100,2000,200,"Minimum interval between camera samples."),
   prefetchCm:integer(0,1000,0,"Optional distance in centimetres beyond a focused room for visible static models. Zero disables prefetch.")
  }),
  lazyLoading:object({
   enabled:bool(true,"Limit GLBs to visible/focused floors and rooms."),
   rooms:bool(true,"Defer unfocused rooms."),dimmedFloors:bool(true,"Use LOD on dimmed floors."),
   showProgress:bool(true,"Show load progress."),pendingTimeoutSeconds:integer(10,600,90,"Time before a model is marked delayed.")
  }),
  performance:object({
   maxConcurrentDownloads:integer(1,16,4,"Maximum concurrent source requests."),
   rebuildBatchMs:integer(0,500,70,"Fixed rebuild batching window (0 disables)."),
   downloadRetries:integer(0,3,1,"Additional attempts for a failed source request, before NextFloor caches failure."),
   retryDelayMs:integer(0,10000,500,"Initial delay before retry; doubles for each subsequent attempt.")
  }),
};
const {objects:objectPolicies,...presetAdaptive}=tuning.adaptive.properties;
export const CONFIG_SCHEMA={
 $schema:schemaBase,title:"NextFloor LOD configuration v1",description:"Optional configuration for NextFloor_LOD.",
 ...object({
  $schema:{type:"string",description:"Optional editor schema URI."},
  schemaVersion:{const:1},language:{enum:["auto","de","en"],default:"auto"},
  inspectSelected:bool(false,"Temporarily show the selected in-focus item in original detail in simplified modes."),
  debugOverlay:bool(false,"Show anonymous representation counts and reasons in the viewer."),
  classification:{enum:["auto","explicit"],description:"Auto classifies unassigned items by name and metadata; explicit uses assignments and configured rules, defaulting unassigned items to details."},
  ...tuning,
  presets:mapOf(object({...tuning,adaptive:object(presetAdaptive)})),
  devicePresets:object({desktop:nonempty,tablet:nonempty,phone:nonempty}),
  objectLevels:mapOf(mode),typeLevels:mapOf(mode),meshLevels:mapOf(mode),kindLevels:mapOf(mode),
  kindByType:mapOf(nonempty),kindByMesh:mapOf(nonempty),
  structuralRules:rulesArray(object(ruleMatch)),
  levelRules:rulesArray(object({...ruleMatch,level:mode},["level"])),
  meshReplacements:rulesArray(object({...ruleMatch,mesh:nonempty,color:{anyOf:[color,{type:"null"}]}},["mesh"])),
  fallbackRules:rulesArray(object({...ruleMatch,geometry:nonempty,color,lightColor:color,lightIdPattern:{type:"string",format:"regex"}})),
  defaultFurnitureRule:{anyOf:[object(ruleMatch),{type:"null"}]},
  defaultColor:color
 },["schemaVersion"])
};
const positive={type:"number",exclusiveMinimum:0};
export const GEOMETRY_SCHEMA={
 $schema:schemaBase,title:"NextFloor LOD geometry v1",description:"Normalized box geometry by custom kind.",
 ...object({
  $schema:{type:"string"},schemaVersion:{const:1},
  geometries:mapOf({type:"array",minItems:1,items:{
    type:"array",minItems:7,maxItems:7,
    items:[{type:"number",description:"x offset from center"},{type:"number",description:"z offset from center"},
      {...positive,description:"width ratio"},{...positive,description:"depth ratio"},
      {type:"number",description:"y offset from base"},{...positive,description:"height ratio"},color],
    additionalItems:false
  }})
 },["schemaVersion","geometries"])
};
const jsonType=(x,t)=>t==="object"?x!==null&&typeof x==="object"&&!Array.isArray(x):t==="array"?Array.isArray(x):t==="null"?x===null:t==="integer"?Number.isInteger(x):t==="number"?typeof x==="number"&&Number.isFinite(x):typeof x===t;
export function validateValue(value,schema,path="$"){
 const fail=msg=>{throw Error(path+": "+msg);};
 if(schema.anyOf){
  if(!schema.anyOf.some(option=>{try{validateValue(value,option,path);return true;}catch{return false;}}))fail("does not match any allowed value");
  return;
 }
 if(Object.hasOwn(schema,"const")&&value!==schema.const)fail("expected "+JSON.stringify(schema.const));
 if(schema.enum&&!schema.enum.includes(value))fail("expected one of "+schema.enum.join(", "));
 if(schema.type&&!jsonType(value,schema.type))fail("expected "+schema.type);
 if(typeof value==="number"){
  if(value<schema.minimum||value>schema.maximum||value<=schema.exclusiveMinimum)fail("outside allowed range");
 }
 if(typeof value==="string"){
  if(value.length<schema.minLength)fail("must not be empty");
  if(schema.pattern&&!new RegExp(schema.pattern).test(value))fail("invalid string format");
  if(schema.format==="regex")try{new RegExp(value);}catch{fail("invalid regular expression");}
 }
 if(Array.isArray(value)){
  if(value.length<schema.minItems||value.length>schema.maxItems)fail("invalid array length");
  if(Array.isArray(schema.items))value.forEach((v,i)=>{if(schema.items[i])validateValue(v,schema.items[i],path+"["+i+"]");else if(schema.additionalItems===false)fail("extra array item");});
  else if(schema.items)value.forEach((v,i)=>validateValue(v,schema.items,path+"["+i+"]"));
 }else if(value!==null&&typeof value==="object"){
  for(const key of schema.required??[])if(!Object.hasOwn(value,key))fail("missing "+key);
  for(const [key,v] of Object.entries(value)){
   const child=schema.properties&&Object.hasOwn(schema.properties,key)?schema.properties[key]:schema.additionalProperties;
   if(child===false)fail("unknown property "+key);
   if(child&&typeof child==="object")validateValue(v,child,path+"."+key);
  }
 }
}
export function validateConfig(c){
 validateValue(c,CONFIG_SCHEMA,"config");
 for(const name of Object.keys(c.presets??{})){
  if(!name.trim()||/[\r\n]/.test(name))throw Error("config.presets: expected a nonblank single-line name");
 }
 for(const [device,name] of Object.entries(c.devicePresets??{})){
  if(!Object.hasOwn(c.presets??{},name))throw Error("config.devicePresets."+device+": unknown preset");
 }
}
export function validateConfiguration(c,g){
 validateConfig(c);
 validateValue(g,GEOMETRY_SCHEMA,"geometry");
 for(const [i,r] of (c.fallbackRules??[]).entries()){
  if(r.geometry&&!Object.hasOwn(g.geometries,r.geometry))throw Error("config.fallbackRules["+i+"].geometry: Unknown LOD geometry: "+r.geometry);
 }
}
