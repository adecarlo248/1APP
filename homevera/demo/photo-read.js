import {validDate} from './domain.js';

const EQUIPMENT_FIELDS = ['name','category','manufacturer','model','serial','sku','location','manufactured','purchased','installed','warrantyStart','warrantyEnd'];
const DOCUMENT_FIELDS = ['title','type','equipmentId','vendor','amount','warrantyEnd','notes'];
const MAINTENANCE_FIELDS = ['title','equipmentId','due','provider','cost','notes'];

const clip = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
const labeled = (text, patterns) => {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1] && clip(match[1])) return clip(match[1]);
  }
  return '';
};
export function isoDate(value) {
  const text = clip(value);
  const iso = text.match(/\d{4}-\d{2}-\d{2}/);
  if (iso && validDate(iso[0])) return iso[0];
  const us = text.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  if (us) {
    const next = `${us[3]}-${us[1].padStart(2,'0')}-${us[2].padStart(2,'0')}`;
    if (validDate(next)) return next;
  }
  return '';
}
function labeledDate(text, pattern) {
  const match = text.match(pattern);
  return match ? isoDate(match[1] || match[0]) : '';
}
function addMonths(iso, months) {
  if (!validDate(iso) || !Number.isInteger(months)) return '';
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  const next = date.toISOString().slice(0, 10);
  return validDate(next) ? next : '';
}
function money(value) {
  const text = String(value ?? '').replace(/,/g, '').trim();
  return /^\d+(\.\d{1,2})?$/.test(text) ? text : '';
}
function guessCategory(text) {
  if (/furnace|boiler|heat pump|heater|heating/i.test(text)) return 'Heating';
  if (/air condition|cooling|\ba\/c\b/i.test(text)) return 'Cooling';
  if (/water heater|plumb|faucet|sump/i.test(text)) return 'Plumbing';
  if (/washer|dryer|fridge|refrigerat|dishwasher|range|oven/i.test(text)) return 'Appliance';
  if (/electrical|breaker|panelboard/i.test(text)) return 'Electrical';
  return '';
}
function guessDocumentType(text) {
  if (/warrant/i.test(text)) return 'Warranty';
  if (/invoice/i.test(text)) return 'Invoice';
  if (/receipt/i.test(text)) return 'Receipt';
  if (/manual/i.test(text)) return 'Manual';
  if (/quote|estimate/i.test(text)) return 'Quote';
  if (/insurance/i.test(text)) return 'Insurance';
  if (/permit/i.test(text)) return 'Permit';
  if (/service record|work order/i.test(text)) return 'Service record';
  return '';
}
function guessName(text, manufacturer, model) {
  const explicit = labeled(text, [/(?:EQUIPMENT|APPLIANCE|PRODUCT|ITEM)\s*[:#]\s*([^\n\r]+)/i]);
  if (explicit) return explicit;
  const composed = clip([manufacturer, model].filter(Boolean).join(' '));
  return composed;
}
export function matchEquipmentId(text, equipment = []) {
  const haystack = String(text || '').toLowerCase();
  const hit = equipment.find(item => item?.name && item.name.length > 2 && haystack.includes(item.name.toLowerCase()));
  return hit?.id || '';
}
export function extractPhotoFields(text, kind = 'equipment') {
  const source = String(text || '').replace(/\r/g, '');
  const found = {};
  const keep = (key, value) => {
    const next = clip(value);
    if (!next) return '';
    found[key] = true;
    return next;
  };
  const manufacturer = keep('manufacturer', labeled(source, [/(?:MANUFACTURER|BRAND|MAKE)\s*[:#]\s*([^\n\r]+)/i]));
  const model = keep('model', labeled(source, [/MODEL(?:\s+(?:NO\.?|NUMBER|#))?\s*[:#]\s*([^\n\r]+)/i]));
  const serial = keep('serial', labeled(source, [/SERIAL(?:\s+(?:NO\.?|NUMBER|#))?\s*[:#]\s*([^\n\r]+)/i, /\bS\/?N\s*[:#]\s*([^\n\r]+)/i]));
  const sku = keep('sku', labeled(source, [/SKU\s*[:#]\s*([^\n\r]+)/i]));
  const manufactured = keep('manufactured', labeledDate(source, /(?:MFG(?:\s+DATE)?|MANUFACTURED(?:\s+DATE)?|DATE\s+OF\s+MANUFACTURE)\s*[:#]?\s*([^\n\r]+)/i));
  const purchased = keep('purchased', labeledDate(source, /(?:PURCHASE(?:D)?(?:\s+DATE)?|DATE\s+OF\s+PURCHASE|SOLD\s+ON)\s*[:#]?\s*([^\n\r]+)/i));
  const installed = keep('installed', labeledDate(source, /(?:INSTALL(?:ED|ATION)?(?:\s+DATE)?)\s*[:#]?\s*([^\n\r]+)/i));
  let warrantyStart = keep('warrantyStart', labeledDate(source, /(?:WARRANTY\s+START(?:\s+DATE)?)\s*[:#]?\s*([^\n\r]+)/i));
  let warrantyEnd = keep('warrantyEnd', labeledDate(source, /(?:WARRANTY\s+(?:EXP(?:IRY|IRES|IRATION)|UNTIL|END)|EXPIRES?(?:\s+ON)?)\s*[:#]?\s*([^\n\r]+)/i));
  const length = source.match(/(\d{1,2})\s*(year|yr|month|mo)s?\s+warrant/i) || source.match(/warrant\w*[^\n\r]{0,20}?(\d{1,2})\s*(year|yr|month|mo)/i);
  if (!warrantyEnd && length) {
    const count = Number(length[1]);
    const months = /year|yr/i.test(length[2]) ? count * 12 : count;
    const start = warrantyStart || purchased || installed;
    const end = addMonths(start, months);
    if (end) { warrantyEnd = end; found.warrantyEnd = true; if (!warrantyStart && start) { warrantyStart = start; found.warrantyStart = true; } }
  }
  const amount = keep('amount', money((source.match(/(?:TOTAL|AMOUNT|BALANCE|PRICE)\s*[:#]?\s*\$?\s*([0-9][0-9,]*(?:\.[0-9]{2})?)/i) || [])[1]));
  const vendor = keep('vendor', labeled(source, [/(?:SOLD\s+BY|STORE|VENDOR|MERCHANT|DEALER)\s*[:#]\s*([^\n\r]+)/i]));
  const category = keep('category', guessCategory(source));
  const name = keep('name', guessName(source, manufacturer, model));
  const type = keep('type', guessDocumentType(source));
  const notes = source.trim().slice(0, 1500);
  if (notes) found.notes = true;
  const due = keep('due', purchased || manufactured || warrantyEnd || isoDate(source));
  const titleSource = labeled(source, [/(?:DESCRIPTION|SERVICE|FOR)\s*[:#]\s*([^\n\r]+)/i]) || name;
  const title = keep('title', kind === 'document' && type ? clip(`${type} ${vendor || manufacturer || name}`.trim()) : titleSource);
  const provider = keep('provider', vendor);
  const cost = keep('cost', amount);
  const blank = keys => Object.fromEntries(keys.map(key => [key, '']));
  const values = {name, category, manufacturer, model, serial, sku, location:'', manufactured, purchased, installed, warrantyStart, warrantyEnd, title, type, equipmentId:'', vendor, amount, notes, due, provider, cost};
  const keys = kind === 'document' ? DOCUMENT_FIELDS : kind === 'maintenance' ? MAINTENANCE_FIELDS : EQUIPMENT_FIELDS;
  const fields = {...blank(keys)};
  for (const key of keys) if (values[key]) fields[key] = values[key];
  if (kind === 'equipment' && !fields.category) fields.category = 'Other';
  const meaningful = Object.keys(found).filter(key => found[key] && key !== 'notes' && keys.includes(key));
  return {fields, found, meaningful};
}
export function isSparseRead({text = '', meaningful = [], confidence} = {}) {
  if (!meaningful.length) return true;
  if (String(text).trim().length < 8) return true;
  if (typeof confidence === 'number' && confidence < 30 && meaningful.length < 2) return true;
  return false;
}
export function reviewMessage({sparse = false, pdf = false} = {}) {
  if (pdf) return "Couldn't read the words inside this PDF. The file will be attached when you save. Fill in what you can.";
  if (sparse) return "Couldn't read much from this photo. Fill in what you can.";
  return 'Read from your photo. Check every field. Nothing is saved until you confirm.';
}
