'use strict';
window.createHome=function({save,sound,readAnswer,readWord,silence,speak,syncMusic,leave,check,enterMaze,pause}) {
  const C=window.Craft,art=window.HomeArt,$=id=>document.getElementById(id);
  const dialog=$('builder'),canvas=$('land'),palette=$('palette'),quiz=$('homeQuiz');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const icons=new Map();
  const view={angle:innerWidth<innerHeight*.85?1.16:.53,top:false,night:false,time:0,hover:-1,icons};
  let state,tab,mode,selection,lesson,question,drag,frame,last,dirty;
  const undo=[];
  function iconFor(value) {
    if (!icons.has(value)) {
      const image=document.createElement('canvas');
      art.icon(image,typeof value==='string'?{key:value}:{id:value});
      icons.set(value,image);
    }
    return icons.get(value);
  }
  function draw() {
    art.scene(canvas,state,view);
    dirty=false;
  }
  function resize() {
    if (!dialog.open) return;
    Object.assign(view,art.resize(canvas));
    art.sky($('homeSky'),view.night);
    draw();
    arrows();
  }
  function loop(now) {
    if (!dialog.open) return;
    if (dirty || now-last>=50) {
      const dt=Math.min(.1,(now-last)/1000);
      last=now;
      if (view.fx) {
        view.fx.t+=dt/(view.fx.win?2.4:.57);
        if (view.fx.t>=1) view.fx=null;
        dirty=true;
      }
      if (!reduced.matches && !view.top && state.land.some(col=>col.at(-1)?.key)) {
        view.time+=dt;
        dirty=true;
      }
      if (dirty) draw();
    }
    frame=requestAnimationFrame(loop);
  }
  const unlocked=key=>C.unlocked(state,key);
  function tip(message,key=null) {
    $('buildTip').textContent=message;
    lesson=key;
    $('homeLearn').hidden=!key;
    if (key) $('homeLearn').textContent=`去学「${key}」▶`;
  }
  function guide() {
    const hasThings=state.land.some(col=>col.length);
    if (mode==='erase') return tip('点最上面一块，原砖送回背包。');
    if (mode==='play') return tip(hasThings?'说“答题”或点作品，认对拼音让它动起来！':'先选一块积木，搭出你的家吧！');
    if (tab==='plan') {
      const plan=C.planFor(selection);
      if (!unlocked(selection)) return tip(`${plan.py} · ${selection}　解锁${plan.name}`,selection);
      const material=C.basicBrick(state);
      if (material===undefined) return tip('需要 1 块普通砖，去拼一句或收回一块吧！');
      return tip(`${plan.py} · ${selection}　点格子造${plan.name}（${C.rules.blocks[material]} ×1）`);
    }
    if (!state.inventory[selection]) return tip('这块用完啦！换一块，或拼一句赚积木。');
    tip(hasThings?'点积木往上搭，拖动小岛换个角度！':'点草地放积木，再点一下搭高高！');
  }
  function controls() {
    const key=tab==='plan'?selection:null;
    const id=key?C.basicBrick(state):selection;
    view.preview=mode==='build' && state.inventory[id] && (!key || unlocked(key))?{id,key}:null;
    dirty=true;
    $('undoBuild').disabled=!undo.length;
    $('recycle').setAttribute('aria-pressed',mode==='erase');
    $('homePlay').setAttribute('aria-pressed',mode==='play');
    $('brickTab').setAttribute('aria-pressed',tab==='brick' && mode==='build');
    $('planTab').setAttribute('aria-pressed',tab==='plan' && mode==='build');
    $('planTab').querySelector('small').textContent=`${C.plans.filter(p=>unlocked(p.key)).length}/${C.plans.length}`;
    $('overhead').textContent=view.top?'立体':'俯视';
    $('overhead').setAttribute('aria-pressed',view.top);
    $('homeTime').textContent=view.night?'☀':'☾';
    $('homeTime').setAttribute('aria-label',view.night?'切换到白天':'切换到夜晚');
    dialog.dataset.night=view.night;
    for (const button of palette.children) {
      const planKey=button.dataset.key;
      const value=planKey??Number(button.dataset.id);
      button.classList.toggle('chosen',mode==='build' && selection===value);
      button.setAttribute('aria-pressed',button.classList.contains('chosen'));
      if (planKey) button.classList.toggle('lit',state.lit.includes(planKey));
      else {
        button.disabled=state.inventory[value]===0;
        button.querySelector('b').textContent=`×${state.inventory[value]}`;
      }
    }
  }
  function arrows() {
    $('shelfPrev').disabled=palette.scrollLeft<2;
    $('shelfNext').disabled=palette.scrollLeft+palette.clientWidth>=palette.scrollWidth-2;
  }
  palette.onscroll=arrows;
  for(const [id,sign] of [['shelfPrev',-1],['shelfNext',1]]) {
    $(id).onclick=()=>palette.scrollBy({left:sign*palette.clientWidth*.84,behavior:reduced.matches?'instant':'smooth'});
  }
  function choose(value) {
    mode='build';
    selection=value;
    controls();
    guide();
    palette.querySelector('.chosen')?.scrollIntoView({block:'nearest',inline:'nearest'});
    arrows();
  }
  function shelf(kind,key) {
    tab=kind;
    palette.replaceChildren();
    const values=kind==='plan'?C.plans.map(p=>p.key):C.rules.blocks.map((_,i)=>i);
    for(const value of values) {
      const btn=document.createElement('button'),img=iconFor(value);
      const name=document.createElement('span');
      if (kind==='plan') {
        const p=C.planFor(value),py=document.createElement('small');
        py.textContent=`${p.py} ${value}`;
        name.textContent=p.name;
        btn.dataset.key=value;
        btn.classList.toggle('locked',!unlocked(value));
        btn.setAttribute('aria-label',`${p.name}，${py.textContent}，${unlocked(value)?'已解锁':'去学习'}`);
        btn.append(img,py,name);
      } else {
        name.textContent=C.rules.blocks[value];
        btn.dataset.id=value;
        btn.append(img,name,document.createElement('b'));
      }
      btn.onclick=()=>{
        silence();
        choose(value);
        if (kind==='plan') speak(`${value}。${name.textContent}。`);
        else sound([523]);
      };
      palette.append(btn);
    }
    palette.scrollLeft=0;
    const preferred=kind==='plan'?values.find(unlocked):values.find(id=>state.inventory[id]);
    choose(key??preferred??values[0]);
  }
  function open(s,showPlans,key) {
    if (dialog.open) return;
    state=s;
    undo.length=0;
    question=drag=view.fx=null;
    view.hover=-1;
    quiz.hidden=true;
    if (state.pet) CraftArt.pet($('homeFriend'),state.pet);
    else CraftArt.sprite($('homeFriend'),'hero');
    C.rules.blocks.forEach((_,i)=>iconFor(i));
    C.plans.forEach(p=>iconFor(p.key));
    dialog.showModal();
    const freshPlan=state.round.reward?.plans?.[0];
    const empty=!state.land.some(col=>col.length);
    const plans=showPlans || freshPlan || (empty && (!state.inventory.some(Boolean) || C.plans.some(p=>unlocked(p.key))));
    shelf(plans?'plan':'brick',key??freshPlan);
    resize();
    syncMusic();
    last=performance.now();
    frame=requestAnimationFrame(loop);
  }
  dialog.onclose=()=>{
    cancelAnimationFrame(frame);
    if (!quiz.hidden) closeQuiz();
    silence();
    leave(dialog.returnValue==='learn'?lesson:null);
    dialog.returnValue='';
  };
  dialog.oncancel=e=>{
    if (!quiz.hidden) { e.preventDefault(); closeQuiz(); }
  };
  $('finish').onclick=()=>dialog.close();
  $('homeLearn').onclick=()=>dialog.close('learn');
  $('brickTab').onclick=()=>shelf('brick');
  $('planTab').onclick=()=>shelf('plan');
  $('homeTime').onclick=()=>{
    view.night=!view.night;
    controls();
    art.sky($('homeSky'),view.night);
    dirty=true;
    sound(view.night?[659,523]:[523,784]);
  };
  function setMode(next) {
    mode=mode===next?'build':next;
    controls();
    guide();
  }
  $('recycle').onclick=()=>setMode('erase');
  $('homePlay').onclick=()=>setMode('play');
  function changed(cell,win=false) {
    save();
    controls();
    view.fx=reduced.matches?null:{cell,win,t:0};
    dirty=true;
  }
  function interact(cell) {
    if (cell<0 || !quiz.hidden) return;
    const pile=state.land[cell],lastItem=pile.at(-1);
    if (mode==='play') return challenge(cell);
    const erase=mode==='erase';
    if (erase && !lastItem) return tip('这里是空地，点积木就能收回。');
    const key=!erase && tab==='plan'?selection:null;
    if (!erase && lastItem?.key) return challenge(cell);
    if (key && !unlocked(key)) return guide();
    if (!erase && pile.length>=C.rules.height) return tip('已经搭到最高啦，试试旁边的格子！');
    const id=erase?null:key?C.basicBrick(state):selection;
    if (!C.build(state,cell,id,key)) return guide();
    undo.push({cell,removed:erase?lastItem:null});
    sound(erase?[440,330]:key?[523,659,784,1047]:[392+pile.length*48,587+pile.length*48]);
    changed(cell);
    if (erase) tip(`${C.rules.blocks[lastItem.id]}回到背包啦！`);
    else if (key) tip(`${C.planFor(key).name}搭好啦！说“答题”或点它玩认字游戏。`);
    else if (!state.inventory[id]) {
      const next=C.basicBrick(state);
      if (next!==undefined) choose(next);
      tip(next!==undefined?`换成${C.rules.blocks[next]}啦！`:
        state.inventory.some(Boolean)?'普通砖用完啦！可以选一块宝石，或拼一句赚积木。':'积木用完啦，拼一句再来！');
    } else tip(`搭到第 ${pile.length} 层啦！还能换图纸造新东西。`);
  }
  $('undoBuild').onclick=()=>{
    const change=undo.at(-1);
    if (!change) return;
    const {cell,removed}=change;
    if (!C.build(state,cell,removed?.id??null,removed?.key??null)) return;
    undo.pop();
    changed(cell);
    sound([523,392]);
    tip('上一步撤销啦！');
  };
  function closeQuiz() {
    silence();
    quiz.hidden=true;
    for (const child of dialog.children) child.inert=false;
    question=null;
    if (dialog.open) canvas.focus({preventScroll:true});
  }
  $('quitQuiz').onclick=closeQuiz;
  function challenge(cell) {
    question=C.homeQuestion(state,cell);
    if (!question) return tip('先搭点东西，再点它玩认字游戏吧！');
    silence();
    const item=state.land[cell].at(-1);
    art.icon($('toyPicture'),item);
    $('toyPy').textContent=question.pinyin;
    $('toyHint').textContent=item.key && !state.lit.includes(item.key)?'第一次点亮这张图纸，奖励星星砖！':'说出汉字，或说左边、中间、右边。';
    $('toyWords').replaceChildren(...question.choices.map(ch=>{
      const btn=document.createElement('button');
      btn.className='btn';
      btn.textContent=ch;
      btn.onclick=async()=>{
        if (ch!==question.char) {
          sound([330,247]);
          btn.classList.add('miss');
          $('toyHint').textContent=`再试试！找读 ${question.pinyin} 的字。`;
          return;
        }
        const asked=question;
        if (!await check(asked) || asked!==question || !dialog.open) return;
        const prize=C.lightPlan(state,cell,ch);
        const message=item.key?`${ch} · ${question.pinyin}　${C.planFor(ch).action}`:`答对啦！${ch} · ${question.pinyin}`;
        closeQuiz();
        readAnswer(asked,()=>{});
        sound([523,659,784,1047]);
        tip(message+(prize?'　星星砖 +1':''));
        changed(cell,true);
      };
      return btn;
    }));
    quiz.hidden=false;
    for (const child of dialog.children) child.inert=child!==quiz;
    $('toyWords').firstChild.focus({preventScroll:true});
    readWord(question);
  }

  function rotate(delta) {
    view.top=false;
    view.angle+=delta;
    view.hover=-1;
    controls();
    dirty=true;
  }
  $('turnLeft').onclick=()=>rotate(-Math.PI/2);
  $('turnRight').onclick=()=>rotate(Math.PI/2);
  $('overhead').onclick=()=>{
    view.top=!view.top;
    controls();
    view.hover=-1;
    dirty=true;
  };
  // 从最后绘制的面开始命中测试，点击屋顶和墙面都能选中对应地块。
  function hit(e) {
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)*view.dpr,y=(e.clientY-rect.top)*view.dpr;
    return view.hits.findLast(([,path])=>view.c.isPointInPath(path,x,y))?.[0]??-1;
  }
  canvas.onpointerdown=e=>{
    if (drag || e.button!==0) return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle:view.angle,moved:false};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if (!drag) {
      view.hover=hit(e);
      dirty=true;
    } else if (drag.id===e.pointerId) {
      const dx=e.clientX-drag.x;
      if (Math.hypot(dx,e.clientY-drag.y)>8) drag.moved=true;
      if (drag.moved && !view.top) {
        view.angle=drag.angle-dx*5/view.w;
        view.hover=-1;
        dirty=true;
      }
    }
  };
  canvas.onpointerleave=()=>{view.hover=-1;dirty=true;};
  canvas.onpointerup=e=>{
    if (e.pointerId!==drag?.id) return;
    view.hover=-1;
    dirty=true;
    if (!drag.moved) {
      const cell=hit(e);
      if (cell<0) enterMaze();
      else interact(cell);
    }
    drag=null;
  };
  canvas.onpointercancel=()=>{drag=null;};
  canvas.onkeydown=e=>{
    const {columns}=C.rules;
    const delta={ArrowRight:1,ArrowLeft:-1,ArrowDown:columns,ArrowUp:-columns}[e.key];
    if (!delta && e.key!=='Enter' && e.key!==' ') return;
    e.preventDefault();
    if (view.hover===-1) view.hover=Math.floor(state.land.length/2);
    else if (delta) view.hover=Math.max(0,Math.min(state.land.length-1,view.hover+delta));
    else interact(view.hover);
    dirty=true;
  };
  window.addEventListener('resize',resize);
  function command(cmd) {
    const {name}=cmd;
    if (cmd.pause) pause();
    else if (question) {
      if (cmd.back) closeQuiz();
      else if (cmd.listen) readWord(question);
      else {
        const i=cmd.choose(question.choices);
        if (i<0) return false;
        $('toyWords').children[i].click();
      }
    }
    else if (cmd.back || name==='完成') dialog.close();
    else if (cmd.maze) enterMaze();
    else if (cmd.race && !$('raceFromBuild').disabled) $('raceFromBuild').click();
    else if (/^(?:去学|去学习)$/.test(name) && lesson) $('homeLearn').click();
    else if (/^(?:汉字)?图纸$/.test(name)) shelf('plan');
    else if (/^(?:我的方块|方块|积木|砖块)$/.test(name)) shelf('brick');
    else if (name==='撤销') $('undoBuild').click();
    else if (name==='收回') $('recycle').click();
    else if (/^(?:向|往)?[左右]转$/.test(name)) rotate((name.includes('左')?-1:1)*Math.PI/2);
    else if (/^(?:答题|玩一玩|认字|玩认字游戏)$/.test(name)) {
      const cell=state.land[view.hover]?.length ? view.hover : state.land.findIndex(col=>col.length);
      if (cell<0) {
        tip('说“放一块”，先搭一块积木吧！');
        speak($('buildTip').textContent);
      } else challenge(cell);
    }
    else if (cmd.direction || /^(?:放一块|放下|放这里|搭一块|建造|确定|中间)$/.test(name)) {
      const {columns,rows}=C.rules;
      const center=Math.floor(columns*rows/2);
      if (view.hover<0 || name==='中间') view.hover=center;
      const col=view.hover%columns, row=Math.floor(view.hover/columns);
      if (cmd.direction) {
        const delta={left:col?-1:0,right:col<columns-1?1:0,up:row?-columns:0,down:row<rows-1?columns:0};
        view.hover+=delta[cmd.direction];
      } else interact(view.hover);
      dirty=true;
    }
    else {
      const plan=C.plans.find(p=>p.key===cmd.answer || p.name===cmd.answer);
      const id=C.rules.blocks.indexOf(cmd.answer);
      if (plan) {
        shelf('plan',plan.key);
        speak(`${plan.key}。${plan.name}。`);
      }
      else if (id>=0 && state.inventory[id]) shelf('brick',id);
      else return false;
    }
    return true;
  }
  const context=()=>({scene:question?'家园认字答题':'建造家园',target:question?.char || (tab==='plan'?selection:C.rules.blocks[selection]),
    pinyin:question?.pinyin});
  return {open,command,context};
};
