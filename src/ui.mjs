import {config} from "./configuration.mjs";
import {LOG,STORE,VIEW,PANEL,START,MODES,normalizeMode,lifecycle} from "./constants.mjs";
import {parentHost,checkCompatibility,hostVersion} from "./compatibility.mjs";
import {texts} from "./localization.mjs";
import {patchLiveViewer,disableViewer,setDisplayMode,errorMessage,rememberBlocked} from "./viewer.mjs";
function showDebug(el,state){
 if(!state.debugCounts||state.disposed||el.viewer?.[VIEW]!==state)return;
 try{
  const stage=el.renderRoot?.querySelector?.(".nf-stage")??el.shadowRoot?.querySelector?.(".nf-stage");
  if(!stage?.ownerDocument)return;
  const t=texts(el),lines=["LOD · "+t.labels[MODES.indexOf(state.mode)]];
  for(const kind of ["original","native","pack","boxes","replacement","hide"]){
   const row=state.debugCounts[kind];
   if(!row)continue;
   const total=Object.values(row).reduce((sum,n)=>sum+n,0);
   const reasons=Object.entries(row).map(([reason,n])=>t.debug[reason]+(n===total?"":" "+n));
   lines.push(t.debug[kind]+" "+total+" · "+reasons.join(", "));
  }
  if(lines.length===1)lines.push(t.debug.empty);
  if(state.debugBox?.parentNode!==stage){
   state.debugBox?.remove();
   const box=stage.ownerDocument.createElement("div");
   box.setAttribute("data-nextfloor-lod-debug","");
   box.style.cssText="position:absolute;top:10px;left:10px;z-index:11;pointer-events:none;max-width:calc(100% - 20px);box-sizing:border-box;padding:8px 11px;border-radius:8px;background:#101820df;color:#fff;font:12px/1.5 system-ui;font-variant-numeric:tabular-nums;white-space:pre-line;";
   stage.append(box);
   state.debugBox=box;
  }
  const text=lines.join("\n");
  if(state.debugBox.textContent!==text)state.debugBox.textContent=text;
 }catch{/* Optional diagnostics must never disable rendering. */}
}
export function showProgress(el,p){
 if(!p||!config.lazyLoading.showProgress)return;
 const stage=el.renderRoot?.querySelector?.(".nf-stage")??el.shadowRoot?.querySelector?.(".nf-stage");
 if(!stage||!stage.ownerDocument)return;
 let box=stage.querySelector("[data-nextfloor-lod-progress]");
 const visible=p.pending>0||p.failed>0||p.delayed>0;
 const t=texts(el);
 if(!box&&!visible)return;
 if(!box){
  const doc=stage.ownerDocument;
  box=doc.createElement("div");box.setAttribute("data-nextfloor-lod-progress","");
  box.style.cssText="position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:12;pointer-events:none;max-width:calc(100% - 24px);width:210px;padding:8px 11px;border-radius:8px;background:var(--card-background-color,#25282c);color:var(--primary-text-color,#fff);box-shadow:0 2px 9px #0004;font:12px/1.4 sans-serif;box-sizing:border-box;";
  const label=doc.createElement("div");label.setAttribute("role","status");label.setAttribute("aria-live","polite");label.style.marginBottom="4px";
  const bar=doc.createElement("progress");bar.setAttribute("aria-label",t.loaded);bar.style.cssText="display:block;width:100%;height:7px;accent-color:var(--primary-color,#53a8c9);";
  box.append(label,bar);stage.append(box);
 }
 box.style.display=visible?"block":"none";
 if(!visible)return;
 const label=box.firstElementChild,bar=box.lastElementChild;
 const message=(p.pending?t.progress:t.models)+" · "+p.ready+"/"+p.total;
 const note=(p.failed?" · "+p.failed+" "+t.unavailable:"")+(p.delayed?" · "+p.delayed+" "+t.delayed:"");
 bar.setAttribute("aria-label",t.loaded);
 if(label.textContent!==message+note)label.textContent=message+note;
 bar.max=Math.max(1,p.total);bar.value=p.ready;
}
const panelModes=new WeakMap(),panelControls=new WeakMap();
function readMode(panel){
 if(panelModes.has(panel))return panelModes.get(panel);
 let saved;try{
  saved=normalizeMode(localStorage.getItem(STORE));
  if(saved)localStorage.setItem(STORE,saved);
 }catch{}
 const mode=saved??(panel._prefs?.plain?"details":"full");
 panelModes.set(panel,mode);return mode;
}
function parentPanel(el){const host=parentHost(el);return host?.localName==="nextfloor-panel"?host:null;}
function restorePanel(panel,plain=undefined){
 if(!panel)return;
 const saved=panelControls.get(panel);
 if(saved){
  panelControls.delete(panel);
  const {button,select,display,priority,aria,tabIndex}=saved;
  if(display)button.style.setProperty("display",display,priority);else if(button.style.removeProperty)button.style.removeProperty("display");else button.style.display="";
  if(aria==null)button.removeAttribute?.("aria-hidden");else button.setAttribute("aria-hidden",aria);
  button.tabIndex=tabIndex;
  select.remove?.();
 }
 if(plain!==undefined&&panel._prefs&&panel._prefs.plain!==plain)panel.setPref?.("plain",plain);
}
function hideProgress(el){
 const stage=el.renderRoot?.querySelector?.(".nf-stage")??el.shadowRoot?.querySelector?.(".nf-stage");
 const box=stage?.querySelector?.("[data-nextfloor-lod-progress]");
 if(box)box.style.display="none";
}
export function connect(el){
 const v=el?.viewer;if(!v||lifecycle.failed)return false;
 try{
  const fresh=patchLiveViewer(v,el.packs,el);
  const state=v[VIEW];if(!state||state.disabled||state.disposed)return false;
  // Re-check once the panel/controller becomes available after early setup.
  if(!state.compatibility.version&&hostVersion(el)){
   state.compatibility=checkCompatibility(v,el);
   if(!state.compatibility.ok){disableViewer(v,state.compatibility.reason,true);return false;}
  }
  if(config.debugOverlay){
   state.onDebug=()=>showDebug(el,state);
   state.onDebug();
  }
  state.component=el;state.onProgress=progress=>showProgress(el,progress);
  state.onDisable=()=>{hideProgress(el);restorePanel(parentPanel(el),state.nativePlain);};
  showProgress(el,state.progress);
  const panel=parentPanel(el);
  const mode=panel?readMode(panel):null;
  const changed=mode?setDisplayMode(v,mode):false;
  if(fresh&&!changed&&v.building&&v[VIEW]){state.rebuildNow(v);v.invalidate?.();}
  return !!v[VIEW];
 }catch(e){
  console.error(LOG,e);
  try{if(v[VIEW])disableViewer(v,errorMessage(e),true);else rememberBlocked(v,errorMessage(e));}
  catch(nativeError){console.error(LOG,"Native fallback failed",nativeError);}
  return false;
 }
}
export function syncPanel(panel){
 const root=panel.renderRoot??panel.shadowRoot;
 if(!root||!panel._prefs)return;
 const view=root.querySelector("nf-view3d");
 // Never take away the native controls unless a compatible viewer is active.
 if(!view?.viewer||!connect(view)){restorePanel(panel);return;}
 const buttons=[...root.querySelectorAll(".nf-view-opts button")];
 const hint=typeof panel.t==="function"?panel.t("plain_hint"):null;
 const button=buttons.find(b=>(hint&&b.title===hint)||/^▭\s/.test(b.textContent?.trim()??""));
 if(!button){restorePanel(panel);return;}
 const mode=readMode(panel),t=texts(panel);
 let saved=panelControls.get(panel);
 if(saved&&saved.button!==button){restorePanel(panel);saved=null;}
 let select=saved?.select;
 if(!select){
  select=button.ownerDocument.createElement("select");
  select.setAttribute("data-nextfloor-lod","");
  select.style.cssText="font:inherit;font-size:13px;color:var(--nf-text);background:transparent;border:0;min-height:30px;padding:5px 9px;cursor:pointer;max-width:120px;";
  for(let i=0;i<MODES.length;i++){
   const opt=button.ownerDocument.createElement("option");opt.value=MODES[i];opt.textContent=t.labels[i];
   opt.style.color="#111";opt.style.backgroundColor="#fff";select.append(opt);
  }
  panelControls.set(panel,{button,select,display:button.style.getPropertyValue?.("display")??button.style.display,priority:button.style.getPropertyPriority?.("display")??"",aria:button.getAttribute?.("aria-hidden")??null,tabIndex:button.tabIndex??0});
  select.addEventListener("change",()=>{
   const next=select.value;if(!MODES.includes(next))return;
   panelModes.set(panel,next);try{localStorage.setItem(STORE,next);}catch{}
   const view=root.querySelector("nf-view3d");
   if(!view?.viewer||!connect(view)){restorePanel(panel);return;}
   if(panel._prefs.plain!==(next!=="full"))panel.setPref?.("plain",next!=="full");
  });
 }
 select.title=t.hint;select.setAttribute("aria-label",t.display);
 const options=select.options??select.children;
 for(let i=0;i<MODES.length;i++)if(options[i]&&options[i].textContent!==t.labels[i])options[i].textContent=t.labels[i];
 button.style.setProperty("display","none","important");button.setAttribute("aria-hidden","true");button.tabIndex=-1;
 if(select.previousElementSibling!==button)button.after(select);
 if(select.value!==mode)select.value=mode;
 if(panel._prefs.plain!==(mode!=="full"))panel.setPref?.("plain",mode!=="full");
}
export function hookPanel(PanelComponent){
 const p=PanelComponent?.prototype;if(!p||p[PANEL])return;
 const updated=p.updated;
 p.updated=function(...args){const result=updated?.apply(this,args);try{syncPanel(this);}catch(e){console.error(LOG,e);}return result;};
 Object.defineProperty(p,PANEL,{value:true});
}
export function hookComponent(ViewComponent){
 const p=ViewComponent?.prototype;if(!p||typeof p.start!=="function")throw Error("nf-view3d.start is missing");
 if(p[START])return;
 const start=p.start;
 p.start=async function(...args){
  if(lifecycle.configuration)try{await lifecycle.configuration;}catch{return start.apply(this,args);}
  if(lifecycle.failed)return start.apply(this,args);
  // Connect on assignment, before initial setBuilding; lower levels then
  // never request full accessory GLBs even on a cold page load.
  const d=Object.getOwnPropertyDescriptor(this,"viewer");
  let value=this.viewer,intercepted=false;
  if(d?.configurable&&"value"in d&&!value){
   Object.defineProperty(this,"viewer",{configurable:true,enumerable:d.enumerable,get:()=>value,set:v=>{
    value=v;if(v)try{connect(this);}catch(e){console.error(LOG,e);}
   }});intercepted=true;
  }
  try{return await start.apply(this,args);}
  finally{
   if(intercepted)Object.defineProperty(this,"viewer",{...d,value});
   if(this.viewer)try{if(connect(this)){const panel=parentPanel(this);if(panel)syncPanel(panel);}}catch(e){console.error(LOG,e);}
  }
 };
 Object.defineProperty(p,START,{value:true});
}
