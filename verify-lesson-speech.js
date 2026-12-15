// node verify-lesson-speech.js：只模拟页面和语音接口，不访问麦克风、网络或音频文件。
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const noop=()=>{};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const nodes=new Map();
function node() {
  return {dataset:{},style:{},firstChild:{style:{}},classList:{add:noop,remove:noop,toggle:noop},
    append:noop,appendChild:noop,replaceChildren:noop,scrollIntoView:noop,setAttribute:noop,
    showModal(){this.open=true;},close(){this.open=false;},querySelector:byId,
    addEventListener(type,handler){ this['on'+type]=handler; }};
}
function byId(id) {
  if (!nodes.has(id)) nodes.set(id,node());
  return nodes.get(id);
}
global.document={hidden:false,body:node(),createElement:node,getElementById:byId,addEventListener:noop};
const spoken=[],messages=[];
let turn,page;
const talk={local:true,enabled:true,bind:p=>page=p,ensure:noop,paint:noop,stop:noop,
  claim:t=>turn=t,free:()=>turn=null,message:t=>messages.push(t),
  async say(text,{rate=1,onStart}={}){ spoken.push([text,rate]);onStart?.(1);return true; }};
global.window={HanziTalk:talk,addEventListener:noop};
for (const name of ['data','lesson-voice','echo-score','echo','app']) require('./'+name+'.js');
const {word,spell}=window.LessonSpeech;
const syllables=Object.keys(window.lessonReadings);
for (const py of syllables) {
  assert.match(word(py),/^[\p{Script=Han}，。]+$/u,py);
  assert.match(spell(py),/^[\p{Script=Han}，。]+$/u,py);
  assert.match(spell(py),/[轻一二三四]声/,py);
  assert(spell(py).endsWith(word(py).replace(/^轻声，/,'').replace(/。$/,'')+'。'),py);
}
assert.equal(new Set(syllables.map(word)).size,syllables.length);
assert.deepEqual(['cháng','jiāo','bēi','zhuàn','xíng'].map(word),['常','交','杯','撰','形']);
assert.match(spell('jiā'),/鸡，衣，啊/);
assert.match(spell('quán'),/七，鱼，安/);
assert.match(spell('yuán'),/整体认读，二声/);
assert.match(spell('de'),/轻声/);
for (const file of ['index.html','game.html','adventure.html','app.js','game.js','echo.js','adventure.js','mole.js']) {
  const code=readFileSync(join(__dirname,file),'utf8');
  assert.doesNotMatch(code,/(-voice|cheer-\S*)\.mp3|new Audio\(|speechSynthesis/,file);
  if (file.endsWith('.html')) assert.match(code,/src="lesson-voice\.js"/,'评分仍需课程音节索引');
}
async function test() {
  byId('rateRange').value='0.5';
  byId('btnWord').onclick();
  await tick();
  assert.deepEqual(spoken.pop(),[word('yī'),.5]);
  byId('rateRange').value='1.2';
  await page.handle('读第一句');
  await tick();
  assert.deepEqual(spoken.pop(),[window.SENTENCE_GROUPS[0].items[0].t,1.2]);

  const echo=window.createEcho();
  const item={char:'家',pinyin:'jiā'};
  const result=echo.check(item);
  await tick();
  assert.deepEqual(spoken.splice(0),[['小朋友，跟我读。',1],[spell('jiā'),1]]);
  turn.receive({heard:{han:'再慢点'}});
  await tick();
  assert.deepEqual(spoken.pop(),[spell('jiā'),.82]);
  turn.receive({heard:{han:'给我提示'}});
  await tick();
  assert.deepEqual(spoken.splice(0),[[spell('jiā'),.72],[word('jiā'),.8]]);
  echo.cancel();
  assert.equal(await result,null);

  // 即使输入完全正确、声学分满分，也不能让家长或未知声音代答。
  const invites=[],grades=[];
  talk.companion=h=>h.speaker==='other';
  talk.invite=async h=>invites.push(h.speaker);
  const scorer=window.EchoScore.score;
  window.EchoScore.score=()=>100;
  const gated=window.createEcho({onGrade:(_,ok,heard)=>grades.push([ok,heard.speaker])});
  const pending=gated.check(item,false,{inline:true});
  await tick();
  for (const speaker of ['other','unknown','learner']) {
    turn.receive({samples:new Float32Array(16000),rate:16000,
      heard:{speaker,voice:true,start:0,end:16000,han:'家',text:'家',pinyin:['jiā']}});
    await tick();
    if (speaker!=='learner') {
      assert.deepEqual(grades,[]);
      assert.equal(typeof turn.receive,'function');
    }
  }
  assert.equal(await pending,true);
  assert.deepEqual(invites,['other','unknown']);
  assert.deepEqual(grades,[[true,'learner']]);
  window.EchoScore.score=scorer;
  spoken.length=0;

  const line={text:'我的家，真温暖。',chars:[...'我的家真温暖'],pinyin:'wǒ de jiā zhēn wēn nuǎn'.split(' ')};
  const listen=echo.check(line,false,{inline:true});
  await tick();
  turn.receive({heard:{han:'给我提示'}});
  await tick();
  assert.deepEqual(spoken.splice(0),[[spell('wǒ'),.72],[line.text,.72]]);
  let release;
  talk.say=()=>new Promise(resolve=>release=resolve);
  turn.receive({heard:{han:'给我提示'}});
  await tick();
  assert(!turn.receive,'示范播放中不能同时收音');
  echo.cancel();
  assert.equal(await listen,null);
  let calls=0;
  talk.say=async()=>{calls++;return false;};
  release(true);
  await tick();
  assert.equal(calls,0,'取消后不能继续播放原句');
  const retry=echo.check(item);
  await tick();
  assert.equal(typeof turn.receive,'function','合成失败仍可跟读');
  assert(messages.length);
  echo.cancel();
  assert.equal(await retry,null);
  talk.local=false;
  calls=0;
  assert.equal(await window.LessonSpeech.say('家'),false);
  assert.equal(calls,0);
  console.log(`通过：${syllables.length} 个音节、拆读、调速、主角答题、取消和语音未就绪。`);
}
test().catch(error=>{console.error(error);process.exitCode=1;});
