import assert from 'node:assert/strict';
import test from 'node:test';
import { registerPausedJudgeRoutes } from '../server/judge-pause.ts';
import { JUDGE_PAUSED, JUDGE_PAUSE_MESSAGE } from '../shared/judge-policy.ts';

test('both execution and scored submission are paused', () => {
  const registered = new Map();
  registerPausedJudgeRoutes({ post(path, handler) { registered.set(path, handler); } });
  assert.deepEqual([...registered.keys()], ['/execute', '/submissions']);
  assert.equal(JUDGE_PAUSED, true);
  for (const handler of registered.values()) {
    let status, body;
    const response = { status(value) { status = value; return this; }, json(value) { body = value; } };
    const request = new Proxy({}, { get() { throw new Error('Paused route must not read untrusted input'); } });
    handler(request, response);
    assert.equal(status, 503);
    assert.equal(body.code, 'JUDGE_PAUSED');
    assert.equal(body.error, JUDGE_PAUSE_MESSAGE);
  }
});
