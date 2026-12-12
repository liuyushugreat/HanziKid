// 原句本身是稳定的 ID，调整分组、插入新句子都不会改变已有进度。
window.readCraftSentences = function (groups) {
  const sentences = new Map();
  for (const group of Array.isArray(groups) ? groups : []) {
    if (!group?.name || !Array.isArray(group.items)) {
      console.warn('跳过无效识字分组', group);
      continue;
    }
    for (const item of group.items) {
      const text = typeof item?.t === 'string' ? item.t : '';
      const pinyin = typeof item?.p === 'string' ? item.p.trim().split(/\s+/) : [];
      const chars = [], punctuation = [''];
      for (const ch of text) {
        if (/\p{Script=Han}/u.test(ch)) {
          chars.push(ch);
          punctuation.push('');
        } else punctuation[chars.length] += ch;
      }
      if (!chars.length || chars.length !== pinyin.length ||
          pinyin.some(p => !/^[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+$/iu.test(p))) {
        console.warn(`跳过「${group.name}」中的无效句子：${chars.length} 字 / ${pinyin.length} 个拼音`, item);
        continue;
      }
      sentences.set(text, {id: text, text, chars, punctuation, pinyin, source: item, group});
    }
  }
  return sentences;
};
