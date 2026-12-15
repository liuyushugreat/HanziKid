// 两个游戏共用出题规则，但不共用星星、错题或通关进度。
(() => {
  'use strict';
  const words = new Map();
  for (const s of window.readCraftSentences(window.SENTENCE_GROUPS).values()) {
    s.chars.forEach((char,i) => {
      if (!words.has(char)) words.set(char, new Map());
      const py = s.pinyin[i];
      if (!words.get(char).has(py)) words.get(char).set(py, {char,pinyin:py,text:s.text});
    });
  }
  const chars = [...words.keys()];
  const fresh = () => ({stage:0, due:0, misses:0, retry:false});
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  function create(saved) {
    const state = {turn:valid(saved?.turn)?saved.turn:0, cards:{}};
    for (const char of chars) {
      const card = saved?.cards?.[char];
      state.cards[char] = valid(card?.stage) && card.stage<=3 && valid(card.due) &&
        valid(card.misses) && typeof card.retry==='boolean' ? {...card} : fresh();
    }
    const card = ch => state.cards[ch];
    function totals() {
      const result = [0,0,0,0];
      for (const ch of chars) result[card(ch).stage]++;
      return result;
    }
    function weak() {
      return chars.filter(ch=>card(ch).misses && card(ch).stage<3)
        .sort((a,b)=>card(b).misses-card(a).misses);
    }
    // 按到期时间安排复习。每四回合留一个新字名额，反复许愿也无法挤掉整套字库。
    function next(hints='') {
      const unseen = chars.filter(ch=>!card(ch).stage && !card(ch).retry);
      const hinted = [...hints].find(ch=>unseen.includes(ch));
      const review = chars.filter(ch=>card(ch).stage && card(ch).stage<3 || card(ch).retry)
        .sort((a,b)=>card(a).due-card(b).due || card(b).misses-card(a).misses);
      if (review.length && (!unseen.length || (card(review[0]).due<=state.turn && state.turn%4!==0)))
        return review[0];
      if (unseen.length) return state.turn%4===3 ? unseen[0] : hinted || unseen[0];
      // 全部掌握后按最久未复习的顺序继续挑战。
      return chars.reduce((a,b)=>card(a).due<=card(b).due?a:b);
    }
    function item(ch) {
      const readings = [...words.get(ch).values()];
      const {stage,retry} = card(ch);
      // 首次优先有声调的读音；包含轻声、变调的字在复习时结合原句换读法。
      const strong = readings.find(w=>/[^a-zü]/.test(w.pinyin)) || readings[0];
      const word = stage===1 ? readings.at(-1) : strong;
      return {...word,stage,blind:stage>=2 && !retry, quiz:stage===1 && !retry};
    }
    function options(ch) {
      const choices = [ch];
      const pool = chars.filter(c=>![...words.get(ch).keys()].some(py=>words.get(c).has(py)));
      const known = pool.filter(c=>card(c).stage>0);
      const other = known.length>=3 ? known : pool;
      while (choices.length<4 && other.length) choices.push(other.splice(Math.floor(Math.random()*other.length),1)[0]);
      const index = Math.floor(Math.random()*choices.length);
      [choices[index],choices[0]] = [ch,choices[index]];
      return choices;
    }
    function miss(ch) {
      const c = card(ch);
      c.misses++;
      c.retry = true;
      c.stage = Math.min(2,c.stage);
    }
    function pass(ch) {
      const c = card(ch);
      // 求助或读错后的带读只算纠音，仍需隔题独立通过原来的挑战。
      if (!c.retry || c.stage===0) c.stage = Math.min(3,c.stage+1);
      c.due = ++state.turn + (c.retry ? 2 : [0,4,12,30][c.stage]);
      c.retry = false;
    }
    return {state,card,totals,weak,next,item,options,pass,miss};
  }
  window.AdventureCourse = {words,chars,create};
})();
