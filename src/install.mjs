import {lifecycle,ID,LOG} from "./constants.mjs";
import {configure,savePreset} from "./configuration.mjs";
import {disableViewer,errorMessage,redactedStatus,viewerStatus} from "./viewer.mjs";
import {hookPanel,hookComponent,syncPanel,connect} from "./ui.mjs";
function find(root,tag){
 const res=[],pending=[root],seen=new Set();
 while(pending.length){const r=pending.pop();if(!r||seen.has(r))continue;seen.add(r);
  for(const el of r.querySelectorAll?.("*")??[]){if(el.localName===tag)res.push(el);if(el.shadowRoot)pending.push(el.shadowRoot);}
 }
 return res;
}
async function loadConfiguration(){
 // NextFloor can import plugins from blob URLs, so use stable HA paths.
 const read=async name=>{
  const abort=new AbortController();
  let timer;
  try{
   return await Promise.race([
    (async()=>{
     const res=await fetch("/local/"+name,{cache:"no-cache",signal:abort.signal});
  // A missing optional file is not an error. Other HTTP/JSON failures are
  // not silently ignored: an installed but broken config should be fixed.
  if(res.status===404||res.status===410)return undefined;
  if(!res.ok)throw Error(name+": HTTP "+res.status);
     return await res.json();
    })(),
    new Promise((_,reject)=>{timer=setTimeout(()=>{abort.abort();reject(Error(name+": request timed out"));},8000);})
   ]);
  }finally{clearTimeout(timer);}
 };
 const [c,g]=await Promise.all([read("NextFloor_LOD.config.json"),read("NextFloor_LOD.geometry.json")]);
 configure(c,g);
}
export async function install(){
 const api=window.NextFloor;
 if(!api||api.apiVersion!==1||typeof api.register!=="function")throw Error("Unsupported NextFloor plugin API (requires version 1)");
 lifecycle.configuration=loadConfiguration();void lifecycle.configuration.catch(()=>{});
 // Arm before fetching finishes, but don't block module installation on a
 // custom element that a future NextFloor version may never define.
 const arm=(tag,fn)=>{
  const apply=()=>{if(!lifecycle.failed)try{fn(customElements.get(tag));}catch(e){console.warn(LOG,"Hook "+tag+": "+errorMessage(e));}};
  if(customElements.get(tag))apply();else void customElements.whenDefined(tag).then(apply).catch(e=>console.warn(LOG,e));
 };
 arm("nf-view3d",hookComponent);
 try{
  await lifecycle.configuration;
  api.register({id:ID,name:"NextFloor_LOD",version:"1.4.0",apiVersion:1});
 }catch(e){
  lifecycle.failed=true;
  for(const el of find(document,"nf-view3d"))try{disableViewer(el.viewer,errorMessage(e),true);}catch(nativeError){console.error(LOG,nativeError);}
  throw e;
 }
 arm("nextfloor-panel",Panel=>{hookPanel(Panel);for(const panel of find(document,"nextfloor-panel"))syncPanel(panel);});
 for(const el of find(document,"nf-view3d"))connect(el);
 window.NextFloorLODPreset=savePreset;
 window.NextFloorLODExport=()=>find(document,"nf-view3d").map(el=>redactedStatus(el.viewer));
 window.NextFloorLODStatus=()=>{const r=find(document,"nf-view3d").map(el=>viewerStatus(el.viewer));console.table(r);return r;};
 window.NextFloorLODDisable=()=>{let n=0;for(const el of find(document,"nf-view3d"))if(disableViewer(el.viewer))n++;return n;};
 console.info(LOG,"Installed. Diagnostics: NextFloorLODStatus()");
}
if(typeof window!=="undefined")await install();
