import {config} from "./configuration.mjs";
import {LOG} from "./constants.mjs";
// NextFloor has one shared source/cache, not one per viewer. Limit the
// actual source requests, retaining its promises, parser and cache semantics.
const downloads={active:0,queue:[],status:new Map(),peak:0,started:0,finished:0,retries:0,retryWaiting:0};
function pumpDownloads(){
 while(downloads.active<config.performance.maxConcurrentDownloads&&downloads.queue.length){
  const preferred=downloads.queue.findIndex(j=>!j.state.disposed&&!j.state.disabled&&j.state.wanted.has(j.id));
  const job=downloads.queue.splice(preferred<0?0:preferred,1)[0];
  downloads.active++;downloads.started++;job.attempt++;
  downloads.peak=Math.max(downloads.peak,downloads.active);
  downloads.status.set(job.id,{phase:"loading",at:Date.now(),attempt:job.attempt});
  const finish=(phase,value,error)=>{
   downloads.active--;downloads.finished++;
   if(phase==="failed"&&!job.state.disabled&&!job.state.disposed&&job.attempt<=job.retries){
    // Retry inside the original source promise. NextFloor caches negative
    // results; don't resolve or reject the promise until retry is exhausted.
    // Free the concurrency slot during backoff and rejoin the shared queue.
    downloads.retries++;downloads.retryWaiting++;
    downloads.status.set(job.id,{phase:"retrying",at:Date.now(),attempt:job.attempt});
    const delay=Math.min(30000,job.delay*2**(job.attempt-1));
    setTimeout(()=>{
     downloads.retryWaiting--;
     if(job.state.disabled||job.state.disposed){
      downloads.status.set(job.id,{phase:"failed",at:Date.now(),attempt:job.attempt});
      if(error)job.reject(value);else job.resolve(value);
      return;
     }
     downloads.status.set(job.id,{phase:"queued",at:Date.now(),attempt:job.attempt});
     downloads.queue.push(job);pumpDownloads();
    },delay);
   }else{
    downloads.status.set(job.id,{phase,at:Date.now(),attempt:job.attempt});
    if(phase==="failed")job.state.failed.add(job.id);else job.state.failed.delete(job.id);
    if(error)job.reject(value);else job.resolve(value);
   }
   pumpDownloads();
   if(!job.state.disposed&&!job.state.disabled)reportProgress(job.state);
  };
  Promise.resolve().then(()=>job.source(job.id)).then(
   bytes=>finish(bytes? "received":"failed",bytes,false),
   error=>finish("failed",error,true));
 }
}
export function enqueueDownload(source,id,state){
 if(state.disabled||state.disposed)return Promise.resolve().then(()=>source(id));
 return new Promise((resolve,reject)=>{
  downloads.status.set(id,{phase:"queued",at:Date.now(),attempt:0});
  downloads.queue.push({source,id,state,resolve,reject,attempt:0,retries:config.performance.downloadRetries,delay:config.performance.retryDelayMs});
  pumpDownloads();
 });
}
export function downloadStatus(){
 return {active:downloads.active,queued:downloads.queue.length,max:config.performance.maxConcurrentDownloads,
  peak:downloads.peak,started:downloads.started,finished:downloads.finished,retries:downloads.retries,retryWaiting:downloads.retryWaiting};
}
function progressFor(state){
 const total=state.wanted.size,now=Date.now(),limit=config.lazyLoading.pendingTimeoutSeconds*1000;
 let ready=0,failed=0,delayed=0;
 for(const id of state.wanted){
  if(state.placed.has(id))ready++;
  else{
   const request=downloads.status.get(id);
   if(request?.phase==="failed"||(!request&&state.failed.has(id)))failed++;
   // Waiting for a free download slot is not a slow/failing transfer.
   else if(!["queued","retrying"].includes(request?.phase)&&now-(request?.at??state.requestedAt.get(id)??now)>=limit)delayed++;
  }
 }
 return {total,ready,failed,delayed,pending:total-ready-failed-delayed};
}
export function reportProgress(state){
 state.progress=progressFor(state);
 try{state.onProgress?.(state.progress);}catch(e){console.warn(LOG,"Loading progress",e);}
 if(state.timer){clearTimeout(state.timer);state.timer=null;}
 if(config.lazyLoading.showProgress&&state.progress.pending&&state.onProgress&&!state.disposed&&!state.disabled){
  state.timer=setTimeout(()=>reportProgress(state),1000);
 }
}
