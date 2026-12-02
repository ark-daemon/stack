import assert from 'node:assert/strict';
import test from 'node:test';
import {detectDevicePlatform} from './deviceDetect';

test('detectDevicePlatform accurately classifies iOS, Android, Windows, and Mac devices', () => {
  const iphone = detectDevicePlatform(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    'iPhone',
    5
  );
  assert.equal(iphone.os, 'ios');
  assert.equal(iphone.browser, 'safari');
  assert.equal(iphone.deviceLabel, 'iPhone / iPad');
  assert.equal(iphone.isMobile, true);
  assert.equal(iphone.isIOS, true);

  const ipadTouch = detectDevicePlatform(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
    'MacIntel',
    5
  );
  assert.equal(ipadTouch.os, 'ios');
  assert.equal(ipadTouch.deviceLabel, 'iPhone / iPad');

  const android = detectDevicePlatform(
    'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    'Linux armv8l',
    5
  );
  assert.equal(android.os, 'android');
  assert.equal(android.browser, 'chrome');
  assert.equal(android.deviceLabel, 'Android');
  assert.equal(android.isMobile, true);

  const windowsEdge = detectDevicePlatform(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    'Win32',
    0
  );
  assert.equal(windowsEdge.os, 'windows');
  assert.equal(windowsEdge.browser, 'edge');
  assert.equal(windowsEdge.deviceLabel, 'Windows PC');
  assert.equal(windowsEdge.isMobile, false);

  const macSafari = detectDevicePlatform(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15',
    'MacIntel',
    0
  );
  assert.equal(macSafari.os, 'macos');
  assert.equal(macSafari.browser, 'safari');
  assert.equal(macSafari.deviceLabel, 'Mac');
  assert.equal(macSafari.isMobile, false);
});
