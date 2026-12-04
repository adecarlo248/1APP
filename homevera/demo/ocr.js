import Tesseract from './assets/ocr/tesseract.esm.min.js';
export function parseLabel(text){
 const read=pattern=>(text.match(pattern)?.[1]||'').trim().slice(0,160);
 const date=read(/(?:MFG(?:\s+DATE)?|MANUFACTURED(?:\s+DATE)?)[\s:.#]*([0-9]{4}-[0-9]{2}-[0-9]{2})/i);
 return {name:'Scanned equipment',category:'Other',manufacturer:read(/MANUFACTURER\s*[:#]\s*([^\n\r]+)/i),model:read(/MODEL(?:\s+(?:NO\.?|NUMBER))?\s*[:#]\s*([^\n\r]+)/i),serial:read(/SERIAL(?:\s+(?:NO\.?|NUMBER))?\s*[:#]\s*([^\n\r]+)/i),manufactured:date,sku:'',location:'',purchased:'',installed:'',warrantyStart:'',warrantyEnd:''};
}
export async function readLabel(file,onProgress,signal){
 await validateImage(file,signal);if(signal.aborted)throw Error('Scan cancelled.');
 let worker,timer,finished=false,creation;
 const abort=new Promise((_,reject)=>{signal.addEventListener('abort',()=>reject(Error('Scan cancelled.')),{once:true});timer=setTimeout(()=>reject(Error('Reading took too long. Try a clearer image or enter details manually.')),60000);});
 const recognition=(async()=>{creation=Tesseract.createWorker('eng',1,{workerPath:new URL('./assets/ocr/worker.min.js',import.meta.url).href,corePath:new URL('./assets/ocr/core/',import.meta.url).href,langPath:new URL('./assets/ocr/lang/',import.meta.url).href,gzip:false,workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{},logger:m=>onProgress(m.status,m.progress)});worker=await creation;if(signal.aborted||finished){await worker.terminate();throw Error('Scan cancelled.');}const result=await worker.recognize(file);return {text:result.data.text,confidence:result.data.confidence,fields:parseLabel(result.data.text)};})();
 try{return await Promise.race([recognition,abort]);}finally{finished=true;clearTimeout(timer);recognition.catch(()=>{});const initialized=await creation?.catch(()=>null);await initialized?.terminate();}
}

export function validateImage(file,signal){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error('Scan cancelled.'));return;}
  const worker=new Worker(new URL('./image-check-worker.js',import.meta.url));
  let timer;
  const finish=error=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);worker.terminate();error?reject(error):resolve();};
  const cancel=()=>finish(Error('Scan cancelled.'));
  signal.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>finish(Error('Image decoding timed out.')),10000);
  worker.onmessage=({data})=>finish(data.ok?null:Error(data.error));
  worker.onerror=()=>finish(Error('Unreadable image.'));
  worker.postMessage(file);
 });
}
