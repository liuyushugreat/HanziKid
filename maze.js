(() => {
  'use strict';
  const size = 35, start = 33 * size + 17, total = 100;
  const directions = [-size, -1, 1, size];
  const arrows = ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'];
  const X = i => i % size, Y = i => Math.floor(i / size);
  const key = 'hanzikid-magic-maze-v1';

  // 隔一格挖一间小屋，连接时只通向未访问的小屋。树上的任意两点只有一条路。
  function carve(seed) {
    let n = seed;
    const random = () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let attempt = 0; ; attempt++) {
      const road = new Uint8Array(size * size), stack = [start];
      road[start] = 1;
      let path = [];
      while (stack.length) {
        const cell = stack.at(-1);
        const choices = directions.filter(d => {
          const i = cell + 2 * d;
          return i > 0 && i < road.length && Math.abs(X(i) - X(cell)) <= 2 && !road[i];
        });
        if (!choices.length) {
          stack.pop();
          continue;
        }
        let d = choices[Math.floor(random() * choices.length)];
        if (attempt >= 24) {
          // 极短随机树的兜底：从入口往左，逐行折返。
          d = [-1, 1, -size, size].find(dir => choices.includes(dir));
        } else if (stack.length <= 3 && choices.includes(-size)) d = -size;
        road[cell + d] = road[cell + 2 * d] = 1;
        stack.push(cell + 2 * d);
        if (Y(stack.at(-1)) === 1 && stack.length > path.length) path = stack.slice();
      }
      if (path.length < total + 2) continue;
      // 每一段随机留一扇门，入口附近固定有第一块，走到出口必经全部 100 块。
      // 先把边界取整成互不重叠的半开区间，再抽格子；否则相邻两段可能抽中同一格。
      const edge = i => 1 + Math.floor(i * (path.length - 2) / total);
      const gates = Array.from({length:total}, (_,i) =>
        path[edge(i) + (i ? Math.floor(random() * (edge(i+1) - edge(i))) : 0)]);
      return {road, gates, exit:path.at(-1)};
    }
  }

  // 先规划到点击位置的完整路线，实际行进时遇到未读方块就停下。
  function route(road, from, to) {
    if (!road[to] || from === to) return [];
    const queue = [from], prev = new Int16Array(road.length);
    prev[from] = -1;
    for (let j = 0; j < queue.length; j++) {
      const i = queue[j];
      for (const d of directions) {
        const next = i + d;
        if (!road[next] || prev[next]) continue;
        prev[next] = i;
        if (next === to) {
          const steps = [];
          for (let p = to; p !== from; p = prev[p]) steps.push(p);
          return steps.reverse();
        }
        queue.push(next);
      }
    }
    return [];
  }

  function dictionary() {
    const readings = new Map();
    for (const {chars,pinyin} of Craft.sentences.values()) {
      chars.forEach((char,i) => {
        if (!readings.has(char)) readings.set(char, new Set());
        readings.get(char).add(pinyin[i]);
      });
    }
    return readings;
  }

  function fresh(readings) {
    const chars = [...readings.keys()], words = [];
    for (let i = 0; i < total; i++) {
      const [char] = chars.splice(Math.floor(Math.random() * chars.length), 1);
      const options = [...readings.get(char)];
      words.push({char, pinyin:options[Math.floor(Math.random() * options.length)]});
    }
    const seed = Math.floor(Math.random() * 4294967296);
    return {seed, words, cell:start, passed:0, misses:0};
  }

  if (typeof module!=='undefined' && module.exports) {
    module.exports={carve,route,dictionary,fresh,start,size};
  }

  function restore(readings) {
    try {
      const s = JSON.parse(localStorage.getItem(key));
      if (Number.isInteger(s?.seed) && Number.isInteger(s.cell) &&
          Number.isInteger(s.passed) && s.passed >= 0 && s.passed <= total &&
          Number.isInteger(s.misses) && s.misses >= 0 && s.misses < 5 &&
          s.words.length === total && new Set(s.words.map(w => w.char)).size === total &&
          s.words.every(w => readings.get(w.char)?.has(w.pinyin))) {
        const {road,gates} = carve(s.seed);
        if (road[s.cell] && (s.passed === total || !route(road,start,s.cell).includes(gates[s.passed]))) return s;
      }
    } catch { /* file: 也可在禁用本地存储的浏览器里玩。 */ }
    return fresh(readings);
  }

  const icon = body => `<svg viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
  const starIcon = icon('<path fill="#ffce44" stroke="#fff4a8" stroke-width="2" stroke-linejoin="round" d="m16 2 4.5 9 10 1.5-7.3 7 1.8 10-9-4.7-9 4.7 1.8-10-7.3-7 10-1.5Z"/>');
  const arrowIcon = icon('<path d="M6 20 16 10l10 10" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="6"/>');
  const lampIcon = icon('<path fill="#ffdb52" stroke="#fff8b9" stroke-width="2" d="M11 23c0-5-6-5-6-12a11 11 0 0 1 22 0c0 7-6 7-6 12Z"/><path d="M13 28h6m-3-6v-7l-4-4m4 4 4-4" stroke="currentColor" fill="none" stroke-width="3" stroke-linecap="round"/>');

  window.createMaze = function ({syncMusic, sound, check, announce, explode, leave}) {
    const dialog = document.getElementById('maze');
    dialog.innerHTML = `
      <canvas class="mz-world" tabindex="0" aria-label="点道路行走，点汉字朗读。也可以用方向键走，回车去读下一个字。"></canvas>
      <div class="mz-stars" aria-hidden="true"></div>
      <div class="mz-bar">
        <button class="mz-back" aria-label="返回，保存探险进度">${arrowIcon}</button>
        <strong>魔法<span>汉字</span>迷宫</strong>
        <div class="mz-score">${starIcon}<b></b><i></i></div>
        <button class="mz-hint" aria-pressed="false">${lampIcon}<span>提示路线</span></button>
        <button id="mazeMusic" aria-label="背景音乐"></button>
      </div>
      <button class="mz-map" aria-label="放大迷宫地图" aria-expanded="false"><canvas width="420" height="420"></canvas></button>
      <div class="mz-pad" aria-label="方向键">${['上','左','右','下'].map((dir,i) =>
        `<button aria-label="向${dir}走" data-dir="${i}">${arrowIcon}</button>`).join('')}</div>
      <div class="mz-guide">
        <div role="status"></div>
        <button class="mz-next"></button>
      </div>
      <div class="mz-win" hidden>
        <div>${starIcon}<strong>走出魔法迷宫啦！</strong><p>100 个汉字，全部读对！</p>
        <button class="mz-again">再玩一次</button><button class="mz-home">返回</button></div>
      </div>`;
    const $ = selector => dialog.querySelector(selector);
    const canvas = $('.mz-world'), map = $('.mz-map'), hint = $('.mz-hint'), next = $('.mz-next');
    const painter = window.createMazePainter(canvas, size, start);
    const readings = dictionary();
    let state, maze, trail, step, held, busy, burst, won, help = false, session = 0, frame;
    let paused=false, auto=false, remaining=[];
    const pending = () => maze.gates[state.passed] ?? maze.exit;
    const play = () => dialog.open && !busy && !won && !paused;
    function save() {
      try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* 仅保留本次进度 */ }
    }
    function render(now = performance.now()) {
      if (!dialog.open) return;
      const t = step ? Math.min(1,Math.max(0,(now - step.time) / 175)) : 0;
      const x = X(state.cell) + (step ? (X(step.to) - X(state.cell)) * t : 0);
      const y = Y(state.cell) + (step ? (Y(step.to) - Y(state.cell)) * t : 0);
      painter.paint(maze,state,x,y,Math.sin(t*Math.PI),help ? trail : [],burst,now);
    }
    function refresh() {
      trail = route(maze.road,state.cell,pending());
      $('.mz-score b').textContent = `${state.passed} / ${total}`;
      $('.mz-score i').style.setProperty('--earned',`${state.passed}%`);
      const word = state.words[state.passed];
      $('.mz-guide [role=status]').textContent = paused ? '休息一下，说“继续”再出发！' : state.misses
        ? `再试试！已读错 ${state.misses} / 5 次` : !word ? '找到星星门就到终点啦！'
        : trail.length === 1 ? '说“去读”，大声读出来吧！' : '说方向，或说“去读”“自动走”';
      next.textContent = paused ? '继续' : word ? `${trail.length === 1 ? '读一读' : '去读'}「${word.char}」` : '去出口';
      drawMap($('.mz-map canvas'),maze,state,help ? trail : []);
      render();
    }
    function zoom(on) {
      map.setAttribute('aria-expanded', String(on));
      map.setAttribute('aria-label', on ? '收起迷宫地图' : '放大迷宫地图');
    }
    function begin(s) {
      session++;
      cancelAnimationFrame(frame);
      state = s;
      maze = carve(s.seed);
      step = held = burst = null;
      paused = auto = false;
      remaining=[];
      delete dialog.dataset.mode;
      busy = false;
      won = state.cell === maze.exit;
      $('.mz-win').hidden = !won;
      zoom(false);
      save();
      refresh();
    }
    function open() {
      if (dialog.open) return;
      dialog.showModal();
      begin(state?.misses >= 5 ? fresh(readings) : state || restore(readings));
      syncMusic();
      canvas.focus({preventScroll:true});
    }
    dialog.onclose = () => {
      if (dialog.open) return;
      session++;
      cancelAnimationFrame(frame);
      held = step = null;
      delete dialog.dataset.mode;
      leave();
    };
    $('.mz-back').onclick = $('.mz-home').onclick = () => dialog.close();
    $('.mz-again').onclick = () => { begin(fresh(readings)); canvas.focus(); };
    map.onclick = () => zoom(map.getAttribute('aria-expanded') !== 'true');
    hint.onclick = () => {
      if (!play()) return;
      help = !help;
      hint.setAttribute('aria-pressed',String(help));
      sound(help ? [659,988] : [659,494]);
      refresh();
    };
    window.addEventListener('resize',() => { if (dialog.open && state) render(); });

    function walk(steps) {
      if (!play() || step || !steps.length) return;
      zoom(false);
      const to = steps.shift();
      if (!maze.road[to]) return;
      if (to === maze.gates[state.passed]) {
        challenge(to);
        return;
      }
      step = {to, steps, time:performance.now()};
      function tick(now) {
        if (!dialog.open) return;
        if (now - step.time < 175) {
          render(now);
          frame = requestAnimationFrame(tick);
          return;
        }
        state.cell = to;
        step = null;
        save();
        refresh();
        if (to === maze.exit) {
          won = true;
          $('.mz-win').hidden = false;
          $('.mz-again').focus();
          sound([523,659,784,1047,1319]);
        } else if (trail.length===1 && state.passed<total) challenge(pending());
        else if (held) walk([state.cell + held]);
        else if (auto && !steps.length) walk(trail.slice());
        else walk(steps);
      }
      frame = requestAnimationFrame(tick);
    }
    async function challenge(cell) {
      const run = session, current = () => run === session && dialog.open;
      held = null;
      busy = true;
      try {
        // 只有明确判错才重录并扣一次。取消、切后台、录音不可用都不扣分、不重开。
        while (current()) {
          const result = await check({...state.words[state.passed]});
          if (!current()) return;
          if (result!==true) {
            if (result!==false) { auto=false; return; }
            state.misses++;
            save();
            refresh();
            if (state.misses<5) continue;
            $('.mz-guide [role=status]').textContent = '游戏失败了，重新来！';
            await announce('fail');
            if (current()) begin(fresh(readings));
            return;
          }
          explode();
          burst = {cell, time:performance.now(), misses:state.misses};
          state.passed++;
          state.misses = 0;
          save();
          refresh();
          const sparkle = now => {
            if (!current()) return;
            if (now - burst.time < 560) {
              render(now);
              frame = requestAnimationFrame(sparkle);
            } else {
              busy = false;
              burst = null;
              walk([cell]);
            }
          };
          frame = requestAnimationFrame(sparkle);
          return;
        }
      } finally {
        if (current() && !burst) busy = false;
      }
    }
    function pause(on) {
      paused=on;
      held=null;
      if (on) {
        remaining=step ? [step.to,...step.steps] : [];
        cancelAnimationFrame(frame);
        step=null;
        dialog.dataset.mode='paused';
      } else delete dialog.dataset.mode;
      syncMusic();
      refresh();
      if (!on) walk(remaining);
    }
    next.onclick = () => paused ? pause(false) : walk(trail.slice());
    canvas.onclick = e => {
      if (!play() || step) return;
      if (map.getAttribute('aria-expanded') === 'true') return zoom(false);
      const cell = painter.hit(e.offsetX,e.offsetY);
      walk(route(maze.road,state.cell,cell));
    };
    function press(i) {
      if (!play()) return;
      held = directions[i];
      walk([state.cell + held]);
    }
    dialog.addEventListener('keydown', e => {
      const i = arrows.indexOf(e.key);
      if (i >= 0) {
        e.preventDefault();
        if (!e.repeat) press(i);
      } else if (e.key === 'Enter' && e.target === canvas && !e.repeat) {
        e.preventDefault();
        next.click();
      }
    });
    dialog.addEventListener('keyup', e => { if (directions[arrows.indexOf(e.key)] === held) held = null; });
    window.addEventListener('blur', () => { held = null; });
    for (const button of dialog.querySelectorAll('[data-dir]')) {
      button.onpointerdown = e => {
        button.setPointerCapture(e.pointerId);
        press(+button.dataset.dir);
      };
      button.onlostpointercapture = () => { held = null; };
      button.onclick = e => { if (!e.detail) walk([state.cell + directions[button.dataset.dir]]); };
    }
    function command(cmd) {
      if (cmd.back) dialog.close();
      else if (won && cmd.replay) $('.mz-again').click();
      else if (cmd.pause && play()) pause(true);
      else if (cmd.resume && paused) pause(false);
      else if (!play()) return false;
      else if (/^(?:提示|提示路线|显示路线|隐藏路线)$/.test(cmd.name)) hint.click();
      else if (/^(?:地图|放大地图|收起地图)$/.test(cmd.name)) map.click();
      else if (cmd.direction && !step) {
        auto=false;
        const i=['up','left','right','down'].indexOf(cmd.direction);
        walk([state.cell+directions[i]]);
      }
      else if (/^(?:自动走|自动前进|自动闯关)$/.test(cmd.name)) {
        auto=true;
        walk(trail.slice());
      }
      else if (cmd.resume || /^(?:去读|去读字|读一读|跟读|下一个字?|去出口|出发|前进|开始)$/.test(cmd.name) ||
          (state.passed<total && (cmd.name===`去读${state.words[state.passed].char}` || cmd.match([state.words[state.passed].char])===0))) {
        next.click();
      } else return false;
      return true;
    }
    const context=()=>({scene:paused?'汉字迷宫暂停':'魔法汉字迷宫',target:state.words[state.passed]?.char || '出口'});
    return {open,command,context};
  };

  function drawMap(canvas,maze,state,trail) {
    const c = canvas.getContext('2d');
    c.clearRect(0,0,420,420);
    c.fillStyle = '#a7c4fa';
    maze.road.forEach((v,i) => { if (v) c.fillRect(X(i)*12,Y(i)*12,13,13); });
    c.fillStyle = '#ffe05b';
    for (const i of trail) c.fillRect(X(i)*12,Y(i)*12,13,13);
    for (const [i,color] of [[maze.exit,'#ffbd29'],[state.cell,'#ff4379']]) {
      c.strokeStyle = '#fff';
      c.lineWidth = 6;
      c.fillStyle = color;
      c.beginPath();
      c.arc(X(i)*12+6,Y(i)*12+6,16,0,2*Math.PI);
      c.fill();
      c.stroke();
    }
  }
})();
