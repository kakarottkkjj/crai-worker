import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createShellIsolation } from './shell-isolation.mjs';

function fixture(exec, parentUid = 1001) {
  const launches = [];
  const isolation = createShellIsolation({ cwd: '/fixture', env: { LANG: 'C.UTF-8' } }, {
    exec, parentUid, launch: (...args) => { launches.push(args); },
  });
  return { isolation, launches };
}

for (const [label, probe] of [
  ['sudo denied', async () => { throw new Error('denied'); }],
  ['unexpected UID', async () => ({ stdout: '1001\n' })],
]) {
  test(`${label}: no shell is launched`, async () => {
    const { isolation, launches } = fixture(probe);
    assert.throws(() => isolation.spawnBash('true', 'ignore'), /Không chạy lệnh/);
    await assert.rejects(isolation.verify(), /Không chạy lệnh/);
    assert.throws(() => isolation.spawnBash('true', 'ignore'), /Không chạy lệnh/);
    assert.equal(launches.length, 0);
  });
}

test('verified launch uses the same sudo boundary and a clean environment', async () => {
  let probeArgs;
  const { isolation, launches } = fixture(async (...args) => {
    probeArgs = args;
    return { stdout: '65534\n' };
  });
  await isolation.verify();
  isolation.spawnBash('printf hello', ['ignore', 'pipe', 'pipe']);
  const [[executable, args, options]] = launches;
  const prefix = ['-n', '-u', 'nobody', '--', '/usr/bin/env', '-i', 'LANG=C.UTF-8'];
  assert.equal(executable, '/usr/bin/sudo');
  assert.deepEqual(probeArgs[1], [...prefix, '/usr/bin/id', '-u']);
  assert.deepEqual(args, [...prefix, '/bin/bash', '-c', 'umask 000; printf hello']);
  assert.deepEqual(probeArgs[2].env, {});
  assert.deepEqual(options.env, {});
});

test('a failed recheck revokes earlier verification', async () => {
  let uid = '65534';
  const { isolation, launches } = fixture(async () => ({ stdout: uid }));
  await isolation.verify();
  uid = '1001';
  await assert.rejects(isolation.verify());
  assert.throws(() => isolation.spawnBash('true', 'ignore'));
  assert.equal(launches.length, 0);
});

test('a parent already running under nobody is rejected', async () => {
  let probed = false;
  const { isolation, launches } = fixture(async () => { probed = true; }, 65534);
  await assert.rejects(isolation.verify());
  assert.equal(probed, false);
  assert.throws(() => isolation.spawnBash('true', 'ignore'));
  assert.equal(launches.length, 0);
});
