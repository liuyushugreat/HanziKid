// node verify-game.js，零依赖规则回归检查
const assert = require('node:assert/strict');
global.window = {};
require('./data.js');
require('./game-data-adapter.js');
require('./game-core.js');
const C = window.Craft;
const roundTrip = state => C.restore(JSON.stringify(state));
assert.equal(C.sentences.size, window.SENTENCE_GROUPS.flatMap(g => g.items).length);
for (const s of C.sentences.values()) {
  assert.equal(s.chars.length,s.pinyin.length);
  assert.equal(s.punctuation[0]+s.chars.map((ch,i)=>ch+s.punctuation[i+1]).join(''),s.text);
}

let state = C.fresh();
assert.equal(state.music,true);
assert.equal(roundTrip({...state,music:undefined}).music,true);
assert.equal(roundTrip({...state,music:false}).music,false);
assert.throws(()=>roundTrip({...state,music:'off'}));
const {chars} = C.target(state);
assert(chars.length <= 8);
const other = chars.findIndex(ch=>ch!==chars[0]);
assert(C.move(state,0,0));
const saved = roundTrip(state);
assert.equal(C.move(state,other,0), false);
assert.deepEqual(state,saved);
assert(C.move(state,0,null));
assert(C.move(state,0,0));
assert.equal(state.growth,1);
assert.throws(()=>C.restore('{'));
assert.throws(()=>roundTrip({...state, version: 2}));
assert.throws(()=>roundTrip({...state, inventory: []}));
assert.throws(()=>roundTrip({...state, round:{...state.round,slots:chars.map(()=>0)}}));

let growth = 0, misses = 0;
for (let i=1;i<=C.sentences.size;i++) {
  const sentence = C.target(state);
  const r = state.round;
  assert(!state.completed.includes(sentence.id));
  assert.notEqual(r.order.map(id=>sentence.chars[id]).join(''),sentence.chars.join(''));
  // 故意用相反顺序选取同字实例。
  for (let j=0;j<sentence.chars.length;j++) {
    if (r.slots[j]!==null) continue;
    const id = r.order.findLast(k=>!r.slots.includes(k) && sentence.chars[k]===sentence.chars[j]);
    assert(C.move(state,id,j));
  }
  growth += sentence.chars.length;
  assert.equal(state.completed.length,i);
  assert.equal(state.hunger,Math.min(100,50+20*i));
  assert.equal(state.sunlight*10+state.growth,growth);
  assert.equal(state.inventory.reduce((a,b)=>a+b),i*2);
  assert.equal(state.lastSettled,r.id);
  assert.deepEqual(state.claimed,[5,10,20,30].filter(n=>n<=i));
  misses = r.reward.blocks.at(-1)<3?misses+1:0;
  assert(misses<=5);
  const settled = roundTrip(state);
  assert(!C.move(state,0,0));
  assert.deepEqual(state,settled);
  state = settled;
  C.start(state);
  for (let n=0;n<3;n++) assert(C.usePower(state));
  assert(!state.power);
}
assert.equal(C.stage(state),4);
assert.equal(C.pets(state).length,5);
const before = [...state.inventory];
const block = before.findIndex(n=>n>0);
assert(C.build(state,7,block));
assert.equal(roundTrip(state).land[7],block);
assert(C.build(state,7,null));
assert.deepEqual(state.inventory,before);
state.round.order.forEach(id=>C.move(state,id,id));
assert.equal(state.completed.length,C.sentences.size);
assert.deepEqual(state.claimed,[5,10,20,30]);
console.log(`通过：${state.completed.length} 句，${growth} 个字，拼装、成长、保底、能力、建造及存档。`);
