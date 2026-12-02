export type DeviceOS = 'ios' | 'android' | 'windows' | 'macos' | 'linux' | 'other';
export type DeviceBrowser = 'safari' | 'edge' | 'chrome' | 'firefox' | 'other';

export interface DetectedDevicePlatform {
  os: DeviceOS;
  browser: DeviceBrowser;
  deviceLabel: string;
  isIOS: boolean;
  isMobile: boolean;
}

/**
 * Identifies the user's operating system and browser for accurate PWA install guidance.
 */
export function detectDevicePlatform(
  userAgent: string,
  platform = '',
  maxTouchPoints = 0
): DetectedDevicePlatform {
  const ua = userAgent.toLowerCase();
  const isIPadTouch = platform === 'MacIntel' && maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadTouch;

  let os: DeviceOS = 'other';
  if (isIOS) os = 'ios';
  else if (/android/.test(ua)) os = 'android';
  else if (/windows|win32|win64/.test(ua) || /win/i.test(platform)) os = 'windows';
  else if (/macintosh|mac os x/.test(ua) || /mac/i.test(platform)) os = 'macos';
  else if (/linux|x11/.test(ua) && !/android/.test(ua)) os = 'linux';

  let browser: DeviceBrowser = 'other';
  if (/edg\/|edgios|edga/.test(ua)) browser = 'edge';
  else if (/firefox|fxios/.test(ua)) browser = 'firefox';
  else if (/chrome|crios|chromium/.test(ua)) browser = 'chrome';
  else if (/safari/.test(ua)) browser = 'safari';

  const deviceLabel =
    os === 'ios'
      ? 'iPhone / iPad'
      : os === 'android'
        ? 'Android'
        : os === 'windows'
          ? 'Windows PC'
          : os === 'macos'
            ? 'Mac'
            : os === 'linux'
              ? 'Linux Desktop'
              : 'this device';

  return {
    os,
    browser,
    deviceLabel,
    isIOS,
    isMobile: os === 'ios' || os === 'android',
  };
}
