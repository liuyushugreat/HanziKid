// node verify-echo.js（需要 ffmpeg）。自带录音的回归测试，不代表真人跟读准确率。
'use strict';
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
global.window={};
for(const name of ['lesson-voice','snake-voice','echo-refs','echo-score'])require('./'+name+'.js');
const {EchoScore:E,lessonReadings:words,lessonSentences:sentences,snakeVoiceClips:spelling}=window;
const hz=16000;
function load(name){
  const pcm=execFileSync('ffmpeg',['-loglevel','error','-i',name+'.mp3','-ar',hz,'-ac','1','-f','f32le','-'],
    {cwd:__dirname,maxBuffer:128*1024*1024});
  const audio=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4);
  return (a,b)=>audio.subarray(Math.round(a*hz),Math.round(b*hz));
}
const lesson=load('lesson-voice'),spell=load('snake-voice');
assert.equal(E.threshold(true),70);
assert.equal(E.threshold(false),70);
assert.equal(E.threshold(),70);
const house={char:'家',pinyin:'jiā'};
const home={chars:['我','的','家'],pinyin:['wǒ','de','jiā']};
const heard={han:'我的加',pinyin:['wǒ','de','jiā']};
assert.equal(E.coverage(house,heard),1);
assert.equal(E.coverage(home,heard),1);
assert.equal(E.combine(null,house,heard),null);
assert.equal(E.combine(89,house,null),89);
assert(E.combine(70,home,heard)>=90);
assert(E.combine(70,home,{han:'我家',pinyin:['wǒ','jiā']})<70);
assert(E.combine(70,home,{han:'家的我',pinyin:['jiā','de','wǒ']})<70);
assert(E.combine(75,house,{han:'树',pinyin:['shù']})<70);
const short={voice:true,start:0,end:12300,han:'过',pinyin:['guò']};
assert.equal(E.combine(97,{char:'我',pinyin:'wǒ'},short),97);
assert(E.combine(92,{char:'我',pinyin:'wǒ'},short)<70);
assert(E.combine(97,{char:'我',pinyin:'wǒ'},{...short,end:32000})<70);
assert(E.combine(97,house,{...short,han:'回家',pinyin:['huí','jiā']})<70);
assert.equal(E.combine(97,house,{...short,voice:false,han:'',pinyin:[]}),null);
function speech(text,py){
  const han=text.replace(/[^\u3400-\u9fff]/g,''),pinyin=py.split(' ');
  assert.equal(han.length,pinyin.length,text);
  return {text,han,pinyin};
}
const retry=speech('嗯，我知道！树……不对，是加呀！','en wǒ zhī dào shù bú duì shì jiā ya');
const original=structuredClone(retry);
assert.deepEqual(E.answer(house,retry),speech('加','jiā'));
assert(E.combine(55,house,retry)>=70);
assert.deepEqual(retry,original);
const restart=speech('我家，读错了，嗯，我的，呃，加哦。','wǒ jiā dú cuò le en wǒ de e jiā o');
assert.deepEqual(E.answer(home,restart),speech('我的加','wǒ de jiā'));
assert(E.combine(60,home,restart)>=70);
assert(E.combine(58,house,speech('鸡，衣，啊，家','jī yī a jiā'))>=70);
assert(E.combine(75,house,speech('假','jiǎ'))>=70);
assert(E.combine(74,{char:'山',pinyin:'shān'},speech('三','sān'))>=70);
const shake={chars:['摇','啊','摇'],pinyin:['yáo','a','yáo']};
assert.deepEqual(E.answer(shake,speech('摇啊摇啊！','yáo a yáo a')),speech('摇啊摇','yáo a yáo'));
assert.deepEqual(E.answer({char:'啊',pinyin:'a'},speech('啊！','a')),speech('啊','a'));
const spring={chars:['春','天','来','了'],pinyin:['chūn','tiān','lái','le']};
assert.deepEqual(E.answer(spring,speech('春添来了呀','chūn tiān lái le ya')),speech('春添来了','chūn tiān lái le'));
assert.deepEqual(E.answer({char:'我',pinyin:'wǒ'},speech('我知道，是我！','wǒ zhī dào shì wǒ')),speech('我','wǒ'));
assert.deepEqual(E.answer(house,speech('不是树，是家啦','bú shì shù shì jiā la')),speech('家','jiā'));
assert(E.combine(100,house,speech('家，不对，树！','jiā bú duì shù'))<70);
assert(E.combine(100,house,speech('我想回家','wǒ xiǎng huí jiā'))<70);
assert(E.combine(100,home,speech('我想回我的家','wǒ xiǎng huí wǒ de jiā'))<70);
assert(E.combine(100,home,speech('我们去玩吧','wǒ men qù wán ba'))<70);
assert(E.combine(100,home,speech('我的我的家','wǒ de wǒ de jiā'))<70);
assert(E.combine(10,home,heard)<70);
assert.equal(E.combine(100,house,speech('嗯，我知道了','en wǒ zhī dào le')),null);
assert.equal(E.combine(100,house,speech('家，不对','jiā bú duì')),null);
assert.equal(E.combine(70,house,{han:'家',pinyin:[]}),null);
assert.equal(E.combine(70,home,{han:'',pinyin:[]}),null);
// 拼接真实音频并模拟同一段 SenseVoice 转写，验证联合计分不会只取文字或只取末音。
const joined=(...keys)=>Float32Array.from(keys.flatMap(k=>Array.from(lesson(...words[k]))));
const corrected=E.score(joined('shù','bú','duì','jiā'),hz,house.pinyin,true);
assert(E.combine(corrected,house,speech('树，不对，家','shù bú duì jiā'))>=70);
const chatting=E.score(joined('wǒ','xiǎng','bān','jiā'),hz,house.pinyin,true);
assert(E.combine(chatting,house,speech('我想搬家','wǒ xiǎng bān jiā'))<70);
console.log('统一门槛、改口、填充词、语气词、拼读、轻微音差及闲聊拦截通过');
assert.deepEqual(Object.keys(window.echoRefs).sort(),Object.keys({...words,...sentences}).sort());
const flat=s=>s.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g,'');
// 每组允许的最大错误比例；错读是确定性抽配，不是穷举所有组合。
const limits={原音:0,'快10%':.02,'慢10%':.02,拼读:.01,错读:.01,拼读错音:.01,异调:.03,半句:.01,后半句:.01,邻句:.01};
function run(single){
  const threshold=E.threshold(single);
  const refs=single?words:sentences,keys=Object.keys(refs),results={};
  for(const [i,key] of keys.entries()){
    const clip=lesson(...refs[key]);
    const frames=E.features(clip,hz);
    assert.equal(Buffer.from(frames.flatMap(f=>[f.pitch,...f.vector])).toString('base64'),window.echoRefs[key],key);
    function test(name,input,target=key,rate=hz){
      const score=E.score(input,rate,target,single);
      assert.ok(score===null || (Number.isInteger(score)&&score>=0&&score<=100));
      (results[name]??=[]).push({key,score});
    }
    const wrong=keys[(i+137)%keys.length];
    test('原音',clip);
    // 改变播放采样率，时长和音高会一起变化。
    test('快10%',clip,key,17600);
    test('慢10%',clip,key,14400);
    test('错读',clip,wrong);
    if(single){
      const [from,,phrase]=spelling[key];
      const input=spell(from,phrase-.07);
      test('拼读',input);
      test('拼读错音',input,wrong);
      const tone=keys.find(k=>flat(k)===flat(key)&&k!==key);
      if(tone)test('异调',clip,tone);
    }else{
      test('半句',clip.subarray(0,clip.length/2));
      test('后半句',clip.subarray(clip.length/2));
      test('邻句',clip,keys[(i+1)%keys.length]);
    }
  }
  for(const [name,rows] of Object.entries(results)){
    const pass=rows.filter(r=>r.score>=threshold);
    const failed=['原音','快10%','慢10%','拼读'].includes(name)?rows.filter(r=>r.score===null||r.score<threshold):pass;
    console.log(single?'单字':'句子',name,`通过 ${pass.length}/${rows.length}`,
      failed.slice(0,10).map(r=>`${r.key}:${r.score}`).join(' '));
    assert.ok(failed.length<=limits[name]*rows.length,`${name}错误过多`);
  }
}
run(true);
run(false);
let seed=42;
const noise=Float32Array.from({length:hz*2},()=>((seed=seed*16807%2147483647)/2147483647-.5)*.1);
const tone=Float32Array.from(noise,(_,i)=>.1*Math.sin(2*Math.PI*220*i/hz));
for(const [refs,single] of [[words,true],[sentences,false]]){
  for(const key of Object.keys(refs).filter((_,i)=>i%35===0)){
    assert.equal(E.score(new Float32Array(hz),hz,key,single),null);
    for(const input of [noise,tone]){
      const score=E.score(input,hz,key,single);
      assert.equal(score,null,key);
    }
  }
}
console.log('静音、白噪声、单频音抽测通过');
