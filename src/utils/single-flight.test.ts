import { describe, expect, it } from '@jest/globals';

import { createSingleFlight } from './single-flight';

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createSingleFlight', () => {
  it('runs a job once when nothing is in flight', async () => {
    const run = createSingleFlight();
    let calls = 0;
    await run('k', async () => {
      calls++;
    });
    expect(calls).toBe(1);
  });

  it('collapses callers that arrive mid-run into one trailing run', async () => {
    const run = createSingleFlight();
    const gates = [deferred(), deferred()];
    let calls = 0;
    const job = () => gates[calls++].promise;

    const first = run('k', job);
    const second = run('k', job);
    const third = run('k', job);
    const fourth = run('k', job);
    expect(second).toBe(third);
    expect(third).toBe(fourth);

    await tick();
    expect(calls).toBe(1);
    gates[0].resolve();
    await first;
    await tick();
    expect(calls).toBe(2);
    gates[1].resolve();
    await second;
    expect(calls).toBe(2);
  });

  it('starts fresh after everything settled', async () => {
    const run = createSingleFlight();
    let calls = 0;
    const job = async () => {
      calls++;
    };
    await run('k', job);
    await run('k', job);
    expect(calls).toBe(2);
  });

  it('keeps keys independent', async () => {
    const run = createSingleFlight();
    const gate = deferred();
    let other = 0;
    const a = run('a', () => gate.promise);
    await run('b', async () => {
      other++;
    });
    expect(other).toBe(1);
    gate.resolve();
    await a;
  });

  it('still runs the queued job after the running one fails, and reports each outcome', async () => {
    const run = createSingleFlight();
    const gate = deferred();
    let calls = 0;
    const job = () => {
      calls++;
      return calls === 1 ? gate.promise : Promise.resolve();
    };
    const first = run('k', job);
    const second = run('k', job);
    gate.reject(new Error('boom'));
    await expect(first).rejects.toThrow('boom');
    await expect(second).resolves.toBeUndefined();
    expect(calls).toBe(2);
  });
});
