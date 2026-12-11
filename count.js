const fs = require('fs');
global.window = {};
eval(fs.readFileSync('data.js', 'utf8'));
const groups = window.SENTENCE_GROUPS;

let total = 0;
const freq = new Map();
for (const g of groups) {
  for (const it of g.items) {
    const chars = it.t.replace(/[^\u4e00-\u9fa5]/g, '');
    total += chars.length;
    for (const ch of chars) freq.set(ch, (freq.get(ch) || 0) + 1);
  }
}
const unique = [...freq.keys()];
const uniqueSorted = unique.slice().sort((a, b) => (freq.get(b) - freq.get(a)) || a.localeCompare(b, 'zh'));
console.log('总汉字数(含重复):', total);
console.log('去重后不同汉字数:', unique.length);

// 按出现频率从高到低
const byFreq = uniqueSorted.map(ch => ch + '(' + freq.get(ch) + ')').join(' ');
console.log('\n按频率排序(字+次数):');
console.log(byFreq);

// 出现次数最多的前 30
console.log('\n最高频前30:');
console.log(uniqueSorted.slice(0, 30).map(ch => ch + '×' + freq.get(ch)).join(' '));
