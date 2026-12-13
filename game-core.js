window.Craft = (() => {
  'use strict';
  const key = 'hanzikid-voxel-game-v1';
  const rules = {
    version: 1, hunger: 50, maxHunger: 100, restore: 20, ordinary: 1,
    rare: .25, epic: .05, guarantee: 5, rewardRepeats: true,
    sunlightThreshold: 10, charges: 3, milestones: [5, 10, 20, 30],
    stages: [
      {min: 0, name: '青草平原', unlock: '草地和积木'},
      {min: 5, name: '森林木屋', unlock: '苹果树、木屋和小猫', pet: '小猫'},
      {min: 10, name: '溪流山谷', unlock: '山谷、溪流和小狗', pet: '小狗'},
      {min: 20, name: '水晶矿洞', unlock: '水晶矿洞和小兔', pet: '小兔'},
      {min: 40, name: '彩虹天空城', unlock: '彩虹、城堡和熊猫', pet: '熊猫'}
    ],
    powers: ['磁力吸附', '回声之耳', '影子提示', '拼音之光', '伙伴帮助'],
    blocks: ['草地砖', '木头砖', '石头砖', '星星砖', '彩虹砖', '月光砖', '钻石砖', '太阳砖', '神秘晶石'],
    columns: 9, rows: 5, height: 6, dragonSunlight: 10, raceSize: 5, snakeSize: 10, examSize: 5
  };
  const pick = items => items[Math.floor(Math.random() * items.length)];
  const stage = state => rules.stages.filter(x => x.min <= state.completed.length).length - 1;
  const active = state => state.round && !state.round.reward;
  const level = state => rules.stages[stage(state)];
  function pets(state) {
    const unlocked = rules.stages.slice(1, stage(state) + 1).map(x => x.pet);
    if (state.sunlight >= rules.dragonSunlight) unlocked.push('小龙');
    return unlocked;
  }
  const sentences = window.readCraftSentences(window.SENTENCE_GROUPS);
  const target = state => sentences.get(state.round.sentence);
  // 用原句里的读音做图纸钥匙，优先推荐最短的相关句子。存档用汉字而非图纸序号。
  const plans = [
    ['家','红顶小屋','小屋冒出爱心啦！'], ['树','苹果树','苹果大丰收！'],
    ['风','风车','风车转得好快！'], ['水','喷泉','水花跳起来啦！'],
    ['车','小赛车','赛车发动啦！'], ['花','向日葵花','花儿长高啦！'],
    ['灯','路灯','金色的灯光亮起来啦！'], ['船','帆船','小船乘风破浪！'],
    ['雪','雪人','下雪啦！'], ['虹','彩虹门','彩虹在闪光！'],
    ['飞','飞行火箭','火箭升空啦！'], ['楼','城楼','城楼放烟花啦！']
  ].map(([key,name,action])=>{
    const lessons=[...sentences.values()].filter(s=>s.chars.includes(key)).sort((a,b)=>a.chars.length-b.chars.length);
    const first=lessons[0];
    return {key,name,action,lesson:first?.id,py:first?.pinyin[first.chars.indexOf(key)]};
  });
  const planFor = key => plans.find(p=>p.key===key);
  const unlocked = (state,key) => Boolean(planFor(key)) && state.completed.some(id=>id.includes(key));
  function requestPlan(state,key) {
    const plan=planFor(key);
    if (examDue(state) || !plan?.lesson || unlocked(state,key)) return false;
    if (active(state) && target(state).chars.includes(key)) {
      state.nextPlan=null;
      state.round.wish=key;
      return true;
    }
    state.nextPlan=key;
    if (state.snake.pending || state.race.pending) return true;
    // 不丢掉孩子拼到一半的句子，也不重复发阳光。
    if (active(state) && !state.round.credited.some(Boolean)) state.round=null;
    start(state);
    return true;
  }

  function start(state) {
    if (examDue(state) || active(state) || !sentences.size) return;
    const done = new Set(state.completed);
    const all = [...sentences.values()];
    let pool = all.filter(s => !done.has(s.id));
    if (!pool.length) pool = all.filter(s => s.id !== state.round?.sentence);
    if (!pool.length) pool = all;
    const limit = done.size < 2 ? 6 : done.size < 16 ? 8 : done.size < 40 ? 10 : Infinity;
    const short = pool.filter(s => s.chars.length <= limit);
    const wish=state.nextPlan;
    const sentence = sentences.get(planFor(wish)?.lesson) || pick(short.length ? short : pool);
    state.nextPlan=null;
    // 方块的实例编号是它在原句里的索引；重复字也各有独立编号。
    const order = sentence.chars.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order.every((id, i) => sentence.chars[id] === sentence.chars[i])) order.push(order.shift());
    state.round = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, sentence: sentence.id,
      order, slots: order.map(() => null), credited: order.map(() => false), reward: null, wish
    };
  }

  const newRace = () => ({
    unit: 'sentence', fuel: [], fuelPinyin: [], letters: [], pinyin: [], prize: null, pending: false
  });
  function collectSentence(race, {chars,pinyin}) {
    // 每个完整句子贡献一个字，尽量让五个舱位用上不同的字。
    const i = Math.max(0,chars.findIndex(ch => !race.fuel.includes(ch)));
    race.fuel.push(chars[i]);
    race.fuelPinyin.push(pinyin[i]);
    if (race.fuel.length === rules.raceSize) {
      race.letters = race.fuel;
      race.pinyin = race.fuelPinyin;
      race.fuel = [];
      race.fuelPinyin = [];
      race.pending = true;
      race.prize = null;
    }
  }
  // 干扰字只能选已学过的字。按字库里所有读音排除同音字、多音字的歧义。
  const readings = new Map();
  for (const s of sentences.values()) s.chars.forEach((ch,i)=>{
    if (!readings.has(ch)) readings.set(ch,new Set());
    readings.get(ch).add(s.pinyin[i]);
  });
  function raceQuestions(state) {
    const learned = new Set(state.race.letters);
    for (const id of state.completed) {
      sentences.get(id)?.chars.forEach(ch=>learned.add(ch));
    }
    return state.race.letters.map((char,i)=>{
      const pinyin=state.race.pinyin[i];
      const pool=[...learned].filter(ch=>ch!==char && !readings.get(ch)?.has(pinyin));
      const choices=[char];
      while (choices.length<3 && pool.length) {
        choices.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
      }
      for (let k=choices.length-1;k>0;k--) {
        const j=Math.floor(Math.random()*(k+1));
        [choices[k],choices[j]]=[choices[j],choices[k]];
      }
      return {char,pinyin,choices};
    });
  }
  // 单独记下这十次完成的原句。学完全部语料后的复习也计数，不用去重后的总句数取模。
  function newSnake(history=[]) {
    const end=history.length-history.length%rules.snakeSize;
    return {
      queue:history.slice(end), batch:history.slice(Math.max(0,end-rules.snakeSize),end),
      pending:false, prize:null
    };
  }
  function collectSnake(state) {
    const snake=state.snake;
    snake.pending=false;
    snake.queue.push(state.round.sentence);
    if (snake.queue.length!==rules.snakeSize) return;
    snake.batch=snake.queue;
    snake.queue=[];
    snake.prize=null;
    snake.pending=true;
    // 同时解锁的飞车仍可手动进入，避免连续弹两局。
    state.race.pending=false;
  }
  function snakeMenu(state) {
    return reviewWords(state.snake.batch,6);
  }
  function distinctReading(menu,item) {
    return !menu.some(q=>q.char===item.char || readings.get(q.char).has(item.pinyin) ||
      readings.get(item.char).has(q.pinyin));
  }
  function reviewWords(ids,limit) {
    const pool=[];
    for (const id of ids) {
      const sentence=sentences.get(id);
      sentence?.chars.forEach((char,i)=>pool.push({char,pinyin:sentence.pinyin[i]}));
    }
    const menu=[];
    while (pool.length && menu.length<limit) {
      const item=pool.splice(Math.floor(Math.random()*pool.length),1)[0];
      // 任选一块作为目标时，盘面上都只能有一个正确答案。
      if (distinctReading(menu,item)) menu.push(item);
    }
    return menu;
  }
  // 每两句的考试和建造前的考试共用一道门。建造不改变下一次两句复习的进度。
  function newExam(history=[]) {
    return {first:history.length%2 ? history.at(-1) : null,gate:null};
  }
  function examDue(state) {
    return Boolean(state.exam.gate?.words.length);
  }
  function queueExam(state,to='learn',key=null,ids=state.completed) {
    let gate=state.exam.gate;
    if (!gate) gate=state.exam.gate={words:[],score:0,to,key};
    // 同时点了建造和触发复习时只考一场，不刷新题目和已取得的星星。
    if (to!=='learn') Object.assign(gate,{to,key});
    if (!gate.words.length) {
      gate.words=reviewWords(ids,rules.examSize);
      if (gate.words.length<rules.examSize) gate.words=reviewWords(state.completed,rules.examSize);
    }
    return gate;
  }
  function collectExam(state) {
    const exam=state.exam,id=state.round.sentence;
    if (exam.first!==null) {
      queueExam(state,'learn',null,[exam.first,id]);
      exam.first=null;
    } else {
      exam.first=id;
      // 第一次拼句前点了建造：等有了已学字再出题。
      if (exam.gate) queueExam(state);
    }
  }
  function hitMole(state,char) {
    const gate=state.exam.gate;
    if (!gate || gate.score>=gate.words.length || gate.words[gate.score].char!==char) return false;
    gate.score++;
    return true;
  }
  function finishExam(state) {
    const gate=state.exam.gate;
    if (!examDue(state) || gate.score!==gate.words.length) return null;
    state.exam.gate=null;
    return {to:gate.to,key:gate.key};
  }
  function finishSnake(state) {
    const snake=state.snake;
    if (snake.batch.length!==rules.snakeSize || snake.prize!==null) return null;
    snake.prize=pick([6,7,8]);
    snake.pending=false;
    state.inventory[snake.prize]++;
    return snake.prize;
  }
  function fresh() {
    const state = {
      version: rules.version, completed: [], hunger: rules.hunger, sunlight: 0, growth: 0,
      power: null, inventory: rules.blocks.map(() => 0), misses: 0, claimed: [],
      music: true, sound: true, speech: true, pet: null,
      land: Array.from({length:rules.columns*rules.rows},()=>[]), lit:[], nextPlan:null,
      round: null, lastSettled: null, race: newRace(), snake: newSnake(), exam:newExam()
    };
    start(state);
    return state;
  }

  function drawBlock(state) {
    const roll = Math.random();
    const tier = roll < rules.epic ? 2 : roll < rules.epic + rules.rare || state.misses >= rules.guarantee ? 1 : 0;
    state.misses = tier ? 0 : state.misses + 1;
    return 3 * tier + pick([0, 1, 2]);
  }

  // 与最后一次有效放置同步结算。存档中任务和奖励一起写入，动画不负责发奖。
  function settle(state) {
    const round = state.round;
    if (!active(state) || state.lastSettled === round.id || round.slots.includes(null)) return;
    const first = !state.completed.includes(round.sentence);
    const before = stage(state);
    state.lastSettled = round.id;
    const reward = round.reward = {blocks: [], milestone: false, newStage: false, power: null};
    collectSentence(state.race, target(state));
    collectSnake(state);
    reward.plans=plans.filter(p=>round.sentence.includes(p.key) && !unlocked(state,p.key)).map(p=>p.key);
    // 同一句可能解锁多张图纸，先展示孩子主动选的那张。
    const wishIndex=reward.plans.indexOf(round.wish);
    if (wishIndex>0) reward.plans.unshift(...reward.plans.splice(wishIndex,1));
    if (first) state.completed.push(round.sentence);
    collectExam(state);
    if (first || rules.rewardRepeats) {
      state.hunger = Math.min(rules.maxHunger, state.hunger + rules.restore);
      for (let i = 0; i < rules.ordinary; i++) reward.blocks.push(pick([0, 1, 2]));
      reward.blocks.push(drawBlock(state));
      for (const block of reward.blocks) state.inventory[block]++;
      if (!state.power) {
        reward.power = pick(rules.powers);
        state.power = {name: reward.power, charges: rules.charges};
      }
    }
    const count = state.completed.length;
    if (first && rules.milestones.includes(count) && !state.claimed.includes(count)) {
      state.claimed.push(count);
      reward.milestone = true;
    }
    reward.newStage = stage(state) > before;
    if (reward.newStage) state.pet = level(state).pet;
  }

  // slot=null 代表主动退回托盘。匹配通过之前绝不修改已放好的格子。
  function move(state, id, slot) {
    if (examDue(state) || !active(state)) return false;
    const {slots, credited, order} = state.round;
    const {chars} = target(state);
    const from = slots.indexOf(id);
    if (!order.includes(id) || slot === from ||
        (slot === null ? from < 0 : !order.includes(slot) || chars[slot] !== chars[id])) return false;
    if (from >= 0) slots[from] = slot === null ? null : slots[slot];
    if (slot !== null) {
      slots[slot] = id;
      if (!credited[slot]) {
        credited[slot] = true;
        if (++state.growth >= rules.sunlightThreshold) {
          state.growth -= rules.sunlightThreshold;
          state.sunlight++;
          if (state.sunlight === rules.dragonSunlight) state.pet = '小龙';
        }
      }
      settle(state);
    }
    return true;
  }

  function finishRace(state) {
    const race = state.race;
    if (race.letters.length !== rules.raceSize || race.prize !== null) return null;
    race.pending = false;
    race.prize = pick([3,4,5]);
    state.inventory[race.prize]++;
    return race.prize;
  }

  function usePower(state) {
    if (examDue(state) || !active(state) || !state.power) return;
    const {name} = state.power;
    if (--state.power.charges === 0) state.power = null;
    return name;
  }

  const count = v => Number.isSafeInteger(v) && v >= 0;
  const blockId = v => count(v) && v < rules.blocks.length;
  // 每层记下实际花费的材料。图纸用库存最多的普通砖，不自动扣稀有砖。
  const basicBrick = state => [0,1,2].sort((a,b)=>state.inventory[b]-state.inventory[a]).find(i=>state.inventory[i]>0);
  function build(state,cell,id,key=null) {
    const pile=state.land[cell];
    if (examDue(state) || !count(cell) || !pile) return false;
    if (id===null) {
      if (!pile.length) return false;
      state.inventory[pile.pop().id]++;
    } else {
      if (!blockId(id) || !state.inventory[id] || pile.length>=rules.height || pile.at(-1)?.key ||
        (key!==null && (id>2 || !unlocked(state,key)))) return false;
      pile.push({id,key});
      state.inventory[id]--;
    }
    return true;
  }
  function homeQuestion(state,cell) {
    const item=state.land[cell]?.at(-1);
    if (!item) return null;
    const pool=new Map();
    for (const id of state.completed) {
      const line=sentences.get(id);
      line?.chars.forEach((ch,i)=>pool.set(ch,line.pinyin[i]));
    }
    const char=item.key || pick([...pool.keys()]);
    const pinyin=planFor(item.key)?.py || pool.get(char);
    if (!pinyin) return null;
    const others=[...pool.keys()].filter(ch=>ch!==char && !readings.get(ch).has(pinyin));
    const choices=[char];
    while (others.length && choices.length<3) {
      const other=others.splice(Math.floor(Math.random()*others.length),1)[0];
      choices.splice(Math.floor(Math.random()*(choices.length+1)),0,other);
    }
    return {cell,char,pinyin,choices};
  }
  function lightPlan(state,cell,char) {
    if (state.land[cell]?.at(-1)?.key!==char || !unlocked(state,char) || state.lit.includes(char)) return false;
    state.lit.push(char);
    state.inventory[3]++;
    return true;
  }
  function check(condition) {
    if (!condition) throw new Error('存档内容不完整');
  }
  function restore(raw) {
    const s = JSON.parse(raw);
    if (s?.version !== rules.version) throw new Error('存档版本不匹配');
    check([s.completed, s.inventory, s.claimed, s.land].every(Array.isArray));
    check(s.completed.every(id => typeof id === 'string') && new Set(s.completed).size === s.completed.length);
    check([s.hunger, s.sunlight, s.growth, s.misses].every(count) &&
      s.hunger <= rules.maxHunger && s.growth < rules.sunlightThreshold && s.misses <= rules.guarantee);
    check(s.inventory.length === rules.blocks.length && s.inventory.every(count));
    check(s.land.length === rules.columns * rules.rows);
    if (s.land.every(v=>v===null || blockId(v))) {
      s.land=s.land.map(id=>id===null?[]:[{id,key:null}]);
    }
    if (s.lit===undefined) s.lit=[];
    if (s.nextPlan===undefined) s.nextPlan=null;
    check(s.land.every(pile=>Array.isArray(pile) && pile.length<=rules.height &&
      pile.every((v,i)=>blockId(v?.id) && (v.key===null ||
        (i===pile.length-1 && v.id<3 && unlocked(s,v.key))))));
    check(Array.isArray(s.lit) && new Set(s.lit).size===s.lit.length && s.lit.every(key=>unlocked(s,key)));
    check(s.nextPlan===null || planFor(s.nextPlan));
    check(s.claimed.every(n => rules.milestones.includes(n) && n <= s.completed.length) &&
      new Set(s.claimed).size === s.claimed.length);
    if (s.music === undefined) s.music = true; // 兼容没有音乐开关的 V1 存档
    check(typeof s.music === 'boolean' && typeof s.sound === 'boolean' && typeof s.speech === 'boolean');
    const legacyRace = s.race?.unit === undefined;
    if (s.race === undefined) s.race = newRace();
    if (s.race.pending === undefined) s.race.pending = false;
    const {fuel,letters,prize,pending} = s.race;
    const hanzi = list => Array.isArray(list) && list.every(ch => typeof ch === 'string' && /^\p{Script=Han}$/u.test(ch));
    check(hanzi(fuel) && fuel.length < rules.raceSize && hanzi(letters) &&
      (letters.length === 0 || letters.length === rules.raceSize) &&
      (prize === null || (letters.length && [3,4,5].includes(prize))) &&
      typeof pending === 'boolean' && (!pending || (letters.length && prize===null)));
    if (legacyRace) {
      // 旧版按字计数：保留已解锁的飞车和奖品，取消旧弹窗，按已完成句子恢复本组进度。
      s.race = {...newRace(), letters, prize};
      const remainder = s.completed.length % rules.raceSize;
      for (const id of s.completed.slice(s.completed.length - remainder)) {
        const sentence = sentences.get(id);
        if (sentence) collectSentence(s.race, sentence);
      }
    }
    check(s.race.unit === 'sentence');
    if (s.snake===undefined) {
      s.snake=newSnake(s.completed);
      if (s.race.pending && s.snake.batch.length && !s.snake.queue.length) {
        s.snake.pending=true;
        s.race.pending=false;
      }
    }
    const {queue,batch,prize:snakePrize,pending:snakePending}=s.snake;
    check(Array.isArray(queue) && queue.length<rules.snakeSize && Array.isArray(batch) &&
      (!batch.length || batch.length===rules.snakeSize) &&
      [...queue,...batch].every(id=>s.completed.includes(id)) &&
      (snakePrize===null || (batch.length && [6,7,8].includes(snakePrize))) &&
      typeof snakePending==='boolean' && (!snakePending || (batch.length && !queue.length && snakePrize===null && !s.race.pending)));
    if (batch.length && !batch.some(id=>sentences.has(id))) s.snake=newSnake(queue);
    if (s.exam===undefined) s.exam=newExam(s.snake.queue);
    const {first,gate}=s.exam;
    check(first===null || s.completed.includes(first));
    if (gate!==null) {
      const {to,key,words,score}=gate;
      check(['learn','home','plans'].includes(to) && (key===null || (to==='plans' && unlocked(s,key))));
      check(Array.isArray(words) && count(score) && score<=words.length);
      check(words.length===rules.examSize || (!words.length && to!=='learn' && !s.completed.length));
      check(words.every((item,i)=>s.completed.some(id=>{
        const line=sentences.get(id);
        return line?.chars.some((ch,k)=>ch===item.char && line.pinyin[k]===item.pinyin);
      }) && distinctReading(words.slice(0,i),item)));
    }
    // 未记录原句读音的旧存档优先从已完成的句子恢复；不清空学习和建造进度。
    const learnedReadings = new Map();
    for (const id of s.completed) {
      const sentence=sentences.get(id);
      sentence?.chars.forEach((ch,i)=>learnedReadings.set(ch,sentence.pinyin[i]));
    }
    for (const [key,chars] of [['fuelPinyin',s.race.fuel],['pinyin',s.race.letters]]) {
      const saved = s.race[key];
      s.race[key]=chars.map((ch,i)=>{
        const known=readings.get(ch);
        return known?.has(saved?.[i]) ? saved[i] : learnedReadings.get(ch) || known?.values().next().value || '';
      });
    }
    check(s.pet == null || pets(s).includes(s.pet));
    check(s.power === null || (rules.powers.includes(s.power.name) && count(s.power.charges) &&
      s.power.charges > 0 && s.power.charges <= rules.charges));
    const r = s.round;
    check(typeof r?.id === 'string' && typeof r.sentence === 'string');
    if (r.wish===undefined) r.wish=null;
    check(r.wish===null || (planFor(r.wish) && r.sentence.includes(r.wish)));
    if (!sentences.has(r.sentence)) {
      s.round = null;
      s.exam.gate=null;
      start(s);
      return s;
    }
    const {chars} = target(s);
    check([r.order, r.slots, r.credited].every(a => Array.isArray(a) && a.length === chars.length));
    check(new Set(r.order).size === chars.length && r.order.every(v => count(v) && v < chars.length));
    const used = r.slots.filter(id => id !== null);
    check(new Set(used).size === used.length && r.credited.every(v => typeof v === 'boolean'));
    check(r.slots.every((id, i) => id === null || (r.credited[i] && r.order.includes(id) && chars[i] === chars[id])));
    if (used.length === chars.length) {
      if (r.reward) {
        if (r.reward.plans===undefined) r.reward.plans=[];
        check(Array.isArray(r.reward.plans) && r.reward.plans.every(key=>unlocked(s,key)));
      }
      check(r.id === s.lastSettled && s.completed.includes(r.sentence) &&
        Array.isArray(r.reward?.blocks) && r.reward.blocks.every(blockId) &&
        (r.reward.power === null || rules.powers.includes(r.reward.power)));
    } else check(r.reward === null && r.id !== s.lastSettled);
    return s;
  }
  return {key, rules, sentences, target, start, fresh, restore, move, raceQuestions, finishRace,
    snakeMenu, finishSnake, usePower, build, stage, level, pets, active,
    plans, planFor, unlocked, requestPlan, basicBrick, homeQuestion, lightPlan,
    examDue, queueExam, hitMole, finishExam};
})();
