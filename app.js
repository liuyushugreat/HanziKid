(function () {
  'use strict';

  var groups = window.SENTENCE_GROUPS || [];
  var $ = function (id) { return document.getElementById(id); };

  var content = $('content');
  var voiceSelect = $('voiceSelect');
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

  var synth = window.speechSynthesis || null;
  var voices = [];
  var chosenVoice = null;
  var autoPlaying = false;
  var playIndex = 0;
  var allCards = [];
  var currentCard = null;
  var echo = window.createEcho({onChange: function (busy) { if (busy) stopSpeech(); }});

  /* ---------- 已掌握进度 ---------- */
  var STORAGE_KEY = 'shizi-mastered-v1';
  var mastered = new Set();
  try { mastered = new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')); } catch (e) {}

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(mastered))); } catch (e) {}
  }

  function totalCount() {
    var n = 0;
    groups.forEach(function (g) { n += g.items.length; });
    return n;
  }

  function updateProgress() {
    var total = totalCount();
    progressCount.textContent = mastered.size;
    progressTotal.textContent = total;
    progressFill.style.width = (total ? (mastered.size / total * 100) : 0) + '%';
  }

  /* ---------- 语音 ---------- */
  function refreshVoices() {
    if (!synth) {
      voiceSelect.innerHTML = '<option>浏览器不支持语音朗读</option>';
      voiceSelect.disabled = true;
      return;
    }
    var all = synth.getVoices();
    voices = all.filter(function (v) { return (v.lang || '').toLowerCase().indexOf('zh') >= 0; });
    var cn = voices.filter(function (v) { return v.lang.toLowerCase().indexOf('zh-cn') >= 0; });
    voices = cn.concat(voices.filter(function (v) { return v.lang.toLowerCase().indexOf('zh-cn') < 0; }));

    voiceSelect.innerHTML = '';
    if (!voices.length) {
      voiceSelect.innerHTML = '<option>未检测到中文语音包</option>';
      voiceSelect.disabled = true;
      return;
    }
    voices.forEach(function (v) {
      var o = document.createElement('option');
      o.value = v.name;
      o.textContent = v.name + ' · ' + v.lang;
      voiceSelect.appendChild(o);
    });
    if (!chosenVoice || voices.indexOf(chosenVoice) < 0) {
      chosenVoice = pickDefault();
    }
    voiceSelect.value = chosenVoice.name;
  }

  function pickDefault() {
    var cn = voices.filter(function (v) { return v.lang.toLowerCase().indexOf('zh-cn') >= 0; });
    var pool = cn.length ? cn : voices;
    var preferred = ['huihui', 'xiaoxiao', 'yaoyao', 'tingting', 'kangkang'];
    for (var i = 0; i < preferred.length; i++) {
      var hit = pool.find(function (v) { return v.name.toLowerCase().indexOf(preferred[i]) >= 0; });
      if (hit) return hit;
    }
    return pool[0];
  }

  function speakUtterance(text, opts) {
    if (!synth || !text) return;
    var u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = parseFloat(rateRange.value);
    u.pitch = 1.05;
    if (chosenVoice) u.voice = chosenVoice;
    opts = opts || {};
    if (opts.onstart) u.onstart = opts.onstart;
    if (opts.onend) u.onend = opts.onend;
    if (opts.onerror) u.onerror = opts.onerror;
    if (opts.onboundary) u.onboundary = opts.onboundary;
    synth.speak(u);
  }

  function speakFresh(text, opts) {
    if (!synth) return;
    synth.cancel();
    setTimeout(function () { if (!echo.busy()) speakUtterance(text, opts); }, 60);
  }

  function stopSpeech() {
    autoPlaying = false;
    if (synth) synth.cancel();
    if (currentCard) {
      currentCard.classList.remove('speaking', 'highlight');
      clearActiveUnits(currentCard);
    }
    currentCard = null;
    updatePlayButton();
  }

  function updatePlayButton() {
    btnPlayAll.innerHTML = autoPlaying ? '⏸ 暂停' : '▶ 连读全部';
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
    allCards.forEach(function (c) { c.classList.remove('highlight'); });
    if (card) {
      card.classList.add('highlight');
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function buildCard(item, idx) {
    var card = document.createElement('div');
    card.className = 'card';
    card._index = idx;
    card._text = item.t;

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
    starBtn.textContent = '⭐';
    starBtn.title = '跟读到 90 分标记已掌握，再点可取消';
    starBtn.setAttribute('aria-pressed', String(mastered.has(idx)));

    top.appendChild(num);
    top.appendChild(readBtn);
    top.appendChild(starBtn);

    var sentence = document.createElement('div');
    sentence.className = 'sentence';

    var pys = item.p.trim().split(/\s+/);
    var pi = 0;
    var units = [];
    var posMap = [];

    for (var i = 0; i < item.t.length; i++) {
      var ch = item.t[i];
      if (/[\u4e00-\u9fa5]/.test(ch)) {
        var py = pys[pi++] || '';
        var unit = document.createElement('span');
        unit.className = 'char-unit';
        var p = document.createElement('span');
        p.className = 'py';
        p.textContent = py;
        var h = document.createElement('span');
        h.className = 'hz';
        h.textContent = ch;
        unit.appendChild(p);
        unit.appendChild(h);
        h.addEventListener('click', function (ev) {
          ev.stopPropagation();
          readChar(ch, unit);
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

    readBtn.addEventListener('click', function (ev) { ev.stopPropagation(); readSentence(card); });
    starBtn.addEventListener('click', async function (ev) {
      ev.stopPropagation();
      if (!mastered.has(idx)) {
        var lesson = {text:item.t, chars:Array.from(item.t).filter(ch => /\p{Script=Han}/u.test(ch)), pinyin:pys};
        if (!await echo.check(lesson)) return;
      }
      toggleMastered(card, idx);
      starBtn.setAttribute('aria-pressed', String(mastered.has(idx)));
    });
    sentence.addEventListener('click', function () { readSentence(card); });

    if (mastered.has(idx)) card.classList.add('mastered');

    return card;
  }

  function renderAll() {
    content.innerHTML = '';
    allCards = [];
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
  function readSentence(card) {
    stopSpeech();
    speakCard(card, false, true);
  }

  function readChar(ch, unit) {
    stopSpeech();
    if (unit) {
      unit.classList.add('active');
      setTimeout(function () { unit.classList.remove('active'); }, 400);
    }
    speakFresh(ch, {});
  }

  function speakCard(card, isAuto, fresh) {
    currentCard = card;
    focusCard(card);
    card.classList.add('speaking');
    clearActiveUnits(card);

    var ended = false;
    var finish = function () {
      if (ended) return;
      ended = true;
      card.classList.remove('speaking');
      clearActiveUnits(card);
      if (isAuto && autoPlaying) {
        setTimeout(function () {
          if (!autoPlaying) return;
          playIndex++;
          if (playIndex < allCards.length) {
            speakCard(allCards[playIndex], true, false);
          } else {
            autoPlaying = false;
            updatePlayButton();
            statusBar.textContent = '🎉 100句全部读完啦，你真棒！';
          }
        }, 500);
      }
    };

    var opts = {
      onboundary: function (e) { highlightUnitAt(card, e.charIndex); },
      onend: finish,
      onerror: finish
    };

    if (fresh) speakFresh(card._text, opts);
    else speakUtterance(card._text, opts);

    statusBar.textContent = '🔊 ' + card._text;
  }

  function toggleMastered(card, idx) {
    if (mastered.has(idx)) {
      mastered.delete(idx);
      card.classList.remove('mastered');
    } else {
      mastered.add(idx);
      card.classList.add('mastered');
    }
    persist();
    updateProgress();
  }

  /* ---------- 事件 ---------- */
  btnPlayAll.addEventListener('click', function () {
    if (!synth) { statusBar.textContent = '当前浏览器不支持语音朗读，请使用 Chrome / Edge。'; return; }
    if (autoPlaying) {
      autoPlaying = false;
      if (synth) synth.cancel();
      if (currentCard) currentCard.classList.remove('speaking');
      updatePlayButton();
      statusBar.textContent = '⏸ 已暂停，点「连读全部」继续。';
      return;
    }
    stopSpeech();
    if (!allCards.length) return;
    autoPlaying = true;
    playIndex = 0;
    updatePlayButton();
    statusBar.textContent = '▶ 开始连读（共 ' + allCards.length + ' 句）';
    speakCard(allCards[0], true, true);
  });

  btnStop.addEventListener('click', function () {
    stopSpeech();
    statusBar.textContent = '⏹ 已停止。';
  });

  btnRandom.addEventListener('click', function () {
    if (!allCards.length) return;
    var card = allCards[Math.floor(Math.random() * allCards.length)];
    readSentence(card);
  });

  rateRange.addEventListener('input', function () {
    rateLabel.textContent = parseFloat(rateRange.value).toFixed(1) + '×';
  });

  pinyinToggle.addEventListener('change', function () {
    document.body.classList.toggle('hide-pinyin', !pinyinToggle.checked);
  });

  voiceSelect.addEventListener('change', function () {
    var hit = voices.find(function (v) { return v.name === voiceSelect.value; });
    if (hit) chosenVoice = hit;
  });

  if (synth) {
    synth.onvoiceschanged = refreshVoices;
  }
  refreshVoices();

  renderAll();
  statusBar.textContent = '👋 点「🔊 朗读」听整句，点汉字听字音，点 ⭐ 跟读到 90 分就能点亮星星。';
})();
