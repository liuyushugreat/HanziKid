// 跟读、迷宫和自由说话共用前台麦克风。每次只有一个答题者，切题即作废旧结果。
'use strict';
window.createEcho=function({onChange=()=>{},audible=()=>true,onGrade=()=>{},onHint=()=>{}}={}) {
  const talk=window.HanziTalk, score=window.EchoScore;
  const panel=document.createElement('dialog');
  panel.id='echo';
  panel.setAttribute('aria-label','魔法跟读');
  panel.innerHTML=`
    <button class="echo-close" aria-label="返回，不提交本次跟读">×</button>
    <div class="echo-badge"></div><div class="echo-words"></div>
    <div class="echo-status" role="status"></div>
    <div class="echo-level"><i></i></div>
    <div class="echo-controls">
      <button class="echo-retry">再听一遍</button>
      <button class="echo-action">我读完了</button>
    </div><small></small>`;
  document.body.append(panel);
  const $=s=>panel.querySelector('.echo-'+s), bar=$('level').firstChild;
  const lines={follow:'小朋友，跟我读。',mic:'请打开麦克风。',mazePass:'好棒好棒！',
    mazeMiss:'再试一次吧。',fail:'重新来，一定可以的！',pass:'真棒！',miss:'没关系，再读一遍。'};
  const players=new Map();
  let session,stopClip;
  // 迷宫每次判错会关闭再打开跟读框，保留同一个路障的提示级别。
  let previous='',misses=0;
  const busy=()=>!!session;
  function status(phase,text) {
    panel.dataset.phase=phase;
    $('status').textContent=text;
    bar.style.width='0%';
    $('action').hidden=!['listen','retry','paused'].includes(phase);
    $('retry').hidden=phase!=='listen' || !session?.item;
    $('action').textContent=phase==='paused'?'继续':phase==='retry'?'重新连接':session?.item?'我读完了':'我说完了';
    if (session?.inline && ['miss','retry','quiet','hint'].includes(phase)) talk.message(text);
  }
  function interrupt() {
    session?.controller?.abort();
    session?.receive?.(null);
    stopClip?.();
    talk.stop();
  }
  function finish(value) {
    if (!session) return;
    const old=session;
    interrupt();
    session=null;
    talk.free(old);
    if (panel.open) panel.close();
    onChange(false);
    old.resolve(value);
  }
  const cancel=()=>finish(session?.verdict??null);
  $('close').onclick=cancel;
  panel.oncancel=e=>{e.preventDefault();cancel();};
  function clip(file,times,rate=1) {
    if (!audible() || document.hidden || !times) return Promise.resolve();
    if (!players.has(file)) players.set(file,talk.watch(new Audio(file+'.mp3')));
    const audio=players.get(file), [start,end]=times;
    return new Promise(resolve=>{
      const done=()=>{
        if (stopClip!==done) return;
        clearTimeout(limit); clearInterval(watch);
        audio.pause();
        audio.onloadedmetadata=audio.onerror=audio.onended=stopClip=null;
        resolve();
      };
      stopClip=done;
      const limit=setTimeout(done,(end-start)*1000/rate+3000);
      const watch=setInterval(()=>{if (!audio.seeking && audio.currentTime>=end) done();},20);
      const play=()=>{ audio.playbackRate=rate; audio.currentTime=start; audio.play().catch(done); };
      audio.onerror=audio.onended=done;
      if (audio.error) done();
      else if (audio.readyState) play();
      else audio.onloadedmetadata=play;
    });
  }
  async function say(key,signal) {
    if (signal.aborted || !audible()) return;
    if (!await talk.say(lines[key]) && !signal.aborted) await clip('echo-voice',window.echoVoiceClips[key]);
  }
  async function demo(item,signal,level=0) {
    if (item.blind || signal.aborted) return;
    const rate=level>=2?.72:level?.82:1;
    status(level?'hint':'demo',level>=2?'分开听一听，再连起来读。':level?'慢慢听，不着急。':'小朋友，跟我读！');
    if (item.char) {
      // 示范必须保留带声调的声母、韵母和课文中的多音字读法。
      const [from,,to]=window.snakeVoiceClips[item.pinyin];
      await clip('snake-voice',[from,to-.07],rate);
      if (level>=2 && !signal.aborted) await clip('lesson-voice',window.lessonReadings[item.pinyin],.8);
    } else if (audible()) {
      if (!level && await talk.say(item.text)) return;
      if (level>=2) {
        const i=Math.min(item.chars.length-1,session.focus??0);
        status('hint',`听听第 ${i+1} 个字，再连起来读。`);
        const [from,,to]=window.snakeVoiceClips[item.pinyin[i]];
        await clip('snake-voice',[from,to-.07],rate);
      }
      if (!signal.aborted) await clip('lesson-voice',window.lessonSentences[item.text],rate);
    }
  }
  function begin(options) {
    return new Promise(resolve=>{
      session={...options,resolve,lost:cancel,level:v=>bar.style.width=v+'%'};
      talk.claim(session);
      onChange(true);
    });
  }
  async function announce(key) {
    if (busy() || document.hidden) return;
    const controller=new AbortController();
    const result=begin({controller});
    await say(key,controller.signal);
    if (!controller.signal.aborted) finish(true);
    return result;
  }
  function capture(turn,signal) {
    if (signal.aborted) return null;
    if (turn.paused) status('paused','休息一下，说“继续”再读。');
    else status('listen',turn.item?'轮到你啦！直接读就可以。':'我在听啦！');
    return new Promise(resolve=>{
      let timer;
      const receive=input=>{
        clearTimeout(timer);
        turn.receive=null;
        talk.paint();
        resolve(input);
      };
      turn.receive=receive;
      talk.paint();
      // 每道题最多主动帮助两次；孩子正在讲、已暂停或网络/设备中断时不抢话。
      if (turn.item && !turn.paused && !turn.item.blind && turn.hints<2) {
        const idle=()=>{
          if (signal.aborted || turn.receive!==receive) return;
          if (talk.capturing || talk.speaking || talk.offline) timer=setTimeout(idle,3500);
          else receive({hint:true});
        };
        timer=setTimeout(idle,turn.hints?30000:16000);
      }
    });
  }
  async function run(manual=false) {
    const turn=session;
    if (!turn) return;
    interrupt();
    turn.receive=null;
    const {item,maze,inline}=turn;
    turn.waiting=turn.paused=false;
    const {signal}=turn.controller=new AbortController();
    try {
      status('waiting','请允许浏览器使用麦克风');
      if (talk.local && !talk.enabled && !manual) throw new Error('off');
      if (!item && !talk.local) throw new Error('service');
      try { await talk.ensure(manual || !talk.local); }
      catch { throw new Error('mic'); }
      if (signal.aborted) return;
      if (item && !inline && !item.blind && !turn.initial) {
        if (!manual) await say('follow',signal);
        await demo(item,signal,Math.min(2,misses));
      }
      while (!signal.aborted) {
        const input=turn.initial || await capture(turn,signal);
        turn.initial=null;
        if (!input || signal.aborted) return;
        if (input.hint) { await demo(item,signal,++turn.hints); continue; }
        status('scoring','正在听你的读音…');
        const {samples,rate}=input;
        const heard=input.heard || await talk.recognize(samples,rate,signal);
        if (signal.aborted) return;
        if (heard?.voice===false) continue;
        if (!item) {
          if (heard?.han) return finish(heard.text.slice(0,100));
          continue;
        }
        if (heard) {
          const kind=score.classify(item,heard);
          if (kind==='off') return talk.disable();
          if (kind==='back') return cancel();
          if (kind==='wait') continue;
          if (turn.paused && kind!=='resume') continue;
          if (kind==='pause' || kind==='resume') {
            if (inline) await talk.handle(heard,signal);
            else {
              turn.paused=kind==='pause';
              if (turn.paused) {
                status('paused','休息一下，说“继续”再读。');
                if (audible()) await talk.say('好呀，先歇一歇。想玩时说继续。');
              } else await demo(item,signal);
            }
            continue;
          }
          if (kind==='repeat' || kind==='help' || kind==='slow') {
            if (item.blind) {
              // 请求帮助退出独立挑战，不能靠听到提示取得独立认读星星。
              if (kind==='help') {onHint(item);return finish(false);}
              if (audible()) await talk.say('这次试试自己读。需要帮助，可以说给我提示。');
            } else await demo(item,signal,kind==='help'?2:kind==='slow'?1:0);
            continue;
          }
          if (kind!=='answer') {
            if (inline) await talk.handle(heard,signal);
            else if (!item.blind) await talk.coach(heard,signal);
            continue;
          }
          if (!item.char) {
            const clean=score.answer(item,heard);
            const idx=item.chars.findIndex((ch,i)=>clean.han[i]!==ch && clean.pinyin[i]!==item.pinyin[i]);
            if (idx>=0) turn.focus=idx;
          }
        }
        const speech=heard ? samples.subarray(Math.floor(heard.start*rate/16000),Math.ceil(heard.end*rate/16000)) : samples;
        const acoustic=score.score(speech,rate,item.char ? item.pinyin : item.text,!!item.char);
        const points=score.combine(acoustic,item,heard);
        if (points===null) {
          if (heard?.han && !item.blind && ++turn.unclear===2) await demo(item,signal,1);
          continue;
        }
        const ok=score.passes(points);
        misses=ok?0:misses+1;
        turn.hints=Math.min(2,misses);
        onGrade(item,ok,heard);
        if (maze) turn.verdict=ok;
        const key=maze?(ok?'mazePass':'mazeMiss'):(ok?'pass':'miss');
        status(ok?'pass':'miss',`${points} 分 · ${lines[key]}`);
        bar.style.width=points+'%';
        if (ok || misses===1) await say(key,signal);
        if (signal.aborted) return;
        if (ok || maze || item.blind) return finish(ok);
        await demo(item,signal,Math.min(2,misses));
      }
    } catch (error) {
      if (signal.aborted) return;
      const mic=['off','mic'].includes(error.message);
      status('retry',mic?'请打开麦克风，允许浏览器录音。':'请检查「启动语音版.cmd」窗口，本次不算错。');
      if (mic && talk.offline) {turn.waiting=true;return;}
      if (error.message==='mic') await say('mic',signal);
      if (inline && !signal.aborted) finish(null);
    }
  }
  $('retry').onclick=()=>run(true);
  $('action').onclick=()=>session?.receive && !session.paused ? talk.flush() : run(true);
  function listen(prompt) {
    if (busy() || document.hidden) return Promise.resolve(null);
    panel.classList.remove('echo-single');
    $('badge').textContent='✦ 说给我听 ✦';
    $('words').textContent=prompt;
    panel.querySelector('small').textContent='只在本机听写 · 不保存录音';
    panel.showModal();
    const result=begin({});
    run(true);
    return result;
  }
  function check(item,maze=false,{inline=false,initial=null}={}) {
    if (busy() || document.hidden || inline && !talk.enabled) return Promise.resolve(null);
    const target=item.char || item.text;
    if (target!==previous) {misses=0;previous=target;}
    $('badge').textContent=item.blind?'✦ 自己读一读 ✦':'✦ 魔法跟读 ✦';
    const chars=item.char?[item.char]:item.chars,pys=item.char?[item.pinyin]:item.pinyin;
    $('words').replaceChildren(...chars.map((ch,i)=>{
      const word=document.createElement('b'),py=document.createElement('span');
      py.textContent=item.blind?'':pys[i];
      word.append(py,ch);
      return word;
    }));
    panel.classList.toggle('echo-single',!!item.char);
    panel.querySelector('small').textContent=`${score.threshold()} 分过关 · ${talk.local?'本机识别':'本机声音比对'} · 录音不保存`;
    $('retry').textContent=item.blind?'重新录音':'再听一遍';
    if (!inline) panel.showModal();
    const result=begin({item,maze,inline,initial,hints:0,unclear:0,sentence:!item.char,resume:()=>run(true)});
    run();
    return result;
  }
  return {check,busy,announce,listen,cancel};
};
