'use strict';

const fs = require('fs');
const path = require('path');
const { loadAlfred } = require('./helpers/gas-env');

const OWNER = 'owner@example.test';
const OTHER = 'other@example.test';
const FAKE_GEMINI = 'fake-gemini-key-for-tests-only';
const FAKE_EB_KEY = 'fake-private-key-for-tests-only';
const FAKE_EB_SESSION = 'fake-session-for-tests-only';

function loadAs(email) {
  const scriptStore = new Map([
    ['ALFRED_OWNER', OWNER],
    ['GEMINI_API_KEY', FAKE_GEMINI],
    ['CACHE_TTL', '60'],
  ]);
  const userStore = new Map([
    ['EB_APP_ID', 'fake-app-id'],
    ['EB_PRIVATE_KEY', FAKE_EB_KEY],
    ['EB_SESSION_ID', FAKE_EB_SESSION],
    ['LEP_RATE', '0.025'],
  ]);
  const g = loadAlfred({ email, scriptStore, userStore });
  return { g, scriptStore, userStore };
}

describe('secrets jamais renvoyés au client', () => {
  test('getSavingsProps (propriétaire) : valeurs secrètes masquées, configured=true', () => {
    const { g } = loadAs(OWNER);
    const props = g.getSavingsProps();
    const serialized = JSON.stringify(props);
    expect(serialized).not.toContain(FAKE_GEMINI);
    expect(serialized).not.toContain(FAKE_EB_KEY);
    expect(serialized).not.toContain(FAKE_EB_SESSION);

    const byKey = Object.fromEntries(props.map(p => [p.key, p]));
    expect(byKey.GEMINI_API_KEY).toMatchObject({ value: '', secret: true, configured: true });
    expect(byKey.EB_PRIVATE_KEY).toMatchObject({ value: '', secret: true, configured: true });
    expect(byKey.EB_SESSION_ID).toMatchObject({ value: '', secret: true, configured: true });
    // Les paramètres d'épargne non sensibles restent lisibles par l'UI.
    expect(byKey.LEP_RATE.value).toBe('0.025');
  });

  test('getSavingsProps (non-propriétaire) : aucune entrée GEMINI_*', () => {
    const { g } = loadAs(OTHER);
    const props = g.getSavingsProps();
    expect(props.some(p => p.key.startsWith('GEMINI_'))).toBe(false);
    expect(JSON.stringify(props)).not.toContain(FAKE_EB_KEY);
  });

  test('getSavingsProps : secret absent → configured=false, toujours sans valeur', () => {
    const g = loadAlfred({ email: OWNER, scriptStore: new Map([['ALFRED_OWNER', OWNER]]), userStore: new Map() });
    const byKey = Object.fromEntries(g.getSavingsProps().map(p => [p.key, p]));
    expect(byKey.EB_APP_ID).toMatchObject({ value: '', secret: true, configured: false });
    expect(byKey.EB_PRIVATE_KEY).toMatchObject({ value: '', secret: true, configured: false });
  });

  test('getAllProps : secrets masqués pour le propriétaire, ScriptProperties invisibles pour les autres', () => {
    const owner = loadAs(OWNER).g.getAllProps();
    expect(JSON.stringify(owner)).not.toContain(FAKE_GEMINI);
    expect(JSON.stringify(owner)).not.toContain(FAKE_EB_KEY);
    expect(owner.find(p => p.key === 'GEMINI_API_KEY'))
      .toMatchObject({ value: '', secret: true, configured: true, source: 'script' });
    expect(owner.find(p => p.key === 'CACHE_TTL'))
      .toMatchObject({ value: '60', source: 'script' });

    const other = loadAs(OTHER).g.getAllProps();
    expect(other.some(p => p.source === 'script')).toBe(false);
    expect(JSON.stringify(other)).not.toContain(FAKE_EB_SESSION);
  });

  test('les helpers de lecture/écriture de propriétés sont privés (suffixe _ GAS)', () => {
    const { g } = loadAs(OWNER);
    expect(typeof g.getProp_).toBe('function');
    expect(typeof g.setProp_).toBe('function');
    expect(typeof g.getUserProp_).toBe('function');
    expect(g.getProp).toBeUndefined();
    expect(g.setProp).toBeUndefined();
    expect(g.getUserProp).toBeUndefined();
  });

  test('client : la connexion bancaire lit configured, les secrets sont en champ password masqué', () => {
    const script = fs.readFileSync(path.resolve(__dirname, '../gas/scripts/Script.html'), 'utf8');
    const connect = fs.readFileSync(path.resolve(__dirname, '../gas/modals/Connect.html'), 'utf8');
    expect(script).toContain('p.configured ?? !!p.value');
    expect(script).toContain("p.secret ? 'type=\"password\"'");
    expect(script).toContain('configuré — saisir pour remplacer');
    expect(connect).toContain('id="conn-bearer" type="password"');
  });
});

describe('écriture des ScriptProperties réservée au propriétaire', () => {
  test('non-propriétaire : setAnyProp/deleteProp sur script refusés, valeur inchangée', () => {
    const { g, scriptStore } = loadAs(OTHER);
    expect(() => g.setAnyProp('script', 'GEMINI_API_KEY', 'fake-replacement')).toThrow(/propriétaire/);
    expect(scriptStore.get('GEMINI_API_KEY')).toBe(FAKE_GEMINI);
    expect(() => g.deleteProp('script', 'GEMINI_API_KEY')).toThrow(/propriétaire/);
    expect(scriptStore.has('GEMINI_API_KEY')).toBe(true);
  });

  test('propriétaire : setAnyProp/deleteProp sur script autorisés', () => {
    const { g, scriptStore } = loadAs(OWNER);
    expect(g.setAnyProp('script', 'GEMINI_API_KEY', 'fake-new-key')).toBe(true);
    expect(scriptStore.get('GEMINI_API_KEY')).toBe('fake-new-key');
    expect(g.deleteProp('script', 'GEMINI_API_KEY')).toBe(true);
    expect(scriptStore.has('GEMINI_API_KEY')).toBe(false);
  });

  test('ALFRED_OWNER absent ou email vide : jamais propriétaire', () => {
    const g = loadAlfred({ email: '', scriptStore: new Map(), userStore: new Map() });
    expect(() => g.setAnyProp('script', 'X', '1')).toThrow(/propriétaire/);
    expect(g.getAllProps().some(p => p.source === 'script')).toBe(false);
  });

  test('source inconnue refusée, écriture user toujours possible pour soi-même', () => {
    const { g, userStore } = loadAs(OTHER);
    expect(() => g.setAnyProp('ailleurs', 'X', '1')).toThrow(/inconnue/);
    expect(() => g.deleteProp('ailleurs', 'X')).toThrow(/inconnue/);
    expect(g.setAnyProp('user', 'EB_PRIVATE_KEY', 'fake-rotated-key')).toBe(true);
    expect(userStore.get('EB_PRIVATE_KEY')).toBe('fake-rotated-key');
    expect(g.deleteProp('user', 'EB_PRIVATE_KEY')).toBe(true);
    expect(userStore.has('EB_PRIVATE_KEY')).toBe(false);
  });
});

describe('cache isolé par utilisateur', () => {
  test('deux utilisateurs, même clé logique, cache partagé : aucune fuite', () => {
    const cacheStore = new Map();
    const a = loadAlfred({ email: 'a@example.test', scriptStore: new Map(), userStore: new Map(), cacheStore });
    const b = loadAlfred({ email: 'b@example.test', scriptStore: new Map(), userStore: new Map(), cacheStore });

    expect(a.getCached('forecast', () => ({ owner: 'A' }))).toEqual({ owner: 'A' });
    // B ne doit pas recevoir la valeur de A : son fn est bien appelé.
    expect(b.getCached('forecast', () => ({ owner: 'B' }))).toEqual({ owner: 'B' });
    expect(a.getCached('forecast', () => ({ owner: 'A2' }))).toEqual({ owner: 'A' });

    // Aucune clé générique partagée, et l'email n'apparaît pas en clair.
    expect(cacheStore.has('forecast')).toBe(false);
    for (const key of cacheStore.keys()) {
      expect(key).not.toContain('a@example.test');
      expect(key).not.toContain('b@example.test');
    }
    expect(a.userCacheKey_('forecast')).not.toBe(b.userCacheKey_('forecast'));
  });

  test('invalidateCache ne supprime que les entrées de l’utilisateur courant', () => {
    const cacheStore = new Map();
    const a = loadAlfred({ email: 'a@example.test', scriptStore: new Map(), userStore: new Map(), cacheStore });
    const b = loadAlfred({ email: 'b@example.test', scriptStore: new Map(), userStore: new Map(), cacheStore });
    a.getCached('forecast', () => ({ owner: 'A' }));
    b.getCached('forecast', () => ({ owner: 'B' }));

    a.invalidateCache();
    expect(cacheStore.has(a.userCacheKey_('forecast'))).toBe(false);
    expect(cacheStore.has(b.userCacheKey_('forecast'))).toBe(true);
    expect(b.getCached('forecast', () => ({ owner: 'B2' }))).toEqual({ owner: 'B' });
  });
});
