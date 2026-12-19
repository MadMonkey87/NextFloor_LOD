import test from "node:test";
import assert from "node:assert/strict";
import {editRules,checkGeometry,readGeometry} from "../src/editor-rules.mjs";
import {configure} from "../src/configuration.mjs";
import {simplifiedParts,choose} from "../src/classification.mjs";

const base={schemaVersion:1,objectLevels:{demo:"details"}};
const item={id:"demo",type:"sample",mesh:"original",x:0,z:0,w:1,h:1,d:1,mount_y:0};
test("ordered fallbacks use the first match and preserve unrelated settings",()=>{
 const first=editRules(base,"fallbackRules",0,"save",{color:"#112233"});
 const next=editRules(first,"fallbackRules",1,"save",{idPattern:"^demo$",color:"#abcdef"});
 configure(next);
 assert.equal(simplifiedParts(item)[0].color,"#112233");
 const moved=editRules(next,"fallbackRules",1,"up");
 configure(moved);
 assert.equal(simplifiedParts(item)[0].color,"#abcdef");
 assert.deepEqual(editRules(moved,"fallbackRules",0,"down"),next);
 assert.deepEqual(editRules(moved,"fallbackRules",0,"remove"),first);
 assert.equal(base.fallbackRules,undefined);
});
test("replacement edits validate before commit and preserve explicit null",()=>{
 const group="meshReplacements";
 const draft=editRules(base,group,0,"save",{mesh:"simple"});
 const rule={floor:"ground",mesh:"small",color:null,excludeIdPattern:"^skip"};
 const edited=editRules(draft,group,0,"save",rule);
 configure(JSON.parse(JSON.stringify(edited)));
 const result=choose(item,{id:"ground"},{items:new Map(),meshItems:new Map()},"details");
 assert.equal(result.replacement.mesh,"small");
 assert.equal(result.replacement.color,null);
 for(const invalid of [{},{mesh:"test",idPattern:"["},{mesh:"test",color:"red"}])
  assert.throws(()=>editRules(draft,group,0,"save",invalid));
 assert.deepEqual(draft[group],[{mesh:"simple"}]);
});
test("optional geometry file validates references and box dimensions",()=>{
 const draft=editRules(base,"fallbackRules",0,"save",{geometry:"block"});
 checkGeometry(draft,null);
 assert.throws(()=>checkGeometry(draft,{schemaVersion:1,geometries:{}}),/Unknown LOD geometry/);
 const json='{"schemaVersion":1,"geometries":{"block":[[0,0,1,1,0,1,"#112233"]]}}';
 checkGeometry(draft,readGeometry(json));
 assert.throws(()=>readGeometry(json.replace("1,1,0","0,1,0")),/range/);
});
test("a failed geometry import blocks export until cleared or replaced",()=>{
 const error=new Error("Invalid geometry file");
 assert.throws(()=>checkGeometry(base,error),/Invalid geometry file/);
 assert.throws(()=>checkGeometry({...base,devicePresets:{phone:"missing"}},null),/unknown preset/);
 checkGeometry(base,null);
 checkGeometry(base,readGeometry('{"schemaVersion":1,"geometries":{}}'));
});
