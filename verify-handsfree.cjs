// 用隔离浏览器、虚拟麦克风和课程标准音验证。不会使用物理麦克风或写入音频文件。
'use strict';
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const puppeteer=require('puppeteer-core');
const base='http://127.0.0.1:18765/';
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
    p.on('request',r=>{if (!r.url().startsWith(base) && !r.url().startsWith('data:')) errors.push(r.url());});
    await p.evaluateOnNewDocument(()=>{
      window.tracks=[]; window.requests=0;window.notices=0;window.intents=[];
      const denied=location.search.includes('denied');
      const permission=window.testPerm={state:denied?'denied':'granted'};
      navigator.permissions.query=async()=>permission;
      const original=window.fetch;
      window.fetch=async(url,options)=>{
        if (String(url).endsWith('/tts') && JSON.parse(options.body).text.includes('打开麦克风')) notices++;
        if (String(url).endsWith('/listen') && intents.length) {
          const han=intents.shift();
          return Response.json({voice:true,start:0,end:13600,text:han,han,pinyin:[...han].map(()=>'x')});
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
    const send=async(key,intent)=>{
      await p.waitForFunction(()=>document.querySelector('#tutorMic b')?.textContent==='正在听');
      await p.evaluate((data,text)=>{if(text) intents.push(text);playSample(data);},clip(key),intent);
    };
    await p.goto(base+'index.html?denied');
    await p.waitForFunction(()=>notices>=2);
    assert.equal(await p.evaluate(()=>requests),1);
    await p.evaluate(()=>{testPerm.state='granted';testPerm.onchange()});
    await p.waitForFunction(()=>tracks.length===1);
    await send('一二三四五，上山打老虎。');
    await p.waitForFunction(()=>document.querySelector('#progressCount').textContent==='1');
    const tab=await browser.newPage();
    await tab.bringToFront();
    await p.waitForFunction(()=>tracks.every(t=>t.readyState==='ended'),{polling:150});
    await tab.close();await p.bringToFront();
    await p.waitForFunction(()=>tracks.length===2);
    console.log('PASS: repeated reminders, single permission request, direct sentence, background release');
    await p.goto(base+'adventure.html?mode=pet');
    await wait('listen');
    assert(await p.evaluate(()=>!!document.querySelector('#island').getContext('webgl2')));
    assert(await p.$eval('#track',e=>e.paused));
    await p.evaluate(()=>{tracks[0].stop();tracks[0].dispatchEvent(new Event('ended'));});
    await p.waitForFunction(()=>tracks.length===2);
    await send('jiā','我累了');
    await p.waitForFunction(()=>document.querySelector('#pause').getAttribute('aria-pressed')==='true');
    await send('jiā','继续');await wait('listen');
    await send('jiā','再慢点');
    await wait('hint');await wait('listen');
    await send('jiā');
    await wait('miss');await wait('listen');
    await send('xiǎo');
    await p.waitForSelector('#meter .done');await wait('listen');
    assert.equal(await p.evaluate(()=>requests),2);
    console.log('PASS: WebGL pet, reconnect, rest, slow cue, wrong answer, automatic retry');
    await p.goto(base+'adventure.html?mode=build');
    await wait('listen');
    assert(await p.evaluate(()=>!!document.querySelector('#island').getContext('webgl2')));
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
    assert(await p.evaluate(()=>!document.querySelector('#py').textContent &&
      document.querySelector('#demo').currentTime===0 && document.querySelector('#spelling').currentTime===0));
    await send('jiā','给我提示');
    await p.waitForFunction(()=>document.querySelector('#py').textContent==='xiǎo');
    const card=await p.evaluate(()=>JSON.parse(localStorage.getItem('hanzikid-adventure-pet-v1')).progress.cards.小);
    assert.deepEqual(card,{stage:2,due:16,misses:0,retry:true});
    console.log('PASS: blind practice hides the answer, help does not grant a star or deduct points');
    await p.goto(base+'game.html');
    await p.waitForFunction(()=>tracks.length===1);
    assert.equal(await p.evaluate(()=>window.EchoScore.threshold()),65);
    await send('jiā','我今天看见挖掘机了');
    await p.waitForFunction(()=>document.querySelector('#tutorCaption').textContent.includes('「大」'));
    await send('jiā','暂停');
    await p.waitForSelector('#panel[open]');
    await send('jiā','继续');
    await p.waitForSelector('#panel:not([open])');
    assert.deepEqual(errors,[]);
    console.log('PASS: game page, loopback only, no browser exceptions');
  } catch (e) {
    console.error(await p.evaluate(()=>[...document.querySelectorAll('#tutorMic b,#echo .echo-status,#tip,#engine,#line,#rank,#tutorCaption')].map(el=>el.textContent)),errors);
    throw e;
  } finally {await browser.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1;});
