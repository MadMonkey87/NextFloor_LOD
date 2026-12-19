import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {assign,checkedConfig,targets,setObjectPolicy} from "../src/assignments.mjs";

test("assignment edits preserve imported rules and settings",()=>{
 const original=checkedConfig(JSON.parse(readFileSync(new URL("../NextFloor_LOD.config.example.json",import.meta.url))));
 for(const group of Object.keys(targets)){
  const added=assign(original,group,"__proto__","details");
  const edited=assign(added,group,"__proto__","full");
  assert.equal(JSON.parse(JSON.stringify(edited))[group].__proto__,"full");
  assert.equal(added[group].__proto__,"details");
  assert.deepEqual(assign(edited,group,"__proto__",null),{...original,[group]:original[group]??{}});
 }
});

test("invalid imports and assignments leave the draft unchanged",()=>{
 const draft={schemaVersion:1};
 assert.throws(()=>checkedConfig({...draft,levelRules:[{level:"full",idPattern:"["}]}),/regular expression/);
 assert.throws(()=>assign(draft,"typeLevels","desk","invalid"),/expected one of/);
 assert.throws(()=>assign(draft,"meshLevels"," ","full"),/name or ID/);
 assert.deepEqual(draft,{schemaVersion:1});
});

test("object policies retain global settings and validate overrides",()=>{
 const draft={schemaVersion:1,adaptive:{enabled:false,profile:"mobile"}};
 const edited=setObjectPolicy(draft,"__proto__",{detailPixels:32,detailHoldMs:0});
 assert.equal(edited.adaptive.objects.__proto__.detailHoldMs,0);
 assert.equal(edited.adaptive.enabled,false);
 assert.equal(edited.adaptive.profile,"mobile");
 assert.deepEqual(setObjectPolicy(edited,"__proto__",null).adaptive.objects,{});
 for(const bad of [{detailPixels:7},{detailPixels:4097},{detailHoldMs:60001},{enabled:1},{idleMs:1}])
  assert.throws(()=>setObjectPolicy(draft,"demo",bad));
 assert.equal(draft.adaptive.objects,undefined);
});
