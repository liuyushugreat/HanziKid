// 用隔离浏览器、虚拟麦克风和课程标准音验证。不会使用物理麦克风或写入音频文件。
'use strict';
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const puppeteer=require('puppeteer-core');
const base='http://127.0.0.1:18765/';
const files=pathToFileURL(__dirname+'/').href;
global.window={};
require('./lesson-voice.js');
const raw=execFileSync('ffmpeg',['-loglevel','error','-i','lesson-voice.mp3','-ar','16000','-ac','1','-f','f32le','-'],
  {cwd:__dirname,maxBuffer:96*1024*1024});
function clip(key) {
  const [start,end]=window.lessonReadings[key]||window.lessonSentences[key];
  return raw.subarray(Math.round(start*16000)*4,Math.round(end*16000)*4).toString('base64');
}
async function test() {
  const browser=await puppeteer.launch({
    executablePath:process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless:true,args:['--no-first-run','--disable-background-networking','--autoplay-policy=no-user-gesture-required',
      '--enable-unsafe-swiftshader','--use-fake-device-for-media-stream']
  });
  const p=await browser.newPage(),errors=[];
  try {
    p.setDefaultTimeout(25000);
    await p.setViewport({width:1366,height:820});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('requestfailed',r=>{
      if (r.url().startsWith(base) && r.resourceType()==='script' && r.failure()?.errorText!=='net::ERR_ABORTED')
        errors.push([r.url().split('/').pop(),r.failure()?.errorText]);
    });
    await p.setRequestInterception(true);
    p.on('request',r=>{
      const url=r.url();
      if ((!url.startsWith(base) && !url.startsWith(files) && !url.startsWith('data:')) ||
          /\/(?:learning|tutor|speaker\/\w+)$|(?:-voice|cheer-\d)\.mp3/.test(url)) {
        errors.push('unexpected request');return r.abort();
      }
      return r.continue();
    });
    await p.evaluateOnNewDocument(()=>{
      window.tracks=[]; window.requests=0;window.notices=0;window.intents=[];window.blindDemos=0;
      window.questions=[];window.enrollments=0;window.learningEvents=[];
      const state=()=>({available:true,count:enrollments,needed:3,enrolled:enrollments===3});
      const denied=location.search.includes('denied');
      const permission=window.testPerm={state:denied?'denied':'granted'};
      navigator.permissions.query=async()=>permission;
      const original=window.fetch;
      window.fetch=async(url,options)=>{
        if (String(url).endsWith('/learning')) {
          learningEvents.push(JSON.parse(options.body));
          return Response.json({known:'天',review:'月',method:'slow',sentences:1,plan:'慢读',note:''});
        }
        if (String(url).endsWith('/tutor')) {
          const data=JSON.parse(options.body);
          questions.push(data);
          return Response.json({source:'deepseek',answer:data.adult?'请陪孩子找找「月」。':'让我们找找「月」。'});
        }
        if (String(url).endsWith('/prepare')) {
          const result=await (await original(url,options)).json();
          return Response.json({...result,speaker:state()});
        }
        if (String(url).endsWith('/speaker/enroll')) {
          if (!(options.body instanceof Int16Array) || !options.body.length) throw Error('expected PCM');
          enrollments++;
          return Response.json({...state(),accepted:true});
        }
        if (String(url).endsWith('/speaker/clear')) {
          enrollments=0;return Response.json(state());
        }
        if (String(url).endsWith('/tts')) {
          const {text}=JSON.parse(options.body);
          if (text.includes('打开麦克风')) notices++;
          if (window.LessonSpeech && [LessonSpeech.word('xiǎo'),LessonSpeech.spell('xiǎo')].includes(text)) blindDemos++;
        }
        if (String(url).endsWith('/listen') && intents.length) {
          const {han,speaker}=intents.shift();
          return Response.json({voice:true,start:0,end:13600,text:han,han,speaker,pinyin:[...han].map(()=>'x')});
        }
        // The fixture is a prerecorded adult. Keep the real ASR but isolate
        // the UI test from any enrolled child's voice on this installation.
        if (String(url).endsWith('/listen')) {
          const heard=await (await original(url,options)).json();
          return Response.json({...heard,speaker:'learner'});
        }
        return original(url,options);
      };
      // 仅加速断线提醒时钟。
      const later=window.setTimeout;
      window.setTimeout=(fn,ms,...args)=>later(fn,ms===26000?500:ms,...args);
      navigator.mediaDevices.getUserMedia=async()=>{
        requests++;
        if (permission.state==='denied') throw new DOMException('denied','NotAllowedError');
        const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination();
        window.playSample=data=>{
          const src=ctx.createBufferSource();
          const raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
          src.buffer=ctx.createBuffer(1,raw.length/4,16000);
          src.buffer.getChannelData(0).set(new Float32Array(raw.buffer));src.connect(dest);
          src.start(ctx.currentTime+.55);
        };
        tracks.push(dest.stream.getAudioTracks()[0]);
        return dest.stream;
      };
    });
    const wait=phase=>p.waitForSelector(`#echo[data-phase=${phase}]`);
    const send=async(key,intent,speaker='unset')=>{
      await p.waitForFunction(()=>document.querySelector('#tutorMic b')?.textContent==='正在听');
      await p.evaluate((data,han,speaker)=>{if(han) intents.push({han,speaker});playSample(data);},clip(key),intent,speaker);
    };
    const enter=async page=>{
      await p.goto(files+page,{waitUntil:'domcontentloaded'}).catch(e=>{
        if (!e.message.includes('ERR_ABORTED')) throw e;
      });
      await p.waitForFunction(url=>location.href===url && !!window.HanziTalk?.local && document.readyState==='complete',{},base+page);
    };
    const chat=async(text,speaker='learner')=>{
      const count=await p.evaluate(()=>questions.length);
      await send('jiā',text,speaker);
      const adult=speaker==='other';
      await p.waitForFunction((n,phrase)=>questions.length===n+1 &&
        ['#tutorCaption','#line'].some(id=>document.querySelector(id)?.textContent===phrase),
        {},count,adult?'请陪孩子找找「月」。':'让我们找找「月」。');
      const q=await p.evaluate(()=>questions.at(-1));
      assert.deepEqual(Object.keys(q).sort(),['adult','blind','conversation','target','text']);
      assert.equal(q.text,text);
      assert.equal(q.adult,adult);
      assert.match(q.conversation,/^[a-f0-9]{32}$/);
      assert(q.target);
      return q;
    };
    await enter('index.html?denied');
    await p.waitForFunction(()=>notices>=2);
    assert.equal(await p.evaluate(()=>requests),1);
    await p.evaluate(()=>{testPerm.state='granted';testPerm.onchange()});
    await p.waitForFunction(()=>tracks.length===1);
    await chat('为什么企鹅不会飞');
    await send('jiā','一二三四五上山打老虎','other');
    await p.waitForFunction(()=>document.querySelector('#tutorCaption').textContent.includes('自己来读'));
    assert.equal(await p.$eval('#progressCount',e=>e.textContent),'0');
    assert.deepEqual(await p.evaluate(()=>learningEvents.map(e=>e.action)),['import']);
    await send('一二三四五，上山打老虎。');
    await p.waitForFunction(()=>document.querySelector('#progressCount').textContent==='1');
    assert.equal(await p.evaluate(()=>learningEvents.at(-1).sentence),0);
    const tab=await browser.newPage();
    await tab.bringToFront();
    await p.waitForFunction(()=>tracks.every(t=>t.readyState==='ended'),{polling:150});
    await tab.close();await p.bringToFront();
    await p.waitForFunction(()=>tracks.length===2);
    console.log('PASS: repeated reminders, single permission request, direct sentence, background release');
    await enter('adventure.html?mode=pet');
    await wait('listen');
    assert(await p.evaluate(()=>!!document.querySelector('#island').getContext('webgl2')));
    assert(await p.$eval('#track',e=>e.paused));
    await p.evaluate(()=>{tracks[0].stop();tracks[0].dispatchEvent(new Event('ended'));});
    await p.waitForFunction(()=>tracks.length===2);
    await send('xiǎo','小','other');
    await p.waitForFunction(()=>document.querySelector('#tutorCaption').textContent.includes('自己来读'));
    await wait('listen');
    assert.equal(await p.$('#meter .done'),null);
    assert.equal(await p.evaluate(()=>questions.length),0);
    await chat('天为什么是蓝的','other');
    await wait('listen');
    assert.equal(await p.$('#meter .done'),null);
    await send('jiā','我累了');
    await p.waitForFunction(()=>document.querySelector('#pause').getAttribute('aria-pressed')==='true');
    await send('jiā','继续');await wait('listen');
    await send('jiā','再慢点');
    await wait('hint');await wait('listen');
    await send('jiā');
    await wait('miss');await wait('listen');
    await send('xiǎo');
    await p.waitForSelector('#meter .done');await wait('listen');
    const grades=await p.evaluate(()=>learningEvents.filter(e=>e.action==='grade'));
    assert.equal(grades.length,2);
    assert(grades[0].points<65 && grades[1].points>=65 && grades[1].help==='slow');
    assert.deepEqual(Object.keys(grades[0]).sort(),['action','blind','char','help','points']);
    assert.equal(await p.evaluate(()=>requests),2);
    console.log('PASS: WebGL pet, reconnect, rest, slow cue, wrong answer, automatic retry');
    await enter('adventure.html?mode=build');
    await wait('listen');
    assert(await p.evaluate(()=>!!document.querySelector('#island').getContext('webgl2')));
    const before=await p.$eval('#rank',e=>e.textContent);
    await chat('我今天看见火车了');
    await wait('listen');
    assert.equal(await p.$eval('#rank',e=>e.textContent),before);
    await send('jiā','嗯我想要那个绿色的恐龙城堡');
    await p.waitForFunction(()=>document.querySelector('#line').textContent.includes('大门'));
    await wait('listen');
    await send('jiā','换成蓝色');
    await p.waitForFunction(()=>document.querySelector('#rank').textContent.includes('蓝色恐龙城堡'));
    await wait('listen');
    await send('mén');
    await p.waitForSelector('#meter .done');
    await p.waitForFunction(()=>document.querySelector('#line').textContent.includes('门开了'));
    await wait('listen');
    await p.click('#tutorMic');
    assert(await p.evaluate(()=>tracks.every(t=>t.readyState==='ended')));
    await p.click('#tutorMic');await p.waitForFunction(()=>tracks.length===2);
    await wait('listen');
    console.log('PASS: WebGL creation, castle wish, repaint, door reward, manual mic toggle');
    await p.evaluate(()=>{
      localStorage.setItem('hanzikid-adventure-pet-v1',JSON.stringify({current:'小',row:[],
        progress:{turn:16,cards:{小:{stage:2,due:16,misses:0,retry:false}}}}));
    });
    await p.goto(base+'adventure.html?mode=pet');
    await wait('listen');
    assert.equal(await p.$eval('#py',e=>e.textContent),'');
    await send('jiā','再读一遍');
    await p.waitForFunction(()=>!intents.length && document.querySelector('#echo').dataset.phase==='listen');
    assert(await p.evaluate(()=>!document.querySelector('#py').textContent && blindDemos===0));
    await send('jiā','给我提示');
    await p.waitForFunction(()=>document.querySelector('#py').textContent==='xiǎo');
    const card=await p.evaluate(()=>JSON.parse(localStorage.getItem('hanzikid-adventure-pet-v1')).progress.cards.小);
    assert.deepEqual(card,{stage:2,due:16,misses:0,retry:true});
    console.log('PASS: blind practice hides the answer, help does not grant a star or deduct points');
    await enter('game.html');
    await p.waitForFunction(()=>tracks.length===1);
    assert.equal(await p.evaluate(()=>window.EchoScore.threshold()),65);
    const first=await chat('我今天看见挖掘机了');
    const second=await chat('怎么给孩子讲月亮','other');
    assert.equal(first.conversation,second.conversation);
    await send('jiā','暂停');
    await p.waitForSelector('#panel[open]');
    await p.waitForFunction(()=>document.querySelector('#tutorMic b')?.textContent==='正在听');
    await p.click('#tutorProfile');
    await p.waitForSelector('#tutorSetup[open] [data-start]',{visible:true});
    await p.waitForFunction(()=>document.querySelector('#studyReport').textContent.includes('多练：月'));
    await p.click('#tutorSetup [data-start]');
    for (let i=1;i<=3;i++) {
      await p.waitForFunction(n=>document.querySelector('#tutorSetup strong').textContent.includes(`正在听第 ${n} 句`),{},i);
      await p.evaluate(data=>playSample(data),clip('jiā'));
    }
    await p.waitForFunction(()=>document.querySelector('#tutorProfile').textContent==='已认主角');
    p.once('dialog',d=>d.accept());
    await p.click('#tutorSetup [data-clear]');
    await p.waitForFunction(()=>enrollments===0 && document.querySelector('#tutorProfile').textContent==='主角声音');
    await p.click('#tutorSetup [data-close]');
    await p.waitForSelector('#tutorSetup:not([open])');
    assert.equal(await p.evaluate(()=>questions.length),2);
    await send('jiā','继续');
    await p.waitForSelector('#panel:not([open])');
    assert.deepEqual(errors,[]);
    console.log('PASS: file entry redirects, chat routing, adult guidance, enrollment and clearing, no external requests');
  } catch (e) {
    console.error(await p.evaluate(()=>({state:document.readyState,phase:document.querySelector('#echo')?.dataset.phase,
      title:document.title,requests,questions:questions.length,waiting:intents.length,enrollments,
      setup:document.querySelector('#tutorSetup')?.open,online:window.HanziTalk?.enabled})),errors);
    throw e;
  } finally {await browser.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1;});
