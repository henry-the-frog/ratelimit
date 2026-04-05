// ratelimit.js — Rate Limiter

// ===== Token Bucket =====
export class TokenBucket {
  constructor(capacity, refillRate) {
    this.capacity = capacity;
    this.refillRate = refillRate; // tokens per second
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }

  _refill() {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillRate);
    this.lastRefill = now;
  }

  tryAcquire(tokens = 1) {
    this._refill();
    if (this.tokens >= tokens) { this.tokens -= tokens; return { allowed: true, remaining: Math.floor(this.tokens) }; }
    return { allowed: false, remaining: 0, retryAfter: Math.ceil((tokens - this.tokens) / this.refillRate * 1000) };
  }

  get remaining() { this._refill(); return Math.floor(this.tokens); }
}

// ===== Fixed Window =====
export class FixedWindow {
  constructor(maxRequests, windowMs) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.count = 0;
    this.windowStart = Date.now();
  }

  _checkWindow() {
    const now = Date.now();
    if (now - this.windowStart >= this.windowMs) {
      this.count = 0;
      this.windowStart = now;
    }
  }

  tryAcquire() {
    this._checkWindow();
    if (this.count < this.maxRequests) {
      this.count++;
      return { allowed: true, remaining: this.maxRequests - this.count };
    }
    return { allowed: false, remaining: 0, retryAfter: this.windowMs - (Date.now() - this.windowStart) };
  }
}

// ===== Sliding Window Log =====
export class SlidingWindowLog {
  constructor(maxRequests, windowMs) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.timestamps = [];
  }

  tryAcquire() {
    const now = Date.now();
    this.timestamps = this.timestamps.filter(t => now - t < this.windowMs);
    if (this.timestamps.length < this.maxRequests) {
      this.timestamps.push(now);
      return { allowed: true, remaining: this.maxRequests - this.timestamps.length };
    }
    const oldestValid = this.timestamps[0];
    return { allowed: false, remaining: 0, retryAfter: this.windowMs - (now - oldestValid) };
  }

  get remaining() {
    this.timestamps = this.timestamps.filter(t => Date.now() - t < this.windowMs);
    return this.maxRequests - this.timestamps.length;
  }
}

// ===== Leaky Bucket =====
export class LeakyBucket {
  constructor(capacity, leakRate) {
    this.capacity = capacity;
    this.leakRate = leakRate; // per second
    this.water = 0;
    this.lastLeak = Date.now();
  }

  _leak() {
    const now = Date.now();
    const elapsed = (now - this.lastLeak) / 1000;
    this.water = Math.max(0, this.water - elapsed * this.leakRate);
    this.lastLeak = now;
  }

  tryAcquire() {
    this._leak();
    if (this.water < this.capacity) { this.water++; return { allowed: true, remaining: Math.floor(this.capacity - this.water) }; }
    return { allowed: false, remaining: 0 };
  }
}

// ===== Per-Key Limiter =====
export class KeyedRateLimiter {
  constructor(factory) {
    this.factory = factory;
    this.limiters = new Map();
  }

  getLimiter(key) {
    if (!this.limiters.has(key)) this.limiters.set(key, this.factory());
    return this.limiters.get(key);
  }

  tryAcquire(key) {
    return this.getLimiter(key).tryAcquire();
  }

  // Clean up expired limiters
  cleanup(maxAge = 60000) {
    // Simple approach: remove all
    const sizeBefore = this.limiters.size;
    this.limiters.clear();
    return sizeBefore;
  }

  get keys() { return [...this.limiters.keys()]; }
}
