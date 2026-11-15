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
