(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const pet = params.get('mode')!=='build', mode = pet?'pet':'build';
  const {words,chars,create} = window.AdventureCourse, D = window.AdventureDirector;
  const key = 'hanzikid-adventure-'+mode+'-v1';
  const levels = [0,5,25,100,250,425], names = ['果果龙','花苞龙','彩翼龙','飞天龙','星光龙','魔法龙王'];
  const pieces = {城堡:'地基 城墙 大门 塔楼 旗帜',火箭:'底座 引擎 船身 舷窗 塔尖',火车:'铁轨 车轮 车厢 车头 烟囱',
    帆船:'船底 甲板 桅杆 风帆 船旗',大桥:'桥墩 桥面 护栏 桥塔 装饰',树屋:'树根 树干 树枝 小屋 树冠'};
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* 允许临时游玩 */ }
  const course = create(saved?.progress);
  const validLetters = row => Array.isArray(row) && row.every(c=>words.has(c));
  let plan = D.plan(saved?.plan);
  const history = Array.isArray(saved?.history) ? saved.history.filter(p=>validLetters(p?.letters) && p.letters.length===5)
    .map(p=>({...D.plan(p),letters:p.letters})) : [];
  const row = validLetters(saved?.row) && saved.row.length<=5 ? saved.row : [];
  let current = words.has(saved?.current) ? saved.current : course.next(pet?'小龙爱吃果子':D.hints(plan));
  let lastStory, task, selected=false, music=saved?.music!==false, speaking=false, request, temporary=false;
  const art = pet ? window.createPetArt($('island')) : window.createDreamArt($('island'));
  const track = $('track');
  track.src = pet?'meadow.mp3':'maze-magic.mp3';
  track.volume = .18;
  document.body.className = mode;
  document.title = $('title').textContent = pet?'AI 魔法宠物':'语音创造世界';
  if (params.get('from')==='game') $('back').href='game.html';
  $('mic').textContent = pet?'🎙 跟我聊天':'🎙 说出愿望';
  $('topic').textContent = pet?'聊什么':'选图纸';
  $('shelf').textContent = pet?'成长册':'作品集';
  $('turn').hidden = pet;
  $('engine').textContent = '语音只在本机处理 · 可点 💬 打字';
  function save() {
    try {
      localStorage.setItem(key,JSON.stringify({progress:course.state,plan,history,row,current,music}));
    } catch { temporary=true; $('engine').textContent='浏览器无法保存，请允许本地存储。'; }
  }
  function musicState() {
    $('music').setAttribute('aria-pressed',String(music));
    if (!music || speaking || document.hidden || echo.busy()) track.pause();
    else track.play().catch(()=>{});
  }
  let clip, stopTimer;
  function quiet() {
    window.speechSynthesis?.cancel();
    clearInterval(stopTimer);
    if (clip) { clip.pause(); clip.onended=clip.onerror=null; clip=null; }
    speaking=false;
  }
  function voice(text) {
    quiet();
    const synth = window.speechSynthesis;
    const local = synth?.getVoices().find(v=>v.localService && /^zh[-_]CN/i.test(v.lang));
    if (!local) { musicState(); return false; }
    const u = new SpeechSynthesisUtterance(text);
    u.voice=local; u.lang=local.lang; u.rate=.95; u.pitch=1.18;
    speaking=u;
    u.onend=u.onerror=()=>{ if (speaking===u) { speaking=false; musicState(); } };
    musicState();
    synth.speak(u);
    return true;
  }
  window.speechSynthesis?.getVoices();
  function playClip(file,[a,b]) {
    quiet();
    const sound = clip = new Audio(file+'.mp3');
    speaking=true; musicState();
    function end() {
      if (clip!==sound) return;
      quiet(); musicState();
    }
    sound.onloadedmetadata=()=>{
      if (clip!==sound) return;
      sound.currentTime=a;
      sound.play().catch(end);
      stopTimer=setInterval(()=>{ if (sound.currentTime>=b) end(); },20);
    };
    sound.onended=sound.onerror=end;
  }
  const echo = window.createEcho({
    onChange(active) { if (active) quiet(); musicState(); },
    onGrade(item,ok) {
      if (!ok) {
        course.miss(item.char);
        save();
      }
    }
  });
  $('music').onclick=()=>{ music=!music; musicState(); save(); };
  document.addEventListener('pointerdown',musicState,{once:true});
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) { quiet(); request?.abort(); }
    musicState();
  });
  window.addEventListener('pagehide',e=>{
    quiet(); track.pause(); request?.abort();
    if (!e.persisted) art.destroy();
  });
  function say(text,aloud=true) {
    $('line').textContent=text;
    if (aloud) voice(text);
  }
  $('reply').onclick=()=>{
    if (!voice($('line').textContent)) $('engine').textContent='请安装本机中文朗读声音。拼读示范仍可播放。';
  };
  const mastered = () => course.totals()[3];
  // 第一次进化由五次喂食触发，其余形态需要真正掌握不同的字。
  function level() {
    const n = mastered();
    return course.state.turn<5 ? 0 : Math.max(1,levels.findLastIndex(x=>x<=n));
  }
  function model(p,steps) {
    art.update({kind:D.kinds[p.kind],style:D.themes[p.theme],color:D.colors[p.color],steps});
  }
  function renderWorld() {
    const n = mastered(), lv=level();
    $('total').textContent=`${n} / ${chars.length}`;
    $('book').title='我的识字图鉴 · 已掌握 '+n+' 字';
    $('rank').textContent=pet ? `豆豆 · ${names[lv]}` : D.name(plan);
    $('stars').textContent=pet ? `Lv.${lv+1}` : `第 ${history.length+(row.length===5?0:1)} 件`;
    if (pet) art.update({level:lv,food:course.state.turn%5});
    else model(plan,row.length);
    $('play').hidden=!pet && row.length<5;
    $('play').textContent=pet?'❤ 摸一摸':'✨ 玩一玩';
    $('meter').replaceChildren(...Array.from({length:5},(_,i)=>{
      const cell=document.createElement('span');
      cell.textContent=row[i] || (pet?'♡':i+1);
      if (row[i]) cell.className='done';
      return cell;
    }));
  }
  function action(label,fn) {
    const b=document.createElement('button');
    b.textContent=label; b.onclick=fn;
    return b;
  }
  function render() {
    renderWorld();
    selected=false;
    task=course.item(current);
    const done=row.length===5, retry=course.card(current).retry;
    $('mission').textContent=done?(pet?'果篮装满啦！':'建造完成！'):pet?'收集汉字果':'搭建'+pieces[plan.kind].split(' ')[row.length];
    $('mode').textContent=done?'★ 5 / 5':retry?'再练一次':task.blind?'自己读':task.quiz?'听音选字':'跟我读';
    $('choices').replaceChildren();
    $('choices').hidden=done || !task.quiz;
    $('py').textContent=done?'':task.blind?'':task.pinyin;
    $('char').textContent=done?(pet?'🍎':'🏆'):task.quiz?'':current;
    $('glyph').disabled=done || task.blind;
    $('sentence').hidden=done || task.quiz || task.blind;
    $('sentence').replaceChildren();
    if (!$('sentence').hidden) {
      $('sentence').append('🔊 ');
      for (const ch of task.text) {
        const span=document.createElement(ch===current?'b':'span');
        span.textContent=ch; $('sentence').append(span);
      }
    }
    $('prompt').textContent=done?(mastered()===chars.length?'全部汉字都点亮啦！':pet?'五颗果子，送你一支魔法舞！':D.name(plan)+'已收入作品集！')
      :task.quiz?'听一听，哪个字读这个音？':task.blind?'藏起拼音，你还会读吗？':pet?'读对这个字，喂豆豆吃果子！':'把这个字变成一块积木！';
    if (task.quiz && !done) {
      for (const ch of course.options(current)) $('choices').append(action(ch,()=>{
        if (ch!==current) {
          course.miss(current); save(); render();
          $('tip').textContent='再听一遍，读对后还会回来考你哦。';
          spell();
        } else {
          selected=true; $('choices').hidden=true; $('char').textContent=ch;
          $('prompt').textContent='找对啦！现在读给我听。';
          $('read').disabled=false; $('read').textContent='🎙 读一读'; read();
        }
      }));
    }
    $('read').disabled=!done && task.quiz;
    $('read').textContent=done?(pet?'再摘一篮':'下一件作品'):task.quiz?'先选汉字':task.blind?'🎙 我会读':'🎙 跟我读';
    $('hint').textContent=done?(pet?'跳个舞':'换图纸'):task.blind?'给我提示':'🔊 听拼读';
    $('tip').textContent=done?'读过的字会回来和你见面。':task.blind?'不听示范，独立读到 90 分，点亮一颗星。':'读到 90 分就能收集 · 点上方图鉴看进度';
  }
  function spell() {
    if (task.blind || row.length===5) return;
    const [a,,b]=window.snakeVoiceClips[task.pinyin];
    playClip('snake-voice',[a,b-.07]);
  }
  function burst(ch) {
    const box=$('pop');
    box.replaceChildren();
    for (let i=0;i<16;i++) {
      const s=document.createElement('span'), a=i*Math.PI/8;
      s.textContent=i%3?'★':ch; box.append(s);
      s.animate([{opacity:0,transform:'scale(.2)'},{opacity:1,offset:.22},
        {transform:`translate(${Math.cos(a)*6}em,${Math.sin(a)*4}em) rotate(${i%2?20:-20}deg)`,opacity:0}],
        {duration:1150,delay:i*16,fill:'both'}).onfinish=()=>s.remove();
    }
  }
  const hints = () => pet?'小爱果吃鱼跳飞星天好朋友':D.hints(plan);
  function advance() {
    if (row.length===5) row.length=0;
    current=course.next(hints()); save(); render();
    if (task.quiz) spell();
  }
  async function read() {
    if (echo.busy() || request) return;
    if (row.length===5) {
      if (!pet) {
        const keys=Object.keys(D.kinds);
        plan={...plan,kind:keys[(keys.indexOf(plan.kind)+1)%keys.length]};
      }
      advance(); say(pet?'新鲜的汉字果又长出来啦！':'来造一座新的作品，也可以说出你的愿望。',false);
      return;
    }
    if (task.quiz && !selected) return;
    const before=level(), old=mastered(), ch=current;
    const success=await echo.check(task);
    if (!success) {
      render();
      if (course.card(ch).retry) say('不着急，先听听这个字怎么拼。',false);
      return;
    }
    course.pass(ch); row.push(ch);
    const done=row.length===5, evolved=level()>before, gained=mastered()>old;
    if (done && !pet) history.push({...plan,letters:[...row]});
    if (!done) current=course.next(hints());
    save(); render(); burst(ch);
    if (pet) art.reward(ch);
    else art.react(done?'win':'build');
    if (pet && (evolved || done)) setTimeout(()=>art.react(evolved?'evolve':'dance'),1350);
    const opened=pet && lastStory?.lock===ch;
    if (opened) delete lastStory.lock;
    const review=!done && course.card(current).misses && !task.blind;
    const praise = gained && mastered()===chars.length ? '太棒了，425 个汉字全部点亮！' :
      opened ? '魔法门打开啦！问我“后来呢”，一起找宝物吧！' :
      evolved && pet ? `我变成${names[level()]}啦！快看我的新样子！` :
      done ? pet?'五个果子都吃光啦！谢谢你！':'大功告成！点玩一玩，看看它会做什么！' :
      review ? '上次有点难的字又回来啦。我们再试一次！' :
      gained ? `你自己读出了「${ch}」，图鉴多了一颗星！` :
      pet?`啊呜！「${ch}」字果真好吃！`:`「${ch}」变成积木啦！再读 ${5-row.length} 个就能完工。`;
    say(praise,done || evolved && pet || gained || opened || review);
    if (!done && task.quiz && !speaking) spell();
  }
  $('read').onclick=read;
  $('hint').onclick=()=>{
    if (row.length===5) return pet ? art.react('dance') : openChat();
    if (task.blind) {
      course.card(current).retry=true;
      save(); render(); $('tip').textContent='提示后先跟读，隔几题再自己试一次。';
    }
    spell();
  };
  $('glyph').onclick=spell;
  $('sentence').onclick=()=>playClip('lesson-voice',window.lessonSentences[task.text]);
  $('left').onclick=()=>art.react('left');
  $('right').onclick=()=>art.react('right');
  $('island').onclick=$('play').onclick=()=>{
    art.react(pet?['love','jump','dance','fly'][Math.floor(Math.random()*4)]:row.length===5?'play':'right');
  };
  $('island').onkeydown=e=>{ if (['Enter',' '].includes(e.key)) { e.preventDefault(); $('island').click(); } };

  const sheet=$('sheet'), content=$('content');
  function open(label) {
    quiet(); musicState();
    content.replaceChildren(); $('heading').textContent=label;
    if (!sheet.open) sheet.showModal();
  }
  function note(text) {
    const p=document.createElement('p'); p.textContent=text; content.append(p);
  }
  $('close').onclick=()=>sheet.close();
  $('book').onclick=()=>{
    open('我的识字图鉴');
    const [newCount,seen,matched,stars]=course.totals();
    note(`未学 ${newCount} · 跟读 ${seen} · 选对 ${matched} · 已掌握 ${stars}`);
    note('跟读 → 听音选字再读 → 藏起拼音独立读。每一步都要读到 90 分。');
    const weak=course.weak();
    if (weak.length) note('重点复习：'+weak.slice(0,24).join(' '));
    const grid=document.createElement('div'); grid.className='tiles';
    for (const ch of chars) {
      const tile=document.createElement('span');
      tile.textContent=ch; tile.className='s'+course.card(ch).stage;
      grid.append(tile);
    }
    content.append(grid);
  };
  $('shelf').onclick=()=>{
    if (pet) {
      open('豆豆的成长册');
      note(`吃过 ${course.state.turn} 个汉字果 · 掌握 ${mastered()} 字`);
      names.forEach((n,i)=>note(`${i<=level()?'⭐':'🔒'} ${n} · ${i===0?'初次见面':i===1?'喂 5 个果子':`掌握 ${levels[i]} 个字`}`));
      for (const [name,act] of [['跳一跳','jump'],['飞起来','fly'],['睡一会','sleep'],['抱一抱','love']])
        content.append(action(name,()=>{ sheet.close(); art.react(act); }));
    } else {
      open('我的作品集');
      note(history.length?`已建成 ${history.length} 件作品，点名字重温。`:'每读对五次，就能收藏一件作品！');
      for (const p of [...history].reverse()) content.append(action(D.name(p)+' · '+p.letters.join(''),()=>{
        open(D.name(p));
        const c=document.createElement('canvas');
        c.style.cssText='position:relative;width:100%;height:35vh;border-radius:1em';
        content.append(c);
        const preview=window.createDreamArt(c);
        preview.update({kind:D.kinds[p.kind],style:D.themes[p.theme],color:D.colors[p.color],steps:5});
        note('这件作品用了这些字：'+p.letters.join(' '));
        content.append(action('玩一玩',()=>preview.react('play')),action('转一转',()=>preview.react('right')));
        sheet.addEventListener('close',()=>preview.destroy(),{once:true});
      }));
    }
  };

  // 对话只保留本轮的故事选项。孩子说过的话、录音和模型原文都不进入存档。
  async function direct(text) {
    if (!text?.trim() || request || echo.busy()) return;
    quiet(); musicState();
    const weak=course.weak();
    const context=pet ? (lastStory ? `上一轮：${lastStory.reply}，${lastStory.friend}在${lastStory.place}找到${lastStory.treasure}。` : '')+
      `易错字：${weak.slice(0,12).join('')}。` : `上张图纸：${D.name(plan)}。`;
    const control=request=new AbortController();
    $('engine').textContent='正在请本机小导演想一想…';
    const buttons=[...document.querySelectorAll('main button')].filter(b=>!b.disabled);
    buttons.forEach(b=>b.disabled=true);
    const result=await D.ask(mode,text,context+'提示字：'+hints(),control.signal);
    buttons.forEach(b=>b.disabled=false); request=null;
    if (!temporary) $('engine').textContent=result?'✦ 本机 AI 已回应 · 不保存录音':'本机 AI 未连接 · 使用内置玩法';
    if (control.signal.aborted) return;
    const suggested=words.has(result?.word)?result.word:'';
    if (pet) {
      const intent=result?.reply || D.localReply(text);
      if (lastStory?.lock && /后来|然后|接着|继续|接下来/.test(text)) {
        say(`再读一读「${lastStory.lock}」，帮我打开魔法门吧！`);
        return;
      }
      const explicit=text.match(/(?:用|我想学|教我读)(\p{Script=Han})(?:字|造句|[。！？]|$)/u)?.[1];
      const picked=intent==='复习' ? weak[0] : words.has(explicit) ? explicit :
        suggested || [...text].find(ch=>words.has(ch) && !'我想学读字怎么念'.includes(ch));
      const target=picked || current;
      lastStory=D.story(result,text,lastStory,course.item(target));
      if (lastStory.part===1) lastStory.lock=target;
      if (lastStory.lock || picked && ['复习','认字','造句','故事','探险'].includes(lastStory.reply)) {
        if (row.length===5) row.length=0;
        current=target;
        // 刚刚说出答案的字不能算无提示认读。
        if (course.card(target).stage>=1) course.card(target).retry=true;
        save(); render();
      }
      art.react(lastStory.action);
      say(intent==='复习' && !weak.length?'暂时没有错题啦。我们继续摘果子吧！':lastStory.line);
    } else {
      const next=result?D.plan(result,plan):D.localPlan(text,plan);
      if (!next) { say('想造城堡、火车还是树屋？再说一次吧。'); return; }
      plan=next;
      if (row.length===5) row.length=0;
      current=course.next(suggested+D.hints(plan)); save(); render();
      say(`收到！${D.name(plan)}，还要 ${5-row.length} 块汉字积木！`);
    }
  }
  function openChat() {
    open(pet?'和豆豆说说话':'想造什么？');
    note(pet?'点一个话题，或者输入一句话。':'选一张图纸，或说说颜色和主题。做了一半也能换。');
    const samples=pet?['讲一个小猫的故事','后来呢？','复习我读错的字','用水造句','你叫什么名字','我今天不开心','你会飞吗']:
      ['绿色恐龙城堡','蓝色星空火箭','红色森林火车','粉色彩虹树屋','金色海洋帆船','紫色冰雪大桥'];
    for (const sample of samples) content.append(action(sample,()=>{sheet.close();direct(sample);}));
    const input=document.createElement('input');
    input.placeholder=pet?'豆豆，我们去月亮上探险吧':'我要建一座恐龙城堡';
    input.setAttribute('aria-label','你的话'); input.maxLength=100; input.autocomplete='off';
    const send=()=>{ if (input.value.trim()) { sheet.close(); direct(input.value.trim()); } };
    input.onkeydown=e=>{ if (e.key==='Enter' && !e.isComposing) send(); };
    content.append(input,action('发送',send));
  }
  $('write').onclick=openChat;
  $('mic').onclick=async()=>{
    const text=await echo.listen(pet?'和豆豆说一句话吧！':'比如：我要一座绿色恐龙城堡！');
    if (text) direct(text);
  };
  render(); musicState();
  say(row.length===5 ? pet?'五颗果子都吃光啦！还要继续吗？':'作品已收藏！点玩一玩，看看它会做什么！' :
    pet?'我是豆豆！喂我汉字果，我就能长大。你也可以和我聊天哦！':'告诉我想造什么吧！试试说：“我要一座恐龙城堡。”',false);
})();
