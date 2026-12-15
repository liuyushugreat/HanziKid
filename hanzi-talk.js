// 每个前台页面只持有一条麦克风流。语音版使用固定回环地址；直接打开文件时只做手动跟读。
(() => {
  'use strict';
  const host='http://127.0.0.1:18765', local=location.origin===host;
  const key='hanzikid-handsfree';
  const bar=document.createElement('button');
  bar.id='tutorMic';
  bar.type='button';
  bar.title='关闭或打开语音陪学 · 录音仅在本机处理，联网聊天仅传文字';
  bar.innerHTML='<span>🎙</span><b></b>';
  const caption=document.createElement('div');
  caption.id='tutorCaption';
  caption.setAttribute('role','status');
  caption.hidden=true;
  const quiet=document.createElement('button');
  quiet.id='tutorQuiet';
  quiet.textContent='关闭陪学';
  quiet.hidden=true;
  const profile=document.createElement('button');
  profile.id='tutorProfile';
  profile.type='button';
  profile.textContent='主角声音';
  profile.hidden=!local;
  const dialog=document.createElement('dialog');
  dialog.id='tutorSetup';
  dialog.innerHTML=`<h2>让豆豆记住我的声音</h2>
    <p>请家长陪同，让小朋友自己读三句话。完成后在本机加密保存声音特征，下次自动认出你。不保存录音。</p>
    <p id="tutorPrivacy"></p><strong role="status"></strong>
    <div><button type="button" data-start>开始登记</button><button type="button" data-clear>忘记声音</button><button type="button" data-close>返回游戏</button></div>
    <details><summary>豆豆的学习手记 · 家长查看</summary><p id="studyReport"></p></details>`;
  document.body.append(bar,quiet,caption,profile,dialog);
  let registration, profileState, lastUnknown=0;
  const info=dialog.querySelector('strong'), begin=dialog.querySelector('[data-start]'),
    forget=dialog.querySelector('[data-clear]');
  const samplesToRead=['蓝蓝的天空飘着白云。','小兔子和我一起去公园玩。','我喜欢看天上亮亮的星星。'];
  let conversation=local?crypto.randomUUID().replaceAll('-',''):'';
  if (local) try {
    conversation=sessionStorage.getItem('doudou-tab') || conversation;
    sessionStorage.setItem('doudou-tab',conversation);
  } catch {}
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
    profile.hidden=!local || dialog.open || !quiet.hidden;
    const text=blocked?'打开麦克风':suspended?'点我开始':!enabled&&!active?'开启陪学':
      speech||playing.size?'正在说':dispatching||owner&&!owner.receive?'想一想':active?'正在听':'准备听';
    bar.lastChild.textContent=text;
    bar.setAttribute('aria-pressed',String(!!active));
    bar.setAttribute('aria-label',text+'，'+(active?'关闭':'开启')+'麦克风');
    bar.dataset.active=active?'on':'off';
  }
  // 对话框进入浏览器顶层后，也要能够立即关麦。
  function mount() {
    const top=dialog.open?dialog:[...document.querySelectorAll('dialog[open]')].at(-1);
    const parent=top || document.body;
    if (bar.parentNode!==parent) parent.append(bar,quiet,caption,profile);
    profile.hidden=!local || dialog.open || !quiet.hidden;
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
      body:binary?body:JSON.stringify(body),keepalive:url==='/learning',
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
      // Long chat: start speaking the first sentence while Serena makes the rest.
      // Lessons stay intact so word highlighting and pronunciation timing agree.
      const line=String(text).slice(0,100);
      const split=options.chat && line.length>28 && line.match(/^.{5,28}?[。！？；，](?![”」])(?=.{6})/u);
      const parts=split?[split[0],line.slice(split[0].length)]:[line];
      const render=async part=>{
        const res=await post('/tts',{text:part},signal,60000);
        return ac.decodeAudioData(await res.arrayBuffer());
      };
      let next=render(parts[0]);
      for (let i=0;i<parts.length;i++) {
        const buffer=await next;
        if (!buffer || signal.aborted || document.hidden || ac.state!=='running') return false;
        const source=ac.createBufferSource();
        source.buffer=buffer;
        source.playbackRate.value=Math.max(.5,Math.min(1.35,Number(options?.rate)||1));
        source.connect(ac.destination);
        await new Promise(resolve=>{
          source.onended=resolve;
          signal.addEventListener('abort',()=>{source.stop(); resolve();},{once:true});
          source.start();
          options.onStart?.(buffer.duration/source.playbackRate.value);
          if (parts[i+1]) next=render(parts[i+1]).catch(()=>null);
        });
      }
      return !signal.aborted;
    } catch { return false; }
    finally { if (speech===token) { speech=null; suppress(); paint(); page?.speaking?.(false); } }
  }

  const lessons=new Map();
  for (const group of window.SENTENCE_GROUPS||[]) for (const {t} of group.items)
    for (const ch of t.match(/[\u3400-\u9fff]/g)||[]) if (!lessons.has(ch)) lessons.set(ch,t);
  const sentences=(window.SENTENCE_GROUPS||[]).flatMap(group=>group.items.map(item=>item.t));
  let study={review:'',method:'slow'};
  // Migrate only curriculum evidence. Never copy full saves, utterances or recordings.
  function snapshot() {
    const stored=name=>{try{return JSON.parse(localStorage.getItem(name));}catch{return null;}};
    const seen=new Set(),weak=new Set(),known=new Set();
    for (const mode of ['pet','build']) {
      const cards=stored(`hanzikid-adventure-${mode}-v1`)?.progress?.cards;
      for (const ch of lessons.keys()) {
        const card=cards?.[ch];
        if (!card) continue;
        if (card.stage>0) seen.add(ch);
        if (card.stage===3 && !card.retry) known.add(ch);
        else if (card.misses || card.retry) weak.add(ch);
      }
    }
    const home=stored('shizi-mastered-v1'), game=stored('hanzikid-voxel-game-v1')?.completed;
    const done=sentences.flatMap((text,i)=>
      (Array.isArray(home) && home.includes(i) || Array.isArray(game) && game.includes(text))?[i]:[]);
    return {action:'import',known:[...known].join(''),weak:[...weak].join(''),seen:[...seen].join(''),done};
  }
  async function learning(event) {
    if (!local) return;
    const report=dialog.querySelector('#studyReport');
    try {
      const result=await (await post('/learning',event,new AbortController().signal)).json();
      study=result;
      report.textContent=`独立读过 ${result.known.length} / 425 字 · 通过 ${result.sentences} 句\n`+
        `已会：${result.known||'还在积累'}\n多练：${result.review||'暂时没有'}\n`+
        `下次：${result.plan}\n${result.note}`;
    } catch {
      report.textContent='本机学习手记暂时无法读写。请检查文件夹权限和 Windows 登录账户。';
    }
  }
  function grade(item,points,help) {
    const target=item.char?{char:item.char}:{sentence:sentences.indexOf(item.text)};
    learning({action:'grade',...target,points,blind:!!item.blind,help:help||''});
  }
  const choiceMiss=char=>learning({action:'choiceMiss',char});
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
  // 仅在本机分流为聊天后发送短文本，不序列化整份听写结果、录音或声纹。
  const companion=heard=>heard?.speaker==='other' ||
    /我是(?:孩子的|他的|她的)?(?:家长|爸爸|妈妈|爷爷|奶奶|老师)/.test(heard?.han||'');
  async function ask(text,signal,adult=false,uncertain=false) {
    const where=page?.context?.() || {};
    const target=[...String(where.target||'')].filter(c=>lessons.has(c)).slice(0,18).join('');
    const res=await post('/tutor',{text:text.slice(0,100),target,blind:!!where.blind,adult,conversation,
      ...(uncertain?{uncertain:true}:{})},signal,10500);
    return res.json();
  }
  async function coach(heard,signal) {
    if (!local || signal.aborted || document.hidden || !heard?.han || heard.han.length<2 || paused()) return;
    const where=page?.context?.() || {};
    const safe=where.blind?'':[...String(where.target||'')].filter(c=>lessons.has(c)).slice(0,18).join('');
    const link=where.blind?null:topic(heard.han);
    const requested=heard.han.match(/(?:用|请教我|教我读|说说|我想学)(.)字?(?:造句|说句话|怎么读)?$/u)?.[1];
    const question=/[？?]|为什么|怎么|什么|[吗呢]$|然后|后来|还有|接着|豆豆/.test(heard.text);
    const adult=companion(heard);
    if (!question && !adult && !link && !requested && performance.now()-lastChat<3200 && lastChat) return;
    let result;
    try {
      result=await ask(heard.text,signal,adult,heard.speaker==='unknown');
    } catch { /* 连接失败时用当前课程提示。 */ }
    if (signal.aborted || document.hidden || paused() || speech || result?.answer==='') return;
    if (where.target!==page?.context?.()?.target) return;
    let reply='我在听呢，我们再看看眼前这道题吧。';
    if (result?.answer) reply=result.answer;
    else if (adult) reply='请陪小朋友一起看看这个字，让小朋友自己读一读。';
    else if (where.blind) reply='我在呢！先自己试一试。想听示范，可以说“给我提示”。';
    else if (requested && lessons.has(requested)) reply=`「${requested}」藏在这句里：${lessons.get(requested)}`;
    else if (link && lessons.has(link[2])) reply=link[1]+`我们来找找「${link[2]}」字！`+
      (safe && !safe.includes(link[2])?'先把眼前这一题读完吧。':'');
    lastChat=performance.now();
    page?.response?.(reply,result?.source);
    message(reply);
    await say(reply,{chat:true});
  }
  async function invite(heard,signal) {
    if (performance.now()-lastUnknown<5000 && lastUnknown) return;
    lastUnknown=performance.now();
    const text=companion(heard)?'请陪小朋友一起看看这个字，让小朋友自己来读吧。':
      '我没听清是谁。小朋友，先说“我来读”，再读这个字吧。';
    message(text);
    if (!signal.aborted) await say(text);
  }
  async function handle(heard,signal,input) {
    if (!heard?.han || document.hidden || signal.aborted) return false;
    const kind=window.EchoScore.intent(heard.han);
    if (kind==='wait' && (heard.han.length>1 || !page?.context?.()?.target?.includes(heard.han))) return true;
    if (kind==='off') {
      disable(); return true;
    }
    if (paused() && !['resume','back'].includes(kind) && !/^(?:继续|关闭|返回|退出)/.test(heard.han)) return true;
    if (!kind && (companion(heard) || heard.speaker==='unknown')) {
      const target=String(page?.context?.()?.target||'').replace(/[^\u3400-\u9fff]/g,'');
      const answer=heard.han.replace(/^(?:我来读|我选|选择|选|答案是|这个字读)/,'');
      if (answer.length===1 || answer && target.includes(answer) || /^第?[一二三四五六七八九](?:个字|个|号|张|只)$/.test(answer)) {
        await invite(heard,signal);
        return true;
      }
      if (companion(heard)) {
        await coach(heard,signal);
        return true;
      }
    }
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
        (dialog.open ? !registration?.listening : owner ? !owner.receive : !enabled || dispatching)) return reset();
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
    const gap=dialog.open || owner?.sentence ? 1.32 : owner ? .94 : .73;
    if (voiced && (frames-last>rate*gap || frames>rate*(owner?.sentence ? 26 : 12))) flush();
  }
  function flush() {
    const rate=ctx?.sampleRate||48000;
    if (voiced<rate*.055 || !frames) { reset(); return; }
    const samples=new Float32Array(frames);
    let i=0;
    for (const part of chunks) { samples.set(part,i); i+=part.length; }
    reset();
    if (dialog.open) {
      if (registration?.listening) registerAudio(samples,rate,registration);
      return;
    }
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
    if (registration) {
      registration.abort();registration=null;stop();
      begin.hidden=false;
      info.textContent='麦克风已断开，连接后请重新开始。';
    }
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
    if (dialog.open) dialog.close();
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
    if (!local) return message('正在重新连接本机语音服务。');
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
    if (dialog.open) dialog.close();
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
  function showProfile(state) {
    profileState=state;
    profile.textContent=state?.enrolled?'已认主角':'主角声音';
    begin.hidden=!state?.available || state.enrolled || !!state.storageError;
    forget.hidden=!state?.count && !state?.storageError;
    info.textContent=state?.storageError?'无法读取加密声纹，请使用原 Windows 账户。':
      !state?.available?'说话人模型暂不可用。':state.enrolled?
      '登记好了！短音听不清时，试试说“我来读”再读这个字。':`已读 ${state.count} / ${state.needed} 句。请在安静的地方开始。`;
  }
  async function prepare() {
    try {
      const data=await (await post('/prepare',{},new AbortController().signal)).json();
      dialog.querySelector('#tutorPrivacy').textContent=data.chat==='configured'?
        '聊天文字和近期上下文由 DeepSeek 处理。本机记下学习进度、兴趣类别与教学建议，请勿说出隐私信息。':'联网聊天未启用或暂不可用，当前使用预设提示。';
      if (!registration) showProfile(data.speaker);
    } catch { message('本机语音正在连接，请稍候。'); }
  }
  async function registerPrompt(job) {
    const line=samplesToRead[profileState.count];
    info.textContent=`请跟豆豆读：${line}`;
    await say(line);
    if (job.signal.aborted || !dialog.open) return;
    reset();
    info.textContent=`正在听第 ${profileState.count+1} 句：${line}`;
    job.listening=true;
  }
  async function registerAudio(samples,rate,job) {
    job.listening=false;
    try {
      const res=await post('/speaker/enroll',convert(samples,rate),job.signal);
      const state=await res.json();
      if (job.signal.aborted) return;
      showProfile(state);
      if (state.enrolled || !state.available) {
        registration=null;
        if (state.enrolled) await say('记住啦！你就是今天的小主角。');
        return;
      }
      begin.hidden=forget.hidden=true;
      if (!state.accepted) await say('请一个人慢慢说完整句话哦。');
      if (!job.signal.aborted) await registerPrompt(job);
    } catch {
      if (!job.signal.aborted) {registration=null; info.textContent='暂时没有连上，请再试一次。';begin.hidden=false;}
    }
  }
  profile.onclick=()=>{
    if (speech || dispatching || owner && !owner.receive) return message('等豆豆说完再试一下吧。');
    reset();
    dialog.querySelector('details').hidden=!!page?.context?.()?.blind;
    dialog.showModal();prepare();learning({action:'summary'});
  };
  begin.onclick=async()=>{
    if (registration || !profileState?.available) return;
    const job=registration=new AbortController();
    begin.hidden=forget.hidden=true;
    try {
      await ensure(true);
      if (!job.signal.aborted) await registerPrompt(job);
    } catch { registration=null; begin.hidden=false; info.textContent='请先允许使用麦克风。'; }
  };
  forget.onclick=async()=>{
    if (!confirm('忘记小主角的声音？学习进度不会改变。')) return;
    try { showProfile(await (await post('/speaker/clear',{},new AbortController().signal)).json()); }
    catch {info.textContent='清除失败，请重试。';}
  };
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    registration?.abort();registration=null;stop();reset();
    if (!enabled && !owner) release();
  };
  if (local) {prepare(); learning(snapshot());}
  window.HanziTalk={bind(options){page=options;start();},say,stop,watch,claim,free,ensure,flush,paint,
    get enabled(){return enabled && !blocked;},get local(){return local;},
    get offline(){return enabled && blocked;},get capturing(){return voiced>0 || dialog.open;},
    topic,disable,ask,companion,invite,grade,choiceMiss,get study(){return study;},
    get speaking(){return !!speech;},recognize,handle,coach,message};
  paint();
})();
