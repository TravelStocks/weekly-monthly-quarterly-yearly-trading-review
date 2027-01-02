const assert = require('node:assert/strict');
const timing = require('./market-timing.cjs');
global.window = {};
require('../ui/market-data.js');
const days = window.marketDays;
const history = Object.values(days);

// Replaying up to each close must give exactly the archived assessment.
history.forEach((day,i) => {
  assert.deepEqual(timing(history.slice(0,i+1),i),day.timing,Object.keys(days)[i]);
});
const at = date => days['2026-'+date].timing;
assert.equal(at('11-26').state,'偏弱');
assert.equal(at('11-27').state,'偏强');
assert.equal(at('11-27').rebound,true);
assert.equal(at('12-30').trend,'震荡');
assert.equal(at('12-30').mood,'亏钱明显');
assert.equal(at('12-30').state,'偏弱');
assert.equal(at('12-31').state,'待核');

const narrow = Array.from({length:10},(_,i)=>({close:100-i/20}));
assert.equal(timing(narrow,9).reason,'窄幅整理');
assert.equal(timing(narrow,9).state,'待核');
assert.equal(timing([...narrow,{close:96}],10).state,'偏弱');
console.log('Market timing verified:',history.length,'sessions');
