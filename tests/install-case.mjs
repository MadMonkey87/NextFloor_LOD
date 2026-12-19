import assert from 'node:assert/strict';

const caseName=process.argv[2]??'none';
const primary=['NextFloor_LOD.config.json','NextFloor_LOD.geometry.json'];
const json=[{schemaVersion:1,classification:'explicit'},{schemaVersion:1,geometries:{}}];
const requests=[],registrations=[];
class View{async start(){this.started=true;}}
class Panel{}
globalThis.window={NextFloor:{apiVersion:1,register:p=>registrations.push(p)}};
globalThis.document={querySelectorAll:()=>[]};
globalThis.customElements=caseName==='late'?{get:()=>undefined,whenDefined:()=>new Promise(()=>{})}:{whenDefined:async()=>{},get:tag=>tag==='nf-view3d'?View:Panel};
globalThis.fetch=async url=>{
 requests.push(url);
 const name=url.split('/').at(-1),i=primary.indexOf(name);
 assert(i>=0);
 let status=200,value=json[i];
 if(['none','late'].includes(caseName))status=404;
 else if(caseName==='partial'&&i===1)status=404;
 else if(caseName==='gone'&&i===1)status=410;
 else if(caseName==='broken')status=500;
 else if(caseName==='malformed'&&i===0)value={schemaVersion:99};
 if((caseName==='partial'||caseName==='gone')&&i===0)value={schemaVersion:1,objectLevels:{x:'full'}};
 return {ok:status===200,status,json:async()=>value};
};
if(caseName==='broken'||caseName==='malformed'){
 await assert.rejects(import('../NextFloor_LOD_v1.4.0.js'),caseName==='broken'?/HTTP 500/:/schemaVersion/);
 assert.equal(registrations.length,0);
 assert.deepEqual(requests,primary.map(f=>'/local/'+f));
 const v=new View();await v.start();assert(v.started,'native viewer still starts after config failure');
}else{
 const m=await import('../NextFloor_LOD_v1.4.0.js');
 const expected=[...primary];
 assert.deepEqual(requests,expected.map(f=>'/local/'+f));
 assert.deepEqual(registrations,[{id:'NextFloor_LOD',name:'NextFloor_LOD',version:'1.4.0',apiVersion:1}]);
 const l=m.levelFor({type:'bed',id:'x'},{id:'f'},m.createPackIndex([]));
 assert.equal(l,['partial','gone'].includes(caseName)?3:['none','late'].includes(caseName)?1:2);
 assert.equal(typeof window.NextFloorLODStatus,'function');
 assert.equal(typeof window.NextFloorLODPreset,"function");
 assert.equal(typeof window.NextFloorLODExport,"function");
}
console.log('PASS installation case',caseName);
