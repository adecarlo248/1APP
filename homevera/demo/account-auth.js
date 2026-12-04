import {clientCloudConfig} from './cloud-config.js';

export const SIGN_IN_PROVIDERS = ['apple', 'google'];

export function validEmail(value) {
  const text = String(value ?? '').trim();
  return text.length <= 200 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text);
}

export function redirectForRuntime({native, origin}) {
  if (native) return 'ca.homevera.app://auth-callback';
  return new URL('/', origin).toString();
}

export function authorizeUrl({supabaseUrl, provider, redirectTo, codeChallenge = ''}) {
  if (!SIGN_IN_PROVIDERS.includes(provider)) throw Error('Only Apple and Google sign-in are offered.');
  const url = new URL('/auth/v1/authorize', supabaseUrl);
  url.searchParams.set('provider', provider);
  url.searchParams.set('redirect_to', redirectTo);
  if (codeChallenge) {
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 's256');
  }
  return url.toString();
}

function bytesToBase64Url(bytes) {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export async function createCodeVerifier(cryptoObj = globalThis.crypto) {
  const bytes = new Uint8Array(32);
  cryptoObj.getRandomValues(bytes);
  const verifier = bytesToBase64Url(bytes);
  const digest = await cryptoObj.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return {verifier, challenge: bytesToBase64Url(new Uint8Array(digest))};
}

export async function createAppleNonce(cryptoObj = globalThis.crypto) {
  const bytes = new Uint8Array(16);
  cryptoObj.getRandomValues(bytes);
  const raw = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const digest = await cryptoObj.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const hashed = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return {raw, hashed};
}

export function sessionFromUrl(href) {
  const url = new URL(href, 'http://127.0.0.1');
  const hash = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : '');
  const accessToken = hash.get('access_token') || url.searchParams.get('access_token') || '';
  const refreshToken = hash.get('refresh_token') || url.searchParams.get('refresh_token') || '';
  const code = url.searchParams.get('code') || '';
  const error = hash.get('error_description') || url.searchParams.get('error_description') || '';
  if (error) return {kind: 'error', error};
  if (accessToken && refreshToken) {
    return {
      kind: 'session',
      accessToken,
      refreshToken,
      expiresIn: Number(hash.get('expires_in') || url.searchParams.get('expires_in') || 3600)
    };
  }
  if (code) return {kind: 'code', code};
  return null;
}

export function sessionFromTokenResponse(body, now = new Date().toISOString()) {
  if (!body?.access_token || !body?.refresh_token) return null;
  const expiresIn = Number(body.expires_in || 3600);
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: new Date(new Date(now).getTime() + expiresIn * 1000).toISOString(),
    email: body.user?.email || '',
    userId: body.user?.id || ''
  };
}

function enabled(config) {
  const cloud = clientCloudConfig(config);
  return cloud.enabled ? cloud : null;
}

async function send(fetchImpl, url, options) {
  try {
    const response = await fetchImpl(url, options);
    const text = await response.text();
    let body = null;
    if (text) {
      try { body = JSON.parse(text); } catch { body = {message: text.slice(0, 300)}; }
    }
    if (!response.ok) return {ok: false, status: response.status, body};
    return {ok: true, status: response.status, body};
  } catch {
    return {ok: false, reason: 'network'};
  }
}

function anonHeaders(cloud) {
  return {
    apikey: cloud.supabaseAnonKey,
    Authorization: `Bearer ${cloud.supabaseAnonKey}`,
    'Content-Type': 'application/json'
  };
}

function userHeaders(cloud, accessToken) {
  return {
    apikey: cloud.supabaseAnonKey,
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json'
  };
}

export async function requestMagicLink({config, fetchImpl, email, redirectTo}) {
  const cloud = enabled(config);
  if (!cloud) return {ok: false, reason: 'off'};
  const address = String(email ?? '').trim();
  if (!validEmail(address)) return {ok: false, reason: 'email'};
  const url = new URL('/auth/v1/otp', cloud.supabaseUrl);
  url.searchParams.set('redirect_to', redirectTo);
  const result = await send(fetchImpl, url, {
    method: 'POST',
    headers: anonHeaders(cloud),
    body: JSON.stringify({email: address, create_user: true})
  });
  return result.ok ? {ok: true} : {ok: false, reason: result.reason || 'rejected', status: result.status};
}

export async function signInWithIdToken({config, fetchImpl, provider, idToken, nonce, now}) {
  const cloud = enabled(config);
  if (!cloud) return {ok: false, reason: 'off'};
  if (!SIGN_IN_PROVIDERS.includes(provider)) return {ok: false, reason: 'provider'};
  if (!idToken) return {ok: false, reason: 'token'};
  const url = new URL('/auth/v1/token', cloud.supabaseUrl);
  url.searchParams.set('grant_type', 'id_token');
  const result = await send(fetchImpl, url, {
    method: 'POST',
    headers: anonHeaders(cloud),
    body: JSON.stringify({provider, id_token: idToken, ...(nonce ? {nonce} : {})})
  });
  if (!result.ok) return {ok: false, reason: result.reason || 'rejected', status: result.status};
  const session = sessionFromTokenResponse(result.body, now);
  return session ? {ok: true, session} : {ok: false, reason: 'session'};
}

export async function exchangeAuthCode({config, fetchImpl, code, codeVerifier, now}) {
  const cloud = enabled(config);
  if (!cloud) return {ok: false, reason: 'off'};
  if (!code || !codeVerifier) return {ok: false, reason: 'code'};
  const url = new URL('/auth/v1/token', cloud.supabaseUrl);
  url.searchParams.set('grant_type', 'pkce');
  const result = await send(fetchImpl, url, {
    method: 'POST',
    headers: anonHeaders(cloud),
    body: JSON.stringify({auth_code: code, code_verifier: codeVerifier})
  });
  if (!result.ok) return {ok: false, reason: result.reason || 'rejected', status: result.status};
  const session = sessionFromTokenResponse(result.body, now);
  return session ? {ok: true, session} : {ok: false, reason: 'session'};
}

export async function refreshSession({config, fetchImpl, session, now}) {
  const cloud = enabled(config);
  if (!cloud) return {ok: false, reason: 'off'};
  if (!session?.refreshToken) return {ok: false, reason: 'signed-out'};
  const url = new URL('/auth/v1/token', cloud.supabaseUrl);
  url.searchParams.set('grant_type', 'refresh_token');
  const result = await send(fetchImpl, url, {
    method: 'POST',
    headers: anonHeaders(cloud),
    body: JSON.stringify({refresh_token: session.refreshToken})
  });
  if (!result.ok) return {ok: false, reason: result.reason || 'rejected', status: result.status};
  const next = sessionFromTokenResponse(result.body, now);
  return next ? {ok: true, session: {...session, ...next, email: next.email || session.email, userId: next.userId || session.userId}} : {ok: false, reason: 'session'};
}

export async function signOut({config, fetchImpl, session}) {
  const cloud = enabled(config);
  if (!cloud) return {ok: false, reason: 'off'};
  if (!session?.accessToken) return {ok: true};
  const result = await send(fetchImpl, new URL('/auth/v1/logout', cloud.supabaseUrl), {
    method: 'POST',
    headers: userHeaders(cloud, session.accessToken)
  });
  return result.ok || result.reason === 'network' ? {ok: result.ok, reason: result.reason} : {ok: false, reason: 'rejected', status: result.status};
}

export async function deleteAuthUser({config, fetchImpl, session}) {
  const cloud = enabled(config);
  if (!cloud) return {ok: false, reason: 'off'};
  if (!session?.accessToken) return {ok: false, reason: 'signed-out'};
  const result = await send(fetchImpl, new URL('/auth/v1/user', cloud.supabaseUrl), {
    method: 'DELETE',
    headers: userHeaders(cloud, session.accessToken)
  });
  return result.ok ? {ok: true} : {ok: false, reason: result.reason || 'rejected', status: result.status};
}

export {userHeaders};
