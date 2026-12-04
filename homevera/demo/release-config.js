// Decisions Tony made on November 22, 2026, plus the ones still open.
// The browser demo leaves profile as "demo". The store bundle rewrites that one field to "store".
export const releaseConfig = {
  profile: 'demo',
  applicationId: 'ca.homevera.app',
  publisherName: '1APP Technologies Inc.',
  publisherLocation: 'Ontario, Canada',
  // Confirmed live November 22, 2026. Each URL returned HTTP 200.
  marketingUrl: 'https://use1app.com/homevera/',
  privacyPolicyUrl: 'https://use1app.com/homevera/privacy/',
  termsUrl: 'https://use1app.com/homevera/terms/',
  supportUrl: 'https://use1app.com/homevera/support/',
  publicPagesLive: true,
  supportEmail: 'support@use1app.com',
  supportEmailSecondary: 'adecarlo@use1app.com',
  // Tony approved this on November 22, 2026. Premium Plus is not in this version.
  pricingModel: 'subscription',
  monetizationIntent: 'paid-with-free-trial',
  // Build flag for TestFlight and Play internal testing. Leave false, with the
  // URL and anon key empty, until Tony creates the Supabase project. While
  // false, the app hides sign-in, sync, and account deletion, so testers do
  // not see a broken account screen and the store account-deletion rule is
  // not triggered. Turn it on only with an https project URL and the anon
  // key. Never commit a privileged server key in this file.
  cloudSync: false,
  supabaseUrl: '',
  supabaseAnonKey: '',
  billing: {
    freeItemLimit: 10,
    groupName: 'AuraDome Premium',
    trialDays: 14,
    // Left blank on purpose. The store plugin talks to Apple and Google and does not use a key.
    purchaseApiKey: '',
    apple: {
      monthly: 'ca.homevera.app.premium.monthly',
      yearly: 'ca.homevera.app.premium.yearly'
    },
    play: {
      subscriptionId: 'ca.homevera.app.premium',
      basePlans: {monthly: 'monthly', yearly: 'yearly'}
    }
  }
};

export function isStoreProfile(config = releaseConfig) {
  return config.profile === 'store';
}

function clean(value) { return String(value ?? '').trim(); }

export function isFinalApplicationId(id) {
  return /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(id || '') && !String(id).includes('example');
}

export function isPublicHttpsUrl(value) {
  const text = clean(value);
  if (!text || text.startsWith('TODO')) return false;
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && url.hostname.includes('.');
  } catch { return false; }
}

export function pendingStoreDecisions(config = releaseConfig) {
  return [
    {id: 'applicationId', label: 'Final Apple bundle ID and Android application ID', ready: isFinalApplicationId(config.applicationId), current: config.applicationId || '(empty)'},
    {id: 'publisherName', label: 'Legal publisher name on the store listing', ready: Boolean(clean(config.publisherName)), current: config.publisherName || '(empty)'},
    {id: 'privacyPolicyUrl', label: 'Public HTTPS privacy-policy URL', ready: config.publicPagesLive === true && isPublicHttpsUrl(config.privacyPolicyUrl), current: config.publicPagesLive ? (config.privacyPolicyUrl || '(empty)') : `${config.privacyPolicyUrl || '(empty)'} (not live yet)`},
    {id: 'termsUrl', label: 'Public HTTPS terms URL', ready: config.publicPagesLive === true && isPublicHttpsUrl(config.termsUrl), current: config.publicPagesLive ? (config.termsUrl || '(empty)') : `${config.termsUrl || '(empty)'} (not live yet)`},
    {id: 'supportUrl', label: 'Public HTTPS support URL', ready: config.publicPagesLive === true && isPublicHttpsUrl(config.supportUrl), current: config.publicPagesLive ? (config.supportUrl || '(empty)') : `${config.supportUrl || '(empty)'} (not live yet)`},
    {id: 'supportEmail', label: 'Support contact shown to customers and reviewers', ready: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean(config.supportEmail)), current: config.supportEmail || '(empty)'},
    {id: 'pricingModel', label: 'Subscription, one-time unlock, or paid upfront', ready: config.pricingModel === 'subscription' && config.billing?.purchaseApiKey === '', current: `${config.pricingModel || '(empty)'} · ${config.billing?.groupName || ''}`}
  ];
}
