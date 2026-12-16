import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";

const baseline=process.argv.includes("--baseline");
const bundle=baseline?execFileSync("git",["show","35745b559a12d1c533afd9b879e89c3befa76eca:NextFloor_LOD_v1.0.0.js"]):
 readFileSync(new URL("../NextFloor_LOD_v1.1.0.js",import.meta.url));
const files=new Map([["/",readFileSync(new URL("./index.html",import.meta.url))],
 ["/scene.mjs",readFileSync(new URL("./scene.mjs",import.meta.url))],["/plugin.js",bundle]]);
const host=process.argv.includes("--lan")?"0.0.0.0":"127.0.0.1";
const port=baseline?8100:8110;
createServer((req,res)=>{
 if(!files.has(req.url))return res.writeHead(404).end();
 res.writeHead(200,{"Content-Type":req.url==="/"?"text/html":"text/javascript","Cache-Control":"no-store"});
 res.end(files.get(req.url));
}).listen(port,host,()=>console.log("Benchmark at http://"+host+":"+port));
