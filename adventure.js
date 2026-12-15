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
  let lastStory, task, music=saved?.music!==false, speaking=false, request, temporary=false;
  function createArt(canvas,isPet=false) {
    const spatial=isPet ? window.createPet3D : window.createDream3D;
    if (window.THREE && spatial) {
      try {
        const scene=spatial(canvas);
        // 宠物渲染器也可能自行退回旧画布。
        scene.spatial=!isPet || !scene.play;
        return scene;
      } catch {
        // 申请过 WebGL 的画布不能再切换为 2D 上下文。
        const fresh=canvas.cloneNode(false);
        canvas.replaceWith(fresh);
        canvas=fresh;
      }
    }
    return isPet ? window.createPetArt(canvas) : window.createDreamArt(canvas);
  }
  const art=createArt($('island'),pet);
  let preview, previewPiece;
  const track = $('track');
  track.src = pet?'meadow.mp3':'maze-magic.mp3';
  track.volume = .18;
  document.body.className = mode;
  document.title = $('title').textContent = pet?'AI 魔法宠物':'语音创造世界';
  if (params.get('from')==='game') $('back').href='game.html';
  $('mic').textContent = pet?'🎙 跟我聊天':'🎙 说出愿望';
  $('topic').textContent = pet?'聊什么':'选图纸';
  $('shelf').textContent = pet?'成长册':'作品集';
  $('turn').hidden = pet && !art.spatial;
  const privacy='语音留在本机 · 联网聊天仅传文字';
  $('engine').textContent = (art.spatial?'拖动可旋转 · ':'')+privacy;
  function save() {
    try {
      localStorage.setItem(key,JSON.stringify({progress:course.state,plan,history,row,current,music}));
    } catch { temporary=true; $('engine').textContent='浏览器无法保存，请允许本地存储。'; }
  }
  const talk=window.HanziTalk;
  const passMark=window.EchoScore.threshold();
  const lessonVoice=window.LessonSpeech;
  let turn=0, paused=false, choices=[], rewardTimer, blockedDemo=false;
  function musicState() {
    $('music').setAttribute('aria-pressed',String(music));
    if (!music || paused || speaking || request || document.hidden || echo.busy()) track.pause();
    else track.play().catch(()=>{});
  }
  // 每次切题、打断或切后台都废弃旧链路，迟到的音频、识别或 AI 结果不能推进新题。
  function interrupt() {
    turn++;
    blockedDemo=false;
    if (echo.busy()) echo.cancel?.();
    if (speaking || talk?.speaking) talk?.stop();
    speaking=false;
    if (pet) art.react('idle');
    if (request) {
      request.abort(); request=null;
      if (!temporary) $('engine').textContent=privacy;
    }
    return turn;
  }
  async function say(text,aloud=true,options={}) {
    $('line').textContent=text;
    if (!aloud || !talk || document.hidden) return;
    const id=turn;
    speaking=true; musicState();
    if (pet) art.react('talk');
    try { await talk.say(text,options); }
    finally {
      if (turn===id) {
        speaking=false;
        if (pet) art.react('idle');
      }
    }
  }
  async function demonstrate(text,rate=1) {
    const id=turn;
    speaking=true; musicState();
    const ok=await lessonVoice.say(text,rate);
    if (id!==turn) return;
    speaking=false;
    blockedDemo=!ok && !!talk?.local;
    if (!ok && !document.hidden) $('tip').textContent=lessonVoice.unavailable();
  }
  const echo = window.createEcho({
    onChange(active) { if (active) track.pause(); },
    onHint(item) {
      if (item.char!==current) return;
      course.card(current).retry=true;
      save();
    },
    onGrade(item,ok) {
      if (!ok && item.char===current) {
        course.miss(item.char);
        save();
        $('tip').textContent=`没关系，再读一次！读到 ${passMark} 分就能收集。`;
      }
    }
  });
  $('music').onclick=()=>{ music=!music; musicState(); save(); };
  window.addEventListener('hanzi-resume',()=>pause(false));
  document.addEventListener('pointerdown',()=>{
    if (blockedDemo && !paused) {
      updateTip();
      practice(interrupt());
    } else musicState();
  },{once:true});
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) { interrupt(); track.pause(); }
    else practice(turn);
  });
  window.addEventListener('pagehide',e=>{
    interrupt(); track.pause(); clearTimeout(rewardTimer);
    if (!e.persisted) { clearPreview(); art.destroy(); }
  });
  $('reply').onclick=async()=>{
    const id=interrupt();
    await say($('line').textContent);
    practice(id);
  };
  const mastered = () => course.totals()[3];
  // 第一次进化由五次喂食触发，其余形态需要真正掌握不同的字。
  function level() {
    const n = mastered();
    return course.state.turn<5 ? 0 : Math.max(1,levels.findLastIndex(x=>x<=n));
  }
  function model(p,steps,scene=art) {
    scene.update({kind:D.kinds[p.kind],style:D.themes[p.theme],color:D.colors[p.color],steps,letters:p.letters||row});
  }
  function perform(action) {
    const scene=preview || art;
    if (pet) clearTimeout(rewardTimer);
    if (!pet && ['enter','play'].includes(action) && !preview && row.length<5) {
      $('line').textContent=`再收集 ${5-row.length} 块汉字积木，就能玩啦！`;
      return;
    }
    scene.react(action==='enter' && !scene.spatial?'play':action);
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
    $('play').textContent=pet?'❤ 摸一摸':art.spatial && plan.kind==='城堡'?'✨ 进出城堡':'✨ 玩一玩';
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
    choices=task.quiz && !done ? course.options(current) : [];
    choices.forEach((ch,i)=>{
      const button=action(ch,()=>choose(ch));
      button.dataset.number=i+1;
      $('choices').append(button);
    });
    $('read').disabled=!done && task.quiz;
    $('read').textContent=done?(pet?'再摘一篮':'下一件作品'):task.quiz?'先选汉字':task.blind?'🎙 我会读':'🎙 跟我读';
    $('hint').textContent=done?(pet?'跳个舞':'换图纸'):task.blind?'给我提示':'🔊 听拼读';
    updateTip();
  }
  function updateTip() {
    const done=row.length===5;
    $('pause').hidden=done;
    $('pause').setAttribute('aria-pressed',String(paused));
    $('pause').textContent=paused?'▶ 继续':'Ⅱ 暂停';
    $('tip').textContent=done?(pet?'可以说“下一组”或“豆豆跳个舞”。':'可以说“进入”“旋转”或“下一件”。'):
      paused?'休息一下，说“继续”再读。':
      choices.length?'说出序号或点选汉字，再跟读。':
      talk?.enabled===false?`点麦克风按钮跟读，${passMark} 分过关。`:
      task.blind?`自己读到 ${passMark} 分，点亮一颗星。需要时说“给我提示”。`:
      `听完就读，${passMark} 分过关。也可以直接聊天或说“暂停”。`;
  }
  function choose(ch) {
    if (!choices.includes(ch)) return;
    const id=interrupt();
    if (ch!==current) {
      talk?.choiceMiss?.(current);
      course.miss(current); save(); render();
      $('prompt').textContent='再听一遍，读对后还会回来考你哦。';
    } else {
      choices=[]; $('choices').hidden=true; $('char').textContent=ch;
      $('prompt').textContent='找对啦！现在读给我听。';
      $('read').disabled=false; $('read').textContent='🎙 读一读';
      updateTip();
    }
    practice(id);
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
  const hints = () => {
    // Offer a cross-game weak word periodically, without displacing scheduled
    // reviews or the course's reserved new-word turn.
    const review=course.state.turn%4===2 ? talk?.study?.review||'' : '';
    return review+(pet?'小爱果吃鱼跳飞星天好朋友':D.hints(plan));
  };
  function nextPlan() {
    const keys=Object.keys(D.kinds);
    return {...plan,kind:keys[(keys.indexOf(plan.kind)+1)%keys.length]};
  }
  function advance() {
    if (row.length!==5) return;
    clearTimeout(rewardTimer);
    const id=interrupt();
    if (!pet) plan=nextPlan();
    paused=false; row.length=0;
    current=course.next(hints()); save(); render();
    say(pet?'新鲜的汉字果又长出来啦！':'来造一座新的作品，也可以说出你的愿望。',false);
    practice(id);
  }
  function pause(value) {
    const id=interrupt();
    paused=value;
    updateTip();
    practice(id);
  }
  $('pause').onclick=()=>pause(!paused);

  // 选字前只放题音；独立读不透露答案。手动跟读沿用 echo 自带的示范和弹窗。
  async function practice(id,cue='word') {
    if (id!==turn || document.hidden || echo.busy() || speaking || request) return;
    if (sheet.open || row.length===5 || paused && cue==='word') return musicState();
    // 求助时先退出盲测再示范；即使隐藏的句子按钮被触发也不提前透露答案。
    if (!task.blind && cue!=='chat') {
      if (cue==='sentence' && !choices.length) await demonstrate(task.text);
      if (id!==turn || document.hidden) return;
      if (cue==='hint' || cue==='slow') {
        await demonstrate(lessonVoice.spell(task.pinyin),cue==='slow'?.74:1);
      } else {
        await demonstrate(lessonVoice.word(task.pinyin));
      }
    }
    if (id!==turn || document.hidden || sheet.open) return;
    if (paused || talk?.enabled===false || !echo.cancel || choices.length) return musicState();
    check(id,true);
  }
  async function check(id,inline) {
    if (echo.busy() || choices.length) return;
    const before=level(), old=mastered(), ch=current;
    const success=inline ? await echo.check(task,false,{inline:true}) : await echo.check(task);
    if (id!==turn || document.hidden) return;
    if (!success) {
      if (course.card(ch).retry) render();
      if (success===false) practice(id);
      else pause(true);
      return;
    }
    course.pass(ch); row.push(ch);
    const done=row.length===5, evolved=level()>before, gained=mastered()>old;
    if (done && !pet) history.push({...plan,letters:[...row]});
    if (!done) current=course.next(hints());
    save(); render(); burst(ch);
    if (pet) art.reward(ch);
    else art.react(done?'win':'build');
    if (pet && (evolved || done)) rewardTimer=setTimeout(()=>art.react(evolved?'evolve':'dance'),1350);
    const opened=lastStory?.lock===ch;
    if (opened) delete lastStory.lock;
    const review=!done && course.card(current).misses && !task.blind;
    const unlocked=!pet && ch==='门' && plan.kind==='城堡';
    const praise = gained && mastered()===chars.length ? '太棒了，425 个汉字全部点亮！' :
      opened ? '魔法门打开啦！问我“后来呢”，一起找宝物吧！' :
      evolved && pet ? `我变成${names[level()]}啦！快看我的新样子！` :
      done ? pet?'五个果子都吃光啦！谢谢你！':'大功告成！说“表演”，看看它会做什么！' :
      unlocked?'对啦，门开了！看看里面住着谁？':
      review ? '上次有点难的字又回来啦。我们再试一次！' :
      gained ? `你自己读出了「${ch}」，图鉴多了一颗星！` :
      pet?`啊呜！「${ch}」字果真好吃！`:`「${ch}」变成积木啦！再读 ${5-row.length} 个就能完工。`;
    await say(praise,done || evolved && pet || opened || unlocked);
    practice(id);
  }
  $('read').onclick=()=>{
    if (row.length===5) return advance();
    paused=false; updateTip();
    check(interrupt(),false);
  };
  $('hint').onclick=()=>{
    if (row.length===5) return pet ? art.react('dance') : openChat();
    if (task.blind) {
      course.card(current).retry=true;
      save(); render(); $('tip').textContent='提示后先跟读，隔几题再自己试一次。';
    }
    practice(interrupt(),'hint');
  };
  $('glyph').onclick=$('hint').onclick;
  $('sentence').onclick=()=>practice(interrupt(),'sentence');
  $('left').onclick=()=>perform('left');
  $('right').onclick=()=>perform('right');
  $('island').onclick=$('play').onclick=()=>{
    perform(pet?['love','jump','dance','fly'][Math.floor(Math.random()*4)]:row.length===5?'play':'right');
  };
  $('island').onkeydown=e=>{ if (['Enter',' '].includes(e.key)) { e.preventDefault(); $('island').click(); } };

  const sheet=$('sheet'), content=$('content');
  function clearPreview() {
    preview?.destroy();
    preview=previewPiece=null;
  }
  function open(label) {
    clearPreview();
    interrupt(); musicState();
    content.replaceChildren(); $('heading').textContent=label;
    if (!sheet.open) sheet.showModal();
  }
  function note(text) {
    const p=document.createElement('p'); p.textContent=text; content.append(p);
  }
  function closeSheet(resume=true) {
    if (!sheet.open) return;
    clearPreview();
    sheet.close();
    if (resume) practice(turn);
  }
  $('close').onclick=()=>closeSheet();
  sheet.oncancel=e=>{ e.preventDefault(); closeSheet(); };
  sheet.onclick=e=>{
    if (e.target!==sheet) return;
    const r=sheet.getBoundingClientRect();
    if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) closeSheet();
  };
  $('book').onclick=()=>{
    open('我的识字图鉴');
    const [newCount,seen,matched,stars]=course.totals();
    note(`未学 ${newCount} · 跟读 ${seen} · 选对 ${matched} · 已掌握 ${stars}`);
    note(`跟读 → 听音选字再读 → 藏起拼音独立读。每一步都要读到 ${passMark} 分。`);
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
        content.append(action(name,()=>{ closeSheet(); art.react(act); }));
    } else {
      open('我的作品集');
      note(history.length?`已建成 ${history.length} 件作品，点名字重温。`:'每读对五次，就能收藏一件作品！');
      for (const p of [...history].reverse())
        content.append(action(D.name(p)+' · '+p.letters.join(''),()=>showPiece(p)));
    }
  };
  function showPiece(p) {
    open(D.name(p));
    previewPiece=p;
    const c=document.createElement('canvas');
    c.className='preview';
    c.setAttribute('aria-label',D.name(p));
    content.append(c);
    preview=createArt(c);
    model(p,5,preview);
    note('这件作品用了这些字：'+p.letters.join(' '));
    content.append(action('玩一玩',()=>perform('play')),action('向左转',()=>perform('left')),
      action('向右转',()=>perform('right')),action('返回作品集',$('shelf').onclick));
  }

  function changePlan(next) {
    const keep=plan.kind===next.kind && plan.theme===next.theme && row.length<5;
    plan=next;
    if (row.length===5) row.length=0;
    if (!keep) current=course.next((plan.kind==='城堡' && !row.length?'门':'')+D.hints(plan));
    save(); render();
    if (task.blind || task.quiz) return `好呀，${D.name(plan)}！先自己试试眼前这一题。`;
    if (plan.kind==='城堡' && current==='门') return '好呀！先给城堡装上大门。这个字怎么读？';
    return `收到！${D.name(plan)}，还要 ${5-row.length} 块汉字积木！`;
  }
  // 只有词库中的单字能成为题目。对话给过答案时，不能计为无提示认读。
  function study(target) {
    if (!words.has(target)) return;
    if (row.length===5) row.length=0;
    current=target;
    if (course.card(target).stage>=1) course.card(target).retry=true;
    save(); render();
  }
  function chatLine(text,weak) {
    if (lastStory?.lock && /后来|然后|接着|继续|接下来/.test(text)) {
      study(lastStory.lock);
      return `再读一读「${current}」，帮我打开魔法门吧！`;
    }
    const explicit=text.match(/(?:用|想学|教我读|教我认|我想读|学一下)(\p{Script=Han})(?:字|造句|[。！？]|$)/u)?.[1];
    const intent=D.localReply(text);
    const target=(intent==='复习' ? weak[0] : words.has(explicit) ? explicit : current) || current;
    lastStory=D.story(null,text,lastStory,course.item(target));
    if (lastStory.part===1) lastStory.lock=target;
    if (pet) art.react(lastStory.action);
    if (lastStory.reply==='复习' && !weak.length) return '暂时没有错题啦。我们继续认字吧！';
    if (['复习','认字','造句','故事','探险'].includes(lastStory.reply)) study(target);
    if (explicit && !words.has(explicit)) return '这个字还不在我们的字卡里。先来读这一个吧！';
    return lastStory.line;
  }
  function response(text,source) {
    if (!temporary) $('engine').textContent=source==='deepseek'?'豆豆 · DeepSeek 文字对话 · 本机朗读':
      source==='private'?'隐私提醒 · 未联网':'豆豆 · 预设提示';
    if (text) $('line').textContent=text;
  }
  // 只有明确的建造、复习和选课要求可以修改游戏状态，聊天回答只用于显示和朗读。
  async function direct(text,wish,uncertain=false) {
    closeSheet(false);
    const id=interrupt(), weak=course.weak();
    const control=request=new AbortController();
    if (!temporary) $('engine').textContent='豆豆正在想一想…';
    musicState();
    if (!wish && !/复习(?:我)?读错|复习错字|^(?:教我读|教我认|我想学|学一下).字?$/.test(text)) {
      try {
        const reply=await talk.ask(text,control.signal,false,uncertain);
        if (id!==turn || control.signal.aborted) return;
        request=null;
        response(reply.answer,reply.source);
        if (reply.answer) await say(reply.answer,true,{chat:true});
        practice(id,'chat');
        return;
      } catch {
        if (id!==turn || control.signal.aborted) return;
      }
    }
    request=null;
    if (!temporary) $('engine').textContent=wish?'本机解析图纸 · 不保存录音':'豆豆 · 预设提示';
    if (wish) {
      const onlyColor=text.match(/(?:换成|改成|变成|换为|改为)(红|蓝|绿|金|紫|粉)色?$/);
      const next=onlyColor?{...plan,color:onlyColor[1]+'色'}:D.localPlan(text,plan);
      await say(next?changePlan(next):'想造城堡、火车还是树屋？再说一次吧。');
    } else await say(chatLine(text,weak));
    practice(id);
  }
  function spokenChoice(name,heard) {
    const answer=name.replace(/^(?:我选|选择|选|点|答案是|是)(?=.)/,'');
    if (choices.includes(answer)) return answer;
    const pos=answer.match(/^第?([一二三四1234])(?:个字|个|号|张)?$/);
    if (pos) return choices[(Number(pos[1]) || '一二三四'.indexOf(pos[1])+1)-1];
    const ch=answer.replace(/字$/,'');
    if (choices.includes(ch)) return ch;
    if (ch.length!==1 || !Array.isArray(heard?.pinyin)) return;
    const py=heard.pinyin.at(answer.endsWith('字')?-2:-1);
    const matches=choices.filter(c=>words.get(c).has(py));
    if (matches.length===1) return matches[0];
  }
  const motions=[
    ['left',/^(?:向|往)?左(?:边)?(?:旋转|转)(?:一转|一下)?$|^转向左边?$/],
    ['right',/^(?:(?:向|往)?右(?:边)?)?(?:旋转|转一转|转个圈|转一下|转圈)(?:一下)?$|^转向右边?$|^(?:向|往)?右转$/],
    ['near',/^(?:放大|拉近|靠近)(?:一点)?$/],
    ['far',/^(?:缩小|拉远|远一点)(?:一点)?$/],
    ['enter',/^(?:进入|进去|走进|走进去|开门|进去看看|继续表演)(?:城堡|里面|作品)?$|^进城堡$/],
    ['exit',/^(?:出来|离开|退出|回到外面|停止表演)(?:城堡|作品)?$/],
    ['play',/^(?:玩一玩|玩一下|表演|表演一下|开始表演|动起来|出发|发射|起飞|开火车|启动火车|启动火箭|发射火箭|火车出发|火箭起飞)$/],
    ['dance',/^(?:跳舞|跳支舞|跳个舞|跳一支舞)$/],
    ['jump',/^(?:跳一跳|跳跳|跳一下|跳起来|蹦一蹦)$/],
    ['fly',/^(?:飞起来|飞一飞|飞一下|飞高高)$/],
    ['love',/^(?:抱抱我?|抱一抱|摸摸|摸一摸|亲亲|给我抱抱)$/],
    ['sleep',/^(?:睡觉|睡一会儿?)$/]
  ];
  function isWish(text) {
    if (pet || /故事|造句|怎么|想学|为什么|什么|多高|多大|哪里|哪儿|几岁|谁|^我喜欢|[吗呢]$/.test(text)) return false;
    // “今天我看见火车了”是聊天，只有明确的愿望或简短图纸名称才启动建造。
    const request=text.replace(/^(?:小龙)?豆豆/,'').replace(/^(?:请你?|帮我)/,'');
    if (/^(?:许愿|愿望是|我的愿望是|建造|我要造|我想造|搭一|盖一|换成|改为|改成|换个颜色|我要一|我想要一|我想建|帮我造|造个|造一|我想坐)/.test(request)) return true;
    const label=request.replace(/^(?:我想要|我要|我想|我选|换个|换一[辆座艘个棵])/,'').replace(/^(?:那个|这个)/,'')
      .replace(/[的吧呀啦哦]/g,'');
    const parts=[...Object.keys(D.colors),...Object.keys(D.themes),...Object.keys(D.kinds)];
    return !!label && !parts.reduce((rest,part)=>rest.replace(part,''),label);
  }
  function isChat(text) {
    // 不把“我会读了”、拼音碎片、单字和重复的读音当作闲聊。
    if (text==='豆豆' || text==='谢谢') return true;
    if (text.length<2 || /^(.)\1+$/u.test(text)) return false;
    return !['鼓励','认字','飞行','口味'].includes(D.localReply(text)) ||
      /豆豆|您好|后来|接下来|再讲|故事|探险|复习|教我|我想|我喜欢|我今天|我累了|你会|你能|你在|可以|什么|怎么|好不好|陪我|聊天|[吗呢]$/.test(text);
  }
  async function handle(text,heard,manual=false) {
    if (document.hidden) return false;
    const raw=(text || heard?.text || heard?.han || '').normalize('NFKC').replace(/[\s\p{P}]/gu,'').replace(/^[嗯呃唔]+/,'');
    if (!raw) return false;
    const name=raw.replace(/^(?:小龙豆豆|小龙|豆豆)/,'').replace(/^(?:请帮我|请你|帮我|请|我想要|我想|我要)(?=.{2})/,'')
      .replace(/[吧呀啦哦]$/,'').replace(/豆豆$/,'');
    const done=row.length===5;
    if (!sheet.open && /^(?:回到首页|返回主页|返回识字乐园|退出游戏)$/.test(name)) {
      $('back').click();
    } else if (sheet.open && /^(?:关闭|返回|回去|关掉|退出)(?:图鉴|作品集|成长册|窗口)?$/.test(name)) {
      closeSheet();
    } else if (/^(?:暂停|暂停跟读|暂停游戏|暂停表演|停一下|休息一下|歇一会儿?|先不读了)$/.test(name)) {
      if (!pet && (done || preview)) perform('exit');
      if (!preview) pause(true);
      if (paused && heard) await say('好呀，先歇一歇。想玩时说继续。');
    } else if (/^(?:继续|继续读|继续学习|继续跟读|继续游戏|接着读|开始跟读|重新读|再来一次)$/.test(name)) {
      if (preview || !pet && done && paused) {
        if (!preview) pause(false);
        perform('enter');
      } else {
        closeSheet(false);
        if (done) advance(); else pause(false);
      }
    } else if (/^(?:下一组|下一件(?:作品)?|下一篮|再摘一篮|再来一组|再造一个|下一题)$/.test(name)) {
      if (preview) showPiece(history[(history.indexOf(previewPiece)+history.length-1)%history.length]);
      else {
        closeSheet(false);
        if (done) advance();
        else {
          const id=interrupt();
          await say(`还差 ${5-row.length} 个字，读完就能开始下一${pet?'组':'件'}啦！`);
          practice(id);
        }
      }
    } else if (/^(?:看|打开)?(?:我的)?(?:识字)?图鉴$/.test(name)) $('book').click();
    else if (/^(?:看|打开|返回)?(?:我的|豆豆的)?(?:作品集|成长册)$/.test(name)) $('shelf').click();
    else if (!pet && sheet.open && history.length && /^(?:看|打开)?(?:最新|第一|上一)件(?:作品)?$/.test(name)) showPiece(history.at(-1));
    else if (!pet && /^(?:换|更换|换一张|换个|换张)图纸$/.test(name)) {
      closeSheet(false);
      const id=interrupt();
      await say(changePlan(nextPlan()));
      practice(id);
    } else if (pet && /^(?:吃掉这个字|吃字|吃掉汉字果|喂你|喂豆豆)$/.test(name)) {
      closeSheet(false);
      const id=interrupt();
      await say(done?'我吃饱啦！说下一组，再摘一篮吧！':'读对眼前这个字，我就跑过去吃掉它！');
      practice(id);
    } else if (!done && window.EchoScore.intent(name)==='slow') {
      closeSheet(false);
      if (!task.blind) practice(interrupt(),'slow');
      else talk.message('先自己读一读，想听示范可以说“给我提示”。');
    } else if (!pet && /^(?:看|选|打开|选择)图纸$/.test(name)) openChat();
    else if (!done && /^(?:提示|听提示|给我提示|给个提示|帮帮我|听题|听一听|听拼读|再听一次|再听一遍|再读一遍|怎么读|这个字怎么读|我不会读?)$/.test(name)) {
      closeSheet(false); $('hint').click();
    } else if (!done && /^(?:读|听)(?:一句|整句|句子|例句)$/.test(name)) {
      closeSheet(false);
      if ($('sentence').hidden) $('hint').click(); else $('sentence').click();
    } else {
      const act=pet && /^(?:转个圈|转一圈|转圈)$/.test(name)?'spin':motions.find(([,re])=>re.test(name))?.[0];
      const choice=choices.length && !sheet.open && spokenChoice(raw.length===1?raw:name,heard);
      if (choice) choose(choice);
      else if (act && (pet ? !['near','far','enter','exit'].includes(act) :
        ['left','right','near','far','enter','exit','play'].includes(act))) {
        if (sheet.open && !preview) closeSheet();
        perform(pet && act==='play' ? 'dance' : act);
      } else {
        const wish=raw.length>=2 && isWish(raw);
        if (!manual && !wish && talk.topic(raw) && !/讲|故事|探险|造句|认字|想学/.test(raw)) return false;
        if (!manual && !wish && !isChat(raw)) return false;
        await direct(raw,wish,heard?.speaker==='unknown');
      }
    }
    return true;
  }
  function context() {
    return {scene:sheet.open ? $('heading').textContent : `${$('title').textContent} · ${paused?'暂停':$('mode').textContent}`,
      target:row.length===5 || sheet.open ? '' : current,blind:task.blind || !!choices.length};
  }
  async function submit(text) {
    closeSheet(false);
    const id=turn;
    await handle(text,null,true);
    practice(id);
  }
  function openChat() {
    open(pet?'和豆豆说说话':'想造什么？');
    note(pet?'点一个话题，或者输入一句话。':'选一张图纸，或说说颜色和主题。做了一半也能换。');
    const samples=pet?['讲一个小猫的故事','后来呢？','复习我读错的字','用水造句','你叫什么名字','我今天不开心','你会飞吗']:
      ['绿色恐龙城堡','蓝色星空火箭','红色森林火车','粉色彩虹树屋','金色海洋帆船','紫色冰雪大桥'];
    for (const sample of samples) content.append(action(sample,()=>submit(sample)));
    const input=document.createElement('input');
    input.placeholder=pet?'豆豆，我们去月亮上探险吧':'我要建一座恐龙城堡';
    input.setAttribute('aria-label','你的话'); input.maxLength=100; input.autocomplete='off';
    const send=()=>{ if (input.value.trim()) submit(input.value.trim()); };
    input.onkeydown=e=>{ if (e.key==='Enter' && !e.isComposing) send(); };
    content.append(input,action('发送',send));
  }
  $('write').onclick=openChat;
  $('mic').onclick=async()=>{
    const id=interrupt();
    const text=await echo.listen(pet?'和豆豆说一句话吧！':'比如：我要一座绿色恐龙城堡！');
    if (id!==turn) return;
    if (text) submit(text); else practice(id);
  };
  render();
  talk?.bind({handle:(text,heard)=>handle(text,heard),context,response,paused:()=>paused,handlesRest:true,
    speaking(active) {if (pet) art.react(active?'talk':'idle');}});
  say(row.length===5 ? pet?'五颗果子都吃光啦！还要继续吗？':'作品已收藏！说“表演”，看看它会做什么！' :
    pet?'我是豆豆！喂我汉字果，我就能长大。你也可以和我聊天哦！':'告诉我想造什么吧！试试说：“我要一座恐龙城堡。”',false);
  practice(turn);
})();
