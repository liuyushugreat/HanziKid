(function () {
  'use strict';

  var groups = window.SENTENCE_GROUPS || [];
  var $ = function (id) { return document.getElementById(id); };

  var content = $('content');
  var rateRange = $('rateRange');
  var rateLabel = $('rateLabel');
  var pinyinToggle = $('pinyinToggle');
  var btnPlayAll = $('btnPlayAll');
  var btnStop = $('btnStop');
  var btnRandom = $('btnRandom');
  var statusBar = $('statusBar');
  var progressFill = $('progressFill');
  var progressCount = $('progressCount');
  var progressTotal = $('progressTotal');

  const talk = window.HanziTalk;
  const passMark = window.EchoScore.threshold();
  const allCards = [];
  const words = new Map();
  let selected, autoPlaying = false, paused = null;
  let playback = 0, tracker, nextTimer, cancelClip;
  const echo = window.createEcho({onChange(busy) { if (busy) stopSpeech(); }});

  /* ---------- 已掌握进度 ---------- */
  var STORAGE_KEY = 'shizi-mastered-v1';
  var mastered = new Set();
  try { mastered = new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')); } catch (e) {}

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(mastered))); } catch (e) {}
  }

  function updateProgress() {
    var total = allCards.length;
    progressCount.textContent = mastered.size;
    progressTotal.textContent = total;
    progressFill.style.width = (total ? (mastered.size / total * 100) : 0) + '%';
  }

  /* ---------- 语音 ---------- */
  async function say(text) {
    try { return await talk?.say(text); }
    catch { return false; }
  }

  // 合成只接收文字。单字必须按原句的带调拼音取音，不能让合成器猜多音字。
  const audio = new Audio('lesson-voice.mp3');
  talk?.watch?.(audio);
  function playClip(times, rate, track) {
    if (!times || audio.error) return Promise.resolve(false);
    const [from, to] = times;
    return new Promise(resolve => {
      function finish(ok) {
        if (cancelClip !== fail) return;
        clearInterval(watch);
        clearTimeout(timeout);
        audio.onloadedmetadata = audio.onerror = audio.onended = null;
        audio.pause();
        cancelClip = null;
        resolve(ok);
      }
      const fail = cancelClip = () => finish(false);
      const timeout = setTimeout(fail, (to - from) * 1000 / rate + 4000);
      const watch = setInterval(() => {
        if (audio.paused || audio.seeking) return;
        if (audio.currentTime >= to) finish(true);
        else track?.((audio.currentTime - from) / (to - from));
      }, 25);
      function start() {
        audio.playbackRate = rate;
        audio.currentTime = from;
        audio.play().catch(fail);
      }
      audio.onerror = fail;
      audio.onended = () => finish(audio.currentTime >= to - 0.05);
      if (audio.readyState) start();
      else audio.onloadedmetadata = start;
    });
  }

  function stopSpeech() {
    // 取消后，旧合成返回 false 也不能再启动录音或推进连读。
    playback++;
    talk?.stop();
    cancelClip?.();
    clearInterval(tracker);
    clearTimeout(nextTimer);
    autoPlaying = false;
    paused = null;
    if (selected) {
      selected.card.classList.remove('speaking', 'highlight');
      clearActiveUnits(selected.card);
    }
    updatePlayButton();
  }

  function updatePlayButton() {
    btnPlayAll.textContent = autoPlaying ? '⏸ 暂停' : paused ? '▶ 继续' : '▶ 连读全部';
  }

  /* ---------- 渲染 ---------- */
  function clearActiveUnits(card) {
    if (!card) return;
    (card._units || []).forEach(function (u) { u.classList.remove('active'); });
  }

  function highlightUnitAt(card, charIndex) {
    clearActiveUnits(card);
    var pm = card._posMap || [];
    var unit = pm[charIndex];
    if (!unit) {
      for (var i = charIndex; i < pm.length; i++) { if (pm[i]) { unit = pm[i]; break; } }
    }
    if (!unit) {
      for (var j = charIndex; j >= 0; j--) { if (pm[j]) { unit = pm[j]; break; } }
    }
    if (unit) unit.classList.add('active');
  }

  function focusCard(card) {
    card.classList.add('highlight');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function buildCard(item, idx) {
    var card = document.createElement('div');
    card.className = 'card';
    card._index = idx;

    var top = document.createElement('div');
    top.className = 'card-top';

    var num = document.createElement('span');
    num.className = 'card-num';
    num.textContent = String(idx + 1);

    var readBtn = document.createElement('button');
    readBtn.className = 'btn btn-read';
    readBtn.textContent = '🔊 朗读';

    var starBtn = document.createElement('button');
    starBtn.className = 'btn btn-star';
    card._star = starBtn;
    showMastery(card, mastered.has(idx));

    top.appendChild(num);
    top.appendChild(readBtn);
    top.appendChild(starBtn);

    var sentence = document.createElement('div');
    sentence.className = 'sentence';

    var pys = item.p.trim().split(/\s+/);
    const chars = item.t.match(/\p{Script=Han}/gu);
    card._lesson = {card, item: {text: item.t, chars, pinyin: pys}};
    var units = [];
    var posMap = [];

    for (const ch of item.t) {
      if (/\p{Script=Han}/u.test(ch)) {
        const py = pys[units.length];
        const unit = document.createElement('button');
        unit.className = 'char-unit';
        unit.setAttribute('aria-label', `听 ${ch}，${py}`);
        var p = document.createElement('span');
        p.className = 'py';
        p.textContent = py;
        var h = document.createElement('span');
        h.className = 'hz';
        h.textContent = ch;
        unit.appendChild(p);
        unit.appendChild(h);
        const word = {card, unit, item: {char: ch, pinyin: py, text: item.t}};
        if (!words.has(ch)) words.set(ch, word);
        unit.addEventListener('click', function (ev) {
          ev.stopPropagation();
          read(word);
        });
        sentence.appendChild(unit);
        units.push(unit);
        posMap.push(unit);
      } else {
        var punct = document.createElement('span');
        punct.className = 'punct';
        punct.textContent = ch;
        sentence.appendChild(punct);
        posMap.push(null);
      }
    }

    card._units = units;
    card._posMap = posMap;

    card.appendChild(top);
    card.appendChild(sentence);

    readBtn.addEventListener('click', () => read(card._lesson));
    starBtn.addEventListener('click', () => {
      if (mastered.has(idx)) setMastered(card, false);
      else practice(card._lesson);
    });
    sentence.addEventListener('click', () => read(card._lesson));

    return card;
  }

  function renderAll() {
    content.innerHTML = '';
    var idx = 0;
    groups.forEach(function (g) {
      var sec = document.createElement('section');
      sec.className = 'group';

      var head = document.createElement('div');
      head.className = 'group-head';
      var title = document.createElement('h2');
      title.innerHTML = '<span class="g-emoji">' + g.emoji + '</span>' + g.name +
        '<span class="g-count">' + g.items.length + '句</span>';
      head.appendChild(title);
      sec.appendChild(head);

      var grid = document.createElement('div');
      grid.className = 'card-grid';
      g.items.forEach(function (item) {
        var card = buildCard(item, idx++);
        grid.appendChild(card);
        allCards.push(card);
      });
      sec.appendChild(grid);
      content.appendChild(sec);
    });
    updateProgress();
  }

  /* ---------- 朗读 ---------- */
  async function playSentence(card, text, id, rate) {
    const times = window.lessonSentences?.[text];
    const length = card._posMap.length;
    const track = fraction => highlightUnitAt(card, Math.min(length - 1, Math.floor(fraction * length)));
    track(0);
    if (talk && rate === 1) {
      // 合成接口没有逐字时间戳，参考同一句的教学配音时长估算位置。
      const duration = times ? (times[1] - times[0]) * 1000 : length * 300;
      const start = performance.now();
      tracker = setInterval(() => track((performance.now() - start) / duration), 80);
      const ok = await say(text);
      if (id !== playback) return false;
      clearInterval(tracker);
      if (ok) return true;
      track(0);
    }
    return playClip(times, rate, track);
  }

  async function read(target, continuous = false, slow = false) {
    if (!target || echo.busy() || document.hidden) return;
    stopSpeech();
    const id = playback;
    selectTarget(target);
    autoPlaying = continuous;
    updatePlayButton();
    const {card, item, unit} = target;
    focusCard(card);
    card.classList.add('speaking');
    unit?.classList.add('active');
    const label = unit ? `单字 ${wordOrder.indexOf(item.char) + 1} / ${words.size} · ${item.char}（${item.pinyin}）`
      : `第 ${card._index + 1} 句 · ${item.text}`;
    statusBar.textContent = '🔊 ' + label;
    const rate = slow ? Math.min(.75,Number(rateRange.value)) : Number(rateRange.value);
    const ok = unit ? await playClip(window.lessonReadings?.[item.pinyin], rate)
      : await playSentence(card, item.text, id, rate);
    if (id !== playback) return;
    card.classList.remove('speaking');
    if (!unit) clearActiveUnits(card);
    const next = allCards[card._index + 1];
    if (ok && continuous && next) {
      nextTimer = setTimeout(() => read(next._lesson, true), 500);
      return;
    }
    autoPlaying = false;
    updatePlayButton();
    if (!ok) {
      statusBar.textContent = '暂时听不到示范，请点一下朗读，或检查教学配音文件。';
      return;
    }
    const prompt = '直接跟读，或说「' + (unit ? '下一个字' : '下一句') + '」。';
    statusBar.textContent = (continuous ? '🎉 全部读完啦！' : label + ' · ') + prompt;
  }

  function showMastery(card, value) {
    card.classList.toggle('mastered', value);
    card._star.setAttribute('aria-pressed', String(value));
    card._star.textContent = value ? '⭐ 取消掌握' : '⭐ 跟读';
    card._star.title = value ? '取消这句的掌握标记' : `跟读达到 ${passMark} 分标记已掌握`;
  }

  function setMastered(card, value) {
    if (value) mastered.add(card._index);
    else mastered.delete(card._index);
    showMastery(card, value);
    persist();
    updateProgress();
  }

  async function practice(target,initial=null) {
    if (!target || echo.busy() || document.hidden) return;
    const {card, item, unit} = target;
    // 弹窗打开时 onChange 取消本页示范；录音、重试、取消都交给同一个弹窗。
    const result = echo.check(item,false,{initial});
    const id = playback;
    selectTarget(target);
    const passed = await result;
    if (passed && !unit) setMastered(card, true);
    if (id !== playback || document.hidden) return;
    focusCard(card);
    unit?.classList.add('active');
    const next = unit ? '下一个字' : '下一句';
    if (passed) {
      const prompt = `说「${next}」，我们接着练吧！`;
      statusBar.textContent = `⭐ ${item.char || item.text} 过关啦！${prompt}`;
      say(prompt);
    } else {
      statusBar.textContent = `想再试试就说「我来读」，也可以说「${next}」。`;
    }
  }

  function pause() {
    if (paused) return;
    const continuous = autoPlaying;
    stopSpeech();
    paused = {continuous};
    updatePlayButton();
    statusBar.textContent = '⏸ 已暂停，说「继续」从这里接着读。';
  }

  function resume() {
    if (paused) read(selected, paused.continuous);
    else if (!autoPlaying) selected.unit ? nextWord() : nextSentence();
  }

  function nextSentence(delta = 1) {
    const index = (selected.card._index + delta + allCards.length) % allCards.length;
    read(allCards[index]._lesson, autoPlaying);
  }

  function selectTarget(target) {
    selected = target;
    $('btnWord').textContent = target.unit ? '🌱 下一个字' : '🌱 学单字';
  }

  function nextWord() {
    const index = (wordOrder.indexOf(selected.item.char) + 1) % wordOrder.length;
    read(words.get(wordOrder[index]));
  }

  /* ---------- 按钮和语音共用同一份选中状态 ---------- */
  $('btnFollow').addEventListener('click', () => practice(selected));
  $('btnNext').addEventListener('click', () => nextSentence());
  $('btnWord').addEventListener('click', nextWord);
  btnPlayAll.addEventListener('click', () => {
    if (autoPlaying) pause();
    else if (paused) resume();
    else read(allCards[0]._lesson, true);
  });

  btnStop.addEventListener('click', function () {
    stopSpeech();
    statusBar.textContent = '⏹ 已停止。';
  });

  btnRandom.addEventListener('click', function () {
    if (!allCards.length) return;
    var card = allCards[Math.floor(Math.random() * allCards.length)];
    read(card._lesson);
  });

  rateRange.addEventListener('input', function () {
    rateLabel.textContent = parseFloat(rateRange.value).toFixed(1) + '×';
  });

  pinyinToggle.addEventListener('change', function () {
    document.body.classList.toggle('hide-pinyin', !pinyinToggle.checked);
  });

  function sentenceNumber(raw) {
    if (/^\d+$/.test(raw)) return Number(raw);
    if (/^一?百$/.test(raw)) return 100;
    const digits = '零一二三四五六七八九';
    const parts = raw.replace(/两/g, '二').split('十');
    if (parts.length === 1) return raw.length === 1 ? digits.indexOf(parts[0]) : -1;
    if (parts.length !== 2 || parts.some(p => p.length > 1)) return -1;
    return 10 * digits.indexOf(parts[0] || '一') + digits.indexOf(parts[1] || '零');
  }

  async function handle(text, heard, input) {
    if (echo.busy() || document.hidden) return false;
    const raw = (text || heard?.text || heard?.han || '').normalize('NFKC')
      .replace(/[\s\p{P}]/gu, '').replace(/^(?:请你?|帮我|我想要?|我要)/, '');
    // 「读啊」「读啦」里的语气词本身也是课内字。
    const cmd = raw.length > 2 ? raw.replace(/[吧呀啦啊]$/, '') : raw;
    const ordinal = cmd.match(/^(?:朗读|读|念|听|跳到)?第([零一二两三四五六七八九十百\d]+)句(?:话)?$/);
    const word = cmd.match(/^(?:读|念|学)(?:一下)?(\p{Script=Han})字?$/u);
    const destination = cmd.replace(/^(?:进入|打开|去玩|去|玩)/, '');
    if (ordinal) {
      const card = allCards[sentenceNumber(ordinal[1]) - 1];
      if (card) read(card._lesson);
      else {
        stopSpeech();
        statusBar.textContent = `这里有 ${allCards.length} 句，试试说「读第十句」。`;
        say(statusBar.textContent);
      }
    } else if (/^(?:读|念|朗读|听)?下一(?:句(?:话)?|题)$/.test(cmd)) selected.unit && cmd==='下一题'?nextWord():nextSentence();
    else if (/^(?:读|念|朗读|听)?上一句(?:话)?$/.test(cmd)) nextSentence(-1);
    else if (['slow','help'].includes(window.EchoScore.intent(raw))) read(selected,false,true);
    else if (/^(?:再读一遍|再来一次|重读|再听一遍|再听一次|再念一遍|读一读)$/.test(cmd)) read(selected);
    else if (/^(?:朗读|读句子|读这句|读整句|读这一句)$/.test(cmd)) read(selected.card._lesson);
    else if (/^(?:我来读|跟读|开始跟读|我来试试|我来念|练习跟读)$/.test(cmd)) practice(selected);
    else if (/^(?:学单字|学汉字|学字|(?:读|学|念)?下一个字)$/.test(cmd)) nextWord();
    else if (word && words.has(word[1])) {
      const index = selected.card._lesson.item.chars.indexOf(word[1]);
      if (index >= 0) selected.card._units[index].click();
      else read(words.get(word[1]));
    } else if (/^(?:暂停(?:朗读|连读)?|停一下|休息一下)$/.test(cmd)) pause();
    else if (/^(?:继续(?:朗读|连读|读|练习)?|接着读)$/.test(cmd)) resume();
    else if (/^(?:停止(?:朗读|连读)?|不要读了|不读了)$/.test(cmd)) btnStop.click();
    else if (/^(?:连读(?:全部)?|全部朗读|从头开始读|读完全部)$/.test(cmd)) read(allCards[0]._lesson, true);
    else if (/^随机(?:读)?一句$/.test(cmd)) btnRandom.click();
    else if (/^(?:显示|打开|隐藏|关闭)拼音$/.test(cmd)) {
      if (pinyinToggle.checked !== /^(?:显示|打开)/.test(cmd)) pinyinToggle.click();
    } else if (/^(?:游戏|拼字游戏|汉字方块世界|方块世界)$/.test(destination)) {
      document.querySelector('.play-links .craft-link').click();
    } else if (/^(?:(?:AI)?魔法宠物|宠物|小龙|豆豆)$/i.test(destination)) {
      document.querySelector('.pet-link').click();
    } else if (/^(?:造物|创造|语音造物|(?:语音)?创造世界|建造世界)$/.test(destination)) {
      document.querySelector('.wish-link').click();
    } else if (input && window.EchoScore.classify(selected.item,heard)==='answer') {
      practice(selected,input);
    } else return false;
    return true;
  }

  renderAll();
  const wordOrder = [...words.keys()];
  selectTarget(allCards[0]._lesson);
  talk?.bind({handle, paused:()=>!!paused, context: () => ({
    scene: selected.unit ? '识字乐园·单字' : '识字乐园·整句',
    target: selected.item.char || selected.item.text
  })});
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopSpeech(); });
  window.addEventListener('pagehide', stopSpeech);
  statusBar.textContent = `👋 说「读第一句」「再读一遍」或「我来读」。点汉字听字音，整句跟读达到 ${passMark} 分就能点亮星星。`;
})();
