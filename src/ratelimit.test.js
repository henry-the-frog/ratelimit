import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TokenBucket, FixedWindow, SlidingWindowLog, LeakyBucket, KeyedRateLimiter } from './ratelimit.js';

describe('TokenBucket', () => {
  it('allows within capacity', () => {
    const b = new TokenBucket(10, 1);
    assert.ok(b.tryAcquire().allowed);
  });
  it('depletes tokens', () => {
    const b = new TokenBucket(3, 0);
    assert.ok(b.tryAcquire().allowed);
    assert.ok(b.tryAcquire().allowed);
    assert.ok(b.tryAcquire().allowed);
    assert.ok(!b.tryAcquire().allowed);
  });
  it('reports remaining', () => {
    const b = new TokenBucket(5, 0);
    b.tryAcquire();
    assert.equal(b.tryAcquire().remaining, 3);
  });
  it('returns retryAfter', () => {
    const b = new TokenBucket(1, 1);
    b.tryAcquire();
    const result = b.tryAcquire();
    assert.ok(!result.allowed);
    assert.ok(result.retryAfter > 0);
  });
  it('multiple tokens', () => {
    const b = new TokenBucket(10, 0);
    assert.ok(b.tryAcquire(5).allowed);
    assert.ok(b.tryAcquire(5).allowed);
    assert.ok(!b.tryAcquire(1).allowed);
  });
});

describe('FixedWindow', () => {
  it('allows within limit', () => {
    const w = new FixedWindow(3, 1000);
    assert.ok(w.tryAcquire().allowed);
    assert.ok(w.tryAcquire().allowed);
    assert.ok(w.tryAcquire().allowed);
    assert.ok(!w.tryAcquire().allowed);
  });
  it('reports remaining', () => {
    const w = new FixedWindow(5, 1000);
    w.tryAcquire();
    assert.equal(w.tryAcquire().remaining, 3);
  });
  it('returns retryAfter', () => {
    const w = new FixedWindow(1, 1000);
    w.tryAcquire();
    const r = w.tryAcquire();
    assert.ok(!r.allowed);
    assert.ok(r.retryAfter > 0);
  });
});

describe('SlidingWindowLog', () => {
  it('allows within limit', () => {
    const w = new SlidingWindowLog(3, 1000);
    assert.ok(w.tryAcquire().allowed);
    assert.ok(w.tryAcquire().allowed);
    assert.ok(w.tryAcquire().allowed);
    assert.ok(!w.tryAcquire().allowed);
  });
  it('remaining property', () => {
    const w = new SlidingWindowLog(5, 1000);
    w.tryAcquire();
    w.tryAcquire();
    assert.equal(w.remaining, 3);
  });
});

describe('LeakyBucket', () => {
  it('allows within capacity', () => {
    const b = new LeakyBucket(3, 1);
    assert.ok(b.tryAcquire().allowed);
    assert.ok(b.tryAcquire().allowed);
    assert.ok(b.tryAcquire().allowed);
    assert.ok(!b.tryAcquire().allowed);
  });
  it('reports remaining', () => {
    const b = new LeakyBucket(5, 1);
    b.tryAcquire();
    assert.equal(b.tryAcquire().remaining, 3);
  });
});

describe('KeyedRateLimiter', () => {
  it('separate limits per key', () => {
    const krl = new KeyedRateLimiter(() => new FixedWindow(2, 1000));
    assert.ok(krl.tryAcquire('user1').allowed);
    assert.ok(krl.tryAcquire('user1').allowed);
    assert.ok(!krl.tryAcquire('user1').allowed);
    assert.ok(krl.tryAcquire('user2').allowed); // different key
  });
  it('tracks keys', () => {
    const krl = new KeyedRateLimiter(() => new FixedWindow(5, 1000));
    krl.tryAcquire('a');
    krl.tryAcquire('b');
    assert.deepStrictEqual(krl.keys, ['a', 'b']);
  });
  it('cleanup', () => {
    const krl = new KeyedRateLimiter(() => new FixedWindow(5, 1000));
    krl.tryAcquire('a');
    krl.tryAcquire('b');
    assert.equal(krl.cleanup(), 2);
    assert.equal(krl.keys.length, 0);
  });
});
