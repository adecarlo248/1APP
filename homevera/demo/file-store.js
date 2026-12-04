// Binary files stay in this browser's IndexedDB. No server upload occurs.
const DB='homevera-local-files-v1',STORE='files';
export const MAX_FILE_BYTES=10*1024*1024;
export const FILE_TYPES=new Set(['application/pdf','image/png','image/jpeg','image/webp','text/plain']);
const MIME={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',txt:'text/plain'};
export function validateFile(file){if(!file)return '';const expected=MIME[file.name.split('.').pop().toLowerCase()];if(!expected||(file.type&&file.type!==expected))return 'Choose a PDF, PNG, JPEG, WebP or plain-text demo file with a matching extension.';if(!file.size)return 'The selected file is empty.';if(file.size>MAX_FILE_BYTES)return 'Choose a file no larger than 10 MB.';return '';}
async function normalizedFile(file){const error=validateFile(file);if(error)throw Error(error);const type=MIME[file.name.split('.').pop().toLowerCase()],b=new Uint8Array(await file.slice(0,1024).arrayBuffer()),text=new TextDecoder().decode(b);const valid=type==='application/pdf'?text.startsWith('%PDF-'):type==='image/png'?b[0]===137&&text.slice(1,4)==='PNG':type==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255:type==='image/webp'?text.startsWith('RIFF')&&text.slice(8,12)==='WEBP':!b.includes(0);if(!valid)throw Error('File contents do not match the selected file type.');return new File([file],file.name,{type});}
function open(){return new Promise((resolve,reject)=>{let failed=false;const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>{if(failed)r.result.close();else resolve(r.result);};r.onerror=()=>{failed=true;reject(Error('Local file storage is unavailable.'));};r.onblocked=()=>{failed=true;reject(Error('Close other AuraDome tabs and try again.'));};});}
async function transact(mode,operation){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode);let result;const request=operation(tx.objectStore(STORE));if(request)request.onsuccess=()=>{result=request.result;};tx.oncomplete=()=>{db.close();resolve(result);};tx.onerror=()=>{db.close();reject(Error('Unable to access local file storage. Check available browser space.'));};tx.onabort=tx.onerror;});}
export async function putFile(id,file){const f=await normalizedFile(file);await transact('readwrite',s=>s.put({blob:f,name:f.name,type:f.type,size:f.size},id));return {name:f.name,type:f.type,size:f.size};}
export const getFile=id=>transact('readonly',s=>s.get(id));
export const removeFile=id=>transact('readwrite',s=>s.delete(id));
export const clearFiles=()=>transact('readwrite',s=>s.clear());
export const listFileIds=()=>transact('readonly',s=>s.getAllKeys());
