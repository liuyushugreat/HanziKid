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
  const quiet=document.createElement('button');
  quiet.id='tutorQuiet';
  quiet.textContent='关闭陪学';
  quiet.hidden=true;
  document.body.append(bar,quiet,caption);
  let enabled=local, blocked=false, suspended=false, page, stream, ctx, node, pending, generation=0;
  let speech, owner, dispatching=false, lastCaption, after=0, ambientRequest;
  let permission, retryTimer, reminderTimer, muteTimer, micNotice, lastChat=0, denied=false;
  const playing=new Set();
  const paused=()=>!!(owner?.paused || page?.paused?.());
  try { enabled=local && localStorage.getItem(key)!=='off'; } catch {}
  function message(text) {
    caption.textContent=text;
    caption.hidden=false;
    clearTimeout(lastCaption);
    lastCaption=setTimeout(()=>caption.hidden=true,5200);
  }
  function paint() {
    const active=stream?.getAudioTracks()[0]?.readyState==='live';
    quiet.hidden=!(enabled && (blocked || pending && !active));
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
    if (bar.parentNode!==parent) parent.append(bar,quiet,caption);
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
    page?.speaking?.(false);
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
    if (!ctx || ctx.state==='closed') {
      ctx=new AudioContext();
      ctx.onstatechange=()=>{
        suspended=ctx?.state==='suspended';
        paint();
      };
    }
    if (ctx.state==='suspended') ctx.resume().catch(()=>{});
    return ctx;
  }
  async function say(text,options={}) {
    if (!local || document.hidden || !text || page?.audible?.()===false) return false;
    stop();
    const token=speech=new AbortController(), signal=token.signal;
    suppress(); paint(); page?.speaking?.(true);
    try {
      const ac=audioContext();
      let buffer,clip;
      try {
        const res=await post('/tts',{text:String(text).slice(0,100)},signal,30000);
        buffer=await ac.decodeAudioData(await res.arrayBuffer());
      } catch (err) {
        // 模型还在预热时，使用随游戏分发的「请打开麦克风」录音。
        if (!options.mic || signal.aborted) throw err;
        const res=await fetch(host+'/echo-voice.mp3',{signal,redirect:'error',credentials:'omit'});
        buffer=await ac.decodeAudioData(await res.arrayBuffer());
        clip=window.echoVoiceClips.mic;
      }
      if (signal.aborted || document.hidden || ac.state!=='running') return false;
      const source=ac.createBufferSource();
      source.buffer=buffer;
      source.playbackRate.value=Math.max(.65,Math.min(1.35,Number(options?.rate)||1));
      source.connect(ac.destination);
      await new Promise(resolve=>{
        source.onended=resolve;
        signal.addEventListener('abort',()=>{source.stop(); resolve();},{once:true});
        if (clip) source.start(0,clip[0],clip[1]-clip[0]);
        else source.start();
      });
      return !signal.aborted;
    } catch { return false; }
    finally { if (speech===token) { speech=null; suppress(); paint(); page?.speaking?.(false); } }
  }

  const lessons=new Map();
  for (const group of window.SENTENCE_GROUPS||[]) for (const {t} of group.items)
    for (const ch of t.match(/[\u3400-\u9fff]/g)||[]) if (!lessons.has(ch)) lessons.set(ch,t);
  const topics=[
    [/挖掘机|挖土机/,'它的大铲子是不是很厉害？','大'],
    [/恐龙/,'恐龙走路，咚咚咚！','走'],
    [/火车|高铁/,'呜——小火车开过来啦！','车'],
    [/小猫|猫咪/,'喵，猫咪也想听你读呢。','猫'],
    [/小狗|狗狗/,'小狗摇着尾巴来啦！','狗'],
    [/下雨|雨伞/,'小雨滴，滴答滴答。','雨'],
    [/星星|月亮/,'天上有什么在眨眼睛？','星']
  ];
  const topic=han=>topics.find(([re])=>re.test(han));
  // 先用本机大模型判断意图，再从小朋友可以听的短句里选。只允许复习课内字。
  async function coach(heard,signal) {
    if (!local || signal.aborted || document.hidden || !heard?.han || heard.han.length<2 || paused()) return;
    const where=page?.context?.() || {};
    const safe=where.blind?'':[...String(where.target||'')].filter(c=>lessons.has(c)).slice(0,18).join('');
    const link=where.blind?null:topic(heard.han);
    const ask=heard.han.match(/(?:用|请教我|教我读|说说|我想学)(.)字?(?:造句|说句话|怎么读)?$/u)?.[1];
    const question=/[？?]|为什么|怎么|什么|[吗呢]$/.test(heard.text);
    if (!question && !link && !ask && performance.now()-lastChat<10000 && lastChat) return;
    let choice;
    try {
      const res=await post('/dream/coach',{text:heard.text.slice(0,100),context:`场景：${where.scene}。当前学习目标：${safe}。${link?'相关字：'+link[2]:''}`},signal);
      choice=await res.json();
    } catch { choice={intent:/累|困/.test(heard.han)?'休息':'鼓励'}; }
    if (signal.aborted || document.hidden || paused() || choice.intent==='忽略' || speech) return;
    if (where.target!==page?.context?.()?.target) return;
    const line={安慰:'没关系，我陪着你。',夸奖:'你刚才很认真！',换个方法:'我们换个玩法。',
      休息:'好呀，先休息一下。想继续时喊我吧！',闲聊:'听起来很有趣呀！',
      提示:'我们慢慢来。',打招呼:'你好，我是豆豆！'}[choice.intent] || '我在听呢。';
    const goal=safe.includes(choice.word) && choice.word && !where.blind?`「${choice.word}」`:'这个字';
    const prompt={读字:`试着读一读${goal}吧。`,听音:'听一听，再找出对应的字。',看形:`仔细看看${goal}的样子。`,
      跟读:'跟我一起读一遍吧。',休息:'准备好再继续。'}[choice.guide] || '我们再试一次吧。';
    const friend={火车:'小火车',城堡:'小城堡',小龙:'豆豆',星星:'小星星',果子:'汉字果'}[choice.game];
    const play=choice.intent==='换个方法' && friend ? `让${friend}来当听众！`:'';
    let reply=line+play+(choice.intent==='休息'?'':prompt);
    if (where.blind) reply='我在呢！先自己试一试。想听示范，可以说“给我提示”。';
    else if (ask && lessons.has(ask)) reply=`「${ask}」藏在这句里：${lessons.get(ask)}`;
    else if (link && lessons.has(link[2])) reply=link[1]+`我们来找找「${link[2]}」字！`+
      (safe && !safe.includes(link[2])?'先把眼前这一题读完吧。':'');
    lastChat=performance.now();
    message(reply);
    await say(reply);
  }
  async function handle(heard,signal,input) {
    if (!heard?.han || document.hidden || signal.aborted) return false;
    const kind=window.EchoScore.intent(heard.han);
    if (kind==='wait' && (heard.han.length>1 || !page?.context?.()?.target?.includes(heard.han))) return true;
    if (kind==='off') {
      disable(); return true;
    }
    if (paused() && !['resume','back'].includes(kind) && !/^(?:继续|关闭|返回|退出)/.test(heard.han)) return true;
    const text=kind==='pause'?'暂停':kind==='resume'?'继续':heard.text;
    const done=await page?.handle?.(text,heard,input);
    if (kind==='pause' && done && !signal.aborted && !document.hidden && !page?.handlesRest) {
      message('先歇一歇，想玩时说“继续”。');
      await say('好呀，先歇一歇。想玩时说继续。');
    }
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
      await handle(heard,job.signal,{heard,samples,rate});
    } catch { if (!job.signal.aborted) message('本机语音服务暂时不可用，请检查启动窗口。'); }
    finally {
      if (ambientRequest===job) { ambientRequest=null; dispatching=false; paint(); }
    }
  }
  function release() {
    generation++;
    clearTimeout(muteTimer);
    ambientRequest?.abort(); ambientRequest=null; dispatching=false;
    pending=null;
    if (node) { node.input.disconnect(); node.onaudioprocess=null; node.disconnect(); node=null; }
    stream?.getTracks().forEach(t=>t.stop());
    stream=null;
    reset(); paint();
  }
  // 提醒和权限申请分离。只有已获持久授权时才自动重连，拒绝或未选择时不循环弹框。
  function clearNotices() {
    clearTimeout(reminderTimer); clearTimeout(retryTimer);
    reminderTimer=retryTimer=null;
    if (speech && speech===micNotice) stop();
    micNotice=null;
  }
  function warnLater(delay=1200) {
    if (reminderTimer || !enabled || document.hidden) return;
    reminderTimer=setTimeout(async()=>{
      reminderTimer=null;
      if (!enabled || document.hidden || !blocked && !pending) return;
      if (paused() || speech || playing.size) return warnLater(5000);
      message('请打开麦克风，或请大人在浏览器中允许录音。');
      const line=say('请打开麦克风吧。需要帮忙，可以请大人来。',{mic:true});
      micNotice=speech;
      await line;
      if (blocked || pending) warnLater(26000);
    },delay);
  }
  function recover(delay=1000) {
    if (!enabled || document.hidden || !blocked || pending || retryTimer) return;
    retryTimer=setTimeout(()=>{
      retryTimer=null;
      if (!blocked || !enabled || document.hidden || pending) return;
      if (paused() || denied || permission?.state!=='granted') return recover(6000);
      ensure(true).catch(()=>{});
    },delay);
  }
  function disconnected() {
    blocked=true;
    release();
    if (!enabled) return owner?.lost?.();
    warnLater();
    recover();
  }
  function ensure(manual=false) {
    if (document.hidden || (!enabled&&!manual)) return Promise.reject(new Error('off'));
    if (stream?.getAudioTracks()[0]?.readyState==='live') return Promise.resolve();
    if (pending) return pending;
    if (blocked && !manual) return Promise.reject(new Error('mic'));
    const id=generation;
    const ac=audioContext();
    if (!navigator.mediaDevices?.getUserMedia) {disconnected();return Promise.reject(new Error('mic'));}
    pending=navigator.mediaDevices.getUserMedia({
      audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false
    }).then(media=>{
      if (generation!==id || document.hidden) {
        media.getTracks().forEach(t=>t.stop());
        throw new Error('off');
      }
      stream=media;
      const track=media.getAudioTracks()[0];
      if (track?.readyState!=='live') throw new Error('mic');
      const source=ac.createMediaStreamSource(stream);
      node=ac.createScriptProcessor(2048,1,1);
      node.input=source;
      node.onaudioprocess=processAudio;
      source.connect(node); node.connect(ac.destination);
      track.onended=()=>{ if (stream===media) disconnected(); };
      track.onmute=()=>{
        clearTimeout(muteTimer);
        muteTimer=setTimeout(()=>{ if (stream===media && track.muted) disconnected(); },3500);
      };
      track.onunmute=()=>clearTimeout(muteTimer);
      if (track.muted) track.onmute();
      const restored=blocked;
      clearNotices();
      blocked=denied=false; suspended=ac.state!=='running'; paint();
      if (restored && !paused()) {
        if (owner?.waiting) queueMicrotask(()=>owner?.waiting && owner.resume?.());
        else if (!owner) window.dispatchEvent(new Event('hanzi-resume'));
      }
    }).catch(e=>{
      if (generation===id) {
        denied=e.name==='NotAllowedError' || e.name==='SecurityError';
        disconnected();
      }
      throw e;
    }).finally(()=>{ if (generation===id) pending=null; });
    warnLater(6500);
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
    clearNotices();
    try { localStorage.setItem(key,'off'); } catch {}
    owner?.lost?.(); stop(); release();
  }
  function start() {
    if (!enabled || document.hidden) return;
    if (blocked) {warnLater();recover();return;}
    ensure().catch(()=>paint());
  }
  quiet.onclick=disable;
  bar.onclick=()=>{
    if (suspended && ctx && !blocked) { ctx.resume().then(()=>{suspended=false;paint();}); return; }
    if (enabled && !blocked || stream) return disable();
    if (!local) return message('请双击「启动语音版.cmd」，开启免按键陪学。');
    const retry=blocked;
    enabled=true;
    try { localStorage.setItem(key,'on'); } catch {}
    if (retry) { ensure(true).catch(()=>paint()); return; }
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
    clearNotices();
    owner?.lost?.(); stop(); release();
    if (ctx) { ctx.close().catch(()=>{}); ctx=null; }
  }
  document.addEventListener('visibilitychange',()=>document.hidden?leave():start());
  if (local) {
    navigator.permissions?.query({name:'microphone'}).then(state=>{
      permission=state;
      state.onchange=()=>{
        if (state.state==='granted') {denied=false;clearTimeout(retryTimer);retryTimer=null;recover(50);}
        else if (stream) disconnected();
      };
    }).catch(()=>{});
    navigator.mediaDevices?.addEventListener?.('devicechange',()=>recover(200));
  }
  window.addEventListener('pagehide',leave);
  window.addEventListener('pageshow',start);
  window.HanziTalk={bind(options){page=options;start();},say,stop,watch,claim,free,ensure,flush,paint,
    get enabled(){return enabled && !blocked;},get local(){return local;},
    get offline(){return enabled && blocked;},get capturing(){return voiced>0;},
    topic,disable,
    get speaking(){return !!speech;},recognize,handle,coach,message};
  paint();
})();
