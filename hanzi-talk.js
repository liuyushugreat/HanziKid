// 每个前台页面只持有一条麦克风流。语音版使用固定回环地址；直接打开文件时只做手动跟读。
(() => {
  'use strict';
  const host='http://127.0.0.1:18765', local=location.origin===host;
  const key='hanzikid-handsfree';
  const bar=document.createElement('button');
  bar.id='tutorMic';
  bar.type='button';
  bar.title='关闭或打开语音陪学 · 仅在本机处理';
  bar.innerHTML='<span>🎙</span><b></b>';
  const caption=document.createElement('div');
  caption.id='tutorCaption';
  caption.setAttribute('role','status');
  caption.hidden=true;
  document.body.append(bar,caption);
  let enabled=local, blocked=false, suspended=false, page, stream, ctx, node, pending, generation=0;
  let speech, owner, dispatching=false, lastCaption, after=0, ambientRequest;
  const playing=new Set();
  try { enabled=local && localStorage.getItem(key)!=='off'; } catch {}
  function message(text) {
    caption.textContent=text;
    caption.hidden=false;
    clearTimeout(lastCaption);
    lastCaption=setTimeout(()=>caption.hidden=true,5200);
  }
  function paint() {
    const active=stream?.getAudioTracks()[0]?.readyState==='live';
    const text=blocked?'打开麦克风':suspended?'点我开始':!enabled&&!active?'开启陪学':
      speech||playing.size?'正在说':dispatching||owner&&!owner.receive?'想一想':active?'正在听':'准备听';
    bar.lastChild.textContent=text;
    bar.setAttribute('aria-pressed',String(!!active));
    bar.setAttribute('aria-label',text+'，'+(active?'关闭':'开启')+'麦克风');
    bar.dataset.active=active?'on':'off';
  }
  // 对话框进入浏览器顶层后，也要能够立即关麦。
  function mount() {
    const top=[...document.querySelectorAll('dialog[open]')].at(-1);
    const parent=top || document.body;
    if (bar.parentNode!==parent) parent.append(bar,caption);
  }
  new MutationObserver(mount).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  function suppress(ms=260) {
    after=Math.max(after,performance.now()+ms);
    reset();
  }
  function media(event) {
    const el=event.target;
    if (!(el instanceof HTMLMediaElement) || el.loop) return;
    if (event.type==='play') playing.add(el);
    else playing.delete(el);
    suppress(); paint();
  }
  for (const type of ['play','pause','ended','error','emptied']) document.addEventListener(type,media,true);
  function watch(el) {
    for (const type of ['play','pause','ended','error','emptied']) el.addEventListener(type,media);
    return el;
  }
  function stop() {
    if (!speech) return;
    const old=speech;
    speech=null;
    old.abort();
    suppress(); paint();
  }
  async function post(url,body,signal,timeout=13000) {
    const binary=body instanceof Int16Array;
    const response=await fetch(host+url,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',
      headers:{'Content-Type':binary?'application/octet-stream':'application/json'},
      body:binary?body:JSON.stringify(body),
      signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)])});
    if (!response.ok) throw new Error('本机服务暂不可用');
    return response;
  }
  function audioContext() {
    if (!ctx || ctx.state==='closed') ctx=new AudioContext();
    if (ctx.state==='suspended') ctx.resume().catch(()=>{});
    return ctx;
  }
  async function say(text,options={}) {
    if (!local || document.hidden || !text || page?.audible?.()===false) return false;
    stop();
    const token=speech=new AbortController(), signal=token.signal;
    suppress(); paint();
    try {
      const ac=audioContext();
      const res=await post('/tts',{text:String(text).slice(0,100)},signal,30000);
      const buffer=await ac.decodeAudioData(await res.arrayBuffer());
      if (signal.aborted || document.hidden || ac.state!=='running') return false;
      const source=ac.createBufferSource();
      source.buffer=buffer;
      source.playbackRate.value=Math.max(.65,Math.min(1.35,Number(options?.rate)||1));
      source.connect(ac.destination);
      await new Promise(resolve=>{
        source.onended=resolve;
        signal.addEventListener('abort',()=>{source.stop(); resolve();},{once:true});
        source.start();
      });
      return !signal.aborted;
    } catch { return false; }
    finally { if (speech===token) { speech=null; suppress(); paint(); } }
  }

  // 先用本机大模型判断意图，再从小朋友可以听的短句里选。只允许复习课内字。
  async function coach(heard,signal) {
    if (!local || signal.aborted || document.hidden || !heard?.han || heard.han.length<2) return;
    const where=page?.context?.() || {};
    const safe=String(where.target||'').replace(/[^\u3400-\u9fff]/g,'').slice(0,18);
    let choice;
    try {
      const res=await post('/dream/coach',{text:heard.text.slice(0,100),context:`场景：${where.scene}。当前学习目标：${safe}`},signal);
      choice=await res.json();
    } catch { choice={intent:/累|困/.test(heard.han)?'休息':'鼓励'}; }
    if (signal.aborted || document.hidden || choice.intent==='忽略' || speech) return;
    const line={安慰:'没关系，我陪着你。',夸奖:'你刚才很认真！',换个方法:'我们换个玩法。',
      休息:'好呀，先休息一下。想继续时喊我吧！',闲聊:'听起来很有趣呀！',
      提示:'我们慢慢来。',打招呼:'你好，我是豆豆！'}[choice.intent] || '我在听呢。';
    const goal=safe.includes(choice.word) && choice.word && !where.blind?`「${choice.word}」`:'这个字';
    const prompt={读字:`试着读一读${goal}吧。`,听音:'听一听，再找出对应的字。',看形:`仔细看看${goal}的样子。`,
      跟读:'跟我一起读一遍吧。',休息:'准备好再继续。'}[choice.guide] || '我们再试一次吧。';
    const friend={火车:'小火车',城堡:'小城堡',小龙:'豆豆',星星:'小星星',果子:'汉字果'}[choice.game];
    const play=choice.intent==='换个方法' && friend ? `让${friend}来当听众！`:'';
    const reply=line+play+(choice.intent==='休息'?'':prompt);
    message(reply);
    await say(reply);
  }
  async function handle(heard,signal) {
    if (!heard?.han || document.hidden || signal.aborted) return false;
    if (/^(?:请)?(?:关掉|关闭|关上)(?:麦克风|语音陪学)$/.test(heard.han)) {
      disable(); return true;
    }
    const done=await page?.handle?.(heard.text,heard);
    if (!done && !signal.aborted) await coach(heard,signal);
    return !!done;
  }
  // 高速门限只负责决定何时送一段给本机 Silero；不把音量当成答对证据。
  let chunks=[], frames=0, last=0, voiced=0, floor=.002;
  function reset() { chunks=[]; frames=last=voiced=0; }
  function convert(samples,rate) {
    const pcm=new Int16Array(Math.floor(samples.length*16000/rate));
    for (let i=0;i<pcm.length;i++) {
      const offset=i*rate/16000, j=Math.floor(offset), f=offset-j;
      pcm[i]=Math.round(Math.max(-1,Math.min(1,samples[j]*(1-f)+(samples[j+1]??samples[j])*f))*32767);
    }
    return pcm;
  }
  function processAudio(e) {
    if (speech || playing.size || document.hidden || performance.now()<after ||
        (owner ? !owner.receive : !enabled || dispatching)) return reset();
    const values=e.inputBuffer.getChannelData(0), rate=e.inputBuffer.sampleRate;
    let energy=0;
    for (const v of values) energy+=v*v;
    const rms=Math.sqrt(energy/values.length);
    const active=rms>Math.max(.005,Math.min(.024,floor*2.7));
    if (!active) floor=floor*.97+rms*.03;
    if (active) { last=frames+values.length; voiced+=values.length; }
    chunks.push(values.slice()); frames+=values.length;
    owner?.level?.(Math.min(100,rms*1150));
    if (!voiced && frames>rate*.24) frames-=chunks.shift().length;
    const gap=owner?.sentence ? 1.32 : owner ? .94 : .73;
    if (voiced && (frames-last>rate*gap || frames>rate*(owner?.sentence ? 26 : 12))) flush();
  }
  function flush() {
    const rate=ctx?.sampleRate||48000;
    if (voiced<rate*.055 || !frames) { reset(); return; }
    const samples=new Float32Array(frames);
    let i=0;
    for (const part of chunks) { samples.set(part,i); i+=part.length; }
    reset();
    const pendingTurn=owner;
    if (pendingTurn?.receive) {
      const receive=pendingTurn.receive;
      pendingTurn.receive=null; paint();
      receive({samples,rate});
    } else if (!pendingTurn && enabled && !dispatching) ambient(samples,rate);
  }
  async function recognize(samples,rate,signal) {
    if (!local) return null;
    const res=await post('/listen',convert(samples,rate),signal);
    return res.json();
  }
  async function ambient(samples,rate) {
    const job=ambientRequest=new AbortController();
    dispatching=true; paint();
    try {
      const heard=await recognize(samples,rate,job.signal);
      if (owner || job.signal.aborted || !enabled || speech || playing.size || document.hidden || !heard?.voice) return;
      await handle(heard,job.signal);
    } catch { if (!job.signal.aborted) message('本机语音服务暂时不可用，请检查启动窗口。'); }
    finally {
      if (ambientRequest===job) { ambientRequest=null; dispatching=false; paint(); }
    }
  }
  function release() {
    generation++;
    ambientRequest?.abort(); ambientRequest=null; dispatching=false;
    pending=null;
    if (node) { node.onaudioprocess=null; node.disconnect(); node=null; }
    stream?.getTracks().forEach(t=>t.stop());
    stream=null;
    reset(); paint();
  }
  function ensure(manual=false) {
    if (document.hidden || (!enabled&&!manual)) return Promise.reject(new Error('off'));
    if (stream?.getAudioTracks()[0]?.readyState==='live') return Promise.resolve();
    if (pending) return pending;
    const id=generation;
    const ac=audioContext();
    if (!navigator.mediaDevices) return Promise.reject(new Error('mic'));
    pending=navigator.mediaDevices.getUserMedia({
      audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false
    }).then(media=>{
      if (generation!==id || document.hidden) {
        media.getTracks().forEach(t=>t.stop());
        throw new Error('off');
      }
      stream=media;
      const source=ac.createMediaStreamSource(stream);
      node=ac.createScriptProcessor(2048,1,1);
      node.onaudioprocess=processAudio;
      source.connect(node); node.connect(ac.destination);
      stream.getAudioTracks()[0].onended=()=>{ if (stream===media) { blocked=true; release(); owner?.lost?.(); } };
      blocked=false; suspended=ac.state!=='running'; paint();
    }).catch(e=>{
      if (generation===id) { blocked=true; release(); }
      throw e;
    }).finally(()=>{ if (generation===id) pending=null; });
    return pending;
  }
  function claim(target) {
    ambientRequest?.abort(); ambientRequest=null; dispatching=false; owner=target;
    reset(); paint();
  }
  function free(target) {
    if (owner!==target) return;
    owner=null; reset();
    if (!enabled) release();
    paint();
  }
  function disable() {
    enabled=false; blocked=false; suspended=false;
    try { localStorage.setItem(key,'off'); } catch {}
    owner?.lost?.(); stop(); release();
  }
  function start() {
    if (enabled && !document.hidden && !blocked) ensure().catch(()=>paint());
  }
  bar.onclick=()=>{
    if (suspended && ctx) { ctx.resume().then(()=>{suspended=false;paint();}); return; }
    if (enabled && !blocked || stream) return disable();
    if (!local) return message('请双击「启动语音版.cmd」，开启免按键陪学。');
    enabled=true; blocked=false;
    try { localStorage.setItem(key,'on'); } catch {}
    start();
    if (owner?.resume) owner.resume();
    else window.dispatchEvent(new Event('hanzi-resume'));
  };
  function unlock() {
    if (ctx?.state==='suspended') ctx.resume().then(()=>{suspended=false;paint();}).catch(()=>{});
  }
  document.addEventListener('pointerdown',unlock,true);
  document.addEventListener('keydown',unlock,true);
  function leave() {
    owner?.lost?.(); stop(); release();
    if (ctx) { ctx.close().catch(()=>{}); ctx=null; }
  }
  document.addEventListener('visibilitychange',()=>document.hidden?leave():start());
  window.addEventListener('pagehide',leave);
  window.addEventListener('pageshow',start);
  window.HanziTalk={bind(options){page=options;start();},say,stop,watch,claim,free,ensure,flush,paint,
    get enabled(){return enabled && !blocked;},get local(){return local;},
    get speaking(){return !!speech;},recognize,handle,coach,message};
  paint();
})();
