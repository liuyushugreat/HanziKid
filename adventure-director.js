// 只让本机模型选择故事和图纸零件，不直接显示模型原文，不给它修改进度的能力。
(() => {
  'use strict';
  const kinds = {城堡:'castle',火箭:'rocket',火车:'train',树屋:'tree',帆船:'ship',大桥:'bridge'};
  const themes = {恐龙:'dino',星空:'star',彩虹:'rainbow',海洋:'ocean',森林:'forest',冰雪:'ice'};
  const colors = {红色:'red',蓝色:'blue',绿色:'green',金色:'gold',紫色:'purple',粉色:'pink'};
  const materials = {
    城堡:'门家楼高盖房子大王红旗', 火箭:'飞上天星月亮高空升机', 火车:'车开快走跑停行坐路',
    树屋:'树木叶绿鸟爬家房子', 帆船:'船水海河风浪鱼游蓝', 大桥:'桥河水过路走左右手',
    恐龙:'大牙头脚尾巴蛋山', 星空:'星月夜天亮闪', 彩虹:'彩虹七颜色雨', 海洋:'浪花船鱼水蓝', 森林:'树花草叶鸟', 冰雪:'冬天雪人白'
  };
  const defaults = {kind:'城堡',theme:'恐龙',color:'绿色'};
  function plan(data,base=defaults) {
    const pick = (field,all) => Object.hasOwn(all,data?.[field]) ? data[field] : base[field];
    return {kind:pick('kind',kinds),theme:pick('theme',themes),color:pick('color',colors)};
  }
  function localPlan(text,base) {
    function find(fields,aliases) {
      const key = Object.keys(fields).find(k=>text.includes(k));
      return key || Object.keys(aliases).find(k=>aliases[k].test(text));
    }
    const kind = find(kinds,{城堡:/城|堡|宫殿/,火车:/列车|铁轨|高铁|动车/,火箭:/太空|宇宙|月球/,帆船:/船|航海/,大桥:/桥|过河/,树屋:/木屋|树上/});
    const theme = find(themes,{星空:/星|宇宙|太空/,冰雪:/冰|雪/,恐龙:/霸王龙|三角龙/,海洋:/海|鲸|鱼/,森林:/林|树林/});
    const color = Object.keys(colors).find(k=>text.includes(k[0]));
    return kind || theme || color ? plan({kind,theme,color},base) : null;
  }
  const name = p => p.color+p.theme+p.kind;
  const hints = p => materials[p.kind]+materials[p.theme]+p.color;
  const friends = '小恐龙 小兔子 小熊 小猫 小狗 小鸟 小鱼 小鸭 小马 小蜜蜂 小宇航员 小火车'.split(' ');
  const places = '彩虹桥 星星岛 甜甜森林 云朵城堡 海底花园 雪山 月亮船 花田'.split(' ');
  const treasures = '一颗会唱歌的星星 一棵糖果树 一朵会跳舞的花 一只迷路的小鸟 一本会飞的书 一架纸飞机 一颗彩虹蛋 一串金脚印'.split(' ');
  function localReply(text) {
    const rules = [
      ['复习',/复习|读错/],['自我介绍',/名字|你是谁/],['年龄',/几岁|多大/],['安慰',/难过|不开心|哭/],
      ['害怕',/害怕|好怕/],['生气',/生气/],['开心',/开心|快乐/],['困倦',/困|晚安/],['进化',/长大|进化/],
      ['饥饿',/饿/],['口味',/吃/],['飞行',/飞/],['唱歌',/唱歌/],['再见',/再见/],['感谢',/谢谢/],
      ['猜谜',/猜|谜/],['认字',/读|学|怎么念/],['造句',/造句/],['故事',/故事/],['探险',/探险|然后|继续|接着/],
      ['喜欢你',/喜欢你|爱你/],['问好',/你好|早上好/]
    ];
    return rules.find(([,re])=>re.test(text))?.[0] || '鼓励';
  }
  function story(data,text,last,word) {
    const pick = (list,value) => list.includes(value) ? value : list[Math.floor(Math.random()*list.length)];
    const friend = pick(friends,data?.friend || friends.find(x=>text.includes(x.slice(1))) || last?.friend);
    const place = pick(places,data?.place), treasure = pick(treasures,data?.treasure);
    // 模型有时会照抄上轮所有选项。让续讲在本地推进，保留故事主角和线索。
    if (last && ['故事','探险'].includes(last.reply) && /后来|接着|然后|继续|再讲|接下来|好呀|想知道/.test(text)) {
      const part = ((last.part || 0)+1)%3;
      const next = place===last.place ? places[(places.indexOf(place)+1)%places.length] : place;
      const line = [
        `${last.friend}在${next}发现了${treasure}。我们去看看吧！`,
        `${last.friend}追着一道彩虹，来到${next}。咦！大门上写着「${word.char}」，读一读能打开吗？`,
        `门开啦！${last.friend}找到了${last.treasure}，邀请你去${next}一起庆祝！`
      ][part];
      return {friend:last.friend,place:next,treasure:part?last.treasure:treasure,reply:'探险',part,line,action:part===2?'dance':'fly'};
    }
    const lines = {
      问好:'你好呀！我在等你一起玩呢。',自我介绍:'我是豆豆，一只靠汉字果长大的小龙！',喜欢你:'我也喜欢和你一起玩！送你一颗小爱心。',
      年龄:'我还是小龙宝宝呢，每次听你读字，我就长大一点。',饥饿:'咕噜咕噜！我的小肚子在等汉字果。',
      口味:'我爱吃脆脆的汉字果！你最喜欢吃什么？',飞行:`呼！我想带你飞到${place}，敢和我一起吗？`,
      进化:'读字喂我，攒够星星就能变身！点成长册看看吧。',开心:'耶！我开心得尾巴都翘起来啦！',
      鼓励:'我会陪你一起练习。想听故事，还是猜个谜？',安慰:'抱抱你。难过时也可以找爸爸妈妈说一说。我们慢慢来。',
      害怕:'我在呢。先深吸一口气，再慢慢吹出去。也可以请大人陪你。',
      生气:'我们一起吹三朵小云吧，呼，呼，呼！',困倦:'打个小哈欠，休息一下吧。我会在这里等你！',
      夸奖:'谢谢你夸我！你也有一双会找汉字的亮眼睛。',感谢:'不客气，好朋友就是要互相帮助！',再见:'再见啦，我会替你看好汉字果。',
      唱歌:'啦啦啦，小小汉字开朵花。跟我一起唱吧！',
      故事:`${friend}来到${place}，发现了${treasure}。想知道后来怎样了吗？`,
      探险:last ? `${last.friend}带着${last.treasure}，和我飞到${place}，又遇见了${friend}！` : `我们和${friend}出发，到${place}找${treasure}吧！`,
      猜谜:'白天不见，晚上眨眼，猜猜是什么？是天上的小星星！',
      认字:`看，「${word.char}」就藏在这句话里：${word.text}`,造句:`用「${word.char}」说一句：${word.text}`,
      复习:'我把容易读错的果子挑出来啦。咱们再试一次！'
    };
    const reply = Object.hasOwn(lines,data?.reply) ? data.reply : localReply(text);
    return {friend,place,treasure,reply,line:lines[reply],action:data?.action==='飞翔'?'fly':
      ({唱歌:'dance',困倦:'sleep',安慰:'love',喜欢你:'love',开心:'dance'})[reply] || 'jump'};
  }
  async function ask(mode,text,context,signal) {
    if (location.protocol!=='file:' && location.origin!=='http://127.0.0.1:18765') return null;
    try {
      const res = await fetch('http://127.0.0.1:18765/dream/'+mode,{
        method:'POST',credentials:'omit',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({text:text.slice(0,100),context:context.slice(0,180)}),
        signal:AbortSignal.any([signal,AbortSignal.timeout(14500)])
      });
      if (!res.ok) return null;
      const result = await res.json();
      return result && typeof result==='object' ? result : null;
    } catch { return null; }
  }
  window.AdventureDirector = {kinds,themes,colors,plan,localPlan,name,hints,localReply,story,ask};
})();
