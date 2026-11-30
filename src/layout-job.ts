/** Own one worker job. Cancellation also rejects already-queued callbacks. */
export function layoutJob<T>(create:()=>Worker,input:unknown,done:(value:T)=>void,fail:(error:unknown)=>void):()=>void {
  let worker:Worker|undefined;
  let active=true;
  const stop=()=>{active=false;if(worker){worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate();}};
  const reject=(error:unknown)=>{if(!active)return;stop();fail(error);};
  try {
    worker=create();
    worker.onmessage=(event:MessageEvent<T>)=>{if(!active)return;stop();done(event.data);};
    worker.onerror=reject;
    worker.onmessageerror=reject;
    worker.postMessage(input);
  } catch(error) {reject(error);}
  return stop;
}
