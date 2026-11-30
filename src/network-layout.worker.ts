import { networkLayout } from './network-layout';
self.onmessage = (event:MessageEvent<{ids:string[];edges:{id:string;source:string;target:string}[];focus:string}>) => {
 const {ids,edges,focus}=event.data;
 self.postMessage([...networkLayout(ids,edges,focus)]);
};
