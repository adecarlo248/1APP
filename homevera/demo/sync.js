import {validateHome, validateEquipment, validateTask, validateDocument, validateState} from './domain.js';

export const CLOUD_META_KEY = 'homevera.cloud.v1';
const COLLECTIONS = [
  ['equipment', 'equipment', validateEquipment],
  ['tasks', 'maintenance', validateTask],
  ['documents', 'documents', validateDocument]
];

export function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

export function isSampleState(state, profile = 'store') {
  return profile === 'demo' || state?.sampleData === true;
}

export function emptyMeta() {
  return {consent: '', homeId: '', touched: {}, deleted: {}};
}

function stringMap(value) {
  const out = {};
  for (const [key, stamp] of Object.entries(value || {})) if (typeof stamp === 'string') out[key] = stamp;
  return out;
}

export function normalizeMeta(meta) {
  return {
    consent: meta?.consent === 'upload' || meta?.consent === 'local-only' ? meta.consent : '',
    homeId: isUuid(meta?.homeId) ? meta.homeId : '',
    touched: stringMap(meta?.touched),
    deleted: stringMap(meta?.deleted)
  };
}

function fileIds(state) {
  const ids = new Set();
  for (const row of state?.equipment || []) if (row?.photoId) ids.add(row.photoId);
  for (const row of state?.documents || []) if (row?.fileId) ids.add(row.fileId);
  return ids;
}

export function noteLocalEdits(previous, next, meta, now) {
  const base = normalizeMeta(meta);
  if (isSampleState(next) || isSampleState(previous)) return base;
  const touched = {...base.touched};
  const deleted = {...base.deleted};
  const beforeHome = JSON.stringify(previous?.home ?? null);
  const afterHome = JSON.stringify(next?.home ?? null);
  const beforeHistory = JSON.stringify(previous?.history ?? []);
  const afterHistory = JSON.stringify(next?.history ?? []);
  if (beforeHome !== afterHome || beforeHistory !== afterHistory) touched.home = now;
  if (previous?.home && !next?.home) deleted.home = now;
  if (next?.home) delete deleted.home;
  for (const [key] of COLLECTIONS) {
    const before = new Map((previous?.[key] || []).map(row => [row.id, JSON.stringify(row)]));
    const after = new Map((next?.[key] || []).map(row => [row.id, row]));
    for (const [id, row] of after) {
      if (before.get(id) !== JSON.stringify(row)) touched[`${key}:${id}`] = now;
      delete deleted[`${key}:${id}`];
    }
    for (const id of before.keys()) if (!after.has(id)) deleted[`${key}:${id}`] = now;
  }
  const beforeFiles = fileIds(previous);
  const afterFiles = fileIds(next);
  for (const id of beforeFiles) if (!afterFiles.has(id)) deleted[`file:${id}`] = now;
  for (const id of afterFiles) delete deleted[`file:${id}`];
  return {...base, touched, deleted};
}

function allStrings(row) {
  return row && typeof row === 'object' && Object.values(row).every(value => typeof value === 'string');
}

function validHistory(row) {
  return allStrings(row) && isUuid(row.id) && ['taskId', 'title', 'equipmentId', 'date', 'notes', 'provider', 'cost'].every(key => typeof row[key] === 'string');
}

function homeFields(profile, address) {
  const home = {...(profile || {}), address: address ?? profile?.address ?? ''};
  delete home.history;
  return home;
}

function mergeCollection({key, localRows, remoteRows, meta, validate, state}) {
  const localById = new Map((localRows || []).filter(row => isUuid(row?.id)).map(row => [row.id, row]));
  const remoteById = new Map((remoteRows || []).filter(row => isUuid(row?.id)).map(row => [row.id, row]));
  const tombstones = Object.keys(meta.deleted).filter(name => name.startsWith(`${key}:`)).map(name => name.slice(key.length + 1));
  const ids = new Set([...localById.keys(), ...remoteById.keys(), ...tombstones]);
  const next = (localRows || []).filter(row => row && !isUuid(row.id));
  const upserts = [];
  const skipped = [];
  for (const id of ids) {
    if (!isUuid(id)) continue;
    const local = localById.get(id);
    const remote = remoteById.get(id);
    const deletedAt = meta.deleted[`${key}:${id}`] || '';
    const editedAt = meta.touched[`${key}:${id}`] || '';
    const localAt = deletedAt && deletedAt >= editedAt ? deletedAt : editedAt;
    const localIsDelete = Boolean(deletedAt) && deletedAt >= editedAt;
    const remoteDeletedAt = remote?.deleted_at || '';
    const remoteEditedAt = remote?.updated_at || '';
    const remoteIsDelete = Boolean(remoteDeletedAt) && remoteDeletedAt >= remoteEditedAt;
    const remoteAt = remoteIsDelete ? remoteDeletedAt : remoteEditedAt;
    if (localIsDelete && (!remote || deletedAt >= remoteAt)) {
      if (remote && remoteDeletedAt < deletedAt) upserts.push({id, body: remote.body || {}, updated_at: deletedAt, deleted_at: deletedAt});
      continue;
    }
    if (remoteIsDelete && remoteDeletedAt >= localAt) continue;
    if (remote && !remoteIsDelete && remoteAt > localAt) {
      const body = {...(remote.body || {}), id};
      if (allStrings(body) && Object.keys(validate(body, state)).length === 0) {
        next.push(body);
        continue;
      }
      skipped.push(id);
    }
    if (local) {
      next.push(local);
      if (!remote || localAt > remoteAt) upserts.push({id, body: local, updated_at: localAt || remoteEditedAt, deleted_at: null});
    }
  }
  return {next, upserts, skipped};
}

function mergeHome(local, remoteHome, meta, now) {
  const deletedAt = meta.deleted.home || '';
  const editedAt = meta.touched.home || '';
  const localAt = deletedAt && deletedAt >= editedAt ? deletedAt : editedAt;
  const remoteDeletedAt = remoteHome?.deleted_at || '';
  const remoteEditedAt = remoteHome?.updated_at || '';
  if (deletedAt && deletedAt >= editedAt && (!remoteHome || deletedAt >= (remoteDeletedAt || remoteEditedAt))) {
    return {
      home: null,
      history: [],
      upsert: remoteHome && remoteDeletedAt < deletedAt ? {id: remoteHome.id, address: remoteHome.address || '', profile: remoteHome.profile || {}, updated_at: deletedAt, deleted_at: deletedAt} : null
    };
  }
  if (remoteDeletedAt && remoteDeletedAt >= localAt) return {home: null, history: [], upsert: null};
  if (remoteHome && !remoteDeletedAt && remoteEditedAt > localAt) {
    const home = homeFields(remoteHome.profile, remoteHome.address);
    if (!allStrings(home) || Object.keys(validateHome(home)).length) return {home: local.home, history: local.history || [], upsert: null, skipped: true};
    const history = Array.isArray(remoteHome.profile?.history) ? remoteHome.profile.history.filter(validHistory) : (local.history || []);
    return {home, history, upsert: null};
  }
  if (!local.home) return {home: null, history: local.history || [], upsert: null};
  return {
    home: local.home,
    history: local.history || [],
    upsert: {
      id: remoteHome?.id || meta.homeId,
      address: local.home.address,
      profile: {...local.home, history: local.history || []},
      updated_at: localAt || now,
      deleted_at: null
    }
  };
}

function planFiles(local, remoteFiles, meta, homeId, userId) {
  const remote = new Map((remoteFiles || []).filter(file => isUuid(file?.id)).map(file => [file.id, file]));
  const files = [];
  const seen = new Set();
  const locals = [];
  for (const row of local.equipment || []) if (row?.photoId) locals.push({id: row.photoId, mime: 'image/jpeg'});
  for (const row of local.documents || []) if (row?.fileId) locals.push({id: row.fileId, mime: row.mime || 'application/octet-stream'});
  for (const file of locals) {
    if (!isUuid(file.id) || seen.has(file.id)) continue;
    seen.add(file.id);
    const existing = remote.get(file.id);
    if (existing && !existing.deleted_at) continue;
    files.push({id: file.id, storage_path: `${userId}/${homeId}/${file.id}`, mime: file.mime, upload: true, deleted_at: null, updated_at: meta.touched[`file:${file.id}`] || ''});
  }
  for (const [key, at] of Object.entries(meta.deleted)) {
    if (!key.startsWith('file:')) continue;
    const id = key.slice(5);
    if (!isUuid(id)) continue;
    const existing = remote.get(id);
    if (existing?.deleted_at && existing.deleted_at >= at) continue;
    files.push({id, storage_path: existing?.storage_path || `${userId}/${homeId}/${id}`, mime: existing?.mime || 'application/octet-stream', upload: false, deleted_at: at, updated_at: at});
  }
  return files;
}

function emptyRemote(remote) {
  return !remote?.home && !(remote?.equipment || []).length && !(remote?.maintenance || []).length && !(remote?.documents || []).length;
}

function locallyEmpty(local) {
  return !local?.home && !(local?.equipment || []).length && !(local?.tasks || []).length && !(local?.documents || []).length;
}

export function planSync({local, remote = {}, meta, profile = 'store', consent = '', now, userId, homeId, email = ''}) {
  const base = normalizeMeta({...meta, consent: consent || meta?.consent, homeId: homeId || meta?.homeId});
  if (!isUuid(userId)) return {status: 'signed-out', reason: 'user', state: local, meta: base, profileRow: null, home: null, equipment: [], maintenance: [], documents: [], files: [], skipped: []};
  if (isSampleState(local, profile)) return {status: 'skip', reason: 'sample', state: local, meta: base, profileRow: null, home: null, equipment: [], maintenance: [], documents: [], files: [], skipped: []};
  const chosenHomeId = isUuid(remote?.home?.id) ? remote.home.id : (base.homeId || (isUuid(homeId) ? homeId : ''));
  const nextMeta = {...base, homeId: chosenHomeId};
  if (base.consent !== 'upload' && !locallyEmpty(local)) {
    return {status: 'wait', reason: base.consent || 'pending', state: local, meta: nextMeta, profileRow: null, home: null, equipment: [], maintenance: [], documents: [], files: [], skipped: []};
  }
  if (base.consent !== 'upload' && locallyEmpty(local) && emptyRemote(remote)) {
    return {status: 'idle', reason: 'empty', state: local, meta: nextMeta, profileRow: null, home: null, equipment: [], maintenance: [], documents: [], files: [], skipped: []};
  }
  const home = mergeHome(local, remote.home || null, nextMeta, now);
  const draft = {version: 1, home: home.home, equipment: [], tasks: [], documents: [], history: home.history || [], sampleData: false};
  const skipped = home.skipped ? ['home'] : [];
  const tables = {};
  for (const [key, table, validate] of COLLECTIONS) {
    const merged = mergeCollection({
      key,
      localRows: local[key],
      remoteRows: remote[key === 'tasks' ? 'maintenance' : key],
      meta: nextMeta,
      validate,
      state: draft
    });
    draft[key] = merged.next;
    tables[table] = merged.upserts.map(row => ({...row, home_id: chosenHomeId, updated_at: row.updated_at || now}));
    skipped.push(...merged.skipped.map(id => `${key}:${id}`));
  }
  let state = local;
  try {
    state = validateState(draft);
  } catch {
    return {status: 'invalid', reason: 'remote', state: local, meta: nextMeta, profileRow: null, home: null, equipment: [], maintenance: [], documents: [], files: [], skipped};
  }
  const pushing = base.consent === 'upload';
  const homeUpsert = pushing && home.upsert?.id ? {...home.upsert, owner_id: userId, id: home.upsert.id || chosenHomeId} : null;
  if (homeUpsert && !homeUpsert.updated_at) homeUpsert.updated_at = now;
  const files = pushing ? planFiles(state, remote.files, nextMeta, chosenHomeId, userId).map(file => ({...file, updated_at: file.updated_at || now})) : [];
  const profileRow = pushing ? {id: userId, email, display_name: state.home?.ownerName || ''} : null;
  const status = pushing ? 'push' : 'restore';
  return {
    status,
    reason: status,
    state,
    meta: {...nextMeta, homeId: chosenHomeId || homeUpsert?.id || ''},
    profileRow,
    home: homeUpsert,
    equipment: pushing ? tables.equipment : [],
    maintenance: pushing ? tables.maintenance : [],
    documents: pushing ? tables.documents : [],
    files,
    skipped
  };
}
