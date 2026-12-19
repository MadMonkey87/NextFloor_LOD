import {presetEditor} from "./editor-presets.mjs";
import {groups,fields,editRules,checkGeometry,readGeometry} from "./editor-rules.mjs";
import {MODES} from "./constants.mjs";
import {targets,checkedConfig,assign,setObjectPolicy} from "./assignments.mjs";

const byId=id=>document.getElementById(id);
const target=byId("target"),key=byId("key"),level=byId("level"),file=byId("file");
let config={schemaVersion:1},dirty=false;
for(const [value,label] of Object.entries(targets))target.add(new Option(label,value));
for(const mode of MODES)level.add(new Option(mode,mode));

function report(message,error=false){
 byId("status").textContent=message;
 byId("status").className=error?"error":"";
}

function update(group,name,mode){
 config=assign(config,group,name,mode);
 dirty=true;
 report("Draft changed. Export JSON to save your edits.");
 render();
}

const switches=["debugOverlay","inspectSelected"];
for(const key of switches)byId(key).onchange=event=>{
 config=checkedConfig({...config,[key]:event.target.checked});
 dirty=true;
 report("Draft changed. Export JSON to save your edits.");
};
const renderPresets=presetEditor(()=>config,next=>{
 config=next;
 dirty=true;
 report("Draft changed. Export JSON to save your edits.");
 renderPresets();
});
function render(){
 renderPresets();
 for(const key of switches)byId(key).checked=config[key]??false;
 renderPolicies();
 renderRules();
 checkReferences();
 const list=byId("list");
 list.replaceChildren();
 for(const [group,label] of Object.entries(targets)){
  for(const [name,mode] of Object.entries(config[group]??{})){
   const row=document.createElement("div"),title=document.createElement("span");
   row.className="row";
   title.textContent=label+" · "+name;
   const select=level.cloneNode(true);
   select.removeAttribute("id");
   select.setAttribute("aria-label","Minimum mode for "+title.textContent);
   select.value=mode;
   select.onchange=()=>update(group,name,select.value);
   const remove=document.createElement("button");
   remove.textContent="Remove";
   remove.onclick=()=>update(group,name,null);
   row.append(title,select,remove);
   list.append(row);
  }
 }
 if(!list.childElementCount)list.textContent="No assignments yet.";
}

byId("add").onsubmit=event=>{
 event.preventDefault();
 try{
  if(Object.hasOwn(config[target.value]??{},key.value))throw Error("Already assigned. Change the mode in the list.");
  update(target.value,key.value,level.value);
  key.value="";
 }catch(error){report(error.message,true);}
};

file.onchange=async()=>{
 const selected=file.files[0];
 if(!selected)return;
 file.value="";
 file.disabled=true;
 try{
  const next=checkedConfig(JSON.parse(await selected.text()));
  if(dialog.open||byId("presetDialog").open)throw Error("Finish editing the open rule before importing.");
  if(dirty&&!confirm("Discard unsaved changes and import this file?"))return;
  policyForm.reset();
  config=next;
  dirty=false;
  render();
  report("Imported "+selected.name);
 }catch(error){report("Import failed. Draft unchanged. "+error.message,true);}
 finally{file.disabled=false;}
};

byId("save").onclick=()=>{
 if(!checkReferences()){byId("check").scrollIntoView();return;}
 const json=JSON.stringify(checkedConfig(config),null,2)+"\n";
 const link=document.createElement("a");
 link.href=URL.createObjectURL(new Blob([json],{type:"application/json"}));
 link.download="NextFloor_LOD.config.json";
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 dirty=false;
 report("Download requested. Check the saved file before closing this tab.");
};

let geometry=null;
const picker=byId("geometry"),dialog=byId("dialog");
function checkReferences(){
 const output=byId("check");
 output.className="";
 try{
  checkGeometry(config,geometry);
  output.textContent=geometry?"Geometry references verified.":"No geometry loaded. References are unchecked.";
  return true;
 }catch(error){
  output.textContent=error.message;
  output.className="error";
  return false;
 }
}
function setGeometry(value){
 geometry=value;
 byId("names").replaceChildren(...Object.keys(value?.geometries??{}).map(name=>new Option(name,name)));
 checkReferences();
}
byId("clear").onclick=()=>{picker.value="";setGeometry(null);};
picker.onchange=async()=>{
 const selected=picker.files[0];
 if(!selected)return;
 picker.disabled=byId("clear").disabled=byId("save").disabled=true;
 try{setGeometry(readGeometry(await selected.text()));}
 catch(error){
  picker.value="";
  setGeometry(new Error("Load a valid geometry file or choose Clear before exporting. "+error.message));
 }finally{picker.disabled=byId("clear").disabled=byId("save").disabled=false;}
};

function change(group,index,action,rule){
 config=editRules(config,group,index,action,rule);
 dirty=true;
 report("Draft changed. Export JSON to save your edits.");
 render();
}

const labels={floor:"Floor ID",kind:"Kind",id:"Object ID",type:"Type",idPattern:"ID pattern",
 excludeIdPattern:"Exclude ID pattern",typePattern:"Type pattern",meshPattern:"Mesh pattern",
 geometry:"Geometry name",mesh:"Replacement mesh (required)",color:"Color",lightColor:"Light color",lightIdPattern:"Light ID pattern"};
function openRule(group,index){
 const original=config[group]?.[index]??{};
 const container=byId("fields");
 container.replaceChildren();
 byId("heading").textContent=groups[group]+" · Rule "+(index+1);
 byId("problem").textContent="";
 const inputs=new Map();
 for(const name of Object.keys(fields(group))){
  const label=document.createElement("label"),input=document.createElement("input");
  label.textContent=labels[name];
  input.name=name;
  input.value=original[name]??"";
  if(name==="floor"&&group==="fallbackRules"){
   if(original.floor===undefined)continue;
   label.textContent="Floor ID (clear to enable this fallback)";
  }
  if(name==="geometry")input.setAttribute("list","names");
  if(name==="mesh")input.required=true;
  if(name==="color"||name==="lightColor")input.placeholder="#336699";
  if(name==="color"&&group==="meshReplacements"){
   label.textContent="Color (blank inherits, null clears)";
   if(original.color===null)input.value="null";
  }
  label.append(input);
  container.append(label);
  input.defaultValue=input.value;
  inputs.set(name,input);
 }
 byId("ruleForm").onsubmit=event=>{
  event.preventDefault();
  const rule={};
  for(const [name,input] of inputs){
   if(input.value===input.defaultValue&&Object.hasOwn(original,name))rule[name]=original[name];
   else if(input.value)rule[name]=name==="color"&&group==="meshReplacements"&&input.value==="null"?null:input.value;
  }
  try{
   change(group,index,"save",rule);
   dialog.close();
  }catch(error){byId("problem").textContent=error.message;}
 };
 dialog.showModal();
}
byId("cancel").onclick=()=>dialog.close();
byId("newFallback").onclick=()=>openRule("fallbackRules",config.fallbackRules?.length??0);
byId("newMesh").onclick=()=>openRule("meshReplacements",config.meshReplacements?.length??0);

function renderRules(){
 for(const group of Object.keys(groups)){
  const list=byId(group),rules=config[group]??[];
  list.replaceChildren();
  if(!rules.length)list.textContent="No rules yet.";
  rules.forEach((rule,index)=>{
   const row=document.createElement("div"),summary=document.createElement("span");
   row.className="row";
   summary.textContent=(index+1)+". "+(Object.entries(rule).map(([k,v])=>labels[k]+" = "+v).join(" · ")||"All items · Default box");
   if(group==="fallbackRules"&&rule.floor!==undefined)summary.textContent+=" (inactive with a floor filter)";
   row.append(summary);
   for(const action of ["Edit","Up","Down","Remove"]){
    const button=document.createElement("button");
    button.textContent=action;
    button.disabled=(action==="Up"&&!index)||(action==="Down"&&index===rules.length-1);
    button.onclick=()=>action==="Edit"?openRule(group,index):change(group,index,action.toLowerCase());
    row.append(button);
   }
   list.append(row);
  });
 }
}

const policyForm=byId("adaptiveForm"),controls=policyForm.elements;
function commitPolicy(next){
 config=next;
 dirty=true;
 report("Draft changed. Export JSON to save your edits.");
 renderPolicies();
}
byId("adaptiveEnabled").onchange=event=>{
 commitPolicy(checkedConfig({...config,adaptive:{...config.adaptive,enabled:event.target.checked}}));
};
policyForm.onreset=()=>{
 controls.objectId.readOnly=false;
 byId("applyObject").textContent="Add";
 byId("adaptiveError").textContent="";
};
policyForm.onsubmit=event=>{
 event.preventDefault();
 const id=controls.objectId.value,existing=config.adaptive?.objects??{};
 try{
  if(!controls.objectId.readOnly&&Object.hasOwn(existing,id))throw Error("Use Edit to change an existing entry.");
  const settings={};
  if(controls.skip.checked)settings.enabled=false;
  for(const key of ["detailPixels","detailHoldMs"]){
   if(controls[key].value!=="")settings[key]=controls[key].valueAsNumber;
  }
  commitPolicy(setObjectPolicy(config,id,settings));
  policyForm.reset();
 }catch(error){byId("adaptiveError").textContent=error.message;}
};
function renderPolicies(){
 byId("adaptiveEnabled").checked=config.adaptive?.enabled??false;
 controls.detailPixels.placeholder=config.adaptive?.detailPixels??96;
 controls.detailHoldMs.placeholder=config.adaptive?.detailHoldMs??3000;
 const list=byId("adaptiveList");
 list.replaceChildren();
 for(const [id,settings] of Object.entries(config.adaptive?.objects??{})){
  const row=document.createElement("div"),summary=document.createElement("span");
  row.className="row";
  const values=[id];
  if(settings.enabled===false)values.push("Disabled");
  if(settings.detailPixels!==undefined)values.push(settings.detailPixels+" px");
  if(settings.detailHoldMs!==undefined)values.push(settings.detailHoldMs+" ms");
  summary.textContent=values.join(" · ");
  const edit=document.createElement("button"),remove=document.createElement("button");
  edit.textContent="Edit";
  edit.onclick=()=>{
   policyForm.reset();
   controls.objectId.value=id;
   controls.objectId.readOnly=true;
   controls.skip.checked=settings.enabled===false;
   controls.detailPixels.value=settings.detailPixels??"";
   controls.detailHoldMs.value=settings.detailHoldMs??"";
   byId("applyObject").textContent="Apply";
   controls.detailPixels.focus();
  };
  remove.textContent="Remove";
  remove.onclick=()=>{
   if(controls.objectId.value===id)policyForm.reset();
   commitPolicy(setObjectPolicy(config,id,null));
  };
  row.append(summary,edit,remove);
  list.append(row);
 }
}
render();
