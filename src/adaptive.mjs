import {own} from "./constants.mjs";
import {createPolicy,effectivePixels,recordFrame} from "./policy.mjs";
import {pumpDownloads} from "./downloads.mjs";
import {config} from "./configuration.mjs";
import {cameraCandidate} from "./classification.mjs";
import {focusLevel} from "./scope.mjs";
import {writable} from "./compatibility.mjs";

// Column-major camera matrices. Perspective depth enters through clip W.
// An orthographic camera keeps W constant, so zoom alone changes scale.
function cameraData(v,previous){
 const p=v.camera?.projectionMatrix?.elements,m=v.camera?.matrixWorldInverse?.elements;
 const {w,h}=v.size??{};
 if(p?.length!==16||m?.length!==16||!(w>1&&h>1))return null;
 if(previous&&previous[32]===w&&previous[33]===h){
  let i=0;
  while(i<16&&p[i]===previous[i]&&m[i]===previous[i+16])i++;
  if(i===16)return previous;
 }
 const data=[...Array.from(p),...Array.from(m),w,h];
 return data.every(Number.isFinite)&&p[0]&&p[5]&&(p[11]||p[15])?data:null;
}
function projection(data){
 const matrix=[];
 for(let j=16;j<32;j+=4)for(let i=0;i<4;i++){
  matrix.push(data[i]*data[j]+data[i+4]*data[j+1]+data[i+8]*data[j+2]+data[i+12]*data[j+3]);
 }
 return matrix;
}
// Conservatively retain near-plane intersections and reject only when all
// corners lie outside a common clip plane.
function projectedPixels(f,base,m,width,height,margin){
 const angle=(f.rotation??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,out=63,near=false;
 for(const dx of [-f.w/2,f.w/2])for(const dz of [-f.d/2,f.d/2])for(const lift of [0,f.h]){
  const x=f.x+dx*c-dz*s,z=f.z+dx*s+dz*c,y=base+f.mount_y+lift;
  const X=m[0]*x+m[4]*y+m[8]*z+m[12],Y=m[1]*x+m[5]*y+m[9]*z+m[13];
  const Z=m[2]*x+m[6]*y+m[10]*z+m[14],W=m[3]*x+m[7]*y+m[11]*z+m[15];
  const edge=W*(1+margin);
  out&=(X< -edge?1:0)|(X>edge?2:0)|(Y< -edge?4:0)|(Y>edge?8:0)|(Z< -W?16:0)|(Z>W?32:0);
  if(W<=0||Z< -W){near=true;continue;}
  left=Math.min(left,X/W);right=Math.max(right,X/W);
  bottom=Math.min(bottom,Y/W);top=Math.max(top,Y/W);
 }
 if(out)return 0;
 return near?Infinity:Math.max((right-left)*width,(top-bottom)*height)/2;
}
function nearby(f,points,distance){
 return points.some(([x,z],i)=>{
  const [a,b]=points[(i+1)%points.length],u=a-x,v=b-z;
  const t=Math.max(0,Math.min(1,((f.x-x)*u+(f.z-z)*v)/(u*u+v*v||1)));
  return Math.hypot(f.x-x-t*u,f.z-z-t*v)<=distance;
 });
}
function scheduleSample(v,state,delay=0){
 const a=state.adaptive;
 if(state.disposed||state.mode!=="full")return;
 // Movement only advances the deadline. Keep one timer even during a
 // long orbit and recheck the deadline before applying a pending dwell.
 const due=()=>Math.max(a.idleUntil,a.last+config.adaptive.intervalMs);
 const deadline=Math.max(performance.now()+delay,due());
 if(a.timer!=null){
  if(a.deadline<=deadline)return;
  clearTimeout(a.timer);
 }
 a.deadline=deadline;
 a.timer=setTimeout(()=>{
  a.timer=null;
  if(state.disposed||v.disposed||state.mode!=="full"||!v.building)return;
  if(performance.now()<deadline||performance.now()<due()){
   scheduleSample(v,state,Math.max(0,deadline-performance.now()));
   return;
  }
  let changed;
  try{changed=sampleCamera(v,state);}
  catch{
   changed=a.items.size>0;
   a.items.clear();a.data=null;a.failed=true;releasePolicy(a);
  }
  if(changed&&!state.disposed){
   a.changes++;
   try{state.rebuildNow(v);}catch(error){console.error("Adaptive rebuild failed",error);return;}
   if(!state.disposed)v.invalidate?.();
  }
 },Math.ceil(deadline-performance.now()));
}
function sampleCamera(v,state){
 const a=state.adaptive,now=performance.now(),options=config.adaptive;
 const data=cameraData(v,a.data),next=new Map(),band=options.hysteresisPercent/100;
 a.last=now;a.samples++;a.observed=data;a.data=data;a.selected=v.selectedFurniture;a.editing=v.furnish;
 let wait=Infinity,changed=false;
 a.matrix=null;
 if(data&&!v.furnish){
  const matrix=projection(data),threshold=effectivePixels(a.policy);
  const offsets=new Map((v.floors??[]).map(fv=>[fv.floor.id,fv.ty??0]));
  a.matrix=matrix;a.offsets=offsets;
  for(const {floor,f,level,prefetch,settings} of a.candidates){
    if(f.id===v.selectedFurniture)continue;
    const base=(floor.elevation??0)+(offsets.get(floor.id)??0);
    const old=a.items.get(f),previous=old?.initial?null:old;
    const factor=previous?(previous.detail?1-band:1+band):1;
    const pixels=projectedPixels(f,base,matrix,data[32],data[33],previous?.detail?0.05:0);
    const target=settings?.detailPixels===undefined?threshold:effectivePixels(a.policy,settings.detailPixels);
    let detail=pixels>=target*factor;
    if(prefetch)detail=detail&&nearby(f,state.scope.room.points,options.prefetchCm/100/factor);
    // Measure the hold from the first request to simplify, even when the
    // model has been detailed for a long time. Returning to detail cancels it.
    let holdUntil=0;
    if(previous&&detail!==previous.detail){
     if(!detail)holdUntil=previous.holdUntil||now+(settings?.detailHoldMs??options.detailHoldMs);
     const remaining=Math.max(previous.since+options.dwellMs,holdUntil)-now;
     if(remaining>0){
      wait=Math.min(wait,remaining);
      detail=previous.detail;
     }else holdUntil=0;
    }
    const override=level==="focus"?!detail:detail;
    if(override!==!!old?.override)changed=true;
    next.set(f,{detail,override,holdUntil,since:detail===previous?.detail?previous.since:now});
  }
 }
 for(const [f,old] of a.items)if(old.override&&!next.has(f))changed=true;
 a.items=next;
 if(wait<Infinity)scheduleSample(v,state,wait);
 return changed;
}
function releasePolicy(a){
 if(!a.policy)return;
 a.policy=null;
 pumpDownloads();
}
export function prepareCamera(v,state){
 const a=state.adaptive;
 if(!a||a.failed)return;
 if(a.building===v.building&&a.scope===state.scope.key&&a.mode===state.mode&&a.index===state.index)return;
 a.building=v.building;a.scope=state.scope.key;a.mode=state.mode;a.index=state.index;
 clearTimeout(a.timer);a.timer=null;a.idleUntil=0;a.observed=null;
 a.items.clear();a.candidates=[];a.data=null;
 if(!v.building||state.mode!=="full"){
  releasePolicy(a);
  return;
 }
 for(const floor of v.building.floors){
  if(state.scope.byFloor.get(floor.id)==="hidden")continue;
  for(const f of floor.furniture??[]){
   const settings=f.id==null?undefined:own(config.adaptive.objects,f.id);
   if(settings?.enabled===false||!cameraCandidate(f,floor,state.index))continue;
   const level=focusLevel(state.scope,f,floor);
   const prefetch=level==="lod"&&config.adaptive.prefetchCm&&state.scope.room?.points?.length&&state.scope.roomFloor===floor.id&&state.scope.byFloor.get(floor.id)==="focus";
   if(level==="focus"||prefetch)a.candidates.push({floor,f,level,prefetch,settings});
  }
 }
 if(!a.candidates.length)releasePolicy(a);
 else if(!a.policy)a.policy=createPolicy();
 // setBuilding fits the camera after its first synchronous rebuild.
 // Use safe fallbacks until render supplies the fitted view matrix.
 if(a.awaitFit&&!v.furnish&&cameraData(v)){
  for(const {f,level} of a.candidates)if(level==="focus"&&f.id!==v.selectedFurniture){
   a.items.set(f,{initial:true,override:true});
  }
  return;
 }
 sampleCamera(v,state);
}
export function selectedId(v){
 try{
  const id=v.selectedFurniture;
  if(typeof id==="string")return id||null;
  return Number.isFinite(id)?id:null;
 }catch{return null;}
}
export function watchCamera(v,state,schedule){
 if(!(config.adaptive.enabled||config.inspectSelected)||typeof v.render!=="function"||!writable(v,"render")||typeof v.invalidate!=="function")return;
 const camera=config.adaptive.enabled&&v.camera;
 if(!camera&&!config.inspectSelected)return;
 if(config.inspectSelected)state.inspection={id:null,target:null};
 const render=v.render;
 state.descriptors.set("render",Object.getOwnPropertyDescriptor(v,"render"));
 const a=state.adaptive=camera?{awaitFit:!v.building,items:new Map(),samples:0,changes:0,last:-Infinity,timer:null}:null;
 v.render=function(...args){
  const policy=a?.policy;
  const start=policy?performance.now():0;
  const result=render.apply(this,args);
  const cost=policy?performance.now()-start:0;
  if(!state.disposed&&state.inspection&&state.mode!=="full"&&state.inspection.id!==selectedId(this))schedule(this);
  if(!a)return result;
  const firstFit=a.awaitFit;
  a.awaitFit=false;
  if(!state.disposed&&!a.failed&&state.mode==="full"&&this.building&&a.candidates?.length){
   const data=cameraData(this,a.observed);
   const moved=data!==a.observed;
   if(policy&&policy===a.policy){
    const moving=!!data&&moved&&!firstFit&&!this.furnish&&!globalThis.document?.hidden;
    const previousStep=policy.step;
    if(recordFrame(policy,start,cost,moving)&&policy.step<previousStep)pumpDownloads();
   }
   if(moved){
    a.observed=data;
    a.idleUntil=data&&!firstFit?performance.now()+config.adaptive.idleMs:0;
   }
   if(moved||firstFit||a.selected!==this.selectedFurniture||a.editing!==this.furnish)scheduleSample(this,state);
  }
  return result;
 };
}
// Rank retained but off-screen models behind visible demand. Missing
// dimensions cannot safely be projected and keep the normal priority.
export function outsideCamera(state,f,floor){
 const a=state.adaptive;
 if(!a?.matrix||!a.data||!Number.isFinite(f.mount_y)||![f.x,f.z,f.w,f.h,f.d].every(Number.isFinite))return false;
 return projectedPixels(f,(floor.elevation??0)+(a.offsets.get(floor.id)??0),a.matrix,a.data[32],a.data[33],0)===0;
}
export function stopCamera(state){
 state.inspection=null;
 const a=state.adaptive;
 if(a){clearTimeout(a.timer);a.items.clear();a.candidates=[];a.building=null;a.index=null;state.adaptive=null;releasePolicy(a);}
}
