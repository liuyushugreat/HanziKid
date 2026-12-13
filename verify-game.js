// node verify-game.js，零依赖规则回归检查
const assert = require('node:assert/strict');
global.window = {};
require('./data.js');
require('./game-data-adapter.js');
require('./game-core.js');
require('./lesson-voice.js');
require('./race-voice.js');
require('./snake-voice.js');
require('./snake.js');
require('./mole.js');
assert(window.snakeVoiceClips.oops[1]>window.snakeVoiceClips.oops[0]);
const C = window.Craft;
const roundTrip = state => C.restore(JSON.stringify(state));
function passExam(state) {
  const {gate}=state.exam;
  assert(C.examDue(state));
  assert.equal(gate.words.length,5);
  assert.equal(new Set(gate.words.map(w=>w.char)).size,5);
  assert.equal(new Set(gate.words.map(w=>w.pinyin)).size,5);
  const current=state.round;
  C.start(state);
  assert.equal(state.round,current);
  assert(!C.move(state,0,0));
  assert(!C.build(state,0,C.basicBrick(state)));
  assert.equal(C.finishExam(state),null);
  for (const [i,{char,pinyin}] of gate.words.entries()) {
    assert(state.completed.some(id=>{
      const s=C.sentences.get(id);
      return s.chars.some((c,k)=>c===char && s.pinyin[k]===pinyin);
    }));
    assert(!C.hitMole(state,gate.words[(i+1)%5].char));
    assert.equal(gate.score,i);
    assert(C.hitMole(state,char));
    assert(!C.hitMole(state,char));
    assert.equal(roundTrip(state).exam.gate.score,i+1);
  }
  assert.deepEqual(C.finishExam(state),{to:gate.to,key:gate.key});
  assert.equal(C.finishExam(state),null);
}
assert.equal(C.sentences.size, window.SENTENCE_GROUPS.flatMap(g => g.items).length);
const lessonClips=[...Object.values(window.lessonReadings),...Object.values(window.lessonSentences)];
let previousEnd=0;
for (const [start,end] of lessonClips.sort((a,b)=>a[0]-b[0])) {
  assert(Number.isFinite(end) && start>=previousEnd && end>start,'朗读片段时间无效或重叠');
  previousEnd=end;
}
for (const s of C.sentences.values()) {
  assert.equal(s.chars.length,s.pinyin.length);
  assert(window.lessonSentences[s.text],`缺少整句朗读：${s.text}`);
  for (const py of s.pinyin) {
    assert(window.lessonReadings[py],`缺少单字朗读：${py}`);
    const clip = window.raceVoiceClips[py];
    assert(clip && clip[1] > clip[0],`缺少飞车拼读：${py}`);
    const snack=window.snakeVoiceClips[py];
    assert(snack && snack[0]<snack[2] && snack[2]<snack[1],`缺少贪吃蛇拼读或台词：${py}`);
  }
  assert.equal(s.punctuation[0]+s.chars.map((ch,i)=>ch+s.punctuation[i+1]).join(''),s.text);
  const sample=C.fresh();
  sample.completed=[s.id];
  assert.equal(C.queueExam(sample,'home').words.length,5,`无法单句出题：${s.id}`);
}

// 新用户没有已学字，先拼完一句再考；从建造入口过关不重置两句累计。
const novice=C.fresh();
C.queueExam(novice,'home');
assert(!C.examDue(novice));
assert.equal(C.finishExam(novice),null);
novice.round.order.forEach(i=>C.move(novice,i,i));
assert.equal(novice.exam.gate.to,'home');
assert.throws(()=>roundTrip({...novice,exam:{...novice.exam,gate:{...novice.exam.gate,score:6}}}));
const incomplete=roundTrip(novice);
incomplete.exam.gate.words.pop();
assert.throws(()=>roundTrip(incomplete));
passExam(novice);
const migrated=roundTrip({...novice,exam:undefined});
assert.equal(migrated.exam.first,novice.round.sentence);
C.start(migrated);
C.move(migrated,0,0);
const partialRound=JSON.stringify(migrated.round);
C.queueExam(migrated,'plans');
passExam(migrated);
assert.equal(JSON.stringify(migrated.round),partialRound);
migrated.round.order.forEach(i=>C.move(migrated,i,i));
assert.equal(migrated.exam.gate.to,'learn');
const scheduled=migrated.exam.gate;
assert.equal(C.queueExam(migrated,'home'),scheduled);
assert.equal(scheduled.to,'home');
passExam(migrated);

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

// 旧存档的字数不算句数，未拼完整句不能触发飞车。
const first = roundTrip({...state,race:undefined});
assert.deepEqual(first.race.fuel,[]);
assert.equal(first.race.pending,false);
assert.equal(C.finishRace(first),null);
assert.throws(()=>roundTrip({...first,race:{fuel:[],letters:['木'],prize:null}}));
assert.throws(()=>roundTrip({...first,race:{...first.race,pending:true}}));
assert.deepEqual(state.race.fuel,[]);
const racer = roundTrip(state);
const history = [];
assert.deepEqual(C.snakeMenu(racer),[]);
assert.equal(C.finishSnake(racer),null);
assert.throws(()=>roundTrip({...racer,snake:{...racer.snake,pending:true}}));
for (let n=1;n<=20;n++) {
  C.start(racer);
  const sentence = C.target(racer);
  history.push(sentence.chars);
  while (C.active(racer)) {
    assert.equal(racer.race.fuel.length,(n-1)%5);
    assert.equal(racer.race.pending,false);
    assert.equal(racer.snake.queue.length,(n-1)%10);
    assert.equal(racer.snake.pending,false);
    const slot = racer.round.slots.indexOf(null);
    assert(C.move(racer,slot,slot));
  }
  assert.equal(racer.race.fuel.length,n%5);
  assert.equal(racer.race.pending,n%10===5);
  assert.equal(racer.snake.pending,n%10===0);
  assert.equal(racer.snake.queue.length,n%10);
  assert.equal(C.examDue(racer),n%2===0);
  if (C.examDue(racer)) {
    assert(racer.exam.gate.words.every(w=>history.slice(-2).flat().includes(w.char)));
    passExam(racer);
  }
  if (n===13) {
    const migrated=roundTrip({...racer,snake:undefined});
    assert.deepEqual(migrated.snake.queue,racer.completed.slice(10));
    assert.deepEqual(migrated.snake.batch,racer.completed.slice(0,10));
  }
  if (n%10===0) {
    assert.deepEqual(roundTrip(racer).snake.batch,racer.completed.slice(-10));
    const old=roundTrip({...racer,snake:undefined,race:{...racer.race,pending:true}});
    assert(old.snake.pending && !old.race.pending);
    const menu=C.snakeMenu(racer);
    assert.equal(new Set(menu.map(item=>item.char)).size,6);
    for (const {char,pinyin} of menu) {
      assert(racer.completed.slice(-10).some(id=>{
        const s=C.sentences.get(id);
        return s.chars.some((ch,i)=>ch===char && s.pinyin[i]===pinyin);
      }));
      for (const s of C.sentences.values()) s.chars.forEach((ch,i)=>{
        if (ch!==char && menu.some(q=>q.char===ch)) assert.notEqual(s.pinyin[i],pinyin);
      });
    }
    const before=[...racer.inventory];
    const prize=C.finishSnake(racer);
    assert([6,7,8].includes(prize));
    assert.equal(racer.inventory[prize],before[prize]+1);
    assert.equal(C.finishSnake(roundTrip(racer)),null);
  }
  if (n===3) {
    const legacy = {fuel:['人','手','木','山'],letters:['元','宵','节','吃','汤'],pending:true,prize:null};
    const migrated = roundTrip({...racer,race:legacy});
    assert.deepEqual(migrated.race.fuel,racer.race.fuel);
    assert.equal(migrated.race.pending,false);
    assert.deepEqual(migrated.race.letters,legacy.letters);
  }
  if (n%5===0) {
    assert.equal(racer.race.letters.length,5);
    history.slice(-5).forEach((line,i)=>assert(line.includes(racer.race.letters[i])));
    const learned = new Set(history.flat());
    const questions = C.raceQuestions(roundTrip(racer));
    questions.forEach(({char,pinyin,choices},i)=>{
      const source = C.sentences.get(racer.completed[n-5+i]);
      assert.equal(source.pinyin[source.chars.indexOf(char)],pinyin);
      assert.equal(choices.length,3);
      assert.equal(new Set(choices).size,3);
      assert(choices.includes(char));
      assert(choices.every(ch=>learned.has(ch)));
      for (const s of C.sentences.values()) s.chars.forEach((ch,k)=>{
        if (ch!==char && choices.includes(ch)) assert.notEqual(s.pinyin[k],pinyin);
      });
    });
    const old = roundTrip({...racer,race:{...racer.race,pinyin:undefined}});
    assert.equal(old.race.pinyin.length,5);
    assert(old.race.pinyin.every(Boolean));
    assert.equal(roundTrip(racer).race.pending,n%10===5);
    const before = [...racer.inventory];
    const prize = C.finishRace(racer);
    assert.equal(racer.race.pending,false);
    assert([3,4,5].includes(prize));
    assert.equal(racer.inventory[prize],before[prize]+1);
    assert.equal(C.finishRace(roundTrip(racer)),null);
  }
}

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
  assert.equal(C.examDue(state),i%2===0);
  if (C.examDue(state)) passExam(state);
  C.start(state);
  for (let n=0;n<3;n++) assert(C.usePower(state));
  assert(!state.power);
}
assert.equal(C.stage(state),4);
assert.equal(C.pets(state).length,5);
const before = [...state.inventory];
const block = before.findIndex(n=>n>0);
assert(C.build(state,7,block));
assert.deepEqual(roundTrip(state).land[7],[{id:block,key:null}]);
assert(C.build(state,7,null));
assert.deepEqual(state.inventory,before);
// 老版 9×5 平面原位变成第一层，迁移不扣库存。
const flat=state.land.map((_,i)=>i%2?i%9:null);
const legacyHome=roundTrip({...state,land:flat,lit:undefined,nextPlan:undefined});
assert.deepEqual(legacyHome.inventory,before);
assert.deepEqual(legacyHome.land.map(col=>col[0]?.id??null),flat);
assert.throws(()=>roundTrip({...state,land:flat.slice(1)}));
const island=roundTrip(state);
for(let i=0;i<C.rules.height;i++) assert(C.build(island,0,C.basicBrick(island)));
assert(!C.build(island,0,C.basicBrick(island)));
assert(!C.build(island,45,0));
assert(!C.build(island,1,-1));
assert(!C.build(island,1,3,'风'));
assert.throws(()=>roundTrip({...island,land:island.land.map((v,i)=>i?v:v.concat(v))}));
for(let i=0;i<C.rules.height;i++) assert(C.build(island,0,null));
assert.deepEqual(island.inventory,before);
assert(!C.build(island,0,null));
for(const plan of C.plans) {
  const lesson=C.sentences.get(plan.lesson);
  assert(lesson.chars.includes(plan.key));
  assert(window.raceVoiceClips[plan.py]);
  const test=C.fresh();
  test.inventory[0]=1;
  assert(!C.build(test,0,0,plan.key));
  assert(C.requestPlan(test,plan.key));
  assert(C.target(test).chars.includes(plan.key));
  test.round.order.forEach(i=>C.move(test,i,i));
  assert(test.round.reward.plans.includes(plan.key));
  assert(!C.requestPlan(test,plan.key));
  const inventory=[...test.inventory];
  assert(C.build(test,0,0,plan.key));
  assert(!C.build(test,0,C.basicBrick(test)));
  const q=C.homeQuestion(test,0);
  assert.equal(q.char,plan.key);
  assert.equal(q.pinyin,plan.py);
  assert(q.choices.includes(q.char) && q.choices.every(ch=>C.target(test).chars.includes(ch)));
  assert(!C.lightPlan(test,0,'错'));
  assert(C.lightPlan(test,0,q.char));
  assert(!C.lightPlan(roundTrip(test),0,q.char));
  assert(C.build(test,0,null));
  inventory[3]++;
  assert.deepEqual(test.inventory,inventory);
}
const partial=C.fresh();
const wanted=C.plans.find(p=>!C.target(partial).chars.includes(p.key));
C.move(partial,0,0);
const prior=JSON.stringify(partial.round);
assert(C.requestPlan(partial,wanted.key));
assert.equal(JSON.stringify(partial.round),prior);
const resumed=roundTrip(partial);
resumed.round.order.forEach(i=>C.move(resumed,i,i));
C.start(resumed);
assert.equal(resumed.round.sentence,wanted.lesson);
assert.equal(resumed.nextPlan,null);
state.round.order.forEach(id=>C.move(state,id,id));
const revision=[state.round.sentence];
while(revision.length<10) {
  C.start(state);
  revision.push(state.round.sentence);
  state.round.order.forEach(id=>C.move(state,id,id));
  assert.equal(C.examDue(state),revision.length%2===0);
  if (C.examDue(state)) passExam(state);
}
assert.deepEqual(roundTrip(state).snake.batch,revision);
assert(state.snake.pending && !state.race.pending);
assert.equal(state.completed.length,C.sentences.size);
assert.deepEqual(state.claimed,[5,10,20,30]);
console.log(`通过：${state.completed.length} 句，${growth} 个字，拼装、成长、保底、能力、建造、打地鼠考试、飞车、贪吃蛇、复习和存档。`);
