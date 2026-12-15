import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
for(const name of ["none","new","partial","gone","broken","malformed","late"]){
 execFileSync(process.execPath,[fileURLToPath(new URL("./install-case.mjs",import.meta.url)),name],{stdio:"inherit"});
}
