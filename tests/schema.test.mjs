import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {configure,defaultGeometry,defaultConfiguration} from "../NextFloor_LOD_v1.0.0.js";
import {configure as modularConfigure} from "../src/configuration.mjs";
import {CONFIG_SCHEMA,GEOMETRY_SCHEMA,validateConfiguration} from "../src/schemas.mjs";
const read=path=>JSON.parse(readFileSync(new URL("../"+path,import.meta.url),"utf8"));
for(const [name,schema] of [["config",CONFIG_SCHEMA],["geometry",GEOMETRY_SCHEMA]])assert.deepEqual(read("schemas/NextFloor_LOD."+name+".schema.json"),schema);
validateConfiguration(defaultConfiguration(),defaultGeometry());
const c=read("NextFloor_LOD.config.example.json"),g=read("NextFloor_LOD.geometry.example.json");
assert.deepEqual(configure(c,g),modularConfigure(c,g));
for(const [bad,pattern] of [
 [{schemaVersion:1,performance:{downloadRetries:4}},/downloadRetries/],
 [{schemaVersion:1,performance:{downloadRetries:1.5}},/downloadRetries/],
 [{schemaVersion:1,lazyLoading:{showProgres:true}},/showProgres/],
 [{schemaVersion:1,compatibility:{allowUntestedVersion:"true"}},/allowUntestedVersion/],
 [{schemaVersion:1,levelRules:[{idPattern:"[",level:"details"}]},/regular expression/],
 [{schemaVersion:1,meshReplacements:[{id:"x"}]},/missing mesh/]
])assert.throws(()=>configure(bad),pattern);
for(const box of [[0,0,0,1,0,1,"#000000"],[0,0,1,1,0,1,"red"],[0,0,1,1,0,1,"#000000",2]])assert.throws(()=>configure(defaultConfiguration(),{schemaVersion:1,geometries:{some:[box]}}),/geometry.geometries.some/);
console.log("PASS editor schema parity, modular build equivalence, strict validation");
