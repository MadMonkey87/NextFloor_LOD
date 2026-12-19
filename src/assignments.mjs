import {validateConfig} from "./schemas.mjs";

export const targets={objectLevels:"Object ID",typeLevels:"Type",meshLevels:"Mesh",kindLevels:"Kind"};

export function checkedConfig(config){
 validateConfig(config);
 return config;
}

export function assign(config,target,key,mode){
 if(!Object.hasOwn(targets,target))throw Error("Unknown assignment group");
 const entries=new Map(Object.entries(config[target]??{}));
 if(mode===null)entries.delete(key);
 else{
  if(!key.trim())throw Error("Enter a name or ID.");
  entries.set(key,mode);
 }
 return checkedConfig({...config,[target]:Object.fromEntries(entries)});
}

export function setObjectPolicy(config,id,settings){
 const entries=new Map(Object.entries(config.adaptive?.objects??{}));
 if(settings===null)entries.delete(id);
 else{
  if(!id.trim())throw Error("Enter an object ID.");
  if(!Object.keys(settings).length)throw Error("Enter a threshold or hold time, or disable adaptation for this item.");
  entries.set(id,settings);
 }
 return checkedConfig({...config,adaptive:{...config.adaptive,objects:Object.fromEntries(entries)}});
}
