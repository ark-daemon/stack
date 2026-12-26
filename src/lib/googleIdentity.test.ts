import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {generateGoogleNoncePair, type GoogleIdentityApi} from './googleIdentity';
import {generateGoogleNonce} from './googleNonce';

let moduleCounter = 0;

async function importFreshLoader(): Promise<typeof import('./googleIdentity')> {
  moduleCounter += 1;
  const specifier = `./googleIdentity.ts?case=${moduleCounter}`;
  return (await import(specifier)) as typeof import('./googleIdentity');
}

type Listener = () => void;

interface MockScriptElement {
  src: string;
  async: boolean;
  defer: boolean;
  onload: Listener | null;
  onerror: Listener | null;
  removedCount: number;
  listeners: Record<string, Listener[]>;
  addEventListener: (type: string, listener: Listener, options?: {once?: boolean}) => void;
  removeEventListener: (type: string, listener: Listener) => void;
  remove: () => void;
  emit: (type: 'load' | 'error') => void;
}

interface PendingTimer {
  id: number;
  fn: () => void;
  ms: number;
}

function createFakeApi(): GoogleIdentityApi {
  return {
    initialize() {},
    renderButton() {},
    prompt() {},
  };
}

function installMockDom(t: test.TestContext) {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');

  const headChildren: MockScriptElement[] = [];
  const createdScripts: MockScriptElement[] = [];
  let pendingTimers: PendingTimer[] = [];
  let nextTimerId = 1;

  const makeScript = (src = ''): MockScriptElement => {
    const entries: Record<string, Array<{raw: Listener; once: boolean}>> = {};
    const el: MockScriptElement = {
      src,
      async: false,
      defer: false,
      onload: null,
      onerror: null,
      removedCount: 0,
      listeners: {},
      addEventListener(type, listener, options) {
        (entries[type] ??= []).push({raw: listener, once: Boolean(options?.once)});
        el.listeners[type] = entries[type].map((entry) => entry.raw);
      },
      removeEventListener(type, listener) {
        entries[type] = (entries[type] ?? []).filter((entry) => entry.raw !== listener);
        el.listeners[type] = entries[type].map((entry) => entry.raw);
      },
      remove() {
        el.removedCount += 1;
        const idx = headChildren.indexOf(el);
        if (idx >= 0) {
          headChildren.splice(idx, 1);
        }
      },
      emit(type) {
        if (type === 'load') el.onload?.();
        if (type === 'error') el.onerror?.();
        for (const entry of [...(entries[type] ?? [])]) {
          if (entry.once) {
            el.removeEventListener(type, entry.raw);
          }
          entry.raw();
        }
      },
    };
    return el;
  };

  const mockWindow: {
    google?: {accounts?: {id?: GoogleIdentityApi}};
    setTimeout: (fn: () => void, ms: number) => number;
    clearTimeout: (id: number) => void;
  } = {
    setTimeout(fn, ms) {
      const id = nextTimerId++;
      pendingTimers.push({id, fn, ms});
      return id;
    },
    clearTimeout(id) {
      pendingTimers = pendingTimers.filter((timer) => timer.id !== id);
    },
  };

  const mockDocument = {
    head: {
      appendChild(el: MockScriptElement) {
        headChildren.push(el);
        return el;
      },
    },
    querySelector(selector: string) {
      return (
        headChildren.find((el) => el.src.length > 0 && selector.includes(el.src)) ?? null
      );
    },
    createElement(tag: string) {
      assert.equal(tag, 'script');
      const script = makeScript();
      createdScripts.push(script);
      return script;
    },
  };

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: mockWindow,
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: mockDocument,
  });

  t.after(() => {
    if (previousWindow) {
      Object.defineProperty(globalThis, 'window', previousWindow);
    } else {
      delete (globalThis as {window?: unknown}).window;
    }
    if (previousDocument) {
      Object.defineProperty(globalThis, 'document', previousDocument);
    } else {
      delete (globalThis as {document?: unknown}).document;
    }
  });

  return {
    headChildren,
    createdScripts,
    mockWindow,
    makeScript,
    getPendingTimers: () => [...pendingTimers],
    fireNextTimeout: () => {
      const timer = pendingTimers.shift();
      assert.ok(timer, 'Expected a pending timeout to fire');
      timer.fn();
      return timer.ms;
    },
  };
}

test('generateGoogleNonce builds a random raw nonce and matching SHA-256 hex digest', async () => {
  const first = await generateGoogleNonce();
  const second = await generateGoogleNoncePair();

  assert.match(first.rawNonce, /^[a-f0-9]{64}$/);
  assert.match(second.rawNonce, /^[a-f0-9]{64}$/);
  assert.notEqual(first.rawNonce, second.rawNonce);

  assert.ok(first.hashedNonce, 'Expected hashedNonce in WebCrypto environment');
  const expectedHash = crypto.createHash('sha256').update(first.rawNonce).digest('hex');
  assert.equal(first.hashedNonce, expectedHash);
});

test('loadGoogleIdentityScript removes failed script on error so retry appends a fresh script and succeeds', async (t) => {
  const dom = installMockDom(t);
  const {loadGoogleIdentityScript} = await importFreshLoader();

  const firstAttempt = loadGoogleIdentityScript();
  assert.equal(dom.createdScripts.length, 1);
  assert.equal(dom.headChildren.length, 1);

  const failedScript = dom.headChildren[0];
  failedScript.emit('error');
  await assert.rejects(firstAttempt, /Could not load Google Sign-In script\./);

  assert.equal(failedScript.removedCount, 1);
  assert.equal(failedScript.onload, null);
  assert.equal(failedScript.onerror, null);
  assert.equal(dom.headChildren.length, 0);
  assert.equal(dom.getPendingTimers().length, 0);

  const fakeApi = createFakeApi();
  const retryAttempt = loadGoogleIdentityScript();
  assert.equal(dom.createdScripts.length, 2);
  assert.equal(dom.headChildren.length, 1);

  const freshScript = dom.headChildren[0];
  assert.notEqual(freshScript, failedScript);
  dom.mockWindow.google = {accounts: {id: fakeApi}};
  freshScript.emit('load');

  const resolvedApi = await retryAttempt;
  assert.equal(resolvedApi, fakeApi);
  assert.equal(freshScript.removedCount, 0);
  assert.equal(dom.headChildren.length, 1);
  assert.equal(dom.getPendingTimers().length, 0);
});

test('loadGoogleIdentityScript removes hung script on timeout so retry appends a fresh script and succeeds', async (t) => {
  const dom = installMockDom(t);
  const {loadGoogleIdentityScript} = await importFreshLoader();

  const firstAttempt = loadGoogleIdentityScript();
  assert.equal(dom.createdScripts.length, 1);
  assert.equal(dom.headChildren.length, 1);

  const hungScript = dom.headChildren[0];
  const timeoutMs = dom.fireNextTimeout();
  assert.equal(timeoutMs, 8000);
  await assert.rejects(firstAttempt, /Google Sign-In timed out\./);

  assert.equal(hungScript.removedCount, 1);
  assert.equal(hungScript.onload, null);
  assert.equal(hungScript.onerror, null);
  assert.equal(dom.headChildren.length, 0);
  assert.equal(dom.getPendingTimers().length, 0);

  const fakeApi = createFakeApi();
  const retryAttempt = loadGoogleIdentityScript();
  assert.equal(dom.createdScripts.length, 2);
  assert.equal(dom.headChildren.length, 1);

  const freshScript = dom.headChildren[0];
  assert.notEqual(freshScript, hungScript);
  dom.mockWindow.google = {accounts: {id: fakeApi}};
  freshScript.emit('load');

  const resolvedApi = await retryAttempt;
  assert.equal(resolvedApi, fakeApi);
  assert.equal(freshScript.removedCount, 0);
  assert.equal(dom.headChildren.length, 1);
});

test('loadGoogleIdentityScript removes pre-existing script on timeout and detaches listeners', async (t) => {
  const dom = installMockDom(t);
  const {loadGoogleIdentityScript} = await importFreshLoader();
  const existingScript = dom.makeScript('https://accounts.google.com/gsi/client');
  dom.headChildren.push(existingScript);

  const attempt = loadGoogleIdentityScript();
  assert.equal(dom.createdScripts.length, 0);
  assert.equal(existingScript.listeners.load?.length, 1);
  assert.equal(existingScript.listeners.error?.length, 1);

  dom.fireNextTimeout();
  await assert.rejects(attempt, /Google Sign-In timed out\./);

  assert.equal(existingScript.removedCount, 1);
  assert.equal(existingScript.listeners.load?.length, 0);
  assert.equal(existingScript.listeners.error?.length, 0);
  assert.equal(dom.headChildren.length, 0);
});

test('loadGoogleIdentityScript removes script when load fires without initializing google.accounts.id', async (t) => {
  const dom = installMockDom(t);
  const {loadGoogleIdentityScript} = await importFreshLoader();

  const firstAttempt = loadGoogleIdentityScript();
  const deadScript = dom.headChildren[0];
  deadScript.emit('load');
  await assert.rejects(firstAttempt, /Google Sign-In did not initialize\./);

  assert.equal(deadScript.removedCount, 1);
  assert.equal(dom.headChildren.length, 0);

  const fakeApi = createFakeApi();
  const retryAttempt = loadGoogleIdentityScript();
  const freshScript = dom.headChildren[0];
  assert.notEqual(freshScript, deadScript);
  dom.mockWindow.google = {accounts: {id: fakeApi}};
  freshScript.emit('load');

  assert.equal(await retryAttempt, fakeApi);
  assert.equal(freshScript.removedCount, 0);
});

test('loadGoogleIdentityScript preserves script when window.google.accounts.id is already initialized', async (t) => {
  const dom = installMockDom(t);
  const {loadGoogleIdentityScript} = await importFreshLoader();
  const fakeApi = createFakeApi();
  const existingScript = dom.makeScript('https://accounts.google.com/gsi/client');
  dom.headChildren.push(existingScript);
  dom.mockWindow.google = {accounts: {id: fakeApi}};

  const resolved = await loadGoogleIdentityScript();
  assert.equal(resolved, fakeApi);
  assert.equal(existingScript.removedCount, 0);
  assert.equal(dom.headChildren.length, 1);
  assert.equal(dom.createdScripts.length, 0);
  assert.equal(dom.getPendingTimers().length, 0);
});

test('loadGoogleIdentityScript does not remove script if google.accounts.id initializes before error/timeout handler runs', async (t) => {
  const dom = installMockDom(t);
  const {loadGoogleIdentityScript} = await importFreshLoader();
  const fakeApi = createFakeApi();

  const attempt = loadGoogleIdentityScript();
  const script = dom.headChildren[0];
  dom.mockWindow.google = {accounts: {id: fakeApi}};
  dom.fireNextTimeout();

  await assert.rejects(attempt, /Google Sign-In timed out\./);
  assert.equal(script.removedCount, 0);
  assert.equal(dom.headChildren.length, 1);
  assert.equal(await loadGoogleIdentityScript(), fakeApi);
});
