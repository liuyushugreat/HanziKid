(() => {
  'use strict';
  const C = window.Craft, art = window.CraftArt, {rules} = C;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text = '') => {
    const node = document.createElement(tag);
    node.className = cls;
    node.textContent = text;
    return node;
  };
  const panel = $('panel');
  let state, selected = null, drag = null, hintTimer, messageTimer;
  let blockedSave = false;
  function notice(message) {
    $('notice').hidden = false;
    $('notice').textContent = message;
  }
  if (!C.sentences.size) {
    notice('没有可用的句子，请检查 data.js。');
    return;
  }
  function save() {
    if (blockedSave) return;
    try {
      localStorage.setItem(C.key, JSON.stringify(state));
    } catch {
      notice('浏览器无法保存进度，离开前请在设置中导出存档。');
    }
  }
  function load() {
    let raw;
    try {
      raw = localStorage.getItem(C.key);
      if (raw !== null) return C.restore(raw);
    } catch {
      if (raw != null) {
        try {
          localStorage.setItem(`${C.key}-backup-${Date.now()}`, raw);
          notice('旧存档无法读取，已留存备份。');
        } catch {
          blockedSave = true;
          notice('旧存档已保留。请在设置中手动导出本次进度。');
        }
      } else notice('浏览器未开启本地存储，离开前请导出存档。');
    }
    return C.fresh();
  }
  state = load();
  const target = () => C.target(state);
  const playing = () => C.active(state);
  const nextSlot = () => state.round.slots.indexOf(null);
  const findPiece = slot => state.round.order.find(id =>
    !state.round.slots.includes(id) && target().chars[id] === target().chars[slot]);
  document.querySelectorAll('[data-sprite]').forEach(c => art.sprite(c, c.dataset.sprite));

  // 背景音乐与方块音效、朗读各自独立。页面只维护一个循环播放器。
  const race = $('race'), snake = $('snake'), builder = $('builder'), exam = $('exam'), maze=$('maze');
  const pendingGame = () => C.examDue(state) || state.snake.pending || state.race.pending;
  const echo=window.createEcho({
    audible:()=>state.speech,
    onChange(busy) {
      if (busy) silence();
      syncMusic();
    }
  });
  const check=(item,initial)=>echo.check(item,false,{initial});
  const labyrinth=window.createMaze({
    syncMusic, sound, check:item=>echo.check(item,true), announce:echo.announce, explode,
    leave() {
      syncMusic();
      if (!builder.open && pendingGame()) scheduleBonus();
    }
  });
  function enterMaze() {
    if (echo.busy() || maze.open) return;
    if (!builder.open && pendingGame()) return enterBonus();
    clearTimeout(bonusTimer);
    clearDrag();
    silence();
    labyrinth.open();
  }
  $('mazeGate').onclick=enterMaze;
  let music = $('meadow');
  const raceMusic = $('raceMusic'), snakeMusic = $('snakeMusic'), homeMusic=$('homeMusic');
  const musicButton = $('music'), moleMusic=$('moleMusic');
  const musicButtons = [musicButton,raceMusic,snakeMusic,homeMusic,moleMusic,$('mazeMusic')];
  for (const btn of musicButtons.slice(1)) btn.append(musicButton.firstElementChild.cloneNode(true));
  const cheers = ['耶！你真棒！', '太厉害啦！', '哇！胜利啦！'];
  let cheer = null;
  function duckMusic(quiet) {
    music.volume = quiet ? .055 : race.open || exam.open ? .32 : .23;
  }
  function syncMusic() {
    const track = maze.open ? $('mazeTrack') : exam.open ? $('moleBeat') : race.open ? $('turbo') : $('meadow');
    if (music !== track) {
      music.pause();
      music = track;
      duckMusic(false);
    }
    for (const btn of musicButtons) {
      btn.setAttribute('aria-pressed',String(state.music));
      btn.title = state.music ? '关闭背景音乐' : '打开背景音乐';
    }
    if (echo.busy() || !state.music || document.hidden || exam.dataset.mode==='paused' || race.dataset.mode==='paused' ||
        snake.dataset.mode==='paused' || maze.dataset.mode==='paused' || (panel.open && (builder.open || !$('options').hidden))) {
      music.pause();
    } else if (music.paused) {
      const btn = maze.open ? $('mazeMusic') : exam.open ? moleMusic : race.open ? raceMusic : snake.open ? snakeMusic : builder.open ? homeMusic : musicButton;
      music.play().catch(error => {
        if (error.name === 'NotAllowedError') btn.title = '点一下游戏画面开始播放音乐';
        if (error.name === 'NotSupportedError') btn.title = '无法播放背景音乐';
      });
    }
  }
  for (const btn of musicButtons) btn.onclick = () => {
    state.music = !state.music;
    save();
    syncMusic();
  };
  // 浏览器可能禁止有声自动播放；在首次有效操作时再试，触屏在抬手时才获得许可。
  function unlockMusic(event) {
    if (music.paused && state.music && !musicButtons.includes(event.target.closest('button'))) syncMusic();
  }
  document.addEventListener('pointerup',unlockMusic,true);
  document.addEventListener('keydown',unlockMusic,true);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) stopSpeech();
    else if (pendingGame()) scheduleBonus();
    syncMusic();
  });
  window.addEventListener('pageshow',syncMusic);
  duckMusic(false);

  const lessonVoice = $('lessonVoice');
  let voiceCheck, activeClip;
  let speaking = false, speechId = 0, audio;
  function sound(notes) {
    if (!state.sound || !window.AudioContext) return;
    try {
      audio ||= new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      notes.forEach((hz, i) => {
        const osc = audio.createOscillator(), gain = audio.createGain();
        const t = audio.currentTime + i * .093;
        osc.type = 'triangle';
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(.095, t);
        gain.gain.exponentialRampToValueAtTime(.0001, t + .26);
        osc.connect(gain).connect(audio.destination);
        osc.start(t);
        osc.stop(t + .27);
      });
    } catch { /* 静音环境仍然可以拼字 */ }
  }
  function explode() {
    sound([392,784,1175,1568]);
    if (!state.sound || !audio) return;
    const buf=audio.createBuffer(1,Math.round(audio.sampleRate*.34),audio.sampleRate);
    const wave=buf.getChannelData(0);
    for (let i=0;i<wave.length;i++) wave[i]=(Math.random()-.5)*.7*(1-i/wave.length)**3;
    const pop=audio.createBufferSource(),filter=audio.createBiquadFilter();
    pop.buffer=buf;
    filter.frequency.setValueAtTime(2800,audio.currentTime);
    filter.frequency.exponentialRampToValueAtTime(120,audio.currentTime+.3);
    pop.connect(filter).connect(audio.destination);
    pop.start();
  }
  function stopSpeech() {
    speechId++;
    if (speaking) window.HanziTalk?.stop?.();
    speaking = false;
    stopClip();
    if (cheer) {
      cheer.onended = null;
      cheer.pause();
      cheer = null;
    }
  }
  // 停止、换题或进入跟读后，过期的合成结果不能再启动备用录音或推进上一题。
  async function speak(text, fallback, done=()=>{}) {
    stopSpeech();
    if (!state.speech) return done();
    const id = speechId;
    let ok=false;
    speaking = true;
    duckMusic(true);
    try {
      ok = await window.HanziTalk?.say(text);
    } catch { /* 合成服务离线时使用内置配音 */ }
    if (id !== speechId) return;
    speaking = false;
    duckMusic(false);
    if (!ok && fallback) return fallback();
    done();
  }
  function victoryVoice(index) {
    speak(cheers[index],()=>playCheer(index),()=>readSentence());
  }
  function playCheer(index) {
    const clip = new Audio(`cheer-${index+1}.mp3`);
    window.HanziTalk?.watch(clip);
    cheer = clip;
    duckMusic(true);
    // 先欢呼再读句子；切题、暂停、点字时，取消旧回调，避免两路声音抢读。
    function finish() {
      if (cheer !== clip) return;
      readSentence();
    }
    clip.onended = clip.onerror = finish;
    clip.play().catch(finish);
  }
  // 同一文件中的短配音按带调音节索引，避免让浏览器直接朗读拉丁字母。
  function stopClip() {
    clearInterval(voiceCheck);
    if (activeClip) {
      activeClip.pause();
      activeClip.onloadedmetadata = activeClip.onerror = null;
      activeClip = null;
    }
    duckMusic(false);
  }
  function readAnswer({char,pinyin}, done) {
    speak(`答对了！这是${char}字。`,()=>playClip($('raceVoice'),window.raceVoiceClips?.[pinyin],done),
      ()=>spell(pinyin,done));
  }
  function spell(pinyin,done) {
    const clip=window.snakeVoiceClips?.[pinyin];
    if (!clip || $('snakeVoice').error) return playClip(lessonVoice,window.lessonReadings?.[pinyin],done);
    playClip($('snakeVoice'),[clip[0],clip[2]-.07],done);
  }
  function playClip(player,clip,done,phrase,rate=1) {
    stopSpeech();
    const fallback=()=>{
      phrase?.();
      if (player===lessonVoice && state.speech) bubble('请检查游戏配音文件',3500);
      done();
    };
    if (!state.speech || !clip || player.error) return fallback();
    activeClip=player;
    const [from,to,phraseStart] = clip;
    const deadline = performance.now()+3000+(to-from)*1000/rate;
    const finish = (error=null) => {
      if (player.onerror !== fail) return;
      stopClip();
      if (error?.name==='NotAllowedError' && player===lessonVoice) {
        bubble('点「读句子」，听我读！',3500);
        return done();
      }
      if (error) return fallback();
      phrase?.();
      done();
    };
    const fail = error => finish(error || true);
    player.onerror = fail;
    duckMusic(true);
    const play = () => {
      player.playbackRate = rate;
      player.currentTime = from;
      player.play().catch(fail);
    };
    voiceCheck = setInterval(()=>{
      if (performance.now()>deadline) return fail();
      if (player.seeking || !player.readyState) return;
      if (phrase && player.currentTime>=phraseStart) {
        phrase();
        phrase=null;
      }
      if (player.currentTime>=to) finish();
    },30);
    if (player.readyState) play();
    else player.onloadedmetadata = play;
  }
  function readSentence(rate=1) {
    const {text}=target();
    const recorded=()=>playClip(lessonVoice,window.lessonSentences?.[text],()=>{},null,rate);
    if (rate!==1) return recorded();
    speak(text,recorded);
  }
  function readWord({char,pinyin},done=()=>{}) {
    const recorded=()=>playClip(lessonVoice,window.lessonReadings?.[pinyin],done);
    // 单字用带调示范，不让合成器猜多音字，也不用等它为每次点选重新推理。
    if (window.lessonReadings?.[pinyin]) return recorded();
    speak(char,recorded,done);
  }
  function readSlot(slot,done=()=>{}) {
    const {chars,pinyin}=target();
    readWord({char:chars[slot],pinyin:pinyin[slot]},done);
  }
  $('listen').onclick = () => {
    if (state.speech) readSentence();
    else bubble('请在设置中开启中文朗读',3500);
  };
  window.addEventListener('pagehide',() => { stopSpeech(); music.pause(); });

  // 缓存低分辨率字形。不能使用画布时保留可读的浏览器文本。
  const glyphs = new Map();
  function glyph(char) {
    try {
      if (!glyphs.has(char)) {
        const sample = el('canvas', '');
        sample.width = sample.height = 40;
        const ctx = sample.getContext('2d');
        ctx.fillStyle = '#30293a';
        ctx.font = 'bold 34px "Microsoft YaHei", "PingFang SC", sans-serif';
        const metrics = ctx.measureText(char);
        const baseline = 20 + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
        if (!Number.isFinite(baseline) || !metrics.width) return document.createTextNode(char);
        ctx.fillText(char, Math.round(20 - metrics.width/2), Math.round(baseline));
        glyphs.set(char, sample);
      }
      const canvas = glyphs.get(char).cloneNode();
      canvas.getContext('2d').drawImage(glyphs.get(char),0,0);
      return canvas;
    } catch { return document.createTextNode(char); }
  }
  function piece(id) {
    const char = target().chars[id], btn = el('button', 'piece');
    btn.dataset.id = id;
    btn.setAttribute('aria-label',char);
    btn.append(glyph(char));
    return btn;
  }
  function layout() {
    const n = target().chars.length, root = document.documentElement;
    const gap = parseFloat(getComputedStyle($('slots')).columnGap);
    const width = $('slots').clientWidth;
    const min = innerWidth <= 680 ? 45 : 60;
    const capacity = Math.max(1,Math.floor((width+gap)/(min+gap)));
    const rows = Math.ceil(n / capacity), cols = Math.ceil(n / rows);
    document.body.classList.toggle('multi',playing() && rows>1);
    const heightLimit = innerHeight * (rows === 1 ? .126 : .156/rows);
    const tile = Math.min(114, Math.max(min,heightLimit), (width+gap)/cols-gap);
    root.style.setProperty('--cols',cols);
    root.style.setProperty('--tile',`${Math.floor(tile)}px`);
  }
  function world() {
    art.landscape($('scenery'), C.stage(state),state.completed.length);
    HomeArt.village($('village'),state);
    $('pet').hidden = !state.pet;
    if (state.pet) {
      art.pet($('pet').firstElementChild,state.pet);
      $('pet').setAttribute('aria-label',`${state.pet}帮我找字`);
    }
  }
  function stats() {
    const current = C.level(state), next = rules.stages[C.stage(state)+1];
    const count = state.completed.length;
    $('place').textContent = current.name;
    $('count').textContent = next ? `${count}/${next.min} 句` : `${count} 句`;
    $('stageFill').style.width = next ? `${100*(count-current.min)/(next.min-current.min)}%` : '100%';
    $('hunger').textContent = state.hunger;
    $('food').style.width = `${100*state.hunger/rules.maxHunger}%`;
    $('sun').textContent = state.sunlight;
    $('sunBox').title = `阳光：再拼对 ${rules.sunlightThreshold-state.growth} 个字获得一个阳光`;
    $('growth').textContent = `${state.growth}/${rules.sunlightThreshold}`;
    const progress = state.race.pending ? rules.raceSize : state.race.fuel.length;
    const left = rules.raceSize-progress;
    $('fuel').textContent = `${progress}/${rules.raceSize}句`;
    const fed=state.snake.pending ? rules.snakeSize : state.snake.queue.length;
    $('snakeFuel').textContent=`${fed}/${rules.snakeSize}句`;
    $('snakeGate').title=state.snake.batch.length ? '用上组十句话喂小蛇' : `再拼 ${rules.snakeSize-fed} 句话解锁贪吃蛇`;
    $('next').textContent = C.examDue(state) ? '打地鼠 ▶' :
      state.snake.pending ? '去喂小蛇 ▶' : state.race.pending ? '去搭火箭 ▶' :
      state.nextPlan ? `学「${state.nextPlan}」▶` : '下一句 ▶';
    $('raceGate').title = left ? `再拼 ${left} 句话开启新赛道` : '五句话拼好啦，去搭火箭吧！';
    $('raceFromBuild').textContent = '星轨飞车 ▶';
    $('raceFromBuild').hidden = !state.race.letters.length;
    $('raceFromBuild').disabled = !state.race.letters.length;
    const power = state.power;
    $('power').disabled = !playing() || !power;
    $('power').querySelector('span').textContent = power ? `${power.name} ×${power.charges}` : '待解锁';
    $('power').title = power ? '点一下使用能力' : '拼好一句话，获得新能力';
  }
  function bubble(text, duration) {
    clearTimeout(messageTimer);
    const reward = state.round.reward;
    if (!text && reward) {
      const next = rules.stages[C.stage(state)+1];
      text = reward.plans.length ? `新图纸：${reward.plans.map(k=>C.planFor(k).name).join('、')}！` :
        reward.newStage ? `${C.level(state).name}解锁啦！` :
        reward.milestone ? '收到了蛇行丸！' :
        next && state.completed.length%2===0 ? `再拼 ${next.min-state.completed.length} 句，${next.pet}就来啦！` :
        '拼好啦！去建造吧！';
    }
    $('bubble').textContent = text || (selected !== null ? '再点一下空格吧！' :
      state.round.slots.every(id => id === null) ? '读出字块，或把它拖进空格吧！' : '说“提示”，或点我找下一个字！');
    if (duration) messageTimer = setTimeout(() => bubble(),duration);
  }
  function hop(action = 'hop') {
    $('hero').classList.remove('hop','wiggle','victory');
    void $('hero').offsetWidth;
    $('hero').classList.add(action);
  }
  const colors = ['#ffaf22','#fff7c1','#ffe438','#8ef352','#51e0ff','#ff7498','#bb86ff'];
  function sparks(node) {
    const box = node.getBoundingClientRect();
    for (let i=0;i<9;i++) {
      const dot = el('i','spark');
      const angle = Math.random()*Math.PI*2, distance = 75*(.4+Math.random());
      dot.style.left = `${box.x+box.width/2}px`;
      dot.style.top = `${box.y+box.height/2}px`;
      dot.style.background = colors[i%colors.length];
      dot.style.setProperty('--dx',Math.sin(angle)*distance+'px');
      dot.style.setProperty('--dy',Math.cos(angle)*distance+'px');
      document.body.append(dot);
      setTimeout(() => dot.remove(),900);
    }
  }
  function fireworks() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const sky = $('scenery').getBoundingClientRect();
    const radius = Math.min(150,sky.height*.4,sky.width*.2);
    const fragment = document.createDocumentFragment();
    // 三簇烟花在天空依次炸开，不挡住下面的拼音和下一句按钮。
    [.24,.76,.47].forEach((x,j) => {
      for (let i=0;i<20;i++) {
        const star = i%5 === 0;
        const dot = el(star?'canvas':'i',`firework ${star?'star':'confetti'}`);
        if (star) art.sprite(dot,'star');
        else dot.style.background = colors[(i+j)%colors.length];
        const angle = i*Math.PI/10 + j*.4;
        const distance = radius*(.6+Math.random()*.5);
        dot.style.left = `${sky.left+sky.width*x}px`;
        dot.style.top = `${sky.top+sky.height*(j===2?.42:.52)}px`;
        dot.style.animationDelay = `${j*.18}s`;
        dot.style.setProperty('--dx',Math.cos(angle)*distance+'px');
        dot.style.setProperty('--dy',Math.sin(angle)*distance+'px');
        dot.style.setProperty('--spin',`${star?28:175}deg`);
        fragment.append(dot);
      }
    });
    const particles = [...fragment.children];
    document.body.append(fragment);
    setTimeout(()=>particles.forEach(dot=>dot.remove()),1500);
  }
  function completed() {
    const {chars, punctuation, pinyin} = target();
    chars.forEach((ch,i) => {
      const word = el('button','word');
      const pair = el('span','');
      pair.append(el('small','',pinyin[i]),ch);
      word.append(i===0 ? punctuation[0] : '',pair,punctuation[i+1]);
      word.onclick = () => {
        readSlot(i);
        word.animate([{transform:'translateY(-6px)'},{transform:'none'}],{duration:300});
      };
      $('slots').append(word);
    });
    const loot = $('loot'), reward = state.round.reward;
    loot.replaceChildren();
    for (const id of new Set(reward.blocks)) {
      const quantity = reward.blocks.filter(block=>block===id).length;
      const label = el('span','loot-item',`${rules.blocks[id]} +${quantity}`);
      label.prepend(art.block(id));
      loot.append(label);
    }
    if (reward.power) loot.append(el('span','loot-item',`获得${reward.power}`));
    if (reward.milestone) loot.append(el('span','loot-item','蛇行丸 +1'));
    if (reward.plans.length) {
      const plans=el('button','btn gold',`新图纸 ×${reward.plans.length}`);
      plans.onclick=()=>enterHome(true,reward.plans[0]);
      loot.append(plans);
    }
  }
  function render() {
    const {slots, order} = state.round;
    selected = null;
    clearTimeout(hintTimer);
    $('slots').replaceChildren();
    $('tray').replaceChildren();
    $('slots').classList.toggle('done',!playing());
    $('tray').hidden = !playing();
    $('reward').hidden = playing();
    $('mission').textContent = playing() ? '拼一拼' : '拼好啦';
    $('filled').hidden = !playing();
    $('filled').textContent = `${slots.filter(v=>v!==null).length}/${slots.length}`;
    if (playing()) {
      slots.forEach((id,i) => {
        const cell = id === null ? el('button','cell') : piece(id);
        if (id === null) {
          cell.setAttribute('aria-label',`第${i+1}格，点一下听读音、看字形`);
          if (i === nextSlot()) cell.classList.add('first');
        }
        const py = target().pinyin[i];
        cell.dataset.py = py;
        cell.classList.toggle('long-py',py.length >= 5);
        cell.setAttribute('aria-label',`${py}，${cell.getAttribute('aria-label')}`);
        cell.dataset.slot = i;
        $('slots').append(cell);
      });
      for (const id of order) {
        const node = slots.includes(id) ? el('button','vacant') : piece(id);
        if (node.classList.contains('vacant')) node.setAttribute('aria-label','放回托盘');
        $('tray').append(node);
      }
    } else completed();
    stats();
    bubble();
    layout();
  }
  function begin() {
    clearTimeout(bonusTimer);
    stopSpeech();
    syncMusic();
    document.querySelectorAll('.firework').forEach(dot=>dot.remove());
    save();
    render();
    world();
    if (pendingGame()) {
      scheduleBonus();
      return;
    }
    if (playing()) {
      readSentence();
      if (!state.completed.length && !state.round.credited.some(Boolean)) {
        hop();
        hint(0,'guide');
      }
    }
  }
  async function move(id, slot, clicked=false, initial=null) {
    const sun = state.sunlight;
    if (pendingGame() || echo.busy()) return;
    // 最后一块先跟读再落位，取消或刷新不会提前结算、发奖或开下一关。
    const {slots}=state.round,lesson=target();
    const last=slot!==null && slots[slot]===null && !slots.includes(id) &&
      slots.filter(v=>v===null).length===1 && lesson.chars[id]===lesson.chars[slot];
    if (last && !await check(lesson,initial)) {
      select(null);
      bubble('再拼上最后一块，跟我读一句吧！',3500);
      return;
    }
    if (!C.move(state,id,slot)) {
      select(null);
      if (slot !== null && target().chars[id] !== target().chars[slot]) hop('wiggle');
      if (clicked) readSlot(slot);
      return;
    }
    save();
    render();
    if (!playing()) {
      world();
      const index = (state.completed.length-1)%cheers.length;
      hop('victory');
      bubble(cheers[index],1600);
      fireworks();
      sound([523,659,784,1047]);
      if (clicked) readSlot(slot,()=>victoryVoice(index));
      else victoryVoice(index);
    } else if (slot !== null) {
      if (clicked) readSlot(slot);
      const node = $('slots').children[slot];
      node.classList.add('found');
      sparks(node);
      if (state.sunlight > sun) {
        sound([659,988,1318]);
        if (state.sunlight===rules.dragonSunlight) {
          world();
          bubble('阳光孵出了小龙！',3200);
        } else bubble('收集到一个阳光！',2200);
        sparks($('sunBox'));
      } else sound([440+slot*24,660+slot*36]);
    }
    if (pendingGame()) scheduleBonus();
  }
  $('next').onclick = () => {
    if (playing()) return;
    if (pendingGame()) return enterBonus();
    C.start(state);
    begin();
  };

  // 鼠标与触控都使用 Pointer Events。拖影不接收事件，以便命中它下面的格子。
  function select(id) {
    selected = id;
    document.querySelectorAll('.piece').forEach(btn => btn.classList.toggle('selected',+btn.dataset.id===id));
    bubble();
  }
  function clickBlock(node) {
    if (!playing()) return;
    const cell = node.closest('[data-slot]'), block = node.closest('.piece');
    if (block && +block.dataset.id === selected) {
      select(null);
      if (cell) readSlot(+cell.dataset.slot);
    }
    else if (cell && selected !== null) move(selected,+cell.dataset.slot,true);
    else if (block) {
      select(+block.dataset.id);
      readSlot(cell ? +cell.dataset.slot : selected);
    } else if (cell) hint(+cell.dataset.slot,'hint');
    else if (node.closest('#tray') && selected !== null) move(selected,null);
  }
  const frame = document.querySelector('.frame');
  frame.addEventListener('pointerdown', e => {
    const node = e.target.closest('.piece,.cell,.vacant');
    if (!node || drag || !e.isPrimary || e.button !== 0) return;
    node.setPointerCapture(e.pointerId);
    drag = {node,pointer:e.pointerId,x:e.clientX,y:e.clientY,id:+node.dataset.id};
  });
  function clearDrag() {
    if (!drag) return;
    drag.ghost?.remove();
    drag.node.classList.remove('dim');
    drag.over?.classList.remove('over');
    drag = null;
  }
  frame.addEventListener('pointermove', e => {
    if (drag?.pointer !== e.pointerId || !drag.node.classList.contains('piece')) return;
    if (!drag.ghost) {
      if (Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7) return;
      const clone = piece(drag.id);
      clone.style.width = drag.node.offsetWidth+'px';
      clone.className = 'piece ghost';
      document.body.append(clone);
      drag.ghost = clone;
      drag.node.classList.add('dim');
    }
    const size = drag.node.offsetWidth;
    drag.ghost.style.left = e.clientX-size/2+'px';
    drag.ghost.style.top = e.clientY-size*.68+'px';
    drag.over?.classList.remove('over');
    drag.over = document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]');
    drag.over?.classList.add('over');
  });
  frame.addEventListener('pointerup', e => {
    if (drag?.pointer !== e.pointerId) return;
    const {id,ghost,node} = drag;
    clearDrag();
    const hit = document.elementFromPoint(e.clientX,e.clientY);
    // 触摸拖放或转屏之后，浏览器可能会省略下一次合成 click。
    if (!ghost) {
      if (node.contains(hit)) clickBlock(node);
      return;
    }
    const slot = hit?.closest('[data-slot]');
    if (slot) move(id,+slot.dataset.slot);
    else if (hit?.closest('#tray')) move(id,null);
    else select(null);
  });
  frame.addEventListener('lostpointercapture',e => { if (drag?.pointer === e.pointerId) clearDrag(); });
  frame.addEventListener('click',e => {
    if (e.detail === 0 && !drag && e.target.closest('.rack')) clickBlock(e.target);
  });
  window.addEventListener('blur',clearDrag);

  function hint(slot, kind) {
    if (!playing() || state.round.slots[slot] !== null) return;
    clearTimeout(hintTimer);
    document.querySelectorAll('.spell').forEach(c => c.classList.remove('spell'));
    document.querySelectorAll('.cell.hint,.cell.guide').forEach(c => {
      c.classList.remove('hint','guide','spell');
      c.textContent = '';
    });
    const node = $('slots').children[slot];
    if (kind==='spell') {
      const block = $('tray').querySelector(`[data-id="${findPiece(slot)}"]`);
      node.classList.add('spell');
      block.classList.add('spell');
      readSlot(slot);
      hintTimer = setTimeout(() => {
        node.classList.remove('spell');
        block.classList.remove('spell');
      },3200);
      return;
    }
    node.classList.add(kind==='guide'?'guide':'hint');
    node.textContent = target().chars[slot];
    if (kind==='hint') readSlot(slot);
    hintTimer = setTimeout(() => {
      node.classList.remove('hint','guide','spell');
      node.textContent = '';
    },kind==='guide'?4500:3200);
  }
  $('hero').onclick = $('bubble').onclick = () => {
    hop();
    if (playing()) hint(nextSlot(),'hint');
    else readSentence();
  };
  $('pet').onclick = () => {
    $('pet').animate([{transform:'translateY(-14px)'},{transform:'none'}],330);
    if (!playing()) return readSentence();
    const slot = nextSlot();
    hint(slot,'hint');
    sparks($('tray').querySelector(`[data-id="${findPiece(slot)}"]`));
  };
  $('power').onclick = () => {
    if (pendingGame()) return;
    const power = C.usePower(state);
    if (!power) return;
    save();
    stats();
    const i = nextSlot(), id = findPiece(i);
    const block = $('tray').querySelector(`[data-id="${id}"]`);
    switch (power) {
      case '磁力吸附': {
        const from = block.getBoundingClientRect();
        move(id,i);
        const node = $('slots').children[i], to = node.getBoundingClientRect();
        node.animate([{transform:`translate(${from.left-to.left}px,${from.top-to.top}px)`},{transform:'none'}],350);
        break;
      }
      case '回声之耳':
        if (state.speech) readSentence(.75);
        else bubble(target().text,12000);
        sparks($('listen'));
        break;
      case '影子提示': hint(i,'guide'); break;
      case '拼音之光': hint(i,'spell'); break;
      case '伙伴帮助': {
        const chick = el('canvas','');
        art.sprite(chick,'chick');
        const box = block.getBoundingClientRect();
        Object.assign(chick.style,{position:'fixed',top:box.y-34+'px',left:box.x+box.width/2-18+'px',width:'36px',zIndex:3});
        document.body.append(chick);
        chick.animate([{transform:'translateY(-8px)'},{transform:'none'}],{iterations:5,duration:450});
        setTimeout(()=>chick.remove(),2250);
        hint(i,'hint');
      }
    }
  };

  // 暂停、世界地图、方块背包与建造
  let bonusTimer;
  function enterBonus() {
    if (C.examDue(state)) openExam();
    else if (state.snake.pending) enterSnake();
    else enterRace();
  }
  function scheduleBonus() {
    clearTimeout(bonusTimer);
    const deadline = performance.now()+10000;
    // 等胜利配音和整句朗读结束后再进入本轮小游戏。
    function launch() {
      if (!pendingGame() || panel.open || race.open || snake.open || builder.open || exam.open || maze.open || echo.busy() || document.hidden) return;
      if (activeClip===lessonVoice || ((cheer || speaking) && performance.now()<deadline)) {
        bonusTimer=setTimeout(launch,200);
        return;
      }
      enterBonus();
    }
    bonusTimer=setTimeout(launch,1800);
  }
  function silence() { stopSpeech(); }
  function leaveBonus(build) {
    syncMusic();
    if (build) $('build').click();
    else if (playing()) {
      bubble('回来啦！继续拼字吧！',2000);
      readSentence();
    }
  }
  const flight = window.createStarRace({
    sound, syncMusic, readAnswer, readWord, silence, check, exit:leaveBonus,
    questions: () => C.raceQuestions(state),
    finish() {
      const prize = C.finishRace(state);
      save();
      return prize === null ? '彩虹桥搭好了！' : `获得${rules.blocks[prize]}，已放进背包！`;
    }
  });
  const orchard = window.createSnake({
    sound, syncMusic, silence, readWord, check, exit:leaveBonus,
    menu:()=>C.snakeMenu(state),
    say(key,text,phrase,done) {
      const line=()=>{
        phrase();
        const clip=window.snakeVoiceClips?.[key];
        speak(text,()=>playClip($('snakeVoice'),clip && [clip[2],clip[1]],done),done);
      };
      if (key) spell(key,line);
      else line();
    },
    finish() {
      const prize=C.finishSnake(state);
      save();
      return prize===null?'这一组字都吃对啦！':`获得${rules.blocks[prize]}，已放进背包！`;
    }
  });
  function enterSnake() {
    if (!state.snake.batch.length) {
      bubble($('snakeGate').title,3000);
      return speak($('snakeGate').title);
    }
    enterGame(orchard);
  }
  $('snakeGate').onclick=enterSnake;
  function enterRace() {
    if (!state.race.letters.length) {
      bubble($('raceGate').title,3000);
      return speak($('raceGate').title);
    }
    enterGame(flight);
  }
  function enterGame(game) {
    if (C.examDue(state)) return openExam();
    clearTimeout(bonusTimer);
    clearDrag();
    select(null);
    stopSpeech();
    if (panel.open) panel.close();
    if (builder.open) builder.close();
    game.open();
    state.race.pending=false;
    state.snake.pending=false;
    stats();
    save();
  }
  $('raceGate').onclick = $('raceFromBuild').onclick = enterRace;
  function show(section,title) {
    clearTimeout(bonusTimer);
    clearDrag();
    stopSpeech();
    for (const node of panel.querySelectorAll('section')) node.hidden = node.id !== section;
    $('heading').textContent = title;
    if (!panel.open) panel.showModal();
    syncMusic();
    panel.scrollTop = 0;
  }
  $('close').onclick = $('resume').onclick = () => panel.close();
  panel.onclose = () => {
    world();
    syncMusic();
    if (!builder.open && !exam.open && pendingGame()) scheduleBonus();
  };
  $('map').onclick = () => {
    $('stages').replaceChildren();
    rules.stages.forEach((s,i) => {
      const row = el('div','stage'+(i===C.stage(state)?' current':''));
      const info = el('div','',s.name);
      info.append(el('small','',s.unlock));
      row.append(art.block([0,1,5,8,4][i]),info,el('b','',i<=C.stage(state)?'已到达':`${s.min} 句`));
      $('stages').append(row);
    });
    show('journey',`探索世界 · ${state.completed.length} 句`);
  };
  $('bag').onclick = () => {
    const summary = [`饱食度 ${state.hunger}`,`阳光 ${state.sunlight}`,`蛇行丸 ${state.claimed.length}`];
    $('summary').replaceChildren(...summary.map(text=>el('span','',text)));
    $('items').replaceChildren(...rules.blocks.map((name,id)=>{
      const item = el('div','');
      item.append(art.block(id),el('span','',name),el('b','',`×${state.inventory[id]}`));
      return item;
    }));
    const learned=C.plans.filter(p=>C.unlocked(state,p.key)).length;
    $('bagPlans').textContent=`汉字图纸 ${learned}/${C.plans.length} · 已点亮 ${state.lit.length} ★`;
    const pets = C.pets(state);
    $('friends').replaceChildren();
    if (!pets.length) $('friends').append(el('span','','拼满 5 句，小猫来做客！'));
    for (const name of pets) {
      const button = el('button',state.pet===name?'active':'',name);
      const icon = el('canvas','');
      art.pet(icon,name);
      button.prepend(icon);
      button.onclick = () => {
        state.pet = name;
        save();
        panel.close();
        bubble(`点${name}，帮你找字！`,3000);
      };
      $('friends').append(button);
    }
    if (!pets.includes('小龙')) $('friends').append(el('small','',`攒够 ${rules.dragonSunlight} 个阳光，孵出小龙！`));
    show('collection','我的背包');
  };
  const home=window.createHome({
    save, sound, readAnswer, readWord, silence, speak, syncMusic, check, enterMaze,
    pause() {
      if (!$('homeRest')) {
        const rest=el('section','');
        rest.id='homeRest';
        const resume=el('button','btn green','继续玩 ▶');
        resume.onclick=()=>panel.close();
        rest.append(resume);
        panel.append(rest);
      }
      show('homeRest','家园休息一下');
    },
    leave(key) {
      world();
      if (race.open || snake.open) return;
      if (key && C.requestPlan(state,key)) {
        begin();
        bubble(state.nextPlan ? `下一句就学「${key}」！` : `拼好这句，解锁${C.planFor(key).name}！`,4500);
      } else if (pendingGame()) scheduleBonus();
      else if (playing()) readSentence();
    }
  });
  const moleGame=window.createMoleExam({
    syncMusic, silence, sound, check,
    voice({clip,text},done) {
      speak(text,()=>playClip($('moleVoice'),clip,done),done);
    },
    listen:readWord,
    spell({pinyin},done) {
      spell(pinyin,done);
    },
    hit(char) {
      const matched=C.hitMole(state,char);
      if (matched) save();
      return matched;
    },
    leave() {
      const passed=C.finishExam(state);
      syncMusic();
      if (!passed) {
        if (C.examDue(state)) return openExam();
        bubble('先拼好第一句，就能考地鼠啦！',3500);
        return;
      }
      save();
      stats();
      if (passed.to!=='learn') home.open(state,passed.to==='plans',passed.key);
      else if (pendingGame()) enterBonus();
      else {
        C.start(state);
        begin();
      }
    }
  });
  function openExam() {
    if (exam.open) return;
    clearTimeout(bonusTimer);
    clearDrag();
    select(null);
    silence();
    if (panel.open) panel.close();
    moleGame.open(state.exam.gate,state.speech);
  }
  function enterHome(plans=false,key=null) {
    C.queueExam(state,plans?'plans':'home',key);
    save();
    openExam();
  }
  $('build').onclick = $('goBuild').onclick = () => enterHome();
  $('bagPlans').onclick=()=>enterHome(true);

  $('settings').onclick = () => {
    $('sound').checked = state.sound;
    $('speech').checked = state.speech;
    $('voiceInfo').textContent = '游戏已内置整句和单字朗读，无需安装中文语音包。';
    $('saveInfo').textContent = '';
    show('options','休息一下');
  };
  $('sound').onchange = e => { state.sound=e.target.checked; save(); sound([523,659]); };
  $('speech').onchange = e => {
    state.speech=e.target.checked;
    save();
    if (!state.speech) stopSpeech();
  };
  $('save').onclick = () => {
    const link = el('a','');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(state)],{type:'application/json'}));
    link.download = `汉字方块世界-${state.completed.length}句.json`;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  };
  function replaceState(next) {
    state = next;
    blockedSave = false;
    $('notice').hidden = true;
    panel.close();
    begin();
  }
  $('load').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imported = C.restore(await file.text());
      if (confirm(`用导入的 ${imported.completed.length} 句存档替换当前游戏进度吗？`)) replaceState(imported);
    } catch { $('saveInfo').textContent = '无法读取这个存档，请检查文件和版本。当前进度已保留。'; }
  };
  $('reset').onclick = () => {
    if (confirm('要从头开始汉字方块世界吗？') && confirm('会清空游戏背包和建筑。确定重新开始？识字乐园进度不会改变。')) {
      replaceState(C.fresh());
    }
  };
  window.addEventListener('resize',() => { layout(); world(); });
  new ResizeObserver(world).observe($('scenery'));

  // 仅允许本课、当前选项里的字。听写成同音字时，必须声调相同且只命中一个字。
  const readings = new Map();
  for (const line of C.sentences.values()) line.chars.forEach((ch,i)=>{
    if (!readings.has(ch)) readings.set(ch,new Set());
    readings.get(ch).add(line.pinyin[i]);
  });
  function command(text,heard) {
    const raw=(text || heard?.text || heard?.han || '').normalize('NFKC').replace(/[\s\p{P}]/gu,'');
    const name=raw.replace(/^(?:请帮我|帮我|请|我想要|我想|我要)(?=.{2})/,'');
    const answer=name.replace(/^(?:我选|选择|选|敲|打|吃掉|吃|点|答案是|是)(?=.)/,'');
    const pos=answer.replace(/^(?:向|往|最)/,'').replace(/(?:边|面|角|方|手边)?(?:走|转|的)?(?:那个|这个|一个|那只|地鼠|字)?$/,'');
    const direction={上:'up',下:'down',左:'left',右:'right'}[pos];
    const py=heard?.pinyin;
    function match(chars) {
      for (const word of [raw,answer,answer.replace(/字$/,'')]) {
        const i=chars.indexOf(word);
        if (i>=0) return i;
      }
      if (!/^\p{Script=Han}$/u.test(raw) || !Array.isArray(py) || py.length!==1) return -1;
      const matches=[...new Set(chars)].filter(ch=>readings.get(ch)?.has(py[0]));
      return matches.length===1 ? chars.indexOf(matches[0]) : -1;
    }
    function choose(chars,positions=['左','中','右']) {
      const i=match(chars);
      if (i>=0) return i;
      const ordinal=answer.match(/^(?:第)?([一二三四五六七八九1-9])(?:个|号|只|个字|条道)?$/);
      if (ordinal) {
        const n=Number(ordinal[1]) || '一二三四五六七八九'.indexOf(ordinal[1])+1;
        return n<=chars.length ? n-1 : -1;
      }
      if (!pos) return -1;
      const side=pos.replace('中间','中').replace('上左','左上').replace('上右','右上').replace('下左','左下').replace('下右','右下');
      const index=positions.indexOf(side);
      return index<chars.length ? index : -1;
    }
    return {
      raw,name,answer,match,choose,direction,
      back:/^(?:退出(?:游戏)?|返回(?:游戏|主界面)?|回去|回到?拼字|回去拼字|关闭|不玩了)$/.test(name),
      pause:/^(?:暂停(?:游戏)?|休息一下|停一下)$/.test(name),
      resume:/^(?:继续(?:游戏|玩|考试)?|恢复游戏|接着玩)$/.test(name),
      replay:/^(?:再来一次|再玩一次|再来一局|再玩一局|重玩)$/.test(name),
      listen:/^(?:再读一遍|再听一次|再听一遍|听一听|读一读|读一下|读这个字|提示)$/.test(name),
      build:/^(?:去|打开)?(?:建造|家园|盖房子|建造家园)$/.test(name),
      maze:/^(?:去|玩|进入)?(?:魔法汉字)?迷宫$/.test(name),
      race:/^(?:去|玩|进入)?(?:星轨)?飞车$/.test(name)
    };
  }
  async function placeSpoken(cmd,heard,input) {
    if (!playing() || pendingGame() || drag) return false;
    const {chars,pinyin}=target(), {slots}=state.round;
    const empty=chars.map((_,i)=>i).filter(i=>slots[i]===null);
    // 可逐字、分段或整句朗读。整句只补空位，重复字仍用各自的方块。
    const syllables=heard?.pinyin;
    const fits=indices=>indices.length===cmd.raw.length && indices.every((slot,i)=>
      cmd.raw[i]===chars[slot] || (Array.isArray(syllables) && syllables.length===indices.length &&
        syllables[i]===pinyin[slot] && /^\p{Script=Han}$/u.test(cmd.raw[i])));
    let fill,initial=null;
    if (cmd.raw.length>1 && fits(chars.map((_,i)=>i))) {fill=empty;initial=input;}
    else if (cmd.raw.length>1 && fits(empty.slice(0,cmd.raw.length))) fill=empty.slice(0,cmd.raw.length);
    else {
      const slot=empty[cmd.match(empty.map(i=>chars[i]))];
      if (slot===undefined) return false;
      fill=[slot];
    }
    for (const slot of fill) await move(findPiece(slot),slot,false,initial);
    return true;
  }
  const scene=()=>maze.open ? labyrinth : exam.open ? moleGame : race.open ? flight :
    snake.open ? orchard : builder.open ? home : null;
  function context() {
    if (panel.open) return {scene:$('heading').textContent,target:scene()?.context().target || target().text};
    return scene()?.context() || {scene:playing()?'汉字拼句':'拼句完成',target:target().text};
  }
  function paused() {
    return panel.open && /设置|休息/.test($('heading').textContent) ||
      [race,snake,exam,maze].some(el=>el.open && el.dataset.mode==='paused');
  }
  async function handle(text,heard,input) {
    if (echo.busy() || document.hidden) return false;
    const cmd=command(text,heard), {name}=cmd;
    if (!name) return false;
    if (/^(?:打开|关闭)(?:背景)?音乐$/.test(name)) {
      if (state.music!==name.startsWith('打开')) musicButton.click();
      return true;
    }
    if (panel.open) {
      if (cmd.back || cmd.resume) panel.close();
      else if (!$('collection').hidden && cmd.build) $('goBuild').click();
      else if (!$('collection').hidden && /^(?:汉字)?图纸$/.test(name)) $('bagPlans').click();
      else return false;
      return true;
    }
    const game=scene();
    const intent=window.EchoScore.intent(heard.han);
    if (intent==='slow' || intent==='help' || intent==='repeat') {
      if (!game) {
        if (intent==='help' && playing()) $('hero').click();
        else readSentence(intent==='slow'?.72:1);
        return true;
      }
      if (maze.open) return labyrinth.command({...cmd,name:'去读'});
      if (intent==='slow' || intent==='help') {
        const py=game.context().pinyin;
        const clip=window.snakeVoiceClips?.[py];
        if (clip) {playClip($('snakeVoice'),[clip[0],clip[2]-.07],()=>{},null,.75);return true;}
      }
      cmd.listen=true;
    }
    if (game) return game.command(cmd);
    if (C.examDue(state) && (cmd.back || cmd.maze || cmd.race || name==='贪吃蛇')) openExam();
    else if (/^(?:去|打开|进入|玩)?(?:魔法宠物|宠物|小龙|豆豆|语音创造世界|创造世界)$/.test(name)) {
      if (pendingGame()) enterBonus();
      else document.querySelector(`a[href*="mode=${name.endsWith('世界')?'build':'pet'}"]`).click();
    }
    else if (cmd.back || name==='返回识字乐园') document.querySelector('a[href="index.html"]').click();
    else if (cmd.pause || name==='设置') $('settings').click();
    else if (cmd.build) enterHome();
    else if (/^(?:打开|看)?(?:我的)?背包$/.test(name)) $('bag').click();
    else if (/^(?:打开)?(?:世界)?地图$/.test(name)) $('map').click();
    else if (/^(?:打开)?(?:汉字)?图纸$/.test(name)) enterHome(true);
    else if (/^(?:去|玩)?打?地鼠$/.test(name)) {
      if (!state.completed.length) {
        const prompt='先拼好第一句，就能考地鼠啦！';
        bubble(prompt,3500);
        speak(prompt);
      } else {
        C.queueExam(state);
        save();
        openExam();
      }
    }
    else if (cmd.maze) enterMaze();
    else if (cmd.race) enterRace();
    else if (/^(?:去|玩|进入)?(?:果冻贪吃蛇|贪吃蛇|喂小蛇)$/.test(name)) enterSnake();
    else if (/^(?:读句子|读一下句子|读整句|再读一遍|再听一遍|朗读|读一读)$/.test(name)) $('listen').click();
    else if (/^(?:下一句|下一题|下一关)$/.test(name) || cmd.resume) {
      if (pendingGame()) enterBonus();
      else if (playing()) $('hero').click();
      else $('next').click();
    }
    else if (cmd.listen || name==='帮帮我') $('hero').click();
    else if (/^(?:使用)?(?:能力|技能)$/.test(name) && !$('power').disabled) $('power').click();
    else {
      const clean=window.EchoScore.answer(target(),heard);
      if (clean?.han && clean.han!==cmd.raw && clean.han.length===target().chars.length)
        return placeSpoken(command(clean.han,clean),clean,input);
      return placeSpoken(cmd,heard,input);
    }
    return true;
  }
  window.HanziTalk?.bind({handle,context,paused,audible:()=>state.speech});
  begin();
})();
