export const STORAGE_KEY = 'homevera.prototype.v1';
export const today = () => new Date().toLocaleDateString('en-CA');
export function offsetDate(days, base = today()) { const d = new Date(`${base}T12:00:00`); d.setDate(d.getDate()+days); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
export const uid = () => globalThis.crypto.randomUUID();
export const clean = v => String(v ?? '').trim();
export function validDate(v) { if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(`${v}T12:00:00Z`);return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v; }
export function seed(base = today()) {
 return {version:1,home:null,equipment:[
  {id:'furnace',name:'Basement furnace',category:'Heating',manufacturer:'Northstar Demo',model:'HV-96',serial:'DEMO-24001',sku:'',manufactured:'2019-03-01',purchased:'2019-06-01',installed:'2019-06-05',warrantyStart:'2019-06-01',warrantyEnd:offsetDate(45,base),location:'Utility room'},
  {id:'washer',name:'Laundry washer',category:'Appliance',manufacturer:'Evergreen Demo',model:'EW-400',serial:'DEMO-18002',sku:'',manufactured:'2018-01-01',purchased:'2018-03-01',installed:'2018-03-03',warrantyStart:'2018-03-01',warrantyEnd:offsetDate(-90,base),location:'Laundry room'}
 ],tasks:[
  {id:'filter',title:'Replace furnace filter',equipmentId:'furnace',due:offsetDate(-5,base),status:'open',notes:'Demo schedule. Confirm the interval in the equipment manual.',provider:'',cost:'',completed:''},
  {id:'washer-task',title:'Inspect washer hoses',equipmentId:'washer',due:offsetDate(5,base),status:'open',notes:'Look for visible wear; consult a qualified professional if needed.',provider:'',cost:'',completed:''},
  {id:'smoke',title:'Test smoke alarms',equipmentId:'',due:base,status:'open',notes:'Follow the device manufacturer instructions.',provider:'',cost:'',completed:''}
 ],documents:[{id:'doc-demo',title:'Furnace warranty record',type:'Warranty',equipmentId:'furnace',fileName:'synthetic-warranty.txt',notes:'Synthetic record for demonstration. No actual warranty coverage is represented.',added:base}],history:[]};
}
export const demoHome = () => ({ownerName:'Chris',address:'123 Maple Lane, Demo Town',type:'Detached',year:'2010',area:'1850',bedrooms:'3',bathrooms:'2',floors:'2',basement:'Finished basement',garage:'Attached',heating:'Forced air',cooling:'Central air',water:'Municipal',electrical:'200 A',purchaseDate:'2020-06-15'});
export function emptyState(){return {version:1,home:null,equipment:[],tasks:[],documents:[],history:[],sampleData:false};}
export function greeting(home){const name=clean(home?.ownerName||'').split(/\s+/)[0];return name?`Welcome home, ${name}.`:'Welcome home.';}
const dateErrors = (data,keys,errors) => keys.forEach(k=>{if(data[k] && !validDate(data[k])) errors[k]='Enter a valid date.';});
export function validateHome(d) {
 const e={}; if(clean(d.ownerName).length>80)e.ownerName='Use 80 characters or fewer.';
 if(/[\u0000-\u001f]/.test(String(d.ownerName??'')))e.ownerName='Enter a name without line breaks.';
 if(!clean(d.address))e.address='Enter a home address.';
 if(!['Detached','Semi-detached','Townhouse','Condo','Cottage','Other'].includes(d.type))e.type='Choose a home type.';
 for(const [k,min,max,integer] of [['year',1600,new Date().getFullYear(),true],['area',1,100000,true],['bedrooms',0,100,true],['bathrooms',0,100,false],['floors',1,100,true]]){
  if(d[k] !== '' && d[k] !== undefined && (!Number.isFinite(Number(d[k])) || Number(d[k])<min || Number(d[k])>max || (integer && !Number.isInteger(Number(d[k])))))e[k]=`Enter ${integer?'a whole number':'a number'} from ${min} to ${max}.`;
 }
 dateErrors(d,['purchaseDate'],e); if(d.purchaseDate>today())e.purchaseDate='Purchase date cannot be in the future.';return e;
}
export function validateEquipment(d) {
 const e={};if(!clean(d.name))e.name='Enter an equipment name.';if(!clean(d.category))e.category='Choose a category.';
 dateErrors(d,['manufactured','purchased','installed','warrantyStart','warrantyEnd'],e);
 for(const k of ['manufactured','purchased','installed'])if(d[k]>today())e[k]='This date cannot be in the future.';
 if(d.manufactured && d.installed && d.manufactured>d.installed)e.installed='Installation must follow manufacture.';
 if(d.purchased && d.installed && d.purchased>d.installed)e.installed='Installation must follow purchase.';
 if(d.warrantyStart && d.warrantyEnd && d.warrantyStart>d.warrantyEnd)e.warrantyEnd='Expiry must follow warranty start.';
 return e;
}
export function validateTask(d,state) {const e={};if(!clean(d.title))e.title='Enter a maintenance item.';if(!validDate(d.due))e.due='Choose a valid due date.';if(d.equipmentId && !state.equipment.some(x=>x.id===d.equipmentId))e.equipmentId='Choose existing equipment.';if(d.cost!=='' && (!Number.isFinite(Number(d.cost))||Number(d.cost)<0))e.cost='Enter a nonnegative cost.';return e;}
export const DOCUMENT_TYPES = ['Warranty','Manual','Receipt','Invoice','Quote','Insurance','Permit','Service record','Photo','Other'];
export function validateDocument(d,state) {const e={};if(!clean(d.title))e.title='Enter a record title.';if(!DOCUMENT_TYPES.includes(d.type))e.type='Choose a document type.';if(d.equipmentId&&!state.equipment.some(x=>x.id===d.equipmentId))e.equipmentId='Choose existing equipment.';if(d.amount&&(!Number.isFinite(Number(d.amount))||Number(d.amount)<0))e.amount='Enter a nonnegative amount.';if(d.warrantyEnd&&!validDate(d.warrantyEnd))e.warrantyEnd='Enter a valid date.';return e;}
export function expiringWarranties(state, base=today()) {
 const end=offsetDate(60, base);
 const items=[];
 for(const record of state.equipment||[]) if(record.warrantyEnd>=base && record.warrantyEnd<=end) items.push({id:record.id, kind:'equipment', name:record.name, warrantyEnd:record.warrantyEnd});
 for(const record of state.documents||[]) if(record.warrantyEnd>=base && record.warrantyEnd<=end) items.push({id:record.id, kind:'document', name:record.title, warrantyEnd:record.warrantyEnd});
 return items.sort((a,b)=>a.warrantyEnd.localeCompare(b.warrantyEnd)||a.name.localeCompare(b.name));
}
export function warrantyAlertItems(state) {
 return [...(state.equipment||[]).filter(record=>record.warrantyEnd).map(record=>({id:record.id, name:record.name, warrantyEnd:record.warrantyEnd})), ...(state.documents||[]).filter(record=>record.warrantyEnd).map(record=>({id:record.id, name:record.title, warrantyEnd:record.warrantyEnd}))];
}
export function warranty(e,base=today()) {if(!e.warrantyEnd)return {label:'Not recorded',tone:'neutral'};if(e.warrantyEnd<base)return {label:'Expired',tone:'danger'};if(e.warrantyEnd<=offsetDate(60,base))return {label:'Expires soon',tone:'warning'};return {label:'Active',tone:'good'};}
export function health(state,base=today()) {const overdue=state.tasks.filter(t=>t.status==='open'&&t.due<base);const expired=state.equipment.filter(e=>e.warrantyEnd&&e.warrantyEnd<base);return {score:Math.max(0,100-overdue.length*10-expired.length*5),overdue,expired};}
export function completeTask(state,id,details={},base=today()) {
 const task=state.tasks.find(t=>t.id===id);if(!task)throw Error('Maintenance item not found.');if(task.status==='done')throw Error('This item is already completed.');
 const cost=clean(details.cost??task.cost);if(cost!==''&&(!Number.isFinite(Number(cost))||Number(cost)<0))throw Error('Enter a nonnegative cost.');
 const next=structuredClone(state), t=next.tasks.find(t=>t.id===id);Object.assign(t,{status:'done',completed:base,notes:clean(details.notes??t.notes),provider:clean(details.provider??t.provider),cost});
 next.history.unshift({id:uid(),taskId:id,title:t.title,equipmentId:t.equipmentId,date:base,notes:t.notes,provider:t.provider,cost:t.cost});return next;
}
export function ask(state,question,base=today()) {
 const q=clean(question).toLowerCase();if(!q)return 'Type a question about your demo home.';
 const words=new Set(q.match(/[\p{L}\p{N}-]+/gu)||[]);
 const generic=new Set(['demo','home','equipment','appliance','other','the','a','an']);
 const eq=state.equipment.filter(e=>[e.name,e.manufacturer,e.model,e.category].some(v=>v&&(q.includes(v.toLowerCase())||v.toLowerCase().split(/[^\p{L}\p{N}-]+/u).some(token=>token.length>2&&!generic.has(token)&&words.has(token)))));
 const chosen=eq.length?eq:state.equipment;
 if(/warrant|expir/.test(q))return chosen.length?chosen.map(e=>`${e.name}: ${e.warrantyEnd?`${warranty(e,base).label.toLowerCase()} · recorded expiry ${e.warrantyEnd}`:'no warranty expiry recorded'}.`).join('\n'):'No equipment records yet.';
 if(/maint|overdue|due|task|next|filter/.test(q)) {const tasks=state.tasks.filter(t=>t.status==='open'&&(!eq.length||eq.some(e=>e.id===t.equipmentId))).sort((a,b)=>a.due.localeCompare(b.due));return tasks.length?tasks.map(t=>`${t.title} — ${t.due<base?'overdue since':'due'} ${t.due}.`).join('\n'):'No open maintenance items in your recorded schedule.';}
 if(/health|score/.test(q)){const h=health(state,base);return `Organization score: ${h.score}/100. ${h.overdue.length} overdue task(s), ${h.expired.length} expired recorded warranty/warranties. Formula: 100 − 10 per overdue task − 5 per expired warranty. This is not a safety assessment.`;}
 if(/document|manual|receipt/.test(q))return state.documents.length?state.documents.map(d=>`${d.title} (${d.type}) — ${d.fileId?'file stored locally':'metadata only'}.`).join('\n'):'No document metadata recorded.';
 if(eq.length||/equipment|model|serial/.test(q))return chosen.length?chosen.map(e=>`${e.name}: ${e.manufacturer||'manufacturer unknown'}; model ${e.model||'unknown'}; serial ${e.serial||'unknown'}; location ${e.location||'not recorded'}.`).join('\n'):'No equipment records yet.';
 if(/address|home type|year built|square/.test(q))return state.home?`${state.home.address}. ${state.home.type}; built ${state.home.year||'year unknown'}; ${state.home.area||'unknown'} sq ft.`:'Complete Home Setup first.';
 return 'I do not have that information in this local demo. Try asking about maintenance, equipment, warranties, documents or the home score. I cannot diagnose equipment, browse manuals or contact a service provider.';
}
export function validateState(s){
 if(!s||s.version!==1||!Array.isArray(s.equipment)||!Array.isArray(s.tasks)||!Array.isArray(s.documents)||!Array.isArray(s.history))throw Error('Saved demo format is invalid.');
 if(s.home!==null&&(!s.home||Object.keys(validateHome(s.home)).length))throw Error('Saved home profile is invalid.');
 for(const key of ['equipment','tasks','documents','history']){const ids=new Set();for(const r of s[key]){if(!r||typeof r.id!=='string'||ids.has(r.id))throw Error('Saved record identifiers are invalid.');ids.add(r.id);for(const v of Object.values(r))if(typeof v!=='string')throw Error('Saved record values are invalid.');}}
 if(s.equipment.some(e=>Object.keys(validateEquipment(e)).length)||s.tasks.some(t=>!['open','done'].includes(t.status)||Object.keys(validateTask(t,s)).length)||s.documents.some(d=>Object.keys(validateDocument(d,s)).length))throw Error('Saved records failed validation.');return s;
}
export function load(storage, profile='demo'){const raw=storage.getItem(STORAGE_KEY);if(!raw)return profile==='store'?emptyState():seed();return validateState(JSON.parse(raw));}
export function save(storage,state){validateState(state);storage.setItem(STORAGE_KEY,JSON.stringify(state));}
