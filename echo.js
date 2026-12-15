// 跟读、迷宫和自由说话共用前台麦克风。每次只有一个答题者，切题即作废旧结果。
'use strict';
// 三个入口共用同一份教学读音。合成器只接收中文文本，不把拼音当英文拼写念。
window.LessonSpeech=(()=>{
  // 以原课文的带调音节为键。容易在单独朗读时读错的字换成同音字；
  // 例如“长、背、教、转”和“一、不”的变调。屏幕和整句仍用原文。
  const sounds=new Map(Object.entries({
    cháng:'常',bēi:'杯',jiāo:'交',zhuàn:'撰',xíng:'形',cáng:'藏',zhī:'枝',zhǒng:'肿',
    dāng:'当',dā:'搭',dōu:'兜',gān:'甘',jiǎo:'脚',jǐng:'景',kàn:'看',lè:'乐',
    shù:'树',tiāo:'挑',piào:'票',shí:'十',xiāng:'香',xīng:'星',zhōng:'钟',
    biàn:'变',dān:'丹',guā:'瓜',hóng:'红',qiān:'千',qí:'旗',táng:'糖',xì:'细',yàn:'雁',
    yī:'衣',yí:'姨',yì:'意',bù:'布',bú:'醭',de:'的',bo:'啵',shi:'是',lao:'老'
  }));
  for (const group of window.SENTENCE_GROUPS) for (const {t,p} of group.items) {
    const chars=t.match(/\p{Script=Han}/gu);
    p.trim().split(/\s+/).forEach((py,i)=>{ if (!sounds.has(py)) sounds.set(py,chars[i]); });
  }
  const initials={b:'波',p:'坡',m:'摸',f:'飞',d:'大',t:'特',n:'牛',l:'蓝',g:'哥',k:'科',h:'喝',
    j:'鸡',q:'七',x:'西',zh:'知',ch:'吃',sh:'诗',r:'日',z:'资',c:'次',s:'丝',y:'衣',w:'乌'};
  const finals={a:'啊',o:'喔',e:'鹅',i:'衣',u:'乌',ü:'鱼',ai:'哎',ei:'诶',ui:'威',ao:'凹',ou:'欧',
    iu:'优',ie:'耶',üe:'约',an:'安',en:'恩',in:'音',un:'温',ün:'晕',ang:'昂',ing:'英',
    iong:'雍'};
  const whole=new Set('zhi chi shi ri zi ci si yi wu yu ye yue yuan yin yun ying'.split(' '));
  const marks='\u0304\u0301\u030c\u0300';
  const tone=py=>marks.indexOf(py.normalize('NFD').match(/[\u0304\u0301\u030c\u0300]/)?.[0])+1;
  function word(py) {
    const sound=sounds.get(py);
    if (!sound) return '';
    return tone(py) ? sound : `轻声，${sound}。`;
  }
  function spell(py) {
    const sound=sounds.get(py);
    if (!sound) return '';
    const base=py.normalize('NFD').replace(/[\u0304\u0301\u030c\u0300]/g,'').normalize('NFC');
    const label='轻一二三四'[tone(py)]+'声';
    const initial=base.match(/^(?:[zcs]h|[bpmfdtnlgkhjqxrzcsyw])/)?.[0];
    if (whole.has(base)) return `整体认读，${label}，${sound}。`;
    if (!initial) return `直接读，${label}，${sound}。`;
    // j、q、x 后的 ü 省写两点；三拼音节先读介音，再读韵母。
    let rest=base.slice(initial.length);
    if ('jqx'.includes(initial)) rest=rest.replace(/^u/,'ü');
    // 普通话没有常用字能单独示范这两个韵母，改用同韵字作提示。
    if (rest==='ong' || rest==='eng') {
      const example=rest==='ong' ? (initial==='d'?'松':'东') : (initial==='f'?'灯':'风');
      return `声母跟${initials[initial]}一样，韵母跟${example}一样，${label}，${sound}。`;
    }
    // “佛、得、呢、勒”单独合成易误读，用熟悉的例字引出声母。
    const parts=['fdnl'.includes(initial) ? `用${initials[initial]}的声母` : initials[initial]];
    if (!finals[rest] && /^[iuü]/.test(rest)) {
      parts.push(finals[rest[0]]);
      rest=rest.slice(1);
    }
    if (!finals[rest]) return `${label}，${sound}。`;
    return `${parts.join('，')}，${finals[rest]}，${label}，${sound}。`;
  }
  async function say(text,rate=1,onStart) {
    const talk=window.HanziTalk;
    if (!talk?.say || talk.local===false || !text || document.hidden) return false;
    try { return await talk.say(text,{rate,onStart}); }
    catch { return false; }
  }
  const unavailable=()=>window.HanziTalk?.local
    ? '豆豆正在准备声音，请稍后再听。'
    : '正在连接本机朗读服务。';
  return {word,spell,say,unavailable};
})();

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
  const voice=window.LessonSpeech;
  let session;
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
  async function say(key,signal) {
    if (signal.aborted || !audible()) return;
    await voice.say(lines[key]);
  }
  async function demo(item,signal,level=0) {
    if (item.blind || signal.aborted || !audible()) return;
    const rate=level>=2?.72:level?.82:1;
    status(level?'hint':'demo',level>=2?'分开听一听，再连起来读。':level?'慢慢听，不着急。':'小朋友，跟我读！');
    let ok;
    if (item.char) {
      ok=await voice.say(voice.spell(item.pinyin),rate);
      if (ok && level>=2 && !signal.aborted) ok=await voice.say(voice.word(item.pinyin),.8);
      if (ok && level && !signal.aborted && session) session.help=level>=2?'split':'slow';
    } else {
      if (level>=2) {
        const i=Math.min(item.chars.length-1,session.focus??0);
        status('hint',`听听第 ${i+1} 个字，再连起来读。`);
        await voice.say(voice.spell(item.pinyin[i]),rate);
      }
      if (!signal.aborted) ok=await voice.say(item.text,rate);
    }
    // 没有示范时仍可按画面跟读，不能把合成失败当成错读。
    if (!ok && !signal.aborted && !document.hidden) talk.message(voice.unavailable());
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
          if (talk.companion?.(heard)) {
            await talk.coach(heard,signal);
            if (!signal.aborted) finish(null);
            return;
          }
          if (heard?.han) return finish(heard.text.slice(0,100));
          continue;
        }
        if (heard) {
          const kind=score.classify(item,heard);
          if (kind==='off') return talk.disable();
          if (kind==='back') return cancel();
          if (kind==='wait') continue;
          if (turn.paused && kind!=='resume') continue;
          if (kind==='answer' && (talk.companion?.(heard) || heard.speaker==='unknown')) {
            await talk.invite(heard,signal);
            continue;
          }
          if (talk.companion?.(heard) && !['pause','resume','repeat','slow'].includes(kind)) {
            await talk.coach(heard,signal);
            continue;
          }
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
            else await talk.coach(heard,signal);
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
        talk.grade?.(item,points,turn.help);
        turn.help=null;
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
        const splitFirst=item.char && talk.study?.method==='split';
        await demo(item,signal,splitFirst && misses===1?2:Math.min(2,misses));
      }
    } catch (error) {
      if (signal.aborted) return;
      const mic=['off','mic'].includes(error.message);
      status('retry',mic?'请打开麦克风，允许浏览器录音。':'本机语音暂时断开，请重新连接，本次不算错。');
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
