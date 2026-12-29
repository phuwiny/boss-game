'use strict';
const assert = require('node:assert/strict');
require('../js/level.js');
require('../js/world.js');
require('../js/boss.js');
const { Boss, PHYS } = globalThis.CQ;
const lv = { w: 60, boss: { tx: 52, ty: 13 } };
const player = { x: 1400, y: 420, w: 20, h: 28 };
for (const hp of [50, 25, 1]) {
  const b = Boss.makeBoss(lv);
  const floor = b.y;
  b.hp = hp;
  const fires = [], events = [], attacks = [];
  for (let i = 0; i < 16 / PHYS.DT; i++) {
    Boss.stepBoss(b, player, PHYS.DT, fires, events);
    assert(b.x >= b.minX && b.x <= b.maxX);
    assert(b.y >= floor - Boss.BOSS.HEIGHT && b.y <= floor);
    if (b.air && hp === 1 && !b.dead) Boss.hitBoss(b, 1, events);
    for (const ev of events) {
      if (ev.type === 'wind') attacks.push(b.next);
      if (ev.type === 'slam') {
        assert.equal(b.y, floor);
        assert.deepEqual(fires.slice(-2).map(f => Math.sign(f.vx)), [-1, 1]);
      }
    }
    events.length = 0;
  }
  if (hp === 1) {
    assert(b.dead);
    assert.equal(b.y, floor);
    assert.equal(fires.length, 3);
  } else {
    const expected = hp === 50 ? ['fire', 'slam', 'spread'] : ['spread', 'slam', 'fire', 'slam'];
    assert.deepEqual(attacks.slice(0, expected.length), expected);
  }
}
console.log('Turtle patterns, bounds, landing and midair defeat passed.');
