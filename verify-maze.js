// node verify-maze.js：验证迷宫可走通、每个字都必须经过，且存档种子能重建原路。
'use strict';
const assert=require('node:assert/strict');
global.window={};
require('./data.js');
require('./game-data-adapter.js');
require('./game-core.js');
require('./snake-voice.js');
global.Craft=window.Craft;
const {carve,route,dictionary,fresh,start,size}=require('./maze.js');
const readings=dictionary();
assert.equal(readings.size,425);
for(let seed=0;seed<200;seed++){
  const {road,gates,exit}=carve(seed);
  assert.deepEqual(carve(seed),{road,gates,exit});
  const path=route(road,start,exit);
  assert.equal(path.at(-1),exit);
  assert.equal(gates.length,100);
  assert.equal(new Set(gates).size,100);
  assert(!gates.includes(start) && !gates.includes(exit));
  assert.deepEqual(path.filter(cell=>gates.includes(cell)),gates);
  let last=start;
  for(const cell of path){
    assert.equal(road[cell],1);
    assert([1,size].includes(Math.abs(cell-last)));
    assert(Math.abs(cell%size-last%size)<=1);
    last=cell;
  }
  // 每张地图轮换检查一个路障，封住后不能从别的岔道绕过。
  road[gates[seed%100]]=0;
  assert.deepEqual(route(road,start,exit),[]);
  const s=fresh(readings);
  assert.equal(new Set(s.words.map(w=>w.char)).size,100);
  for(const {char,pinyin} of s.words){
    assert(readings.get(char).has(pinyin));
    assert(window.snakeVoiceClips[pinyin]);
  }
}
console.log('通过：200 张迷宫、100 个不同路障、字库拼音、存档复原及出口连通性。');
