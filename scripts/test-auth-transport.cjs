const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = file => ts.transpileModule(
  readFileSync(path.join(__dirname, '..', file), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;

function harness(platform, fetch, options = {}) {
  const storage = new Map();
  let nativeLoads = 0;
  const localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  };
  const api = {};
  vm.runInNewContext(source('src/services/api.ts'), {
    exports: api, Headers, FormData, URL, fetch, localStorage, setTimeout, clearTimeout, AbortController,
    process: { env: { EXPO_PUBLIC_API_URL: options.configuredUrl ?? 'https://api.example.test/api' } },
    require(name) {
      if (name === 'react-native') return {
        Platform: { OS: platform },
        NativeModules: { SourceCode: { scriptURL: options.nativeBundleUrl } },
      };
      if (name === 'expo-secure-store') {
        nativeLoads++;
        if (platform === 'web') throw new Error('Native storage used by browser');
        return {
          getItemAsync: async key => storage.get(key),
          setItemAsync: async (key, value) => storage.set(key, value),
          deleteItemAsync: async key => storage.delete(key),
        };
      }
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  const auth = {};
  vm.runInNewContext(source('src/services/authService.ts'), {
    exports: auth,
    require(name) {
      if (name === './api') return api;
      if (name === '../content/policies') return { registrationPolicyRequirements: { buyer: ['buyer_shipping_delivery'] } };
      if (name === './clerkSession') return { clerkSession: { token: async () => options.clerkToken ?? null, signOut: async () => {} } };
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return { api, auth, storage, nativeLoads: () => nativeLoads };
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('native LAN development resolves localhost through the Metro host', () => {
  const { api } = harness('android', async () => json({}), {
    configuredUrl: 'http://localhost:8000/api',
    nativeBundleUrl: 'http://192.168.100.21:8081/index.bundle?platform=android',
  });
  assert.equal(api.API_URL, 'http://192.168.100.21:8000/api');
  assert.equal(api.API_ORIGIN, 'http://192.168.100.21:8000');
});

test('web and USB-forwarded native development keep their configured loopback URL', () => {
  const web = harness('web', async () => json({}), {
    configuredUrl: 'http://localhost:8000/api', nativeBundleUrl: 'http://192.168.100.21:8081/index.bundle',
  });
  const usb = harness('android', async () => json({}), {
    configuredUrl: 'http://localhost:8000/api', nativeBundleUrl: 'http://127.0.0.1:8081/index.bundle',
  });
  assert.equal(web.api.API_URL, 'http://localhost:8000/api');
  assert.equal(usb.api.API_URL, 'http://localhost:8000/api');
});

test('native connection failures produce an actionable message', async () => {
  const { api } = harness('android', async () => { throw new TypeError('fetch failed'); });
  await assert.rejects(api.apiClient('/auth/login/', { auth: false }), /same network, or restore USB forwarding/);
});

test('HTML server errors are replaced with the screen fallback message', async () => {
  const { api } = harness('web', async () => new Response(
    '<!doctype html><html><title>Server Error (500)</title></html>',
    { status: 500, headers: { 'Content-Type': 'text/html' } },
  ));
  let error;
  try {
    await api.apiClient('/cart/seller/orders/order-id/', { method: 'PATCH', body: { status: 'cancelled' } });
  } catch (cause) {
    error = cause;
  }
  assert.equal(api.extractApiErrorMessage(error.data), undefined);
  assert.equal(api.getApiErrorMessage(error, 'Unable to update this order.'), 'Unable to update this order.');
});

test('public web request needs no token and makes no CSRF or cookie request', async () => {
  const requests = [];
  const { api, nativeLoads } = harness('web', async (url, init) => {
    requests.push({ url, init });
    return json({ message: 'ok' });
  });
  await api.apiClient('/auth/register/', { method: 'POST', auth: false, body: {}, headers: { Authorization: 'Bearer stale' } });
  assert.equal(requests.length, 1);
  assert.match(requests[0].url, /\/auth\/register\/$/);
  assert.equal(requests[0].init.credentials, 'omit');
  assert.equal(requests[0].init.headers.get('Authorization'), null);
  assert.equal(requests[0].init.headers.get('X-Auth-Transport'), null);
  assert.equal(requests[0].init.headers.get('X-CSRFToken'), null);
  assert.equal(nativeLoads(), 0);
});

for (const platform of ['web', 'android']) {
  test(`${platform} persists tokens and sends bearer on authenticated requests`, async () => {
    const requests = [];
    const { api, storage, nativeLoads } = harness(platform, async (url, init) => {
      requests.push({ url, init });
      return json({ id: 'user' });
    });
    await api.tokenManager.setTokens({ access: 'access-one', refresh: 'refresh-one' });
    assert.equal(await api.tokenManager.getAccessToken(), 'access-one');
    assert.equal(await api.tokenManager.getRefreshToken(), 'refresh-one');
    await api.apiClient('/auth/me/');
    assert.equal(requests[0].init.headers.get('Authorization'), 'Bearer access-one');
    assert.equal(requests[0].init.credentials, 'omit');
    await api.tokenManager.clearTokens();
    assert.equal(storage.size, 0);
    if (platform === 'web') assert.equal(nativeLoads(), 0);
    else assert.ok(nativeLoads() > 0);
  });
}

test('401 rotates the top-level token pair and retries once with the new bearer', async () => {
  const requests = [];
  const { api } = harness('web', async (url, init) => {
    requests.push({ url, init });
    if (url.endsWith('/token/refresh/')) {
      assert.equal(JSON.parse(init.body).refresh, 'old-refresh');
      assert.equal(init.headers.get('Authorization'), null);
      return json({ access: 'new-access', refresh: 'new-refresh' });
    }
    return json({ id: 'user' }, requests.length === 1 ? 401 : 200);
  });
  await api.tokenManager.setTokens({ access: 'old-access', refresh: 'old-refresh' });
  await api.apiClient('/auth/me/');
  assert.equal(requests.length, 3);
  assert.equal(requests[0].init.headers.get('Authorization'), 'Bearer old-access');
  assert.equal(requests[2].init.headers.get('Authorization'), 'Bearer new-access');
  assert.equal(await api.tokenManager.getRefreshToken(), 'new-refresh');
});

test('concurrent 401s share one refresh request', async () => {
  let refreshes = 0;
  let requests = 0;
  const { api } = harness('web', async (url, init) => {
    if (url.endsWith('/token/refresh/')) {
      refreshes++;
      await new Promise(resolve => setTimeout(resolve, 10));
      return json({ access: 'new', refresh: 'rotated' });
    }
    requests++;
    return json({}, init.headers.get('Authorization') === 'Bearer old' ? 401 : 200);
  });
  await api.tokenManager.setTokens({ access: 'old', refresh: 'old-refresh' });
  await Promise.all([api.apiClient('/auth/me/'), api.apiClient('/auth/me/')]);
  assert.equal(refreshes, 1);
  assert.equal(requests, 4);
});

test('failed refresh clears both tokens and notifies session listeners', async () => {
  const { api, storage } = harness('web', async () => json({}, 401));
  await api.tokenManager.setTokens({ access: 'old', refresh: 'revoked' });
  let expired = 0;
  api.onSessionExpired(() => { expired++; });
  await assert.rejects(api.apiClient('/auth/me/'), error => error.status === 401);
  assert.equal(storage.size, 0);
  assert.equal(expired, 1);
});

test('network failure during refresh preserves credentials and does not expire the session', async () => {
  const { api, storage } = harness('web', async url => {
    if (url.endsWith('/token/refresh/')) throw new TypeError('network unavailable');
    return json({}, 401);
  });
  await api.tokenManager.setTokens({ access: 'old-access', refresh: 'old-refresh' });
  let expired = 0;
  api.onSessionExpired(() => { expired++; });
  await assert.rejects(api.apiClient('/auth/me/'), /Unable to connect to AfriClay/);
  assert.equal(storage.size, 2);
  assert.equal(expired, 0);
});

test('server failure during refresh preserves credentials for a later retry', async () => {
  const { api, storage } = harness('web', async url => json({}, url.endsWith('/token/refresh/') ? 500 : 401));
  await api.tokenManager.setTokens({ access: 'old-access', refresh: 'old-refresh' });
  await assert.rejects(api.apiClient('/auth/me/'), error => error.status === 500);
  assert.equal(storage.size, 2);
});

test('timed-out requests produce a bounded retryable error', async () => {
  const { api } = harness('web', async (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  }));
  await assert.rejects(api.apiClient('/auth/me/', { auth: false, timeoutMs: 10 }), error => error.name === 'ApiTimeoutError');
});

test('repeated 401 does not refresh or retry indefinitely', async () => {
  let refreshes = 0;
  let protectedRequests = 0;
  const { api, storage } = harness('android', async url => {
    if (url.endsWith('/token/refresh/')) {
      refreshes++;
      return json({ access: 'new', refresh: 'new-refresh' });
    }
    protectedRequests++;
    return json({}, 401);
  });
  await api.tokenManager.setTokens({ access: 'old', refresh: 'old-refresh' });
  await assert.rejects(api.apiClient('/auth/me/'), error => error.status === 401);
  assert.equal(refreshes, 1);
  assert.equal(protectedRequests, 2);
  assert.equal(storage.size, 0);
});

test('a non-401 retry failure preserves the refreshed session', async () => {
  let requests = 0;
  const { api } = harness('android', async url => {
    if (url.endsWith('/token/refresh/')) return json({ access: 'new', refresh: 'new-refresh' });
    return json({}, ++requests === 1 ? 401 : 500);
  });
  await api.tokenManager.setTokens({ access: 'old', refresh: 'old-refresh' });
  await assert.rejects(api.apiClient('/auth/me/'), error => error.status === 500);
  assert.equal(await api.tokenManager.getAccessToken(), 'new');
});

test('multipart keeps its boundary header managed by fetch', async () => {
  const requests = [];
  const { api } = harness('web', async (url, init) => {
    requests.push({ url, init });
    return json({});
  });
  await api.tokenManager.setTokens({ access: 'access', refresh: 'refresh' });
  const form = new FormData();
  form.append('avatar', 'image');
  await api.apiClient('/auth/me/', { method: 'PATCH', body: form });
  assert.equal(requests[0].init.headers.get('Content-Type'), null);
  assert.equal(requests[0].init.headers.get('Authorization'), 'Bearer access');
  assert.equal(requests[0].init.body, form);
});

test('login and verification store the backend nested token pair', async () => {
  const { auth, api } = harness('web', async url => json({
    user: { id: '1', email: 'member@example.test', role: 'buyer', is_verified: true },
    tokens: url.endsWith('/login/')
      ? { access: 'login-access', refresh: 'login-refresh' }
      : { access: 'verified-access', refresh: 'verified-refresh' },
  }));
  await auth.authService.login('member@example.test', 'password');
  assert.equal(await api.tokenManager.getRefreshToken(), 'login-refresh');
  await auth.authService.verifyEmail('member@example.test', '123456');
  assert.equal(await api.tokenManager.getAccessToken(), 'verified-access');
});

test('Clerk exchange sends a verified session and records its local session source', async () => {
  const requests = [];
  const { auth, api } = harness('web', async (url, init) => {
    requests.push({ url, init });
    return json({ user: { id: 'clerk-buyer', email: 'buyer@example.test', role: 'buyer', is_verified: true },
      tokens: { access: 'clerk-access', refresh: 'clerk-refresh' } });
  });
  const user = await auth.authService.exchangeClerk('clerk-session', 'buyer');
  assert.equal(user.id, 'clerk-buyer');
  assert.deepEqual(JSON.parse(requests[0].init.body), {
    token: 'clerk-session', role: 'buyer', accepted_policies: ['buyer_shipping_delivery'],
  });
  assert.equal(requests[0].init.headers.get('Authorization'), null);
  assert.equal(await api.tokenManager.getSessionSource(), 'clerk');
});

test('legacy sign-in links only after receiving its own Django tokens', async () => {
  const requests = [];
  const { auth } = harness('web', async (url, init) => {
    requests.push({ url, init });
    if (url.endsWith('/auth/clerk/link/')) return json({ message: 'connected' });
    return json({ user: { id: 'seller', email: 'seller@example.test', role: 'seller', is_verified: true },
      tokens: { access: 'django-access', refresh: 'django-refresh' } });
  }, { clerkToken: 'clerk-session' });
  await auth.authService.login('seller@example.test', 'existing-password');
  assert.equal(requests[0].init.headers.get('Authorization'), null);
  assert.equal(requests[1].init.headers.get('Authorization'), 'Bearer django-access');
  assert.deepEqual(JSON.parse(requests[1].init.body), { token: 'clerk-session' });
});

test('registration waits for verification and profile update keeps its Django fields', async () => {
  const requests = [];
  const { auth, api } = harness('web', async (url, init) => {
    requests.push({ url, init });
    if (url.endsWith('/auth/register/')) {
      return json({ user: { id: '1', email: 'member@example.test', role: 'buyer', is_verified: true } });
    }
    return json({ user: { id: '1', email: 'member@example.test', role: 'buyer', profile: { first_name: 'John', last_name: 'Kimari' } } });
  });
  const registered = await auth.authService.register('John Kimari', 'member@example.test', 'password123');
  assert.equal(registered.user.name, 'member');
  assert.match(requests[0].url, /\/auth\/register\/$/);
  assert.deepEqual(JSON.parse(requests[0].init.body), {
    email: 'member@example.test', password: 'password123', password_confirm: 'password123',
    role: 'buyer', accepted_policies: ['buyer_shipping_delivery'], first_name: 'John', last_name: 'Kimari',
  });
  assert.equal(requests[0].init.headers.get('Authorization'), null);
  assert.equal(requests.length, 1);
  assert.equal(await api.tokenManager.getAccessToken(), undefined);
  await api.tokenManager.setTokens({ access: 'access', refresh: 'refresh' });
  const updated = await auth.authService.updateProfile({ name: 'John Kimari', phoneNumber: '0700000000', bio: 'Maker' });
  assert.equal(updated.name, 'John Kimari');
  assert.deepEqual(JSON.parse(requests[1].init.body), {
    first_name: 'John', last_name: 'Kimari', phone_number: '0700000000', bio: 'Maker',
  });
  assert.equal(requests[1].init.headers.get('Authorization'), 'Bearer access');
});

test('startup current-user lookup uses bearer and /auth/me/', async () => {
  const requests = [];
  const { auth, api } = harness('web', async (url, init) => {
    requests.push({ url, init });
    return json({ id: '1', email: 'member@example.test', role: 'buyer' });
  });
  await api.tokenManager.setTokens({ access: 'saved-access', refresh: 'saved-refresh' });
  const user = await auth.authService.currentUser();
  assert.equal(user.id, '1');
  assert.match(requests[0].url, /\/auth\/me\/$/);
  assert.equal(requests[0].init.headers.get('Authorization'), 'Bearer saved-access');
});

test('logout sends current bearer and refresh after any rotation, then clears storage', async () => {
  const requests = [];
  const { auth, api, storage } = harness('web', async (url, init) => {
    requests.push({ url, init });
    if (url.endsWith('/token/refresh/')) return json({ access: 'new-access', refresh: 'new-refresh' });
    if (url.endsWith('/auth/me/')) return json({}, init.headers.get('Authorization') === 'Bearer old-access' ? 401 : 200);
    return json({ message: 'ok' });
  });
  await api.tokenManager.setTokens({ access: 'old-access', refresh: 'old-refresh' });
  await auth.authService.logout();
  const logout = requests.find(({ url }) => url.endsWith('/auth/logout/'));
  assert.equal(logout.init.headers.get('Authorization'), 'Bearer new-access');
  assert.deepEqual(JSON.parse(logout.init.body), { refresh: 'new-refresh' });
  assert.equal(storage.size, 0);
});

test('logout clears local credentials when the server rejects the session', async () => {
  const { auth, api, storage } = harness('web', async () => json({}, 401));
  await api.tokenManager.setTokens({ access: 'old', refresh: 'invalid' });
  await assert.rejects(auth.authService.logout());
  assert.equal(storage.size, 0);
});

test('password and OTP methods preserve backend request fields', async () => {
  const requests = [];
  const { auth, api } = harness('web', async (url, init) => {
    requests.push({ url, init });
    return json({ message: 'ok' });
  });
  await api.tokenManager.setTokens({ access: 'access', refresh: 'refresh' });
  await auth.authService.resendVerification('member@example.test');
  await auth.authService.sendPasswordReset('member@example.test');
  await auth.authService.verifyPasswordResetCode(' Member@Example.Test ', ' 123456 ');
  await auth.authService.resetPassword('member@example.test', '123456', 'new-password');
  await auth.authService.changePassword('old-password', 'new-password');
  assert.deepEqual(JSON.parse(requests[0].init.body), { email: 'member@example.test', otp_type: 'email_verification' });
  assert.ok(requests[2].url.includes('/auth/password-reset/verify/'));
  assert.deepEqual(JSON.parse(requests[2].init.body), {
    email: 'member@example.test', otp_code: '123456',
  });
  assert.equal(requests[2].init.headers.get('Authorization'), null);
  assert.deepEqual(JSON.parse(requests[3].init.body), {
    email: 'member@example.test', otp_code: '123456',
    new_password: 'new-password', new_password_confirm: 'new-password',
  });
  assert.equal(requests[4].init.headers.get('Authorization'), 'Bearer access');
  assert.deepEqual(JSON.parse(requests[4].init.body), {
    old_password: 'old-password', new_password: 'new-password', new_password_confirm: 'new-password',
  });
});
