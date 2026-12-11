const fs = require('fs');
global.window = {};
eval(fs.readFileSync('data.js', 'utf8'));
const groups = window.SENTENCE_GROUPS;
let total = 0, errors = [];
const seen = new Set();
for (const g of groups) {
  for (const it of g.items) {
    total++;
    if (seen.has(it.t)) errors.push(`重复句子: ${it.t}`);
    seen.add(it.t);
    const chars = it.t.replace(/[^\u4e00-\u9fa5]/g, '');
    const tokens = it.p.trim().split(/\s+/);
    if (chars.length !== tokens.length) {
      errors.push(`[${g.name}] ${it.t} => 汉字=${chars.length} 拼音=${tokens.length} | ${it.p}`);
    }
    for (let i = 0; i < tokens.length; i++) {
      if (!/^[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+$/.test(tokens[i])) {
        errors.push(`[${g.name}] 非法拼音 "${tokens[i]}" in: ${it.t}`);
      }
    }
  }
}
console.log('总句子数:', total);
console.log('错误数:', errors.length);
errors.forEach(e => console.log(' -', e));
