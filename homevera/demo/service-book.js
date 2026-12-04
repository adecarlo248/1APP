const clip = value => String(value ?? '').replace(/\s+/g, ' ').trim();
export function validateProvider(data) {
  const errors = {};
  if (!clip(data.providerName)) errors.providerName = 'Enter the provider name.';
  if (clip(data.providerEmail) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clip(data.providerEmail))) errors.providerEmail = 'Enter an email address or leave it blank.';
  const phone = clip(data.providerPhone).replace(/[^\d+]/g, '');
  if (clip(data.providerPhone) && phone.replace(/\D/g, '').length < 7) errors.providerPhone = 'Enter a phone number or leave it blank.';
  return errors;
}
export function serviceRequest({equipment, taskTitle = '', times = '', ownerName = ''} = {}) {
  return [
    'Service request',
    `Equipment: ${equipment?.name || 'not specified'}${equipment?.category ? ` (${equipment.category})` : ''}`,
    `Brand / model: ${[equipment?.manufacturer, equipment?.model].filter(Boolean).join(' ') || 'not recorded'}`,
    `Serial: ${equipment?.serial || 'not recorded'}`,
    `Issue: ${clip(taskTitle) || 'Service requested'}`,
    clip(times) ? `Preferred times: ${clip(times)}` : '',
    clip(ownerName) ? `From: ${clip(ownerName)}` : ''
  ].filter(Boolean).join('\n');
}
export function mailLink(email, subject, body) {
  return `mailto:${clip(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
export function textLink(phone, body, ios = false) {
  const number = String(phone || '').replace(/[^\d+]/g, '');
  return `sms:${number}${ios ? '&' : '?'}body=${encodeURIComponent(body)}`;
}
function icsEscape(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}
export function serviceCalendar({title, details, date, id}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw Error('Choose a valid date.');
  const day = date.replaceAll('-', '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//AuraDome//EN\r\nBEGIN:VEVENT\r\nUID:${id}@homevera.local\r\nDTSTAMP:${stamp}\r\nDTSTART;VALUE=DATE:${day}\r\nSUMMARY:${icsEscape(title)}\r\nDESCRIPTION:${icsEscape(details)}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
}
