// 星轨飞车：用透视投影绘制立体赛道、方块和车身，不需要 WebGL、网络或外部模型。
window.createStarRace = function (callbacks) {
  'use strict';
  const {sound,syncMusic,finish,exit,questions,readAnswer,readWord,silence,check} = callbacks;
  const $ = id => document.getElementById(id);
  const dialog = $('race'), canvas = $('orbit'), ctx = canvas.getContext('2d');
  const sky = document.createElement('canvas');
  const colors = ['#ffd441','#ff8052','#fc65bd','#a586ff','#37f0dd'];
  const laneWidth = 2.15;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const choices = $('raceChoices'), feedback = $('raceFeedback');
  let w,h,unit,frame,last,letters,quiz,mode,elapsed,travel;
  let lane,car,progress,index,boost,particles,goBuild;
  let parts, rotation, swipe, launchTime;
  let reaction,testing=false;

  function setMode(value) {
    mode = dialog.dataset.mode = value;
    $('racePause').hidden = mode!=='drive' && mode!=='paused';
    $('racePause').textContent = mode==='paused'?'▶':'Ⅱ';
    $('racePause').setAttribute('aria-label',mode==='paused'?'继续':'暂停');
    $('raceBuild').hidden = mode!=='won';
    $('raceTitle').textContent = {ready:'火箭飞车工厂',paused:'休息一下',won:'飞跃彩虹桥！'}[mode] || '';
    $('takeOff').textContent = {ready:'一键搭好',paused:'继续飞 ▶',won:'再玩一次'}[mode] || '';
    if (mode==='paused') $('raceMessage').textContent = '飞车在等你哦！';
    last = performance.now();
    syncMusic();
  }
  function assemblyUI() {
    const ready = parts.length===letters.length;
    $('raceMessage').textContent = ready ? '说“发射”，再说出汉字或左、中、右！' :
      `说“出发”搭好飞车，也可以点字块！ ${parts.length}/${letters.length}`;
    $('takeOff').textContent = ready ? '发射！ ▶' : '一键搭好';
    [...$('cargo').children].forEach((tile,id)=>{
      const used = parts.some(p=>p.id===id);
      tile.setAttribute('aria-pressed',String(used));
      tile.setAttribute('aria-label',`${used?'拆下':'装上'}${letters[id]}`);
    });
  }
  function assemble(id) {
    if (mode!=='ready') return;
    const pos = parts.findIndex(p=>p.id===id);
    if (pos<0) {
      parts.push({id,char:letters[id]});
      burst(w/2,h*.49,12);
      sound([392+parts.length*60,659+parts.length*60]);
    } else {
      parts.splice(pos,1);
      sound([440,330]);
    }
    assemblyUI();
  }
  function updateCargo() {
    [...$('cargo').children].forEach((tile,i) => {
      tile.disabled=mode!=='ready';
      // 只点亮已答对的字，不在顶部提前给出答案。
      if (mode!=='ready') {
        tile.textContent = i<index ? letters[i] : '?';
        tile.removeAttribute('aria-label');
        tile.removeAttribute('aria-pressed');
      }
      tile.classList.toggle('charged',i<index);
      tile.classList.toggle('target',i===index && mode==='drive');
    });
    $('driveTip').textContent = index===letters.length ? '彩虹加速！' : '吃掉这个字';
    $('driveTip').disabled = index===letters.length;
  }
  function showQuestion() {
    feedback.hidden=true;
    reaction=null;
    choices.replaceChildren();
    updateCargo();
    const question=quiz[index];
    if (!question) return;
    // 上一题的选项被移除后，键盘焦点仍要留在飞车里。
    dialog.focus({preventScroll:true});
    choices.setAttribute('aria-label',`选出读 ${question.pinyin} 的字`);
    readWord(question);
    question.choices.forEach((char,i)=>{
      const button=document.createElement('button');
      button.setAttribute('aria-label',char);
      button.onclick=()=>choose(i);
      choices.append(button);
    });
  }
  function sayAnswer() {
    const current=reaction;
    readAnswer(quiz[index],()=>{ current.done=true; });
  }
  async function choose(i) {
    if (testing || mode!=='drive' || reaction || !quiz[index]?.choices[i]) return;
    lane=i-1;
    const q=quiz[index];
    const correct=q.choices[i]===q.char;
    if (correct) {
      testing=true;
      const passed=await check(q);
      testing=false;
      if (!passed || !dialog.open || quiz[index]!==q) return;
    }
    reaction={correct,age:0,done:false};
    const button=choices.children[i];
    button.className=correct?'hit':'miss';
    $('driveTip').disabled=true;
    if (!correct) {
      sound([395,220,395,220]);
      $('driveTip').textContent='再试一次';
      return;
    }
    const [x,y]=pickupPoint(lane);
    burst(x,y,26);
    boost=.85;
    $('driveTip').textContent='答对啦！';
    feedback.textContent=`答对了！这是「${q.char}」字`;
    feedback.hidden=false;
    sound([523,784,1047]);
    sayAnswer();
  }
  function reset() {
    quiz=questions();
    letters=quiz.map(q=>q.char);
    reaction=null;
    feedback.hidden=true;
    choices.replaceChildren();
    particles = [];
    index = progress = lane = car = boost = 0;
    parts = [];
    rotation = -.31;
    swipe = null;
    $('cargo').replaceChildren(...letters.map((ch,id)=>{
      const tile = document.createElement('button');
      tile.style.setProperty('--paint',colors[id]);
      tile.textContent = ch;
      tile.onclick=()=>assemble(id);
      return tile;
    }));
    updateCargo();
    assemblyUI();
  }
  function open() {
    if (dialog.open) return;
    elapsed = travel = 0;
    goBuild = false;
    dialog.showModal();
    setMode('ready');
    reset();
    resize();
    $('takeOff').focus({preventScroll:true});
    frame = requestAnimationFrame(loop);
  }
  function start() {
    if (mode==='won') {
      setMode('ready');
      reset();
      return;
    }
    if (mode==='ready') {
      if (parts.length<letters.length) {
        letters.forEach((char,id)=>{
          if (!parts.some(p=>p.id===id)) parts.push({id,char});
        });
        assemblyUI();
        burst(w/2,h*.49,34);
        sound([440,554,659,880]);
        return;
      }
      setMode('launch');
      launchTime=0;
      sound([330,440,554,659,880,1047]);
      return;
    }
    if (mode!=='paused' && mode!=='launch') return;
    const resuming=mode==='paused';
    setMode('drive');
    if (!resuming) {
      showQuestion();
      sound([392,523,784]);
    } else if (reaction?.correct && !reaction.done) sayAnswer();
    dialog.focus({preventScroll:true});
  }
  function pause() {
    if (mode==='drive') {
      silence();
      setMode('paused');
    }
    else if (mode==='paused') start();
  }
  function steer(step) {
    if (mode==='drive' && !reaction && quiz[index]) lane = Math.max(-1,Math.min(quiz[index].choices.length-2,lane+step));
  }
  $('takeOff').onclick = start;
  $('racePause').onclick = pause;
  $('leaveRace').onclick = () => dialog.close();
  $('raceBuild').onclick = () => { goBuild = true; dialog.close(); };
  $('steerLeft').onclick = () => steer(-1);
  $('steerRight').onclick = () => steer(1);
  $('driveTip').onclick = () => choose(lane+1);
  canvas.onpointerdown = e => {
    if (mode==='ready') {
      canvas.setPointerCapture(e.pointerId);
      swipe={x:e.clientX,rotation};
      return;
    }
    if (mode!=='drive' || reaction || !quiz[index]) return;
    const x = e.clientX-canvas.getBoundingClientRect().left-w/2;
    const dest = Math.abs(x)<unit*.84 ? 0 : Math.sign(x);
    if (quiz[index].choices[dest+1]) lane=dest;
  };
  canvas.onpointermove=e=>{
    if (mode==='ready' && swipe) rotation=swipe.rotation+(e.clientX-swipe.x)*.013;
  };
  canvas.onlostpointercapture=()=>{ swipe=null; };
  dialog.onkeydown = e => {
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault();
      steer(e.key==='ArrowLeft'?-1:1);
      if (mode==='drive') dialog.focus({preventScroll:true});
    } else if (mode==='drive' && !e.repeat && (/^[123]$/.test(e.key) || (e.key==='Enter' && e.target===dialog))) {
      e.preventDefault();
      choose(e.key==='Enter' ? lane+1 : Number(e.key)-1);
    } else if (e.code==='Space' && !e.repeat && e.target===dialog) {
      e.preventDefault();
      if (mode==='ready') start();
      else pause();
    }
  };
  dialog.onclose = () => {
    cancelAnimationFrame(frame);
    silence();
    choices.replaceChildren();
    feedback.hidden=true;
    delete dialog.dataset.mode;
    exit(goBuild);
  };
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && dialog.open && mode==='drive' && !testing) pause();
  });

  // 远景只在尺寸改变时绘制；星空、环形行星和像素城市使用分层剪影。
  function resize() {
    if (!dialog.open) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    unit = Math.min(w*.147,h*.20);
    const dpr = Math.min(window.devicePixelRatio || 1,2);
    sky.width = canvas.width = Math.round(w*dpr);
    sky.height = canvas.height = Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const c = sky.getContext('2d');
    c.scale(dpr,dpr);
    let seed = 128;
    const rand = () => (seed = seed*16807%2147483647)/2147483647;
    const gradient = c.createLinearGradient(0,0,0,h);
    ['#0b1042','#35218d','#9943d1','#ff79ad','#5741c4','#191458','#0a1237'].forEach((color,i)=>
      gradient.addColorStop([0,.17,.29,.37,.48,.64,1][i],color));
    c.fillStyle = gradient;
    c.fillRect(0,0,w,h);
    for(let i=0;i<210;i++) {
      const x = rand()*w, y = rand()*h*.34;
      c.fillStyle = i%3?'#b6ddff':'#fff8fe';
      c.fillRect(x,y,2,2);
      if (i%12===0) { c.fillRect(x-2,y,6,1); c.fillRect(x,y-3,1,8); }
    }
    c.save();
    c.translate(w*.82,h*.215);
    c.rotate(-.29);
    const r = unit*.55;
    c.strokeStyle='#ffcd83';
    c.lineWidth = r*.13;
    const ring = end => {
      c.beginPath();
      c.ellipse(0,0,r*1.58,r*.29,0,0,end);
      c.stroke();
    };
    ring(2*Math.PI);
    const planet = c.createLinearGradient(0,-r,0,r);
    planet.addColorStop(0,'#fff282'); planet.addColorStop(.52,'#fe817a'); planet.addColorStop(1,'#b528cd');
    c.fillStyle=planet;
    c.beginPath(); c.arc(0,0,r,0,Math.PI*2); c.fill();
    ring(Math.PI);
    c.restore();
    for (let layer=0;layer<3;layer++) {
      for (let x=0;x<w;) {
        const width=unit*(.08+rand()*.24);
        const y=h*(.369+layer*.059)-unit*(.23+Math.abs(x/w-.5)*rand()*1.85);
        c.fillStyle=['#813baf','#462891','#211e64'][layer];
        c.fillRect(x,y,width+1,h*.62-y);
        c.fillRect(x+width*.46,y-unit*.07,width*.12,unit*.07);
        c.fillStyle=['#f894d8','#8a80f6','#38dbf8'][layer];
        for (let j=0;j<8;j++) if(rand()<.54) c.fillRect(x+width*.2,y+6+j*8,width*.42,3);
        x+=width;
      }
    }
  }
  window.addEventListener('resize',resize);

  // 世界坐标：车在 z=0 朝 +z 行驶。顶点除以相机深度，收集判定也用同一车道坐标。
  function project(x,y,z) {
    const k = 8/(8+z);
    return [w/2+x*unit*k, h*.315+(h*.485-y*unit)*k, unit*k];
  }
  function poly(points,fill) {
    ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();
    ctx.fillStyle=fill;
    ctx.fill();
  }
  function floor(x1,x2,z1,z2,y,color) {
    poly([project(x1,y,z1),project(x2,y,z1),project(x2,y,z2),project(x1,y,z2)],color);
  }
  function box(x,y,z,b,d,t,front,top,side) {
    const a=x-b/2, end=x+b/2, near=z-d/2, far=z+d/2;
    const edge=x>0?a:end;
    const corners=[project(a,y,near),project(end,y,near),project(end,y+t,near),project(a,y+t,near)];
    poly([project(edge,y,near),project(edge,y,far),project(edge,y+t,far),project(edge,y+t,near)],side);
    floor(a,end,near,far,y+t,top);
    poly(corners,front);
  }
  function track() {
    const rainbow = index===letters.length;
    const offset = travel%4;
    // 每走过一格只回收最靠近相机的路段，保持两侧楼房和车道线连续前进。
    for(let segment=23;segment>=-1;segment--) {
      const z = segment*4-offset;
      if (z+4 < -2.6) continue;
      const i = segment+Math.floor(travel/4);
      floor(-3.28,3.28,z,z+4.02,0,i%2?'#242259':'#2c266b');
      floor(-3.28,3.28,z,z+.06,0,'#6162cf');
      if (rainbow) {
        for(let j=0;j<5;j++) floor(-3.2+j*1.28,-1.92+j*1.28,z,z+3.89,.01,colors[j]);
      }
      for(const sign of [-1,1]) {
        const x=sign*3.3;
        floor(x-.10,x+.1,z,z+4.03,.07,sign>0?'#ff5acd':'#40feff');
        floor(x-.05,x+.05,z,z+2.9,.08,'#fff9fd');
        if(!rainbow) floor(sign*1.075-.03,sign*1.075+.03,z,z+2.2,0,'#66cfff');
        if (z>-.9 && i%2===0) {
          box(sign*3.55,0,z,.24,.3,.66,'#654bb5','#fcf8ff','#211a62');
          box(sign*3.55,.62,z,.25,.32,.13,'#80fbff','#fff','#a076ff');
        }
        if (z>-.9 && i%3===1) {
          const tower=5.5+(i%4)*.6;
          box(sign*tower,-7,z,1.45,2,7.6+i%4,'#23185d','#a256dc','#49309a');
          box(sign*tower,.28+i%4,z,1.5,2.03,.13,'#ff67d7','#ffbafa','#976eff');
        }
      }
    }
    // 两侧飞驰的导光带
    if (boost>0 && !reduced.matches) {
      ctx.globalAlpha=Math.min(1,boost)*.8;
      for(let i=0;i<28;i++) {
        const x=(i%2?1:-1)*(3.65+i%7), z=(i*3.9+30-(travel*1.7)%30)%30;
        floor(x,x+.06,z,z+3,.2+i%5*.57,colors[i%5]);
      }
      ctx.globalAlpha=1;
    }
  }
  function cube(x,y,z,size,ch,color) {
    const [cx,cy,k]=project(x,y,z-size/2);
    const s=k*size;
    ctx.save();
    ctx.shadowColor=color;
    ctx.shadowBlur=Math.min(26,s*.22);
    box(x,y,z,size,size,size,color,'#fff8bd','#9a4584');
    ctx.shadowBlur=0;
    ctx.strokeStyle='#fff8dc'; ctx.lineWidth=Math.max(1,s*.045);
    ctx.strokeRect(cx-s*.48,cy-s*.98,s*.96,s*.96);
    ctx.fillStyle='#29154b'; ctx.font=`900 ${s*.72}px "Microsoft YaHei",sans-serif`;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(ch,cx,cy-s*.44);
    ctx.restore();
  }
  function vehicle() {
    const x = car*laneWidth, y=.16+.035*Math.sin(elapsed*6);
    const [cx,cy,k]=project(x,0,0);
    ctx.fillStyle='#15144780';
    ctx.beginPath();ctx.ellipse(cx,cy,k*.92,k*.22,0,0,Math.PI*2);ctx.fill();
    for(const sign of [-1,1]) {
      const tail=x+sign*.56;
      const flame=.98+boost*.48+Math.sin(elapsed*30)*.08;
      poly([project(tail-.16,y+.16,-.51),project(tail+.16,y+.16,-.51),project(tail,y+.1,-.55-flame)],'#28eeff');
      poly([project(tail-.09,y+.19,-.51),project(tail+.09,y+.19,-.51),project(tail,y+.16,-.55-flame*.8)],'#ffffa5');
      box(tail,y,-.08,.38,1.04,.36,'#1c1957','#ffbb22','#c74a26');
      box(tail,y+.09,-.63,.26,.08,.16,'#80fffe','#fff','#309dfc');
      box(x+sign*.76,y+.25,-.24,.12,.7,.4,'#ff5c35','#ffdc4d','#e54055');
    }
    box(x,y,.46,.96,1.42,.35,'#cf354a','#ffab18','#fd6532');
    box(x,y+.34,.42,.66,.83,.34,'#222966','#7af9fa','#385dbc');
    box(x,y+.4,.03,.45,.04,.17,'#41cfe7','#bff','#fff');
    box(x,y+.12,-.25,1,.41,.24,'#ee402e','#ffa121','#ce3732');
    box(x,y+.16,-.48,.65,.05,.08,'#fff2a8','#fff','#fff');
    box(x,y+.4,-.58,1.38,.24,.09,'#f76320','#ffeb68','#c44947');
    // 车尾只显示这一题的带调拼音；限制长音节宽度，不让声调碰到边框。
    const [tx,ty,size]=project(x,y+.4,-.74);
    const width=size*1.43, height=Math.max(34,size*.43);
    const label=quiz[index]?.pinyin || '★ ★ ★';
    ctx.save();
    ctx.translate(tx,ty);
    ctx.fillStyle='#281449';
    ctx.fillRect(-width/2-3,-height/2-3,width+6,height+7);
    ctx.fillStyle=reaction?.correct?'#abffb0':'#ffe265';
    ctx.fillRect(-width/2,-height/2,width,height);
    ctx.fillStyle='#fff9bb';
    ctx.fillRect(-width/2,-height/2,width,3);
    ctx.fillStyle='#241342';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font=`bold ${height*.76}px Arial,"Microsoft YaHei",sans-serif`;
    ctx.fillText(label,0,height*.015,width*.94);
    ctx.restore();
  }
  const pickupZ = () => 2.5+Math.min(6,Math.max(0,unit/10-5))*(1-progress);
  // 同一套投影用于绘制和触控。方块靠近时留出车顶的空间，三个选项都能看清。
  const pickupY = () => (h*.485-h*(.045+progress*.064)*(8+pickupZ()-.63)/8)/unit-.63;
  const pickupPoint = pos => project(pos*laneWidth,pickupY()+.63,pickupZ()-.63);
  function drawChoices() {
    const z=pickupZ();
    quiz[index].choices.forEach((ch,i)=>{
      const pos=i-1, x=pos*laneWidth;
      const [cx,cy,k]=pickupPoint(pos);
      const color=[colors[0],colors[4],colors[2]][i];
      const button=choices.children[i];
      const edge=Math.max(44,k*1.86);
      button.style.width=button.style.height=`${edge}px`;
      button.style.transform=`translate(${cx-edge/2}px,${cy-edge/2}px)`;
      ctx.save();
      if (reaction?.correct && pos!==lane) ctx.globalAlpha=.26;
      floor(x-.88,x+.88,z-.82,z+.82,.02,color);
      ctx.save();
      ctx.translate(cx,cy);
      ctx.rotate(reduced.matches?0:elapsed*1.5);
      ctx.lineWidth=k*.065;
      ctx.strokeStyle=color;
      ctx.shadowColor=color;
      ctx.shadowBlur=10;
      for (let j=0;j<4;j++) {
        ctx.rotate(Math.PI/2);
        ctx.beginPath();
        ctx.arc(0,0,k*.94,.08,1.43);
        ctx.stroke();
        ctx.fillStyle='#fff9b2';
        ctx.fillRect(k*.86,-k*.065,k*.15,k*.15);
      }
      ctx.restore();
      cube(x,pickupY(),z,1.26,ch,color);
      ctx.restore();
    });
  }
  function draw() {
    ctx.drawImage(sky,0,0,w,h);
    track();
    const assembling=mode==='ready' || mode==='launch';
    if (assembling) {
      const yaw = rotation + (reduced.matches || swipe ? 0 : .18*Math.sin(elapsed*1.48));
      const lift = mode==='launch' ? 11*launchTime**3 : 0;
      window.drawRocket(ctx,w,h,parts,colors,yaw,elapsed,lift,reduced.matches);
    } else if(mode==='drive' || mode==='paused') {
      if (index<letters.length) drawChoices();
    } else {
      for(let i=0;i<letters.length;i++) {
        const z=2.9+Math.abs(2-i)*.55;
        const y=(h*.485-(h*.512-h*.315)*(8+z)/8)/unit-.4;
        cube((i-2)*1.55,y+Math.sin(elapsed*3+i)*.065,z,1.14,letters[i],colors[i]);
      }
    }
    if (!assembling) vehicle();
    for(const p of particles) {
      ctx.globalAlpha=Math.min(1,p.life*3);
      ctx.fillStyle=p.color;
      ctx.fillRect(p.x,p.y,p.size,p.size);
    }
    ctx.globalAlpha=1;
  }
  function burst(x,y,n) {
    if (reduced.matches) return;
    for(let i=0;i<n;i++) particles.push({
      x,y,dx:(Math.random()-.5)*unit*5,dy:(Math.random()-.75)*unit*4,
      size:4+Math.random()*9,color:colors[i%5],life:.55+Math.random()*.55
    });
  }
  function advance(dt) {
    elapsed+=dt;
    for(const p of particles) {
      p.life-=dt; p.x+=p.dx*dt; p.y+=p.dy*dt; p.dy+=unit*6*dt;
    }
    particles=particles.filter(p=>p.life>0);
    if (mode==='launch') {
      launchTime+=dt;
      if (reduced.matches || launchTime>=.94) start();
      return;
    }
    if (mode!=='drive') return;
    car+=(lane-car)*(1-Math.exp(-dt*13));
    boost=Math.max(0,boost-dt);
    travel+=dt*(reduced.matches?4:10+boost*9);
    if (index===letters.length) {
      if (boost===0) {
        setMode('won');
        $('raceMessage').textContent=finish();
        sound([523,659,784,1047,1318]);
        burst(w*.3,h*.38,35);
        burst(w*.7,h*.38,35);
      }
      return;
    }
    if (!reaction) {
      progress=Math.min(1,progress+dt*.55);
      return;
    }
    reaction.age+=dt;
    if (!reaction.correct) {
      if (reaction.age>=.75) {
        choices.children[lane+1].className='';
        reaction=null;
        updateCargo();
      }
      return;
    }
    if (!reaction.done || reaction.age<1.15) return;
    index++;
    progress=0;
    boost=index===letters.length ? 1.9 : .84;
    lane=0;
    showQuestion();
  }
  function loop(now) {
    if (!dialog.open) return;
    const dt=Math.max(0,Math.min(.08,(now-last)/1000));
    last=now;
    if (mode!=='paused' && !testing) advance(dt);
    draw();
    frame=requestAnimationFrame(loop);
  }
  function command(cmd) {
    if (cmd.back) dialog.close();
    else if ((cmd.pause && mode==='drive') || (cmd.resume && mode==='paused')) pause();
    else if (mode==='won' && cmd.build) $('raceBuild').click();
    else if (mode==='won' && cmd.replay) start();
    else if (mode==='ready') {
      if (/^(?:发射|出发|开始|开始游戏|起飞|开始飞车)$/.test(cmd.name) || cmd.resume) {
        if (parts.length<letters.length) start();
        start();
      } else if (/^(?:一键搭好|搭好|组装)$/.test(cmd.name) && parts.length<letters.length) start();
      else {
        const i=cmd.choose(letters,[]);
        if (i<0) return false;
        assemble(i);
      }
    }
    else if (mode!=='drive' || testing || reaction || !quiz[index]) return false;
    else if (cmd.listen) readWord(quiz[index]);
    else if (/^(?:吃掉|吃掉这个字|确定|就是它)$/.test(cmd.name)) choose(lane+1);
    else if (/^(?:向|往)[左右](?:转|换道)?$/.test(cmd.name)) steer(cmd.name[1]==='左'?-1:1);
    else {
      const i=cmd.choose(quiz[index].choices);
      if (i<0) return false;
      choose(i);
    }
    return true;
  }
  const context=()=>({scene:mode==='ready'?'组装飞车':mode==='paused'?'飞车暂停':'星轨飞车',
    target:mode==='ready'?letters.join(''):quiz[index]?.char || '',pinyin:mode==='drive'?quiz[index]?.pinyin:null});
  return {open,command,context};
};
