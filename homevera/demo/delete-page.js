import {releaseConfig} from './release-config.js';
import {deletionPageModel, deleteAccount} from './account.js';
import {redirectForRuntime, requestMagicLink, sessionFromUrl} from './account-auth.js';

const model = deletionPageModel(releaseConfig);
const card = document.querySelector('#delete-account');
if (model.enabled && card) {
  card.innerHTML = `<img src="assets/brand/icon-512.png" alt="AuraDome" width="48" height="48"><h1>${model.heading}</h1><p>AuraDome is published by 1APP Technologies Inc., Ontario, Canada.</p><ol>${model.steps.map(step => `<li>${step}</li>`).join('')}</ol><p><a href="mailto:${model.email}?subject=Delete%20my%20AuraDome%20account">Email ${model.email} to delete my account</a></p><p><a href="index.html">Back to AuraDome</a></p><div id="live-delete"></div>`;
}
const slot = document.querySelector('#live-delete');
if (model.enabled && slot) {
  const saved = sessionFromUrl(location.href);
  slot.innerHTML = saved?.kind === 'session'
    ? '<p>You are signed in on this page.</p><button class="button" type="button" id="confirm-delete">Delete my AuraDome account</button>'
    : '<form id="web-magic"><label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" maxlength="200" required></label><button class="button" type="submit">Email me a sign-in link</button></form>';
  slot.querySelector('#web-magic')?.addEventListener('submit', async event => {
    event.preventDefault();
    const email = new FormData(event.target).get('email');
    const redirectTo = new URL('/delete.html', redirectForRuntime({native: false, origin: location.origin})).toString();
    const result = await requestMagicLink({config: releaseConfig, fetchImpl: fetch, email, redirectTo});
    slot.insertAdjacentHTML('beforeend', `<p>${result.ok ? 'Check your email for the sign-in link.' : 'The sign-in link could not be sent.'}</p>`);
  });
  slot.querySelector('#confirm-delete')?.addEventListener('click', async () => {
    if (!confirm('Delete the AuraDome account and the home stored for it? This cannot be undone.')) return;
    const result = await deleteAccount({
      config: releaseConfig,
      fetchImpl: fetch,
      session: {accessToken: saved.accessToken, refreshToken: saved.refreshToken, email: ''}
    });
    slot.insertAdjacentHTML('beforeend', `<p>${result.ok ? 'The account and the home stored for it were deleted.' : 'Deletion did not finish. Email support@use1app.com and ask again.'}</p>`);
  });
}
