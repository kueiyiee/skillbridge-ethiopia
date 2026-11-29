import assert from 'node:assert/strict';
import test from 'node:test';
import { describeUserAgent, privacySafeIp } from './session-management.service';

test('classifies common desktop browser sessions from User-Agent metadata', () => {
  const chrome = describeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36');
  assert.deepEqual(chrome, { browser: 'Google Chrome', operatingSystem: 'Windows', deviceType: 'DESKTOP' });

  const edge = describeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0');
  assert.equal(edge.browser, 'Microsoft Edge');
});

test('classifies mobile and tablet sessions without claiming verified device identity', () => {
  const iphone = describeUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1');
  assert.deepEqual(iphone, { browser: 'Safari', operatingSystem: 'iOS', deviceType: 'MOBILE' });

  const android = describeUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36');
  assert.deepEqual(android, { browser: 'Google Chrome', operatingSystem: 'Android', deviceType: 'MOBILE' });

  const ipad = describeUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1');
  assert.equal(ipad.deviceType, 'TABLET');
});

test('masks IPv4 and IPv6 addresses before session data is returned', () => {
  assert.equal(privacySafeIp('192.168.10.24'), '192.168.10.x');
  assert.equal(privacySafeIp('::ffff:10.20.30.40'), '10.20.30.x');
  assert.equal(privacySafeIp('2001:db8::1'), '2001:db8::/48');
  assert.equal(privacySafeIp('2001:db8:0:0:0:0:0:1'), '2001:db8:0::/48');
  assert.equal(privacySafeIp(''), 'Not available');
});
