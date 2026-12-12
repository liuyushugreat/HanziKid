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
    columns: 9, rows: 5, dragonSunlight: 10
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

  function start(state) {
    if (active(state) || !sentences.size) return;
    const done = new Set(state.completed);
    const all = [...sentences.values()];
    let pool = all.filter(s => !done.has(s.id));
    if (!pool.length) pool = all.filter(s => s.id !== state.round?.sentence);
    if (!pool.length) pool = all;
    const limit = done.size < 2 ? 6 : done.size < 16 ? 8 : done.size < 40 ? 10 : Infinity;
    const short = pool.filter(s => s.chars.length <= limit);
    const sentence = pick(short.length ? short : pool);
    // 方块的实例编号是它在原句里的索引；重复字也各有独立编号。
    const order = sentence.chars.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order.every((id, i) => sentence.chars[id] === sentence.chars[i])) order.push(order.shift());
    state.round = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, sentence: sentence.id,
      order, slots: order.map(() => null), credited: order.map(() => false), reward: null
    };
  }

  function fresh() {
    const state = {
      version: rules.version, completed: [], hunger: rules.hunger, sunlight: 0, growth: 0,
      power: null, inventory: rules.blocks.map(() => 0), misses: 0, claimed: [],
      music: true, sound: true, speech: true, pet: null, land: Array(rules.columns * rules.rows).fill(null),
      round: null, lastSettled: null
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
    if (first) state.completed.push(round.sentence);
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
    if (!active(state)) return false;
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

  function usePower(state) {
    if (!active(state) || !state.power) return;
    const {name} = state.power;
    if (--state.power.charges === 0) state.power = null;
    return name;
  }

  function build(state, cell, block) {
    const old = state.land[cell];
    if (old === undefined || old === block || (block !== null && !(state.inventory[block] > 0))) return false;
    if (old !== null) state.inventory[old]++;
    if (block !== null) state.inventory[block]--;
    state.land[cell] = block;
    return true;
  }

  const count = v => Number.isSafeInteger(v) && v >= 0;
  const blockId = v => count(v) && v < rules.blocks.length;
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
    check(s.land.length === rules.columns * rules.rows && s.land.every(v => v === null || blockId(v)));
    check(s.claimed.every(n => rules.milestones.includes(n) && n <= s.completed.length) &&
      new Set(s.claimed).size === s.claimed.length);
    if (s.music === undefined) s.music = true; // 兼容没有音乐开关的 V1 存档
    check(typeof s.music === 'boolean' && typeof s.sound === 'boolean' && typeof s.speech === 'boolean');
    check(s.pet == null || pets(s).includes(s.pet));
    check(s.power === null || (rules.powers.includes(s.power.name) && count(s.power.charges) &&
      s.power.charges > 0 && s.power.charges <= rules.charges));
    const r = s.round;
    check(typeof r?.id === 'string' && typeof r.sentence === 'string');
    if (!sentences.has(r.sentence)) {
      s.round = null;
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
      check(r.id === s.lastSettled && s.completed.includes(r.sentence) &&
        Array.isArray(r.reward?.blocks) && r.reward.blocks.every(blockId) &&
        (r.reward.power === null || rules.powers.includes(r.reward.power)));
    } else check(r.reward === null && r.id !== s.lastSettled);
    return s;
  }
  return {key, rules, sentences, target, start, fresh, restore, move, usePower, build, stage, level, pets, active};
})();
