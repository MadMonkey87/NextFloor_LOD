const output=document.querySelector("pre");
const ctx=document.querySelector("canvas").getContext("2d");
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const floors=[0,1].map(i=>({id:"floor"+i,elevation:i*3,
 furniture:Array.from({length:24},(_,n)=>({
  id:i+"-"+n,type:"own_model",mesh:i+"-"+n,x:n%8,z:Math.floor(n/8),w:1,d:1,h:1,mount_y:0
 }))}));

async function run(plugin,stack,cache){
 const active=new Set(),pending=new Set(),frames=[];
 let requests=0,firstUsableMs=null;
 const v={building:{floors},floors:floors.map(floor=>({floor})),floorId:floors[0].id,
  floorStack:stack,plain:false,setFloor(id){this.floorId=id},setMeshSource(fn){this.source=fn},
  setPacks(){},setPlain(){},dispose(){},setBuilding(){this.rebuild()},
  withoutFurniture(f){return f},
  rebuild(){
   for(const floor of floors)this.withoutFurniture(floor);
   this.placeMeshes();
  },
  placeMeshes(){
   this.meshes=[];
   for(const {floor} of this.floors)for(const f of floor.furniture){
    if(cache.has(f.mesh))this.meshes.push({furnitureId:f.id});
    else if(!pending.has(f.mesh)){
     pending.add(f.mesh);
     this.source(f.mesh).then(bytes=>{
      pending.delete(f.mesh);
      cache.set(f.mesh,bytes);
      this.rebuild();
     });
    }
   }
  }
 };
 if(!plugin.patchLiveViewer(v,[]))throw Error("Viewer patch failed");
 v.setMeshSource(async id=>{
  requests++;
  active.add(id);
  await new Promise(resolve=>setTimeout(resolve,40));
  active.delete(id);
  return new ArrayBuffer(4096);
 });
 await frame();
 v.setBuilding();
 const start=performance.now();
 v.setFloor(floors[1].id);
 await Promise.resolve();
 await Promise.resolve();
 const {queued,active:running}=plugin.viewerStatus(v).downloads;
 const staleQueued=[...pending].filter(id=>stack==="single"&&id.startsWith("0-")&&!active.has(id)).length;
 let last=start,status;
 do{
  await frame();
  const now=performance.now();
  frames.push(now-last);
  last=now;
  ctx.clearRect(0,0,480,180);
  let placed=0;
  for(const f of floors[1].furniture){
   const ready=v.meshes.some(m=>m.furnitureId===f.id);
   if(ready)placed++;
   ctx.fillStyle=ready?"#0369a1":"#ddd";
   ctx.fillRect(f.x*60,f.z*60,56,56);
  }
  if(placed===24)firstUsableMs??=Math.round(now-start);
  status=plugin.viewerStatus(v);
  if(now-start>15000||document.hidden)throw Error("Timeout or hidden tab. Reload to retry.");
 }while(firstUsableMs===null||pending.size||status.rebuilds.pending||frames.length<12);
 v.dispose();
 frames.shift();
 frames.sort((a,b)=>a-b);
 return {stack,firstUsableMs,requests,queued,running,staleQueued,
  frameP95Ms:+frames[Math.ceil(frames.length*.95)-1].toFixed(2),
  rebuilds:status.rebuilds.total,retainedBytes:[...cache.values()].reduce((n,b)=>n+b.byteLength,0)};
}
try{
 window.NextFloor={apiVersion:1,register(){}};
 const plugin=await import("./plugin.js");
 plugin.configure();
 const results=[];
 for(const stack of ["all","single"]){
  const cache=new Map();
  for(const pass of ["cold","warm"])results.push({pass,...await run(plugin,stack,cache)});
 }
 output.textContent=JSON.stringify(results,null,2);
}catch(error){output.textContent=String(error);throw error;}
