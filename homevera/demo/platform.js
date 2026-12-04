import {STORAGE_KEY, save, validateState} from './domain.js';

const RECORDS = 'homevera/records.json';

export function isNativeRuntime(cap = globalThis.Capacitor) {
  try { return cap?.isNativePlatform?.() === true; } catch { return false; }
}

export function isMissingFile(error) {
  const text = `${error?.code || ''} ${error?.message || error || ''}`;
  return /not found|does not exist|no such file|OS-PLUG-FILE-0008|ENOENT/i.test(text);
}

export function safeFileId(id) {
  const value = String(id || '');
  if (!/^[A-Za-z0-9-]{1,80}$/.test(value)) throw Error('Invalid file id.');
  return value;
}

export function bytesToBase64(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(binary);
}

export function base64ToBytes(value) {
  const binary = atob(String(value || ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function payloadOf(result) {
  if (typeof result === 'string') return result;
  if (result && typeof result.data === 'string') return result.data;
  throw Error('On-device records could not be read.');
}

export async function readDurableRecords(fs) {
  return payloadOf(await fs.readFile(RECORDS, 'utf8'));
}

export async function writeDurableRecords(fs, payload) {
  if (typeof payload !== 'string' || payload.length > 5_000_000) throw Error('Records are too large to store on this device.');
  await fs.writeFile(RECORDS, payload, 'utf8');
}

export async function deleteDurableRecords(fs) {
  try { await fs.deleteFile(RECORDS); } catch (error) { if (!isMissingFile(error)) throw error; }
}

export async function writeDurableFile(fs, id, file) {
  const safe = safeFileId(id);
  const bytes = file.bytes instanceof Uint8Array ? file.bytes : new Uint8Array(file.bytes || []);
  if (!bytes.byteLength || bytes.byteLength > 10 * 1024 * 1024) throw Error('Choose a file no larger than 10 MB.');
  const meta = JSON.stringify({name: String(file.name || 'file').slice(0, 180), type: String(file.type || 'application/octet-stream').slice(0, 120), size: bytes.byteLength});
  await fs.writeFile(`homevera/files/${safe}.bin`, bytesToBase64(bytes));
  await fs.writeFile(`homevera/files/${safe}.json`, meta, 'utf8');
}

export async function readDurableFile(fs, id) {
  const safe = safeFileId(id);
  let metaRaw;
  try { metaRaw = payloadOf(await fs.readFile(`homevera/files/${safe}.json`, 'utf8')); }
  catch (error) { if (isMissingFile(error)) return null; throw error; }
  const meta = JSON.parse(metaRaw);
  const bytes = base64ToBytes(payloadOf(await fs.readFile(`homevera/files/${safe}.bin`)));
  return {name: meta.name, type: meta.type, size: bytes.byteLength, bytes};
}

export async function deleteDurableFile(fs, id) {
  const safe = safeFileId(id);
  for (const suffix of ['.bin', '.json']) {
    try { await fs.deleteFile(`homevera/files/${safe}${suffix}`); } catch (error) { if (!isMissingFile(error)) throw error; }
  }
}

export async function clearDurableFiles(fs) {
  try { await fs.rmdir('homevera/files'); } catch (error) { if (!isMissingFile(error)) throw error; }
}

export async function commitRecords({storage, filesystem = null, baseline, next, native = false, key = STORAGE_KEY}) {
  const current = storage.getItem(key);
  if (current !== baseline) {
    const error = Error('Records changed in another tab. Your changes were not saved; please retry.');
    error.code = 'conflict';
    throw error;
  }
  const payload = JSON.stringify(validateState(next));
  let previous = null;
  if (native) {
    if (!filesystem) throw Error('Could not save records on this device. Free some space and try again.');
    try { previous = await readDurableRecords(filesystem); } catch (error) { if (!isMissingFile(error)) throw Error('Could not save records on this device. Free some space and try again.'); }
    try { await writeDurableRecords(filesystem, payload); } catch { throw Error('Could not save records on this device. Free some space and try again.'); }
  }
  try { save(storage, next); }
  catch (error) {
    if (native) {
      try {
        if (previous == null) await deleteDurableRecords(filesystem);
        else await writeDurableRecords(filesystem, previous);
      } catch { /* the caller still reports the original save failure */ }
    }
    throw error;
  }
  return storage.getItem(key);
}

export async function hydrateFromFilesystem({storage, filesystem, profile = 'demo', key = STORAGE_KEY, emptyState, seed}) {
  let raw = null;
  try { raw = await readDurableRecords(filesystem); } catch (error) { if (!isMissingFile(error)) throw error; }
  if (raw) {
    try {
      const state = validateState(JSON.parse(raw));
      storage.setItem(key, JSON.stringify(state));
      return {state, baseline: storage.getItem(key), migrated: false, notice: ''};
    } catch (error) {
      const legacy = storage.getItem(key);
      if (legacy) {
        try {
          const state = validateState(JSON.parse(legacy));
          return {state, baseline: legacy, migrated: false, notice: 'The on-device copy could not be read. Showing the other saved copy. Nothing was overwritten.'};
        } catch { /* fall through */ }
      }
      const failed = Error(error.message || 'Saved records could not be opened.');
      failed.loadError = true;
      throw failed;
    }
  }
  const legacy = storage.getItem(key);
  if (legacy) {
    const state = validateState(JSON.parse(legacy));
    await writeDurableRecords(filesystem, JSON.stringify(state));
    return {state, baseline: legacy, migrated: true, notice: ''};
  }
  return {state: profile === 'store' ? emptyState() : seed(), baseline: null, migrated: false, notice: ''};
}

export function planWarrantyAlerts(items, now = new Date()) {
  const notes = [];
  for (const item of items || []) {
    if (!item || !/^\d{4}-\d{2}-\d{2}$/.test(item.warrantyEnd || '')) continue;
    for (const days of [60, 30, 7]) {
      const at = new Date(`${item.warrantyEnd}T09:00:00`);
      at.setDate(at.getDate() - days);
      if (at.getTime() <= now.getTime()) continue;
      const label = item.name || 'A record';
      notes.push({id: notificationId(`${item.id}:warranty:${days}`), title: `Warranty expires in ${days} days`, body: `${label} warranty ends ${item.warrantyEnd}.`, at: at.toISOString(), taskId: item.id, kind: `warranty-${days}`});
    }
  }
  return notes;
}
export function planReminders(tasks, now = new Date()) {
  const base = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const notes = [];
  for (const task of tasks || []) {
    if (!task || task.status !== 'open' || !/^\d{4}-\d{2}-\d{2}$/.test(task.due || '')) continue;
    const dueAt = new Date(`${task.due}T09:00:00`);
    const dayBefore = new Date(dueAt);
    dayBefore.setDate(dayBefore.getDate() - 1);
    if (dayBefore.getTime() > now.getTime()) notes.push(reminder(task, 'soon', dayBefore, `${task.title} is due tomorrow.`));
    if (dueAt.getTime() > now.getTime()) notes.push(reminder(task, 'due', dueAt, `${task.title} is due ${task.due}.`));
    if (task.due < base) continue;
  }
  return notes.slice(0, 50);
}

function reminder(task, kind, at, body) {
  return {id: notificationId(`${task.id}:${kind}`), title: kind === 'soon' ? 'AuraDome maintenance tomorrow' : 'AuraDome maintenance', body, at: at.toISOString(), taskId: task.id, kind};
}

export function notificationId(value) {
  let hash = 0;
  const text = String(value);
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) >>> 0;
  return (hash % 2000000000) + 1;
}

export function toNativeNotification(item) {
  return {
    id: item.id,
    title: item.title,
    body: item.body,
    extra: {homevera: true, taskId: item.taskId, kind: item.kind},
    // Inexact on purpose. Maintenance reminders are not an alarm clock, and Play restricts exact alarms.
    isExactNotification: false,
    isExactMandatory: false,
    schedule: {at: new Date(item.at), allowWhileIdle: true}
  };
}

export async function syncReminders(api, tasks, now = new Date(), warranties = []) {
  const plan = [...planReminders(tasks, now), ...planWarrantyAlerts(warranties, now)].sort((a, b) => a.at.localeCompare(b.at)).slice(0, 50);
  const permission = await api.checkPermissions();
  if (permission.display !== 'granted') return {scheduled: 0, permission: permission.display || 'denied', plan};
  const pending = await api.getPending();
  const ours = (pending.notifications || []).filter(item => item.extra?.homevera);
  if (ours.length) await api.cancel({notifications: ours.map(item => ({id: item.id}))});
  if (plan.length) await api.schedule({notifications: plan.map(toNativeNotification)});
  return {scheduled: plan.length, permission: 'granted', plan};
}

export function fileFromCameraPhoto(photo) {
  const raw = photo?.base64String;
  if (!raw) { const error = Error('No photo was returned.'); error.code = 'empty'; throw error; }
  const format = String(photo.format || 'jpeg').toLowerCase();
  const mime = format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : (format === 'jpeg' || format === 'jpg') ? 'image/jpeg' : '';
  if (!mime) { const error = Error('That photo format is not supported. Choose a JPEG, PNG or WebP image.'); error.code = 'format'; throw error; }
  const bytes = base64ToBytes(raw);
  const name = mime === 'image/png' ? 'label.png' : mime === 'image/webp' ? 'label.webp' : 'label.jpg';
  return new File([bytes], name, {type: mime});
}

export function captureErrorMessage(error) {
  const text = String(error?.message || error || '');
  if (!text || /cancel/i.test(text)) return '';
  if (/denied|permission|access/i.test(text)) return 'Camera or photo access is off. You can allow it in system settings, or enter the label manually.';
  return text;
}

export function offlineNotice(online) {
  return online === false ? 'You are offline. AuraDome keeps working. Records stay on this device.' : '';
}

export function reminderStatusText(kind, count = 0) {
  if (kind === 'granted') return count ? `Reminders are set on this device for ${count} upcoming item${count === 1 ? '' : 's'}. Delivery time is approximate.` : 'No upcoming items to remind you about. Add a future due date and AuraDome can remind you on this device.';
  if (kind === 'denied') return 'Notifications are off. AuraDome still keeps the schedule. You can allow notifications in system settings.';
  if (kind === 'web') return 'This browser keeps your schedule. The installed AuraDome app can remind you on the phone; nothing is sent to a server.';
  return 'Reminders stay on this device.';
}

export function capacitorFilesystemAdapter(Filesystem, Directory, Encoding) {
  const directory = Directory.Data;
  return {
    readFile: (path, encoding) => Filesystem.readFile({path, directory, encoding: encoding === 'utf8' ? Encoding.UTF8 : undefined}),
    writeFile: (path, data, encoding) => Filesystem.writeFile({path, data, directory, recursive: true, encoding: encoding === 'utf8' ? Encoding.UTF8 : undefined}),
    deleteFile: path => Filesystem.deleteFile({path, directory}),
    rmdir: path => Filesystem.rmdir({path, directory, recursive: true})
  };
}

let pluginsPromise = null;
export async function loadNativePlugins() {
  if (!isNativeRuntime()) return null;
  if (!pluginsPromise) {
    pluginsPromise = Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/camera'),
      import('@capacitor/local-notifications'),
      import('@capacitor/app'),
      import('@capacitor/splash-screen'),
      import('@capgo/native-purchases')
    ]).then(([filesystem, camera, notifications, app, splash, purchases]) => ({
      Filesystem: filesystem.Filesystem,
      Directory: filesystem.Directory,
      Encoding: filesystem.Encoding,
      Camera: camera.Camera,
      CameraResultType: camera.CameraResultType,
      CameraSource: camera.CameraSource,
      LocalNotifications: notifications.LocalNotifications,
      App: app.App,
      SplashScreen: splash.SplashScreen,
      NativePurchases: purchases.NativePurchases
    })).catch(error => { pluginsPromise = null; throw error; });
  }
  return pluginsPromise;
}
