import {CONFIG_SCHEMA} from "./schemas.mjs";
import {checkedConfig} from "./assignments.mjs";

const schema=CONFIG_SCHEMA.properties.presets.additionalProperties.properties;
const labels={adaptive:"Camera detail",performance:"Downloads and rebuilds",lazyLoading:"Lazy loading"};
const devices={desktop:"Desktop",tablet:"Tablet",phone:"Phone"};

export function updatePreset(config,name,value){
 const presets=new Map(Object.entries(config.presets??{}));
 if(value===null)presets.delete(name);
 else presets.set(name,value);
 return checkedConfig({...config,presets:Object.fromEntries(presets)});
}

export function mapDevice(config,device,name){
 const devicePresets={...config.devicePresets};
 if(name)devicePresets[device]=name;
 else delete devicePresets[device];
 return checkedConfig({...config,devicePresets});
}

export function presetEditor(current,commit){
 const el=id=>document.getElementById(id);
 const dialog=el("presetDialog"),form=el("presetForm"),title=el("presetName");
 const fields=[];
 for(const [group,section] of Object.entries(schema)){
  const block=document.createElement("fieldset"),legend=document.createElement("legend");
  legend.textContent=labels[group];
  block.append(legend);
  for(const [key,field] of Object.entries(section.properties)){
   const label=document.createElement("label");
   label.textContent=key.replace(/[A-Z]/g,c=>" "+c.toLowerCase()).replace(/^./,c=>c.toUpperCase());
   label.title=field.description;
   const numeric=field.type==="integer";
   const input=document.createElement(numeric?"input":"select");
   input.name=group+"."+key;
   if(numeric){
    input.type="number";
    input.min=field.minimum;
    input.max=field.maximum;
   }else{
    input.add(new Option("Inherit",""));
    for(const item of field.enum??["true","false"])input.add(new Option(item,item));
   }
   label.append(input);
   block.append(label);
   fields.push({group,key,field,input});
  }
  el("presetFields").append(block);
 }
 function open(name){
  const config=current(),value=name?config.presets[name]:{};
  title.readOnly=!!name;
  title.value=name??"";
  el("presetError").textContent="";
  for(const {group,key,field,input} of fields){
   input.value=value[group]?.[key]??"";
   if(field.type==="integer")input.placeholder="Inherit ("+(config[group]?.[key]??field.default)+")";
  }
  dialog.showModal();
  dialog.scrollTop=0;
 }
 el("newPreset").onclick=()=>open();
 el("cancelPreset").onclick=()=>dialog.close();
 form.onsubmit=event=>{
  event.preventDefault();
  try{
   const config=current(),name=title.value,preset={};
   if(!title.readOnly&&Object.hasOwn(config.presets??{},name))throw Error("This name is already in use.");
   for(const {group,key,field,input} of fields){
    if(input.value==="")continue;
    const part=preset[group]??={};
    part[key]=field.type==="integer"?input.valueAsNumber:field.type==="boolean"?input.value==="true":input.value;
   }
   if(!Object.keys(preset).length)throw Error("Choose at least one setting.");
   commit(updatePreset(config,name,preset));
   dialog.close();
  }catch(error){el("presetError").textContent=error.message;}
 };
 return function render(){
  const config=current(),names=Object.keys(config.presets??{});
  const list=el("presetList"),selectors=el("devices");
  list.replaceChildren();
  selectors.replaceChildren();
  for(const [device,text] of Object.entries(devices)){
   const label=document.createElement("label"),select=document.createElement("select");
   label.textContent=text;
   select.name=device;
   select.add(new Option("Base settings",""));
   for(const name of names)select.add(new Option(name,name));
   select.value=config.devicePresets?.[device]??"";
   select.onchange=()=>commit(mapDevice(current(),device,select.value));
   label.append(select);
   selectors.append(label);
  }
  for(const name of names){
   const row=document.createElement("div"),summary=document.createElement("span");
   row.className="row";
   summary.textContent=name;
   const edit=document.createElement("button"),remove=document.createElement("button");
   edit.textContent="Edit";
   edit.onclick=()=>open(name);
   remove.textContent="Remove";
   remove.disabled=Object.values(config.devicePresets??{}).includes(name);
   if(remove.disabled)remove.title="Unassign this preset from all devices first.";
   remove.onclick=()=>commit(updatePreset(current(),name,null));
   row.append(summary,edit,remove);
   list.append(row);
  }
 };
}
