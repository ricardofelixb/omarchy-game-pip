const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Model.js is a QML library (".pragma library"); run it as-is in a VM context.
const source = fs.readFileSync(`${__dirname}/../Model.js`, 'utf8').replace(/^\.pragma library\s*$/m, '');
const context = vm.createContext({});
vm.runInContext(source, context);
const Model = context;

const client = (props) => ({
  address: '0x1', mapped: true, class: 'firefox', initialClass: 'firefox',
  contentType: 'none', focusHistoryID: 3, workspace: { id: 1, name: '1' }, size: [1920, 1080], ...props,
});
const monitor = (active, special = 0) => ({
  activeWorkspace: { id: active, name: String(active) },
  specialWorkspace: { id: special, name: special ? `special:s${special}` : '' },
});

test('a steam_app class is a game', () => {
  assert.equal(Model.isGame(client({ class: 'steam_app_1245620' })), true);
});

test('the initial class is used when the class is empty', () => {
  assert.equal(Model.isGame(client({ class: '', initialClass: 'steam_app_730' })), true);
});

test('contentType game is a game whatever the class', () => {
  assert.equal(Model.isGame(client({ contentType: 'game' })), true);
});

test('non-game windows are ignored, including the Steam client and lookalikes', () => {
  for (const cls of ['firefox', 'steam', 'steam_app_', 'steam_app_12x', 'my_steam_app_12'])
    assert.equal(Model.isGame(client({ class: cls, initialClass: cls })), false, cls);
  assert.equal(Model.isGame(client({ contentType: 'video' })), false);
});

test('an unmapped game window is ignored', () => {
  assert.equal(Model.isGame(client({ class: 'steam_app_1', mapped: false })), false);
});

test('pickGame takes the most recently focused game (lowest focusHistoryID)', () => {
  const picked = Model.pickGame([
    client({ address: '0xa', class: 'steam_app_1', focusHistoryID: 4 }),
    client({ address: '0xb', class: 'steam_app_2', focusHistoryID: 1 }),
    client({ address: '0xc', focusHistoryID: 0 }),
  ]);
  assert.equal(picked.address, '0xb');
});

test('pickGame returns null with no game', () => {
  assert.equal(Model.pickGame([client({})]), null);
  assert.equal(Model.pickGame([]), null);
  assert.equal(Model.pickGame(null), null);
});

test('hidden when the game workspace is active on any monitor', () => {
  const game = client({ class: 'steam_app_1', workspace: { id: 5, name: '5' } });
  assert.equal(Model.shouldShow(game, [monitor(1), monitor(5)]), false);
});

test('shown when the game is on a workspace no monitor displays', () => {
  const game = client({ class: 'steam_app_1', workspace: { id: 5, name: '5' } });
  assert.equal(Model.shouldShow(game, [monitor(1), monitor(2)]), true);
});

test('a game on a special workspace is hidden while that special workspace is shown', () => {
  const game = client({ class: 'steam_app_1', workspace: { id: -98, name: 'special:scratchpad' } });
  assert.equal(Model.shouldShow(game, [monitor(1, -98)]), false);
  assert.equal(Model.shouldShow(game, [monitor(1, 0)]), true);
});

test('no game means nothing is shown', () => {
  assert.equal(Model.shouldShow(null, [monitor(1)]), false);
});

test('pipSize is 22% of the screen width with the game aspect', () => {
  const size = Model.pipSize(2560, 1440, [1920, 1080]);
  assert.equal(size.width, Math.round(2560 * 0.22));
  assert.equal(size.height, Math.round(size.width * 1080 / 1920));
});

test('pipSize falls back to 16:9 and caps very tall games', () => {
  assert.equal(Model.pipSize(1000, 1000, null).height, Math.round(220 * 9 / 16));
  assert.ok(Model.pipSize(1000, 1000, [100, 1000]).height <= 400);
});

test('only a valid address can be focused', () => {
  assert.equal(Model.focusCommand('0x55ab1941fe90'), 'hl.dsp.focus({ window = "address:0x55ab1941fe90" })');
  assert.equal(Model.focusCommand('55ab'), 'hl.dsp.focus({ window = "address:0x55ab" })');
  assert.equal(Model.focusCommand('x"}) os.exit()'), '');
});

test('a window that turns into a game later is picked once its contentType changes', () => {
  const window = client({ address: '0xd', class: 'some-launcher', contentType: 'none' });
  assert.equal(Model.pickGame([window]), null);
  assert.equal(Model.pickGame([{ ...window, contentType: 'game' }]).address, '0xd');
});

const env = (...entries) => entries.join('\0') + '\0';

test('an environment with a nonzero SteamAppId or SteamGameId was launched by Steam', () => {
  assert.equal(Model.steamLaunched(env('HOME=/home/a', 'SteamAppId=730', 'SteamClientLaunch=1')), true);
  assert.equal(Model.steamLaunched(env('SteamGameId=2358720')), true);
});

test('an environment without them, or with 0 or junk, was not', () => {
  assert.equal(Model.steamLaunched(env('HOME=/home/a', 'PATH=/bin')), false);
  assert.equal(Model.steamLaunched(env('SteamAppId=0', 'SteamGameId=0')), false);
  assert.equal(Model.steamLaunched(env('SteamAppId=', 'SteamAppId=abc', 'NotSteamAppId=730')), false);
  assert.equal(Model.steamLaunched(''), false);
  assert.equal(Model.steamLaunched(null), false);
});

test('a window whose pid was launched by Steam is a game, whatever its class', () => {
  const cs2 = client({ class: 'cs2', pid: 4242 });
  assert.equal(Model.isGame(cs2, { 4242: true }), true);
  assert.equal(Model.pickGame([cs2], { 4242: true }).class, 'cs2');
});

test('a window whose pid is not known to be launched by Steam is not a game', () => {
  const app = client({ class: 'cs2', pid: 4242 });
  assert.equal(Model.isGame(app, {}), false);
  assert.equal(Model.isGame(app, { 4242: false }), false);
  assert.equal(Model.isGame(app), false);
});

test('the Steam client windows are never games, even with Steam env or contentType', () => {
  for (const cls of ['steam', 'steamwebhelper'])
    assert.equal(Model.isGame(client({ class: cls, initialClass: cls, pid: 7, contentType: 'game' }), { 7: true }), false, cls);
});

test('an invalid pid is ignored', () => {
  for (const pid of [0, -1, 1.5, '12', 'x', null, undefined, NaN])
    assert.equal(Model.isGame(client({ pid }), { 0: true, '-1': true, '1.5': true, 12: true, null: true, NaN: true }), false, String(pid));
  assert.deepEqual(Array.from(Model.pidsToCheck([client({ pid: 0 }), client({ pid: -5 }), client({ pid: 'x' })], {})), []);
});

test('pidsToCheck lists each unchecked pid once and skips cached ones and the Steam client', () => {
  const clients = [
    client({ pid: 10 }), client({ pid: 10 }), client({ pid: 11 }),
    client({ pid: 12, class: 'steam' }), client({ pid: 13, mapped: false }),
  ];
  assert.deepEqual(Array.from(Model.pidsToCheck(clients, { 11: false })), [10]);
});

test('prune drops cache entries for pids that are gone and keeps the same object otherwise', () => {
  const cache = { 10: true, 11: false };
  assert.equal(Model.prune(cache, [client({ pid: 10 }), client({ pid: 11 })]), cache);
  assert.deepEqual({ ...Model.prune(cache, [client({ pid: 10 })]) }, { 10: true });
});
