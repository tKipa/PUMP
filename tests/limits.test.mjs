
import assert from 'node:assert/strict';
import { MAX_MULTIPLIER, MIN_STAKE_USD, MAX_STAKE_USD, MAX_PAYOUT_USD, cappedPayout, isValidStake, marketValue, multiplierFrom, mulberry, rollRound, sideOf, roundUsd } from '../src/lib/pump-engine.js';
assert.equal(MIN_STAKE_USD, 0.1);
assert.equal(MAX_STAKE_USD, 100);
assert.equal(MAX_MULTIPLIER, 10000);
for(const x of [0.1, 0.11, 1, 99.99, 100]) assert.ok(isValidStake(x));
for(const x of [0, 0.09, 0.101, 100.01, Infinity, NaN, '1']) assert.ok(!isValidStake(x));
assert.equal(cappedPayout(0.1, 10000), 1000);
assert.equal(cappedPayout(100, 10000), MAX_PAYOUT_USD);
assert.equal(cappedPayout(0.1, 99999), 1000);
assert.equal(cappedPayout(0.1, 1.15), 0.12);
assert.equal(roundUsd(0.3 - 0.2), 0.1);
let capSeeds = {};
for(let seed=0;seed<1000000;seed++){
  const r=mulberry(seed);
  const u=r(); const side=r()>0.5?'pump':'dump';
  if(u>0.97/10000 || capSeeds[side]!==undefined) continue;
  const out=rollRound(seed);
  assert.equal(out.multiplier, 10000);
  assert.equal(out.side, side);
  assert.equal(sideOf(marketValue(out.durationMs,seed)), side);
  assert.equal(multiplierFrom(marketValue(out.durationMs,seed)),10000);
  for(let t=0;t<=out.durationMs;t+=50) assert.ok(multiplierFrom(marketValue(t,seed))<=10000);
  capSeeds[side]=seed;
  if(Object.keys(capSeeds).length===2) break;
}
assert.equal(Object.keys(capSeeds).length,2);
for(let seed=0;seed<1000;seed++){
  const result=rollRound(seed);
  assert.ok(result.multiplier>=1 && result.multiplier<=10000);
  assert.deepEqual(result,rollRound(seed));
}
console.log('PASS: stake boundaries, cents, payout limits, deterministic outcomes and both 10,000x cap outcomes', capSeeds);
