import test from 'node:test';
import assert from 'node:assert/strict';
import { utilization, memory } from './metrics.ts';

test('exclude guest duplicates and count I/O wait as idle', () => {
  const start = 'cpu 10 0 0 10 0 0 0 0 0 0';
  assert.equal(utilization(start,'cpu 20 0 0 30 10 0 0 0 5 0'),250);
  assert.equal(utilization(start,'cpu 10 0 0 20 0 0 0 0'),0);
  assert.equal(utilization(start,'cpu 20 0 0 10 0 0 0 0'),1000);
  assert.throws(() => utilization(start,start));
});
test('use available memory, not free memory', () => {
  assert.deepEqual(memory('MemTotal: 8 kB\nMemFree: 1 kB\nMemAvailable: 5 kB'),{used:3072,total:8192});
  assert.throws(() => memory('MemTotal: 8 kB'));
});
