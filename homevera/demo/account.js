import {releaseConfig} from './release-config.js';
import {isCloudSyncEnabled} from './cloud-config.js';
import {deleteAuthUser, refreshSession, userHeaders} from './account-auth.js';
import {isUuid, planSync} from './sync.js';

const FILE_LIMIT = 10 * 1024 * 1024;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
}

export function accountScreen({enabled, email = '', sample = false, consent = ''}) {
  if (!enabled) {
    return {mode: 'hidden', heading: '', subtitle: '', body: '', points: []};
  }
  if (!email) {
    return {
      mode: 'signed-out',
      heading: 'Account',
      subtitle: 'Sign in',
      body: 'Sign in with an email magic link, Sign in with Apple, or Google. AuraDome does not offer a password.',
      points: []
    };
  }
  let body = 'Choose whether to back up the home already on this device. Declining leaves it on this device only.';
  if (sample) body = 'This sample home is not uploaded.';
  else if (consent === 'upload') body = 'This home is set to back up when you are online.';
  else if (consent === 'local-only') body = 'This home stays on this device.';
  return {mode: 'signed-in', heading: 'Account', subtitle: email, body, points: [], sample, consent};
}

export function accountMarkup(model) {
  const points = (model.points || []).map(point => `<p>${esc(point)}</p>`).join('');
  const back = '<p><a class="text-link" href="#setup">Back</a></p>';
  const deletion = '<p><a href="delete.html">Delete an account from the web</a></p>';
  if (model.mode === 'hidden') return '';
  if (model.mode === 'signed-out') {
    return `<section class="card" id="account"><h2>${esc(model.heading)}</h2><p>${esc(model.body)}</p><form id="account-magic" novalidate><label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" maxlength="200" required><small class="field-error" data-error="email"></small></label><button class="button" type="submit">Email me a sign-in link</button></form><div class="form-actions"><button class="button secondary" type="button" data-action="sign-in-apple">Sign in with Apple</button><button class="button secondary" type="button" data-action="sign-in-google">Sign in with Google</button></div>${deletion}${back}</section>`;
  }
  const consent = model.sample || model.consent === 'upload' ? '' : `<div class="form-actions"><button class="button" type="button" data-action="consent-upload">Back up this home</button><button class="button secondary" type="button" data-action="consent-local">Keep it on this device</button></div>`;
  const backup = model.consent === 'upload' && !model.sample ? '<p><button class="button secondary" type="button" data-action="consent-local">Stop backing up this home</button></p>' : '';
  return `<section class="card" id="account"><h2>${esc(model.heading)}</h2><p>${esc(model.subtitle)}</p><p>${esc(model.body)}</p>${consent}${backup}<p>Deleting the account removes the home stored for it. Records that were never uploaded stay on this device until you erase them here. Deleting the account does not cancel AuraDome Premium.</p><button class="text-button" type="button" data-action="delete-account">Delete account</button><button class="button secondary" type="button" data-action="sign-out">Sign out</button>${deletion}${back}</section>`;
}

export function deletionPageModel(config = releaseConfig) {
  return {
    enabled: isCloudSyncEnabled(config),
    heading: 'Delete your AuraDome account',
    publisher: config.publisherName,
    email: config.supportEmail,
    steps: [
      'Open AuraDome, go to More, then Account, then Delete account, and confirm.',
      'Deleting the app does not delete the account. It also does not cancel AuraDome Premium. Cancel that in Google Play or the App Store.',
      'If the app is already gone, request deletion from this page. The request goes to support, who delete the account and the home stored for it.'
    ]
  };
}

async function readJson(response) {
  const text = await response.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return {message: text.slice(0, 300)}; }
}

async function rest(fetchImpl, cloud, token, path, options = {}) {
  const response = await fetchImpl(new URL(path, cloud.supabaseUrl), {
    ...options,
    headers: {...userHeaders(cloud, token), ...(options.headers || {})}
  });
  const body = await readJson(response);
  if (!response.ok) throw Object.assign(Error('Cloud request failed'), {status: response.status, body});
  return body;
}

function rows(value) {
  return Array.isArray(value) ? value : [];
}

export async function pullRemote({config, fetchImpl, session}) {
  const cloud = {enabled: true, supabaseUrl: config.supabaseUrl, supabaseAnonKey: config.supabaseAnonKey};
  const token = session.accessToken;
  const homes = rows(await rest(fetchImpl, cloud, token, '/rest/v1/homes?select=id,address,profile,updated_at,deleted_at&limit=1'));
  const home = homes[0] || null;
  if (!home?.id) return {home: null, equipment: [], maintenance: [], documents: [], files: []};
  const filter = `home_id=eq.${home.id}&select=id,body,updated_at,deleted_at`;
  const [equipment, maintenance, documents, files] = await Promise.all([
    rest(fetchImpl, cloud, token, `/rest/v1/equipment?${filter}`),
    rest(fetchImpl, cloud, token, `/rest/v1/maintenance?${filter}`),
    rest(fetchImpl, cloud, token, `/rest/v1/documents?${filter}`),
    rest(fetchImpl, cloud, token, `/rest/v1/files?home_id=eq.${home.id}&select=id,storage_path,mime,byte_size,updated_at,deleted_at`)
  ]);
  return {home, equipment: rows(equipment), maintenance: rows(maintenance), documents: rows(documents), files: rows(files)};
}

async function upsert(fetchImpl, cloud, token, table, rowsToWrite, onConflict = 'id') {
  if (!rowsToWrite?.length) return;
  await rest(fetchImpl, cloud, token, `/rest/v1/${table}?on_conflict=${onConflict}`, {
    method: 'POST',
    headers: {Prefer: 'resolution=merge-duplicates,return=minimal'},
    body: JSON.stringify(rowsToWrite)
  });
}

export async function pushPlan({config, fetchImpl, session, plan, readFile}) {
  const cloud = {enabled: true, supabaseUrl: config.supabaseUrl, supabaseAnonKey: config.supabaseAnonKey};
  const token = session.accessToken;
  if (plan.profileRow) await upsert(fetchImpl, cloud, token, 'profiles', [{...plan.profileRow, email: plan.profileRow.email || session.email || ''}]);
  if (plan.home) await upsert(fetchImpl, cloud, token, 'homes', [plan.home]);
  await upsert(fetchImpl, cloud, token, 'equipment', plan.equipment);
  await upsert(fetchImpl, cloud, token, 'maintenance', plan.maintenance);
  await upsert(fetchImpl, cloud, token, 'documents', plan.documents);
  const fileRows = [];
  for (const file of plan.files || []) {
    if (file.upload) {
      if (!readFile) continue;
      const stored = await readFile(file.id);
      if (!stored?.bytes || stored.bytes.byteLength > FILE_LIMIT) continue;
      const uploaded = await fetchImpl(new URL(`/storage/v1/object/home-files/${file.storage_path}`, cloud.supabaseUrl), {
        method: 'POST',
        headers: {apikey: cloud.supabaseAnonKey, Authorization: `Bearer ${token}`, 'Content-Type': stored.mime || file.mime, 'x-upsert': 'false'},
        body: stored.bytes
      });
      if (!uploaded.ok) throw Object.assign(Error('File upload failed'), {status: uploaded.status});
      fileRows.push({id: file.id, home_id: plan.home?.id || plan.meta.homeId, storage_path: file.storage_path, byte_size: stored.bytes.byteLength, mime: stored.mime || file.mime, updated_at: file.updated_at, deleted_at: null});
    } else {
      fileRows.push({id: file.id, home_id: plan.home?.id || plan.meta.homeId, storage_path: file.storage_path, mime: file.mime, updated_at: file.updated_at, deleted_at: file.deleted_at});
    }
  }
  await upsert(fetchImpl, cloud, token, 'files', fileRows);
}

export async function syncOnce({config, fetchImpl, local, meta, profile = 'store', session, now, homeId, hasFile = () => false, readFile, writeFile, email = ''}) {
  if (!isCloudSyncEnabled(config)) return {status: 'off', state: local, meta, session};
  if (!session?.accessToken) return {status: 'signed-out', state: local, meta, session};
  try {
    let current = session;
    if (current.expiresAt && current.expiresAt <= now) {
      const refreshed = await refreshSession({config, fetchImpl, session: current, now});
      if (!refreshed.ok) return {status: 'error', reason: refreshed.reason, state: local, meta, session};
      current = refreshed.session;
    }
    if (!isUuid(current.userId)) {
      const user = await rest(fetchImpl, {supabaseUrl: config.supabaseUrl, supabaseAnonKey: config.supabaseAnonKey}, current.accessToken, '/auth/v1/user');
      current = {...current, userId: user?.id || '', email: current.email || user?.email || ''};
    }
    const remote = await pullRemote({config, fetchImpl, session: current});
    const plan = planSync({
      local,
      remote,
      meta,
      profile,
      consent: meta?.consent || '',
      now,
      userId: current.userId,
      homeId,
      email: email || current.email || ''
    });
    if (plan.status === 'push') await pushPlan({config, fetchImpl, session: current, plan, readFile});
    if (plan.status === 'restore' && writeFile) {
      for (const file of remote.files || []) {
        if (!file?.id || file.deleted_at || hasFile(file.id) || !file.storage_path) continue;
        if (file.byte_size > FILE_LIMIT) continue;
        const response = await fetchImpl(new URL(`/storage/v1/object/home-files/${file.storage_path}`, config.supabaseUrl), {
          headers: {apikey: config.supabaseAnonKey, Authorization: `Bearer ${current.accessToken}`}
        });
        if (!response.ok) continue;
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.byteLength > FILE_LIMIT) continue;
        await writeFile(file.id, {bytes, mime: file.mime || 'application/octet-stream'});
      }
    }
    return {...plan, session: current};
  } catch (error) {
    return {status: 'error', reason: error.message, state: local, meta, session};
  }
}

export async function deleteAccount({config, fetchImpl, session}) {
  if (!isCloudSyncEnabled(config)) return {ok: false, reason: 'off'};
  if (!session?.accessToken) return {ok: false, reason: 'signed-out'};
  try {
    const response = await fetchImpl(new URL('/rest/v1/rpc/delete_own_account_data', config.supabaseUrl), {
      method: 'POST',
      headers: {...userHeaders({supabaseAnonKey: config.supabaseAnonKey}, session.accessToken), Prefer: 'return=representation'},
      body: '{}'
    });
    if (!response.ok) return {ok: false, reason: 'data', status: response.status};
    const auth = await deleteAuthUser({config, fetchImpl, session});
    return auth.ok ? {ok: true} : {ok: false, reason: 'auth', status: auth.status};
  } catch {
    return {ok: false, reason: 'network'};
  }
}
