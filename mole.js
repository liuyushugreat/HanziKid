'use strict';
window.createMoleExam=function({syncMusic,silence,sound,voice,listen,spell,check,hit,leave}) {
  const $=id=>document.getElementById(id);
  const dialog=$('exam'),field=$('moleField'),hammer=$('mallet'),card=$('moleCard');
  const toy=hammer.querySelector('.mallet-toy');
  const tip=$('moleTip'),score=$('moleScore'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const holes=Array.from({length:Craft.rules.examSize},(_,i)=>{
    const hole=$('moleHole').content.firstElementChild.cloneNode(true);
    hole.style.setProperty('--delay',`${i*.31}s`);
    hole.onclick=e=>strike(hole,e);
    field.append(hole);
    return hole;
  });
  // 每段配音在 mole-voice.mp3 中的起止秒数；静音时也留出看反馈的时间。
  const lines={
    start:{text:'小朋友考试啦！',clip:[.318,1.769],min:850},
    ouch:{text:'哎呀！',clip:[1.994,2.558],min:520},
    win:{text:'胜利啦！',clip:[2.783,3.548],min:930},
    miss:{text:'再听一听，试试看！',min:950}
  };
  let gate,target,mode,resumeMode,timer,hammerTimer,attempts,chosen,hasVoice;
  let phase=0;
  const active=id=>dialog.open && phase===id;

  function setMode(next) {
    mode=dialog.dataset.mode=next;
    field.inert=mode!=='play';
    $('moleListen').disabled=mode!=='play' || !hasVoice;
    $('molePause').disabled=mode==='first' || mode==='checking';
    $('molePause').textContent=mode==='paused'?'▶':'Ⅱ';
    $('molePause').setAttribute('aria-label',mode==='paused'?'继续':'暂停');
    card.hidden=mode!=='paused' && mode!=='first';
    if (!card.hidden || mode==='checking') hideHammer();
    return ++phase;
  }
  function progress() {
    const n=gate.words.length;
    score.querySelector('b').textContent=`${gate.score}/${n}`;
    score.querySelector('span').textContent='★'.repeat(gate.score)+'☆'.repeat(n-gate.score);
  }
  function question() {
    target=gate.words[gate.score];
    $('molePy').textContent=hammer.querySelector('b').textContent=target.pinyin;
    hammer.classList.toggle('wide',target.pinyin.length>=6);
    if (!hammer.hidden) aim(pointer.x,pointer.y);
    attempts=0;
    // 出题顺序存在存档中，洞的位置独立洗牌，不能按固定位置过关。
    const bag=[...gate.words];
    for (const [index,hole] of holes.entries()) {
      hole.className='burrow';
      const word=bag.splice(Math.floor(Math.random()*bag.length),1)[0];
      hole.querySelector('b').textContent=word.char;
      hole.setAttribute('aria-label',word.char);
      if (!reduced.matches) {
        hole.querySelector('.mole-pop').animate([
          {translate:'0 105%'},{translate:'0 -2%',offset:.75},{translate:'0 0'}
        ],{duration:350,delay:index*58,fill:'backwards'});
      }
    }
    chosen=null;
  }
  function play() {
    setMode('play');
    tip.textContent=attempts ? '再试一次，星星还在哦！' : '说出汉字或位置，比如“左上角”，再跟读！';
  }
  // 动画和配音都结束才进入下一步。暂停时取消定时器，恢复时只重放当前阶段。
  function line(name) {
    const id=setMode(name);
    tip.textContent=lines[name].text;
    const start=performance.now();
    voice(lines[name],()=>{
      if (!active(id)) return;
      timer=setTimeout(()=>{
        if (!active(id)) return;
        if (name==='ouch') return checkTarget();
        if (name==='miss') return spellTarget();
        if (name==='win') {
          if (gate.score===gate.words.length) return done();
          question();
        }
        play();
        if (name==='start' || name==='win') listen(target);
      },Math.max(0,lines[name].min-(performance.now()-start)));
    });
  }
  async function checkTarget() {
    // 敲中先播放“哎呀”，跟读框接着示范同一段拼读；通过才存分、庆祝。
    const id=setMode('checking');
    const {char,pinyin}=target;
    tip.textContent=`跟我拼一拼：${pinyin}`;
    let passed;
    try { passed=await check({char,pinyin}); }
    catch { passed=false; }
    if (!active(id)) return;
    if (passed!==true || !hit(char)) {
      chosen.classList.remove('hit');
      if (attempts>=2) chosen.classList.add('help');
      return play();
    }
    progress();
    fireworks(chosen);
    sound([659,880,1047,1318]);
    line('win');
  }
  function spellTarget() {
    // 敲错时仍拼读目标字，读完再允许重试。
    const id=setMode('spell');
    tip.textContent=`跟我拼一拼：${target.pinyin}`;
    spell(target,()=>{
      if (!active(id)) return;
      chosen.classList.remove('miss');
      if (attempts>=2) holes.find(h=>h.getAttribute('aria-label')===target.char).classList.add('help');
      play();
    });
  }
  function done() {
    const id=setMode('won');
    tip.textContent=gate.to==='learn'?'满星过关！继续冒险！':'满星过关！去建造吧！';
    sound([523,659,784,1047,1318,1568]);
    timer=setTimeout(()=>{ if (active(id)) dialog.close(); },1050);
  }
  function strike(hole,event) {
    if (!dialog.open || mode!=='play') return;
    const char=hole.getAttribute('aria-label');
    chosen=hole;
    if (event.detail===0 || hammer.hidden) {
      const r=hole.querySelector('b').getBoundingClientRect();
      clearTimeout(hammerTimer);
      aim(r.left+r.width/2,r.top+r.height/2);
      hammerTimer=setTimeout(hideHammer,360);
    }
    if (!reduced.matches) {
      const swing=hammer.classList.contains('flip') ? 17 : -17;
      const dy=hammer.classList.contains('below') ? -1 : 1;
      toy.animate([{rotate:'0deg'},{rotate:`${swing}deg`,translate:`0 ${dy*pointer.lift}px`,offset:.32},
        {rotate:'0deg',translate:'0 0'}],{duration:280});
    }
    silence();
    if (char===target.char) {
      hole.classList.remove('help');
      hole.classList.add('hit');
      sound([290,493]);
      line('ouch');
    } else {
      attempts++;
      hole.classList.add('miss');
      sound([311,196]);
      line('miss');
    }
  }
  function fireworks(hole) {
    const colors=['#ffd833','#ff4681','#66fcff','#fff','#ac6aff'];
    const burst=document.createElement('span');
    burst.className='mole-burst';
    for (let i=0;i<(reduced.matches?1:32);i++) {
      const dot=document.createElement('i'),angle=i*Math.PI/8;
      const radius=(i<16 ? .46 : .76)*hole.clientWidth;
      dot.textContent=i%3===0?'★':'●';
      dot.style.color=colors[i%colors.length];
      dot.style.setProperty('--dx',`${radius*Math.cos(angle)}px`);
      dot.style.setProperty('--dy',`${radius*Math.sin(angle)}px`);
      burst.append(dot);
    }
    hole.append(burst);
    setTimeout(()=>burst.remove(),1050);
  }
  const pointer={x:0,y:0,lift:0};
  function aim(x,y) {
    // 红点固定在指针上。锤头让出字面，靠近屏幕边缘时只移动锤身。
    hammer.hidden=false;
    dialog.dataset.aim='true';
    const unit=parseFloat(getComputedStyle(hammer).fontSize);
    const half=hammer.offsetWidth/2+unit*.67;
    const center=Math.max(half,Math.min(innerWidth-half,x));
    const lift=unit*1.5;
    Object.assign(pointer,{x,y,lift});
    hammer.style.left=`${center}px`;
    hammer.style.top=`${y}px`;
    hammer.style.setProperty('--lift',`${lift}px`);
    hammer.style.setProperty('--tip-x',`${x-center}px`);
    hammer.classList.toggle('below',y<unit*5.3);
    hammer.classList.toggle('flip',center+unit*6.6>innerWidth && center>innerWidth/2);
  }
  function hideHammer() {
    clearTimeout(hammerTimer);
    hammer.hidden=true;
    delete dialog.dataset.aim;
  }
  dialog.onpointerenter=dialog.onpointermove=e=>{
    if (e.pointerType!=='mouse' || !card.hidden) return;
    clearTimeout(hammerTimer);
    aim(e.clientX,e.clientY);
  };
  dialog.onpointerdown=e=>{
    if (e.pointerType==='touch') hideHammer();
  };
  dialog.onpointerleave=hideHammer;
  window.addEventListener('resize',()=>{
    if (hammer.hidden) return;
    if (pointer.x>=innerWidth || pointer.y>=innerHeight) hideHammer();
    else aim(pointer.x,pointer.y);
  });
  $('moleListen').onclick=()=>{
    if (mode==='play') listen(target);
  };
  function pause() {
    // 跟读框在切后台时自己暂停，避免恢复后重复开一轮跟读。
    if (mode==='first' || mode==='checking') return;
    if (mode==='paused') {
      if (resumeMode==='play') play();
      else if (resumeMode==='spell') spellTarget();
      else if (resumeMode==='won') done();
      else line(resumeMode);
    } else {
      resumeMode=mode;
      clearTimeout(timer);
      silence();
      setMode('paused');
      card.querySelector('h2').textContent='地鼠休息一下';
      card.querySelector('p').textContent=`已点亮 ${gate.score} 颗星，继续敲就能过关！`;
      $('moleContinue').textContent='继续考试 ▶';
    }
    syncMusic();
  }
  $('molePause').onclick=pause;
  $('moleContinue').onclick=()=>mode==='first'?dialog.close():pause();
  dialog.onkeydown=e=>{
    if (e.repeat && (e.key==='Enter' || e.code==='Space')) e.preventDefault();
  };
  dialog.oncancel=e=>{
    e.preventDefault();
    if (mode!=='paused') pause();
  };
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && dialog.open && mode!=='paused') {
      if (mode==='first') silence();
      else pause();
    }
  });
  dialog.onclose=()=>{
    if (dialog.open) return; // 旧局的 close 事件不能打断重新开始的考试。
    clearTimeout(timer);
    silence();
    hideHammer();
    field.querySelectorAll('.mole-burst').forEach(b=>b.remove());
    delete dialog.dataset.mode;
    mode=null;
    leave();
  };
  function open(data,speech) {
    gate=data;
    hasVoice=speech;
    progress();
    dialog.showModal();
    syncMusic();
    if (!gate.words.length) {
      setMode('first');
      card.querySelector('h2').textContent='地鼠等你来出题！';
      card.querySelector('p').textContent='先拼好第一句话，再用刚学的字考试。通过就能去建造！';
      $('moleContinue').textContent='去拼第一句 ▶';
      voice(lines.start,()=>{});
    } else if (gate.score===gate.words.length) dialog.close(); // 最后一锤后刷新，直接兑现通关。
    else {
      question();
      line('start');
    }
  }
  function command(cmd) {
    if (mode==='first' && (cmd.back || cmd.resume || /^(去拼字|去拼第一句|下一句)$/.test(cmd.name))) dialog.close();
    // 有星星要收集时，返回和 Esc 一样只能暂停，不能绕过考试。
    else if ((cmd.back || cmd.pause) && mode!=='first') {
      if (mode!=='paused') pause();
    }
    else if (mode==='paused' && cmd.resume) pause();
    else if (mode!=='play') return false;
    else if (cmd.listen) listen(target);
    else {
      const portrait=matchMedia('(max-aspect-ratio:4/5)').matches;
      const positions=portrait ? ['左上','右上','中','左下','右下'] : ['左上','中','右上','左下','右下'];
      const i=cmd.choose(holes.map(h=>h.getAttribute('aria-label')),positions);
      if (i<0) return false;
      holes[i].click();
    }
    return true;
  }
  const context=()=>({scene:mode==='paused'?'打地鼠暂停':'打地鼠考试',target:gate.words[gate.score]?.char || '',
    pinyin:mode==='play'?target.pinyin:null});
  return {open,command,context};
};
