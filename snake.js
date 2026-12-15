'use strict';
// 果冻贪吃蛇：碰撞按格子计算，绘制和点击共用一个透视相机。
window.createSnake = function ({menu, sound, say, readWord, silence, syncMusic, check, finish, exit}) {
  const $=id=>document.getElementById(id);
  const dialog=$('snake'), canvas=$('snakeIsland'), ctx=canvas.getContext('2d');
  const backdrop=document.createElement('canvas'), talk=$('snakeTalk'), card=$('snakeCard');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // 转屏只旋转视角，不打乱题目、移动路径和蛇身。
  const stride=9, steps=[-stride,1,stride,-1];
  let portrait,cols,rows;
  const xy=id=>portrait ? [6-Math.floor(id/stride),id%stride] : [id%stride,Math.floor(id/stride)];
  const valid=(id,next)=>next>=0 && next<63 && Math.abs(next%stride-id%stride)<=1;
  const paints=[
    ['#ffcb42','#fff294','#c26923'],['#fd86ac','#ffdbde','#c43e70'],
    ['#5fe6ff','#d7ffff','#178cbf'],['#c59aff','#f8e1ff','#8750c6'],
    ['#ff9764','#ffe1a4','#d04d28'],['#fff6ad','#fffef3','#c3893a']
  ];
  let w,h,scale,top,depth,unit,frame,last,time;
  let body,food,target,total,mode,route,direction,step,reaction,swipe;

  function setMode(next) {
    mode=dialog.dataset.mode=next;
    card.hidden=next==='play' || next==='checking';
    $('snakePause').hidden=next==='won';
    $('snakePause').disabled=next==='checking';
    $('snakePause').textContent=next==='paused'?'▶':'Ⅱ';
    $('snakePause').setAttribute('aria-label',next==='paused'?'继续':'暂停');
    if (next==='paused') {
      card.querySelector('h2').textContent='小蛇歇一会儿';
      card.querySelector('p').textContent='想好了就继续找字吧！';
      $('snakePlay').textContent='继续 ▶';
    }
    syncMusic();
  }
  function updateScore() {
    $('snakeScore').querySelector('b').textContent=`${total-food.length}/${total}`;
  }
  function ask() {
    target=food[Math.floor(Math.random()*food.length)];
    talk.className='';
    const py=document.createElement('b');
    py.textContent=target.pinyin;
    talk.replaceChildren('说出或点选读 ',py,' 的字');
    readWord(target);
  }
  function reset(items) {
    body=innerWidth<innerHeight*.85 ? [31,22,13,12,11] : [31,30,29,38,47];
    direction=step=reaction=swipe=null;
    route=[];
    time=.5;
    total=items.length;
    // 方块之间留一条空路，孩子可以绕过去，也可以点字自动走近。
    const cells=[0,3,6,19,23,26,36,42,55,58,62];
    food=items.map((item,i)=>{
      const id=cells.splice(Math.floor(Math.random()*cells.length),1)[0];
      const button=document.createElement('button');
      button.setAttribute('aria-label',item.char);
      button.onclick=()=>go(id);
      return {...item,id,button,paint:paints[i]};
    });
    $('snakeFoods').replaceChildren(...food.map(item=>item.button));
    updateScore();
    ask();
    setMode('play');
    resize();
    dialog.focus({preventScroll:true});
  }
  function open() {
    const items=menu();
    if (dialog.open || !items.length) return false;
    cancelAnimationFrame(frame);
    dialog.showModal();
    reset(items);
    last=performance.now();
    frame=requestAnimationFrame(loop);
    return true;
  }
  function pause() {
    if (mode==='play') {
      silence();
      setMode('paused');
    } else if (mode==='paused') {
      setMode('play');
      if (reaction && !reaction.done) playLine();
      dialog.focus({preventScroll:true});
    }
  }
  $('leaveSnake').onclick=()=>dialog.close();
  $('snakePause').onclick=pause;
  $('snakePlay').onclick=()=>mode==='won'?reset(menu()):pause();
  dialog.onclose=()=>{
    if (dialog.open) return; // close 事件可能晚于重新开局。
    cancelAnimationFrame(frame);
    silence();
    reaction=null;
    $('snakeFoods').replaceChildren();
    delete dialog.dataset.mode;
    exit();
  };
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && dialog.open && mode==='play') pause();
  });

  function path(start,goal,avoidBody) {
    const blocked=new Set(food.map(q=>q.id));
    if (avoidBody) body.forEach(id=>blocked.add(id));
    blocked.delete(goal);
    const queue=[start], previous=new Map([[start,null]]);
    for (const id of queue) {
      if (id===goal) {
        const result=[];
        for (let i=goal;i!==start;i=previous.get(i)) result.unshift(i);
        return result;
      }
      for (const delta of steps) {
        const next=id+delta;
        if (!valid(id,next) || blocked.has(next) || previous.has(next)) continue;
        queue.push(next);
        previous.set(next,id);
      }
    }
    return null;
  }
  function go(id) {
    if (mode!=='play' || reaction) return;
    const start=step?.to ?? body[0];
    direction=null;
    // 被自己的尾巴围住时允许从尾巴上跨过，不会卡死或损失进度。
    route=path(start,id,true) || path(start,id,false) || [];
  }
  function turn(key) {
    if (mode!=='play' || reaction) return;
    route=[];
    direction=portrait ? {up:-1,right:-stride,down:1,left:stride}[key] :
      {up:-stride,right:1,down:stride,left:-1}[key];
  }
  for (const btn of dialog.querySelectorAll('[data-step]')) btn.onclick=()=>turn(btn.dataset.step);
  dialog.onkeydown=e=>{
    const key={arrowleft:'left',arrowright:'right',arrowup:'up',arrowdown:'down',a:'left',d:'right',w:'up',s:'down'}[e.key.toLowerCase()];
    if (e.repeat && (key || e.key==='Enter' || e.code==='Space')) return e.preventDefault();
    if (key) { e.preventDefault(); turn(key); }
    if (e.code==='Space' && e.target===dialog) { e.preventDefault(); pause(); }
  };
  canvas.onpointerdown=e=>{
    if (mode!=='play' || reaction) return;
    swipe=[e.clientX,e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointerup=e=>{
    if (!swipe) return;
    const dx=e.clientX-swipe[0],dy=e.clientY-swipe[1];
    swipe=null;
    if (Math.hypot(dx,dy)>18) {
      turn(Math.abs(dx)>Math.abs(dy) ? (dx>0?'right':'left') : (dy>0?'down':'up'));
    } else {
      const z=(e.clientY-top)/depth;
      const x=(e.clientX-w/2)/(unit*(.82+.18*z/rows))+cols/2;
      if (x>=0 && x<cols && z>=0 && z<rows) {
        go(portrait ? (6-Math.floor(x))*stride+Math.floor(z) : Math.floor(z)*stride+Math.floor(x));
      }
    }
  };
  canvas.onpointercancel=()=>{swipe=null;};

  function playLine() {
    const current=reaction;
    const phrase=current.correct ? `这个「${target.char}」字好好吃呀！` : '咦，不是这个字。再找找吧！';
    talk.className=current.correct?'yum':'oops';
    talk.textContent=current.correct?`${target.char}  ·  ${target.pinyin}`:phrase;
    say(current.correct?target.pinyin:null,phrase,()=>{
      if (reaction===current) talk.textContent=phrase;
    },()=>{
      if (reaction!==current) return;
      current.done=true;
      if (!current.correct) sound([392,196,392,196]);
    });
  }
  async function collide(item) {
    direction=swipe=null;
    route=[];
    dialog.focus({preventScroll:true});
    const correct=item===target;
    if (correct) {
      // 跟读期间停在相邻格，切后台由跟读框暂停和重试。新一局会创建新的食物对象。
      setMode('checking');
      let passed;
      try { passed=await check({char:item.char,pinyin:item.pinyin}); }
      catch { passed=false; }
      if (!dialog.open || mode!=='checking' || target!==item) return;
      setMode('play');
      if (passed!==true) return;
      body.unshift(item.id);
      item.button.remove();
      food=food.filter(f=>f!==item);
      updateScore();
      sound([659,880,1047]);
    }
    // 错字留在原地，蛇头退回碰撞前的格子，不会持续触发同一段声音。
    reaction={correct,age:0,done:false,id:item.id};
    playLine();
  }
  function advance(dt) {
    time+=dt;
    if (reaction) {
      reaction.age+=dt;
      if (!reaction.done || reaction.age<1.25) return;
      const ate=reaction.correct;
      reaction=null;
      if (!food.length) {
        setMode('won');
        card.querySelector('h2').textContent='小蛇吃饱啦！';
        card.querySelector('p').textContent=finish();
        $('snakePlay').textContent='再玩一局';
        sound([523,659,784,1047,1318]);
      } else if (ate) ask();
      else {
        talk.className='';
        talk.textContent=`再找找，哪个字读 ${target.pinyin}？`;
      }
      return;
    }
    if (!step && (route.length || direction)) {
      const auto=route.length>0;
      const to=auto?route.shift():body[0]+direction;
      if (!valid(body[0],to) || (!auto && body.includes(to))) {
        direction=null;
        return;
      }
      step={to,t:0,duration:auto ? .155 : .36};
    }
    if (!step) return;
    step.t=Math.min(1,step.t+dt/step.duration);
    if (step.t===1) {
      const to=step.to;
      step=null;
      const item=food.find(f=>f.id===to);
      if (item) collide(item);
      else { body.unshift(to); body.pop(); }
    }
  }

  // 世界坐标 x 为列，z 为朝向镜头的行，y 为离地高度。
  function project(x,z,y=0) {
    const k=unit*(.82+.18*z/rows);
    return [w/2+(x-cols/2)*k, top+depth*z-y*k,k];
  }
  function tile(c,x,z,size,height,color,y=0) {
    const half=size/2;
    const a=project(x-half,z-half,y+height),b=project(x+half,z-half,y+height);
    const d=project(x-half,z+half,y+height),e=project(x+half,z+half,y+height);
    const f=project(x-half,z+half,y),g=project(x+half,z+half,y);
    const face=(points,fill)=>{
      c.fillStyle=fill;
      c.beginPath();
      for (const p of points) c.lineTo(p[0],p[1]);
      c.closePath(); c.fill();
    };
    face([a,b,e,d],color[1]);
    face([d,e,g,f],color[2]);
    return [d[0],d[1],e[0]-d[0],f[1]-d[1]];
  }
  function resize() {
    if (!dialog.open) return;
    w=canvas.clientWidth; h=canvas.clientHeight;
    if (!w || !h) return;
    scale=Math.min(window.devicePixelRatio||1,2);
    backdrop.width=canvas.width=Math.round(w*scale);
    backdrop.height=canvas.height=Math.round(h*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    const c=backdrop.getContext('2d');
    c.scale(scale,scale);
    portrait=w<h*.85;
    cols=portrait?7:9;
    rows=portrait?9:7;
    const sky=h<=560?53:w<=520?176:Math.max(125,h*.19);
    const bottom=Math.max(68,h*.125);
    const available=Math.max(60,h-sky-bottom);
    unit=Math.min(w/(cols+.85),available/(rows*.6+1.42));
    depth=Math.min(unit*1.02,(available-unit*1.42)/rows);
    top=sky+unit*1.06+(available-depth*rows-unit*1.42)*.5;
    const horizon=top-unit*.48;
    const gradient=c.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,'#53c9ff');
    gradient.addColorStop(Math.min(1,horizon/h),'#d8ffeb');
    gradient.addColorStop(Math.min(1,horizon/h+.012),'#67f7de');
    gradient.addColorStop(1,'#129edb');
    c.fillStyle=gradient;c.fillRect(0,0,w,h);
    let seed=70;
    const rand=()=> (seed=seed*16807%2147483647)/2147483647;
    function rect(x,y,b,t,color) {
      c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.ceil(b),Math.ceil(t));
    }
    for (let i=0;i<12;i++) {
      const x=rand()*w,y=rand()*horizon*.74,u=unit*(.2+rand()*.38);
      rect(x-u,y,u*3,u*.38,'#fffdf4ae');
      rect(x-u*.4,y-u*.33,u*1.7,u*.35,'#fffdf4ae');
    }
    for (let i=0;i<2;i++) {
      for(let x=-unit;x<w;x+=unit*.42) {
        const height=(rand()*.6+.15+Math.abs(Math.cos(x/unit*.57))*1.2)*unit*(1-i*.46);
        const y=horizon-height+i*unit*.13;
        rect(x,y,unit*.44,height,i?'#3ab995':'#78daca');
        rect(x,y,unit*.44,unit*.135,i?'#96dd59':'#a6eada');
      }
    }
    for(let i=0;i<290;i++){
      const x=rand()*w,y=horizon+rand()*(h-horizon);
      rect(x,y,unit*(.06+rand()*.64),2+rand()*3,i%3?'#d1fff761':'#008aca35');
    }
    // 两侧糖果树小岛
    for (const sign of [-1,1]) {
      const x=w/2+sign*(unit*4.85+w*.042),y=top+depth*(sign<0?2:4.8);
      const u=unit*.18;
      rect(x-8*u,y,16*u,2*u,'#d99c4d'); rect(x-9*u,y-2*u,18*u,2*u,'#ffe999');
      rect(x-7*u,y-3*u,14*u,2*u,'#82d239'); rect(x-u,y-10*u,2*u,7*u,'#8f5025');
      for(let i=0;i<3;i++){
        rect(x-(6-i*1.5)*u,y-(8+i*3)*u,(12-i*3)*u,4*u,'#159469');
        rect(x-(6-i*1.5)*u,y-(9+i*3)*u,(11-i*3)*u,3*u,i===2?'#b4ed4b':'#55ce53');
      }
      for(const [a,b] of [[-4,8],[1,11],[3,7],[-2,13]]){
        rect(x+a*u,y-b*u,u*1.55,u*1.6,'#ff5264'); rect(x+a*u,y-b*u,u*.7,u*.6,'#fff5ad');
      }
    }
    for(let z=0;z<rows;z++) for(let x=0;x<cols;x++) {
      const green=(x+z)%2?'#a9e857':'#baf369';
      tile(c,x+.5,z+.5,1.016,.36,['','#ffd289','#99623c'],-.36);
      tile(c,x+.5,z+.5,1.006,.21,['',green,'#4ba456'],-.21);
      const [px,py,k]=project(x+.21,z+.21);
      rect(px,py,k*.09,k*.038,'#78be4380');
      rect(px+k*.1,py-k*.04,k*.045,k*.1,'#78be4380');
      if (rand()<.27) {
        rect(px+.42*k,py+.15*k,k*.17,k*.06,'#fffde9');
        rect(px+.48*k,py+.09*k,k*.06,k*.17,'#fffde9');
        rect(px+.48*k,py+.15*k,k*.06,k*.06,'#ffab1e');
      }
    }
    for (const item of food) item.layout=null;
  }
  window.addEventListener('resize',resize);

  function shadow(x,z,s) {
    const [px,py,k]=project(x,z);
    ctx.fillStyle='#30692445';
    ctx.beginPath();ctx.ellipse(px,py+k*.15,k*s,k*.24,0,0,Math.PI*2);ctx.fill();
  }
  function block(x,z,s,t,paint,elevation=0) {
    const [a,b,width,height]=tile(ctx,x,z,s,t,paint,elevation);
    const edge=width*.055;
    // 高光沿顶面收窄，靠镜头的一面加深，保持方块棱角清晰。
    ctx.fillStyle='#ffffff91';
    ctx.fillRect(a+edge*1.7,b-depth*s*.79,width*.27,edge);
    ctx.fillRect(a+edge*1.7,b-depth*s*.79,edge,depth*s*.25);
    ctx.fillStyle=paint[0];ctx.fillRect(a+edge,b,width-edge*2,height-edge*1.4);
    ctx.fillStyle='#fff9db99';ctx.fillRect(a+edge,b,width-edge*2,edge);
    ctx.fillStyle='#ffffff47';ctx.fillRect(a+edge,b,edge,height-edge*1.4);
    ctx.fillStyle='#20155819';ctx.fillRect(a+width-edge*2,b+edge,edge,height-edge*2);
    return [a,b,width,height];
  }
  function drawFood(item) {
    const [x,z]=xy(item.id);
    const wrong=reaction?.id===item.id;
    // 前后紧挨时把字面挪到可见位置，点击热区也跟着移动。
    const [hx,hz]=xy(body[0]);
    const gap=hx===x ? hz-z : 0;
    const offset=gap===-1 ? -.21 : gap>0 ? Math.max(0,1.56-gap*depth/unit) : 0;
    const lift=reduced.matches?0:.025*Math.sin(time*3+item.id);
    shadow(x+.5,z+.5,.46);
    const [a,b,s,t]=block(x+.5,z+.5,.86,.76,item.paint,.07+lift+offset);
    if (item.layout!==offset) {
      item.layout=offset;
      const width=Math.max(36,s*1.12),height=Math.max(38,t+depth*.52);
      Object.assign(item.button.style,{left:a+(s-width)/2+'px',top:b+t-height+'px',width:width+'px',height:height+'px'});
    }
    ctx.font=`900 ${t*.81}px "Microsoft YaHei",sans-serif`;
    ctx.fillStyle='#33234c';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(item.char,a+s*.5,b+t*.51);
    if (wrong) {
      ctx.strokeStyle='#e82f3b';ctx.lineWidth=s*.095;
      ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(a+s,b+t);ctx.moveTo(a+s,b);ctx.lineTo(a,b+t);ctx.stroke();
    }
  }
  function drawBody(i) {
    const [x,z]=xy(body[i]);
    const [toX,toZ]=xy(step?(i?body[i-1]:step.to):body[i]);
    const mix=step && !reduced.matches?step.t:0;
    const px=x+.5+(toX-x)*mix,pz=z+.5+(toZ-z)*mix;
    shadow(px,pz,i ? .5 : .66);
    if (i) {
      const size=i===body.length-1 ? .61 : .88;
      const paint=i%2?['#23c67d','#64faa4','#098767']:['#29c6b7','#81fff0','#098b8b'];
      const [a,b,s,t]=block(px,pz,size,size*.66,paint);
      ctx.fillStyle='#acf98e';ctx.fillRect(a+s*.28,b+t*.46,s*.44,t*.27);
      return;
    }
    const angry=reaction && !reaction.correct;
    const [a,b,s,t]=block(px,pz,1.13,1.04,angry?['#ffb376','#ffd2a6','#c75344']:['#58f39d','#bbff92','#08755e']);
    ctx.save();
    ctx.translate(a,b);ctx.scale(s,t);
    function r(x,y,u,v,color) { ctx.fillStyle=color;ctx.fillRect(x,y,u,v); }
    // 奶油色额头拼音牌、果冻大眼睛、脸颊和分叉小舌头。
    r(-.035,-.07,1.07,.49,'#155560');r(-.01,-.04,1.02,.43,'#ffffcd');
    ctx.fillStyle='#173451';ctx.font='bold .36px Arial,"Microsoft YaHei",sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(target.pinyin,.5,.18,.97);
    const blink=time%3.8<.13 || reaction?.correct;
    for (const x of [.22,.78]) {
      if (blink) {
        r(x-.1,.56,.2,.06,'#163352'); r(x-.055,.515,.11,.06,'#163352');
      } else {
        r(x-.12,.45,.24,.27,'#fffef1');r(x-.077,.46,.154,.235,'#112745');r(x-.035,.47,.07,.08,'#fff');
      }
      r(x-.1,.736,.20,.06,'#ff7c95');
    }
    r(.39,.74,.22,.07,'#28344d');r(.44,.8,.12,.045,'#28344d');
    if (Math.sin(time*5)>-.5) {
      r(.46,.81,.08,.19,'#ff5579');r(.422,.98,.078,.065,'#ff5579');r(.51,.98,.078,.065,'#ff5579');
    }
    r(.26,-.27,.48,.18,'#bf6212');r(.26,-.31,.48,.17,'#ffdf44');
    for (const x of [.26,.45,.64]) r(x,-.42,.10,.14,'#ffcf22');
    r(.45,-.28,.10,.10,'#fb5682');
    ctx.restore();
  }
  function draw() {
    ctx.drawImage(backdrop,0,0,w,h);
    for(let i=body.length-1;i>0;i--) drawBody(i);
    for(const item of food) drawFood(item);
    drawBody(0);
    if (reaction?.correct && !reduced.matches && reaction.age<.85) {
      const [x,z]=xy(body[0]), [px,py,k]=project(x+.5,z+.5,.7);
      const t=reaction.age/.85;
      ctx.globalAlpha=1-t;
      for(let i=0;i<16;i++){
        ctx.fillStyle=paints[i%paints.length][0];
        ctx.fillRect(px+Math.cos(i*2.4)*k*t*1.6,py+(Math.sin(i*2.4)-.4)*k*t*1.3,9,9);
      }
      ctx.globalAlpha=1;
    }
  }
  function loop(now) {
    if (!dialog.open) return;
    if (mode==='play') advance(Math.min(.075,(now-last)/1000));
    last=now;
    draw();
    frame=requestAnimationFrame(loop);
  }
  function command(cmd) {
    if (cmd.back) dialog.close();
    else if ((cmd.pause && mode==='play') || (cmd.resume && mode==='paused')) pause();
    else if (mode==='won' && cmd.replay) reset(menu());
    else if (mode!=='play' || reaction) return false;
    else if (cmd.listen) readWord(target);
    else {
      // 转屏后也按孩子看到的行、列编号，不依赖随机生成食物的次序。
      const items=food.map(item=>({item,point:xy(item.id)}))
        .sort((a,b)=>a.point[1]-b.point[1] || a.point[0]-b.point[0]);
      const positions=items.map(({point:[x,y]})=>
        (x<cols/3?'左':x>=cols*2/3?'右':'')+(y<rows/3?'上':y>=rows*2/3?'下':''));
      const i=cmd.choose(items.map(f=>f.item.char),positions.map(p=>positions.indexOf(p)===positions.lastIndexOf(p)?p:''));
      if (cmd.direction && /^(向|往)/.test(cmd.name)) turn(cmd.direction);
      else if (i>=0) go(items[i].item.id);
      else if (cmd.direction) turn(cmd.direction);
      else return false;
    }
    return true;
  }
  const context=()=>({scene:mode==='paused'?'贪吃蛇暂停':'果冻贪吃蛇',target:mode==='won'?'':target.char,
    pinyin:mode==='play'?target.pinyin:null});
  return {open,command,context};
};
