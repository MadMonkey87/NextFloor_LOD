import {CONFIG_SCHEMA,validateValue,validateConfig,validateConfiguration,GEOMETRY_SCHEMA} from "./schemas.mjs";

export const groups={fallbackRules:"Box fallbacks",meshReplacements:"Replacement models"};

export function fields(group){
 if(!Object.hasOwn(groups,group))throw Error("Unknown rule group");
 return CONFIG_SCHEMA.properties[group].items.properties;
}

export function editRules(config,group,index,action,rule){
 fields(group);
 const list=[...config[group]??[]];
 if(!Number.isInteger(index)||index<0||index>=list.length+(action==="save"?1:0))throw Error("Invalid rule index");
 if(action==="save")list[index]=rule;
 else if(action==="remove")list.splice(index,1);
 else{
  const to=index+(action==="up"?-1:action==="down"?1:0);
  if(to===index||to<0||to>=list.length)throw Error("Invalid rule move");
  [list[index],list[to]]=[list[to],list[index]];
 }
 const next={...config,[group]:list};
 validateConfig(next);
 return next;
}

export function checkGeometry(config,geometry){
 if(geometry instanceof Error)throw geometry;
 if(geometry)validateConfiguration(config,geometry);
 else validateConfig(config);
}

export function readGeometry(text){
 const geometry=JSON.parse(text);
 validateValue(geometry,GEOMETRY_SCHEMA,"geometry");
 return geometry;
}
