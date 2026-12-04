import {releaseConfig} from './release-config.js';

// The app may read the project URL and the anon key. It must never see the service-role key.
export function isCloudSyncEnabled(config = releaseConfig) {
  return config.cloudSync === true
    && typeof config.supabaseUrl === 'string'
    && config.supabaseUrl.startsWith('https://')
    && typeof config.supabaseAnonKey === 'string'
    && config.supabaseAnonKey.length > 20
    && !/service[_-]?role/i.test(config.supabaseAnonKey);
}

export function clientCloudConfig(config = releaseConfig) {
  const packed = JSON.stringify({
    cloudSync: config.cloudSync,
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: config.supabaseAnonKey
  });
  if (/service[_-]?role/i.test(packed)) throw Error('The app config must not contain a service-role key.');
  return {
    enabled: isCloudSyncEnabled(config),
    supabaseUrl: config.supabaseUrl || '',
    supabaseAnonKey: config.supabaseAnonKey || ''
  };
}
