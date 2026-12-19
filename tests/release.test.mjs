import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";

const root=new URL("../",import.meta.url);
const read=name=>readFileSync(new URL(name,root),"utf8");
const {version}=JSON.parse(read("package.json"));
const filename="NextFloor_LOD_v"+version+".js";

test("one standalone build matches the package, runtime symbols and release instructions",async()=>{
 assert.deepEqual(readdirSync(root).filter(name=>/^NextFloor_LOD_v.*\.js$/.test(name)),[filename]);
 const source=read(filename);
 assert(source.startsWith("/**\n * NextFloor_LOD v"+version+" "));
 assert(!/^import\s/m.test(source));
 const runtime=await import(new URL(filename,root));
 assert.equal(runtime.LOG,"[NextFloor_LOD v"+version+"]");
 for(const key of ["VIEW","PANEL","START"]){
  assert.equal(Symbol.keyFor(runtime[key]),"nextfloor.lod.v"+version+"."+key.toLowerCase());
 }
 assert.equal(runtime.ALIAS,"nextfloor.lod.runtime.v"+version.replaceAll(".",""));
 for(const name of ["README.md","TESTING.md",".github/workflows/test.yml"]){
  assert(read(name).includes(filename),name);
 }
 assert(read("CHANGELOG.md").includes("## "+version+" "));
});

test("documented JSON examples validate with the standalone plugin",async()=>{
 const {configure,defaultConfiguration}=await import(new URL(filename,root));
 const examples=[...read("README.md").matchAll(/```json\n([\s\S]*?)\n```/g)];
 assert(examples.length>0);
 for(const [,text] of examples){
  const value=JSON.parse(text);
  if(value.geometries)configure(defaultConfiguration(),value);
  else configure(value);
 }
});
