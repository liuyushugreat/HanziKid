// node verify-adventure.js：用模拟的通过事件验证覆盖面；这不是儿童语音准确率测试。
'use strict';
const assert = require('node:assert/strict');
global.window={};
for (const file of ['data','game-data-adapter','lesson-voice','snake-voice','adventure-course','adventure-director'])
  require('./'+file+'.js');
const {create,chars,words}=window.AdventureCourse, D=window.AdventureDirector;
assert.equal(chars.length,425);
assert.deepEqual(new Set(chars),new Set(window.SENTENCE_GROUPS.flatMap(g=>g.items.flatMap(s=>s.t.match(/\p{Script=Han}/gu)))));
for (const list of words.values()) for (const w of list.values()) {
  assert(window.snakeVoiceClips[w.pinyin]);
  assert(window.lessonReadings[w.pinyin]);
  assert(window.lessonSentences[w.text]);
}
for (const mode of ['pet','build']) {
  let course=create();
  const seen=[new Set(),new Set(),new Set()];
  for (let i=0;i<425*3;i++) {
    if (i%51===0) course=create(JSON.parse(JSON.stringify(course.state)));
    const ch=course.next(mode==='pet'?'爱小兔子吃果':D.hints(D.plan()));
    const card=course.item(ch);
    assert(card.stage<3 && !seen[card.stage].has(ch));
    if (card.stage===1) {
      assert(card.quiz);
      const options=course.options(ch);
      assert.equal(new Set(options).size,4);
      assert.deepEqual(options.filter(o=>words.get(o).has(card.pinyin)),[ch]);
    }
    assert.equal(card.blind,card.stage===2);
    seen[card.stage].add(ch);
    course.pass(ch);
  }
  assert.deepEqual(course.totals(),[0,0,0,425]);
  const ch=course.next();
  course.miss(ch);
  assert.equal(course.totals()[3],424);
  assert.equal(course.weak()[0],ch);
  assert(!course.item(ch).blind);
  course.pass(ch);
  assert.equal(course.card(ch).stage,2);
  assert(course.item(ch).blind);
  console.log(`${mode}: 425 字跟读、425 字听音选字、425 字独立读，错题和存档恢复通过`);
}
const learner=create();
const first=learner.next();
learner.miss(first); learner.pass(first);
learner.pass(learner.next()); learner.pass(learner.next());
assert.equal(learner.next(),first);
learner.miss(first); learner.pass(first);
assert(learner.item(first).quiz);
assert.deepEqual(D.plan({kind:'不存在',color:'<script>'}),D.plan());
assert.deepEqual(D.localPlan('我想要一辆蓝色星空火车',D.plan()),{kind:'火车',color:'蓝色',theme:'星空'});
assert.equal(D.localPlan('改为红色',D.plan()).theme,'恐龙');
assert(!D.story({friend:'未审核',reply:'故事'},'',null,learner.item(first)).line.includes('未审核'));
console.log('语料、拼读配音、图纸修改和限定式对话通过');
