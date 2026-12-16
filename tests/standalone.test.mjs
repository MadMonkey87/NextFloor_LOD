import assert from 'node:assert/strict';
import {configure,defaultConfiguration,defaultGeometry,createPackIndex,levelFor,autoLevel,representation,simplifiedParts,languageFor} from '../NextFloor_LOD_v1.3.0.js';
let c=configure();
assert.equal(c.classification,'auto');
assert.equal(c.language,'auto');
assert.deepEqual(c.performance,{maxConcurrentDownloads:4,rebuildBatchMs:70,downloadRetries:1,retryDelayMs:500});
const floor={id:'test_floor'};
const pack={id:'demo.public',name:'Demo',publisher:'Demo',items:[
 {id:'oak_table',name:{en:'Dining table'},size:[1.5,.8,.75],mesh:'oak_table',parts:[{shape:'box',x:0,z:0,w:1,d:1,y:.95,h:.05}]},
 {id:'unknown_x',name:{en:'Unknown object'},size:[1,1,1],mesh:'x_unknown',parts:[]},
 {id:'ev_with_sofa_name',name:{en:'Sofa'},size:[2,4,1.5],vehicle:true,mesh:'ev',parts:[]},
 {id:'thing',name:{en:'Bed'},size:[.5,.5,.5],light:{},parts:[]},
 {id:'arbitrary_opening',name:{en:'Custom opening'},hole:true,parts:[]},
 {id:'mirror_cabinet',name:{en:'Mirror cabinet'},light:{},parts:[]},
]};
const index=createPackIndex([pack]);
const item=(type,extra={})=>({id:'demo',type,x:0,z:0,w:1,d:1,h:1,rotation:0,mount_y:0,...extra});
const fixtures=[
 ['kitchen',0],['bathroom_not_a_type',2],['stairs',0],['wc',0],['stairwell',0],['parking',0],
 ['bed',1],['desk',1],['office_chair',1],['shelf',1],['tv_board',1],['lamp_spot',2],['washer',2],
 ['pack:demo.public:oak_table',1],['pack:demo.public:unknown_x',2],
 ['pack:demo.public:ev_with_sofa_name',2],['pack:demo.public:arbitrary_opening',0],
 ['pack:demo.public:mirror_cabinet',0],

];
for(const [type,want] of fixtures) assert.equal(levelFor(item(type),floor,index),want,type);
const own=(mesh,extra={})=>item('own_model',{mesh,...extra});
for(const [mesh,want] of [['camera_wall_v3',2],['mystery_model',2],['sink_v2',0],['table_lamp',2],['garage_shelf',1],['floor_lamp',2],['television',2]]) assert.equal(levelFor(own(mesh),floor,index),want,mesh);
assert.equal(levelFor(own('unknown',{id:'room_kitchen_example_device'}),floor,index),2);
assert.equal(representation(item('pack:demo.public:oak_table'),floor,index,'furniture'),'pack','native pack parts reused');
assert.equal(representation(item('pack:demo.public:oak_table'),floor,index,'full'),'original');
assert.equal(representation(own('rustic_table'),floor,index,'floorplan'),'hide');
assert.equal(representation(own('rustic_table'),floor,index,'furniture'),'boxes');
assert.equal(simplifiedParts(own('rustic_table')).length,1);
assert.equal(representation(item('desk'),floor,index,'furniture'),'native');
assert.equal(representation(own('thing'),floor,index,'full'),'original');
assert.equal(configure({schemaVersion:1,objectLevels:{demo:'full'}}).classification,'auto');
assert.equal(levelFor(item('bed'),floor,index),3);
assert.equal(levelFor(item('stairs'),floor,index),0,'real stairs cannot be hidden');
assert.equal(levelFor(item('pack:demo.public:arbitrary_opening'),floor,index),0,'hole cannot be hidden');
configure({schemaVersion:1,language:'en',typeLevels:{'pack:demo.public:oak_table':'details'},meshLevels:{rustic_table:'floorplan'}});
assert.equal(levelFor(item('pack:demo.public:oak_table'),floor,index),2);
assert.equal(levelFor(own('rustic_table'),floor,index),0);
assert.equal(languageFor({hass:{language:'de'}}),'en');
configure({schemaVersion:1,language:'de'});assert.equal(languageFor({hass:{language:'en'}}),'de');
configure();assert.equal(languageFor({hass:{language:'de-CH'}}),'de');assert.equal(languageFor({hass:{language:'fr-CH'}}),'en');
assert.throws(()=>configure({schemaVersion:1,language:'fr'}),/config.language/);
assert.throws(()=>configure({schemaVersion:1,objectLevels:{demo:'invalid'}}),/config.objectLevels/);
assert.throws(()=>configure({schemaVersion:1,fallbackRules:[{geometry:'missing'}]}),/Unknown LOD geometry/);
assert.throws(()=>configure({schemaVersion:1,classification:'invalid'}),/config.classification/);
console.log('PASS standalone defaults, generic native and pack classification, fallback, overrides, compatibility invariants, language');
