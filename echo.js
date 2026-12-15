// 跟读、迷宫和自由说话共用前台麦克风。每次只有一个答题者，切题即作废旧结果。
'use strict';
window.createEcho=function({onChange=()=>{},audible=()=>true,onGrade=()=>{}}={}) {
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
  const busy=()=>!!session;
  function status(phase,text) {
    panel.dataset.phase=phase;
    $('status').textContent=text;
    bar.style.width='0%';
    $('action').hidden=phase!=='listen' && phase!=='retry';
    $('retry').hidden=phase!=='listen' || !session?.item;
    $('action').textContent=phase==='retry'?'重新连接':session?.item?'我读完了':'我说完了';
    if (session?.inline && ['miss','retry','quiet'].includes(phase)) talk.message(text);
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
  function clip(file,times) {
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
      const limit=setTimeout(done,(end-start)*1000+3000);
      const watch=setInterval(()=>{if (!audio.seeking && audio.currentTime>=end) done();},20);
      const play=()=>{ audio.currentTime=start; audio.play().catch(done); };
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
  async function demo(item,signal) {
    if (item.blind || signal.aborted) return;
    status('demo','小朋友，跟我读！');
    if (item.char) {
      // 示范必须保留带声调的声母、韵母和课文中的多音字读法。
      const [from,,to]=window.snakeVoiceClips[item.pinyin];
      await clip('snake-voice',[from,to-.07]);
    } else if (audible() && !await talk.say(item.text) && !signal.aborted) {
      await clip('lesson-voice',window.lessonSentences[item.text]);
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
    status('listen',turn.item?'轮到你啦！直接读就可以。':'我在听啦！');
    return new Promise(resolve=>{turn.receive=resolve; talk.paint();});
  }
  async function run(manual=false) {
    const turn=session;
    if (!turn) return;
    interrupt();
    turn.receive=null;
    const {item,maze,inline}=turn;
    const {signal}=turn.controller=new AbortController();
    try {
      status('waiting','请允许浏览器使用麦克风');
      if (talk.local && !talk.enabled && !manual) throw new Error('off');
      if (!item && !talk.local) throw new Error('service');
      try { await talk.ensure(manual || !talk.local); }
      catch { throw new Error('mic'); }
      if (signal.aborted) return;
      if (item && !inline && !item.blind) {
        if (!manual) await say('follow',signal);
        await demo(item,signal);
      }
      while (!signal.aborted) {
        const input=await capture(turn,signal);
        if (!input || signal.aborted) return;
        status('scoring','正在听你的读音…');
        const {samples,rate}=input;
        const heard=await talk.recognize(samples,rate,signal);
        if (signal.aborted) return;
        if (heard?.voice===false) continue;
        if (!item) {
          if (heard?.han) return finish(heard.text.slice(0,100));
          continue;
        }
        if (heard) {
          const clean=score.answer(item,heard);
          const target=item.char || item.chars.join('');
          const conversation=/(?:怎么读|再听|再读一遍|我不会|我累了|帮帮我|暂停|退出|再来一次|我想|豆豆|我喜欢|我不想|休息|关掉麦克风|关闭麦克风)/.test(heard.han)
            && !target.includes(heard.han);
          const ungraded=item.char ? heard.han.length>1 && clean?.han.length!==1 :
            !clean?.han || clean.han.length>item.chars.length;
          if (ungraded || conversation && clean?.han!==target) {
            if (inline || /关(?:掉|闭)麦克风/.test(heard.han)) await talk.handle(heard,signal);
            else if (/^(?:退出|返回|暂停|不读了)$/.test(heard.han)) return cancel();
            else if (/怎么读|再听|我不会|帮帮我|再读一遍/.test(heard.han)) await demo(item,signal);
            else await talk.coach(heard,signal);
            continue;
          }
        }
        const speech=heard ? samples.subarray(Math.floor(heard.start*rate/16000),Math.ceil(heard.end*rate/16000)) : samples;
        const acoustic=score.score(speech,rate,item.char ? item.pinyin : item.text,!!item.char);
        const points=score.combine(acoustic,item,heard);
        if (points===null) continue;
        const ok=points>=score.threshold();
        onGrade(item,ok,heard);
        if (maze) turn.verdict=ok;
        const key=maze?(ok?'mazePass':'mazeMiss'):(ok?'pass':'miss');
        status(ok?'pass':'miss',`${points} 分 · ${lines[key]}`);
        bar.style.width=points+'%';
        await say(key,signal);
        if (signal.aborted) return;
        if (ok || maze || item.blind) return finish(ok);
        await demo(item,signal);
      }
    } catch (error) {
      if (signal.aborted) return;
      const mic=['off','mic'].includes(error.message);
      status('retry',mic?'请打开麦克风，允许浏览器录音。':'请检查「启动语音版.cmd」窗口，本次不算错。');
      if (error.message==='mic') await say('mic',signal);
      if (inline && !signal.aborted) finish(null);
    }
  }
  $('retry').onclick=()=>run(true);
  $('action').onclick=()=>session?.receive ? talk.flush() : run(true);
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
  function check(item,maze=false,{inline=false}={}) {
    if (busy() || document.hidden || inline && !talk.enabled) return Promise.resolve(null);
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
    const result=begin({item,maze,inline,sentence:!item.char,resume:()=>run(true)});
    run();
    return result;
  }
  return {check,busy,announce,listen,cancel};
};
