import assert from 'node:assert/strict';
import {configure,texts,showProgress,hookPanel,hookComponent,syncPanel,viewerStatus,disableViewer} from '../NextFloor_LOD_v1.2.1.js';
configure();
let saved=new Map([["nextfloor.lod.display-mode","furniture"]]);
globalThis.localStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)};
const mockViewer=()=>({
 plain:false,building:null,floors:[],meshes:[],withoutFurniture(f){return f},placeMeshes(){},
 setPlain(p){if(this.plain!==p){this.plain=p;if(this.building)this.rebuild()}},rebuild(){this.builds=(this.builds??0)+1},setBuilding(b){this.building=b;this.rebuild()},setPacks(){},invalidate(){}
});
function panelFactory(){
 let select=null;
 const button={title:"plain hint",textContent:"▭ Floor plan",style:{setProperty(k,v){this[k]=v}},setAttribute(k,v){this[k]=v},after(s){select=s;s.previousElementSibling=this}};
 button.ownerDocument={createElement(tag){return {tag,value:"",style:{},children:[],setAttribute(k,v){this[k]=v},append(o){this.children.push(o)},addEventListener(k,c){this[k]=c},remove(){select=null}}}};
 const panel={localName:"nextfloor-panel",hass:{language:"de-CH"},_prefs:{plain:false},t:k=>k==="plain_hint"?"plain hint":k,setPref(k,v){this._prefs[k]=v}};
 const view={viewer:mockViewer(),packs:[],getRootNode:()=>({host:panel})};view.viewer.building={floors:[]};
 panel.renderRoot={querySelectorAll:()=>[button],querySelector:s=>s==="nf-view3d"?view:select};
 return {panel,view,button,select:()=>select};
}
const {panel,view,button,select}=panelFactory();
syncPanel(panel);
assert.equal(button.style.display,"none");
assert.equal(select().value,"furniture","saved mode restored");
assert.equal(saved.get("nextfloor.lod.display-mode"),"furniture","saved mode preserved");
assert.deepEqual(select().children.map(o=>o.textContent),texts(panel).labels);
for(const mode of ["floorplan","furniture","details","full","furniture"]){
 select().value=mode;select().change();
 assert.equal(viewerStatus(view.viewer).mode,mode);
 assert.equal(view.viewer.plain,mode!=="full");
 assert.equal(panel._prefs.plain,mode!=="full");
 syncPanel(panel);assert.equal(select().value,mode);
}
// A viewer can be attached before the host exposes its version.
assert.equal(viewerStatus(view.viewer).compatibility.version,null);
const versionWarnings=[],originalWarn=console.warn;
try{
 console.warn=(...args)=>versionWarnings.push(args.join(" "));
 panel.data={frontendVersion:"0.40.0"};
 syncPanel(panel);syncPanel(panel);
 assert(viewerStatus(view.viewer).patched);
 assert.equal(viewerStatus(view.viewer).compatibility.version,"0.40.0");
 assert.equal(viewerStatus(view.viewer).compatibility.verifiedVersion,false);
 assert.equal(select().value,"furniture");
 assert.equal(versionWarnings.filter(s=>s.includes("Untested NextFloor version")).length,1);
}finally{console.warn=originalWarn;}
const p2=panelFactory();syncPanel(p2.panel);assert.equal(p2.select().value,"furniture");
class View{
 constructor(){this.viewer=null;this.packs=[];}
 getRootNode(){return {host:p2.panel}}
 async start(){
  this.viewer=mockViewer();
  assert.equal(viewerStatus(this.viewer).mode,"furniture","patched before initial building");
  this.viewer.setPlain(false);assert(this.viewer.plain,"transient panel state cannot trigger full GLBs");
  this.viewer.setBuilding({floors:[]});
 }
}
hookComponent(View);const e=new View();await e.start();
assert.equal(viewerStatus(e.viewer).mode,"furniture");assert.equal(e.viewer.builds,1);
console.log("PASS dropdown logic, persistence, early viewer attach and boolean synchronization (mock DOM)");
const doc={createElement(tag){return {tag,style:{},children:[],setAttribute(k,v){this[k]=v},append(...a){this.children.push(...a)},get firstElementChild(){return this.children[0]},get lastElementChild(){return this.children.at(-1)}}}};
const stage=doc.createElement("stage");stage.ownerDocument=doc;stage.querySelector=()=>stage.children[0];
const el={hass:{language:"de-CH"},renderRoot:{querySelector:()=>stage}};
showProgress(el,{total:10,ready:0,pending:10,failed:0,delayed:0});
assert.equal(stage.children.length,1);
const overlay=stage.children[0];assert.equal(overlay.style.display,"block");assert.equal(overlay.lastElementChild.max,10);assert.equal(overlay.lastElementChild.value,0);
showProgress(el,{total:10,ready:5,pending:5,failed:0,delayed:0});
assert.equal(overlay.lastElementChild.value,5);assert(overlay.firstElementChild.textContent.includes("5/10"));
showProgress(el,{total:10,ready:10,pending:0,failed:0,delayed:0});assert.equal(overlay.style.display,"none");
showProgress(el,{total:10,ready:9,pending:0,failed:1,delayed:0});assert.equal(overlay.style.display,"block");assert(overlay.firstElementChild.textContent.includes(texts(el).unavailable));
showProgress(el,{total:0,ready:0,pending:0,failed:0,delayed:0});assert.equal(overlay.style.display,"none");
assert.equal(stage.children.length,1);
console.log("PASS progress render/update/hide/error (mock DOM)");
// Language change updates the same dropdown and the same progress bar.
panel.hass.language="en-US";syncPanel(panel);
assert.deepEqual(select().children.map(o=>o.textContent),["Floor plan","Furniture","Details","Full"]);
assert.equal(select().value,"furniture");
assert.equal(select()["aria-label"],"Display");
el.hass.language="en-US";
showProgress(el,{total:10,ready:4,pending:5,failed:1,delayed:0});
assert.equal(stage.children.length,1);
assert.equal(overlay.firstElementChild.textContent,"Loading 3D models · 4/10 · 1 unavailable");
assert.equal(overlay.lastElementChild["aria-label"],"Loaded 3D models");
panel.hass.language="fr-CH";syncPanel(panel);assert.equal(select().children[0].textContent,"Floor plan");
panel.hass.language="de-CH";syncPanel(panel);assert.equal(select().children[0].textContent,texts(panel).labels[0]);
console.log("PASS live DE/EN localization, fallback, unchanged saved mode");

assert(disableViewer(view.viewer));assert.equal(button.style.display,"");assert.equal(select(),null);syncPanel(panel);assert.equal(select(),null);
console.log("PASS native button restored after disable");
