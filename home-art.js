// 正交相机：岛、积木、图纸缩略图和学习页的小家使用相同的方体模型。
window.HomeArt = (() => {
  'use strict';
  const {columns,rows}=Craft.rules;
  const heights={家:1.45,树:1.55,风:1.92,水:1.25,车:.75,花:1.35,灯:1.65,船:1.55,雪:1.6,虹:1.36,飞:1.85,楼:1.8};
  const coords=i=>[i%columns-(columns-1)/2,Math.floor(i/columns)-(rows-1)/2];
  const colors=['#b36a3e','#e99743','#97a9c1','#ffb626','#ff769d','#9774ed','#37dff5','#ff7630','#c86bff'];
  const skins=new Map();
  const shades=new Map();
  function shade(color,k) {
    const key=color+k;
    if (!shades.has(key)) {
      const rgb=[1,3,5].map(i=>Math.min(255,Math.floor(parseInt(color.slice(i,i+2),16)*k)));
      shades.set(key,`rgb(${rgb.join(',')})`);
    }
    return shades.get(key);
  }
  function camera(c,cx,cy,size,angle,pitch,hits) {
    const s=Math.sin(angle),co=Math.cos(angle),v=Math.sin(pitch),u=Math.cos(pitch);
    const depth=(x,z)=>x*s+z*co;
    const project=(x,y,z)=>[cx+size*(x*co-z*s),cy+size*(v*depth(x,z)-y*u)];
    function face(points,color,cell,edge) {
      const path=new Path2D();
      for (const p of points) path.lineTo(...p);
      path.closePath();
      c.fillStyle=color; c.fill(path);
      if (edge) {
        c.strokeStyle=edge; c.lineWidth=.9; c.lineJoin='round'; c.stroke(path);
      }
      if (hits && cell>=0) hits.push([cell,path]);
    }
    // x,z 是方体中心，y 是底面。只绘制面向镜头的三个面。
    function box(x,y,z,w,h,d,color,cell=-1,edge,roof) {
      const a=x-w/2,b=x+w/2,l=z-d/2,r=z+d/2,t=y+h;
      const X=s<0?a:b,Z=co<0?l:r;
      if (h>0 && u>.01) {
        face([project(X,y,l),project(X,y,r),project(X,t,r),project(X,t,l)],shade(color,s>0 ? .71 : .92),cell,edge);
        face([project(a,y,Z),project(b,y,Z),project(b,t,Z),project(a,t,Z)],shade(color,co>0 ? .94 : .75),cell,edge);
      }
      face([project(a,t,l),project(b,t,l),project(b,t,r),project(a,t,r)],roof||shade(color,1.13),cell,edge);
    }
    // 把背包中相同的像素纹理贴在稀有方块的正面，便于辨认。
    function texture(x,y,z,id) {
      if (!skins.has(id)) skins.set(id,CraftArt.block(id));
      function paint(a,b) {
        c.save();
        c.imageSmoothingEnabled=false;
        c.transform((b[0]-a[0])/16,(b[1]-a[1])/16,0,size*u/16,...a);
        c.drawImage(skins.get(id),0,0);
        c.restore();
      }
      const X=Math.sign(s)*.495,Z=Math.sign(co)*.495;
      if (Math.abs(co)>.01) paint(project(x-Z,y+1,z+Z),project(x+Z,y+1,z+Z));
      if (Math.abs(s)>.01) paint(project(x+X,y+1,z+X),project(x+X,y+1,z-X));
    }
    return {c,project,depth,box,texture,co,s};
  }
  function model(cam,x,y,z,item,cell,time=0,active=0,night=false,progress=0) {
    const {box,co,s}=cam;
    const {id,key}=item, color=colors[id];
    const cream='#fff1c2',white='#fffdf1',wood='#98512b',brown='#69351f',ink='#233454';
    const red='#ff493a',blue='#248aea',gold='#ffbc21',pink='#ff729f',leaf='#66be2e',aqua='#5beafa';
    const wave=Math.sin(time*3),bounce=active*Math.abs(Math.sin(time*5));
    const b=(dx,h,dz,w,t,d,col,edge)=>box(x+dx,y+h,z+dz,w,t,d,col,cell,edge);
    const front=(dx,h,w,t,col,d=.45)=>{
      if (co>0) b(dx,h,d,w,t,.035,col);
      else b(-dx,h,-d,w,t,.035,col);
    };
    const side=(dz,h,w,t,col,d=.45)=>b((s>0?1:-1)*d,h,dz,.035,t,w,col);
    if (!key) {
      b(0,0,0,.99,.98,.99,color,'#39203748');
      if (id===0) {
        for (let j=-1;j<2;j++) {
          front(j*.29,.26+(j+1)*.14,.18,.11,wood,.497);
          side(j*.29,.39-(j+1)*.11,.15,.1,'#dc9154',.497);
        }
        b(0,.7,0,1,.3,1,'#68c537');
        b(.23,1,-.17,.17,.012,.16,'#ccf962');
      } else if (id===1 || id===2) {
        for (const h of [.29,.63,.96]) {
          front(0,h,.98,.036,shade(color,.65),.498);
          side(0,h,.98,.036,shade(color,.65),.498);
        }
        if (id===2) for(let j=0;j<3;j++) {
          front(j%2?.16:-.22,j*.33,.05,.29,'#65778e',.498);
          side(j%2?-.12:.26,j*.33,.05,.29,'#65778e',.498);
        }
        else {
          b(0,.98,0,.76,.01,.76,'#c17732'); b(0,.99,0,.63,.01,.63,'#eda650');
          b(0,1,0,.35,.01,.35,'#bc722e');
        }
      } else if (id===4) {
        ['#8860e5','#40b4fa','#66df95','#ffe64d','#ff9337',pink].forEach((col,i)=>b(0,i/6,0,1,.17,1,col));
      } else {
        b(0,.98,0,.83,.025,.83,shade(color,.86));
        b(0,1,0,.46,.035,.46,cream);
        cam.texture(x,y,z,id);
      }
      return;
    }
    if (key==='家' || key==='楼') {
      const tower=key==='楼';
      const wall=tower?'#9dbeeb':cream;
      b(0,0,0,.97,.12,.9,wood);
      b(0,.12,0,.86,.72,.78,wall);
      front(0,.12,.27,.51,brown,.4); front(0,.12,.19,.43,'#c96a30',.425);
      front(.04,.3,.05,.06,gold,.45);
      for (const dx of [-.28,.28]) {
        front(dx,.4,.18,.23,ink,.4);front(dx,.44,.13,.15,night||active?gold:aqua,.43);
        side(dx*.73,.39,.19,.25,wood,.44);side(dx*.73,.44,.12,.16,night?gold:aqua,.465);
      }
      if (tower) {
        b(0,.78,0,1,.16,.94,blue);
        b(0,.94,0,.8,.19,.8,'#c8dffd');
        for (const dx of [-.36,0,.36]) for (const dz of [-.36,.36]) b(dx,1.13,dz,.22,.22,.22,'#84a9df');
        b(0,1,0,.06,.78,.06,wood);
        b(.17,1.48,0,.31,.25,.06,red);
        b(.37,1.41,0,.14,.21,.06,gold);
      } else {
        for(let i=0;i<5;i++) b(0,.82+i*.12,0,1.09-i*.18,.125,1,i%2?'#ff5b36':'#e93a28');
        b(.3,1.17,-.25,.19,.28,.22,wood);
        b(.3,1.42,-.25,.24,.09,.26,cream);
      }
    } else if (key==='树') {
      b(0,0,0,.3,.93,.29,wood);
      b(0,.48,0,.95,.41,.87,'#2ba744');
      b(0,.86,0,.79,.44,.78,leaf);
      b(0,1.27,0,.49,.24,.5,'#9fda3d');
      for (const dx of [-.28,.26]) {
        front(dx,.7+dx*.61,.17,.17,red,.44);
        side(dx,1+dx*.52,.16,.16,'#ff8024',.4);
      }
    } else if (key==='风') {
      b(0,0,0,.79,.14,.77,wood); b(0,.14,0,.65,.69,.64,cream);
      front(0,.14,.23,.36,wood,.33);
      b(0,.83,0,.57,.48,.56,white);
      for (let i=0;i<3;i++) b(0,1.31+i*.1,0,.8-i*.2,.11,.8-i*.2,red);
      for(let j=0;j<4;j++) {
        const a=time*.75+Math.PI*.5*j+.57+progress*Math.PI*6;
        for(let i=1;i<=5;i++) {
          const radius=i*.118;
          front(Math.cos(a)*radius,1.14+Math.sin(a)*radius,i>2 ? .17 : .10,i>2 ? .16 : .11,i>2?gold:wood,.43);
        }
      }
      front(0,1.06,.24,.23,blue,.47);
    } else if (key==='水') {
      b(0,0,0,1,.25,1,blue); b(0,.25,0,.86,.02,.86,aqua);
      b(0,.27,0,.23,.39,.23,'#89a9d3'); b(0,.63,0,.6,.13,.6,'#d8f6ff');
      b(0,.76,0,.21,.32+.09*wave+bounce*.4,.21,aqua);
      for(let i=0;i<6;i++) {
        const t=(time*1.34+i*.31)%1;
        b(Math.cos(i)*.39,.31+(1-t)*(.67+active*.45),Math.sin(i)*.39,.09,.12,.09,i%2?aqua:white);
      }
    } else if (key==='车') {
      x+=Math.sin(progress*8*Math.PI)*active*.23;
      y+=bounce*.13;
      b(0,.14,0,.99,.26,.66,red); b(-.06,.4,0,.56,.23,.57,aqua);
      b(-.06,.63,0,.61,.1,.63,red);
      side(0,.22,.46,.1,cream,.5);
      for(const dx of [-.3,.3]) {
        front(dx,.02,.28,.29,ink,.35);front(dx,.1,.13,.14,'#d0e5fe',.38);
      }
      front(-.06,.41,.065,.21,ink,.29);
    } else if (key==='花') {
      b(0,0,0,.51,.25,.5,'#d96236'); b(0,.22,0,.62,.13,.62,'#ff9653');
      b(0,.35,0,.1,.68+bounce*.26,.11,leaf);
      b(-.18,.58,0,.31,.13,.21,leaf); b(.17,.51,0,.29,.14,.22,'#209d43');
      y+=bounce*.26;
      for (let j=0;j<8;j++) b(.31*Math.sin(j*.785),.96+.31*Math.cos(j*.785),0,.22,.23,.2,gold);
      b(0,.89,0,.45,.43,.32,'#994219');
      for(const dx of [-.1,.1]) front(dx,1.08,.05,.11,white,.17);
      front(0,.98,.12,.05,pink,.17);
    } else if (key==='灯') {
      if (active) y+=bounce*.14;
      b(0,0,0,.48,.17,.48,ink); b(0,.17,0,.14,.89,.14,wood);
      b(0,1,0,.55,.1,.55,ink); b(0,1.1,0,.39,.4,.39,night||active?'#fff88d':gold);
      b(0,1.5,0,.6,.09,.6,red); b(0,1.59,0,.32,.12,.32,red);
    } else if (key==='船') {
      b(0,0,0,.99,.13,.99,aqua);
      y+=.06+.05*wave+bounce*.23;
      b(0,.13,0,.67,.18,.41,wood); b(0,.31,0,1,.18,.52,red);
      b(0,.49,0,.06,.96,.06,brown);
      for(let j=0;j<5;j++) b(.04+j*.035,.58+j*.15,0,.78-j*.13,.15,.09,j===1?blue:white);
      b(-.11,1.36,0,.27,.15,.07,red);
    } else if (key==='雪') {
      y+=bounce*.35;
      b(0,0,0,.8,.62,.74,white); b(0,.58,0,.81,.15,.79,red);
      b(0,.73,0,.68,.58,.66,white);
      for (const dx of [-.17,.17]) front(dx,1.04,.08,.1,ink,.34);
      front(0,.91,.14,.12,'#ff791b',.42);
      b(0,1.3,0,.8,.09,.8,blue); b(0,1.38,0,.5,.21,.5,blue);
      b(0,1.59,0,.2,.14,.2,white);
    } else if (key==='虹') {
      for (let i=0;i<4;i++) {
        const col=[red,gold,leaf,blue][(i+Math.floor(progress*8))%4],r=.54-.085*i;
        for(const sign of [-1,1]) b(r*sign,0,0,.09,.86,.26,col);
        for (let j=0;j<=12;j++) {
          const angle=j*Math.PI/12;
          b(Math.cos(angle)*r,.84+Math.sin(angle)*r,0,.12,.12,.26,col);
        }
      }
      for(const dx of [-.45,.45]) b(dx,0,0,.37,.22,.54,white);
    } else if (key==='飞') {
      const lift=active*1.25;
      if (lift) b(0,.12,0,.22,lift+.12,.22,wave>0?gold:red);
      y+=lift;
      b(0,0,0,.32,.23,.32,ink); b(0,.23,0,.56,1.01,.56,white);
      for(const sign of [-1,1]) {
        b(.36*sign,.03,0,.18,.54,.37,red);
        b(.3*sign,.52,0,.13,.16,.25,red);
      }
      front(0,.77,.37,.36,blue,.3); front(0,.83,.24,.24,aqua,.33);
      for(let i=0;i<4;i++) b(0,1.24+i*.14,0,.61-.14*i,.15,.61-.14*i,red);
    }
  }

  function icon(canvas,item,progress=0) {
    canvas.width=canvas.height=144;
    const c=canvas.getContext('2d');
    const height=heights[item.key]||1;
    const size=Math.min(95,135/(height*.94+.49));
    model(camera(c,72,72+size*height*.46,size,.52,.39),0,0,0,item,-1,
      progress*2.4,Math.sin(progress*Math.PI)*.25,false,progress);
  }
  function resize(canvas) {
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    const c=canvas.getContext('2d');
    c.setTransform(dpr,0,0,dpr,0,0);
    return {w,h,c,dpr};
  }
  function sky(canvas,night) {
    const {w,h,c}=resize(canvas);
    const horizon=h*.4;
    const gradient=c.createLinearGradient(0,0,0,h);
    const tones=night?['#172152','#6459aa','#474694','#17427b']:['#47b8ff','#fffbcc','#6bedeb','#088acc'];
    [0,.4,.402,1].forEach((t,i)=>gradient.addColorStop(t,tones[i]));
    c.fillStyle=gradient;c.fillRect(0,0,w,h);
    let seed=920;
    const rand=()=> (seed=seed*16807%2147483647)/2147483647;
    const unit=Math.max(3,Math.min(w,h)*.012);
    function rect(x,y,a,b,color) {
      c.fillStyle=color;c.fillRect(Math.floor(x),Math.floor(y),Math.ceil(a),Math.ceil(b));
    }
    for(let i=0;i<78;i++) {
      const x=rand()*w,y=rand()*horizon;
      if (night) { rect(x-3,y,8,2,'#fff8bc');rect(x,y-3,2,8,'#fff8bc'); }
    }
    const sun=w*.79,sy=h*.19;
    for (let i=0;i<3;i++) {
      const u=unit*(6-i*1.24);
      rect(sun-u,sy-u,2*u,2*u,i<2?'#fff6ac45':night?'#fffbce':'#ffdb5d');
    }
    if (night) rect(sun,sy-unit*4,unit*4,unit*5,'#424082');
    for(let i=0;i<13;i++) {
      const x=rand()*w,y=rand()*horizon*.73,u=unit*(.44+rand());
      for(const [a,b,d,e] of [[-6,0,14,2],[-4,-2,9,2],[-1,-3,4,1]]) {
        rect(x+a*u,y+b*u,d*u,e*u,night?'#c4dfff26':'#fffffccc');
      }
    }
    for (let j=0;j<2;j++) for (let x=-unit;x<w;x+=2*unit) {
      const y=horizon+j*unit*2;
      const height=unit*Math.round((3.5+Math.sin(x*.009+j*3)*2+rand()*1.7)*(1.9-j));
      rect(x,y-height,unit*2+1,height,night?(j?'#313564':'#49598a'):(j?'#47b793':'#95d9bc'));
      rect(x,y-height,unit*2+1,unit,night?'#4f6996':j?'#91db67':'#c4edb4');
    }
    for(let i=0;i<320;i++) {
      const x=rand()*w, y=horizon+rand()*(h-horizon),u=unit*(.4+rand()*.95);
      rect(x,y,u*3,u*.3,i%4?'#ffffff42':'#0075aa40');
      if(i%11===1) rect(x+u*1.3,y-u,u*.3,u*2.4,'#ffffff78');
    }
    if (w<h*.85) return;
    for(const side of [-1,1]) {
      const scale=Math.min(w*.055,h*.086);
      const cam=camera(c,w*(side>0?.965:.035),h*(side>0?.52:.58),scale,.5,.48);
      cam.box(0,-.78,0,2.8,.61,2.3,'#b67a43');
      cam.box(0,-.17,0,2.87,.26,2.38,'#81bf3a');
      model(cam,-.35,.09,-.32,{key:'树'});
      model(cam,.72,.09,.46,{key:side>0?'灯':'花'});
    }
    if (night) rect(0,horizon,w,h-horizon,'#1b194438');
  }

  function scene(canvas,state,view) {
    const {c,w,h}=view;
    const {land}=state, {night,time,hover,top,angle,fx,mini}=view;
    const pitch=top?Math.PI/2:!mini && w<h ? .76 : .53, yaw=top?0:angle;
    const co=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw));
    const width=columns*co+rows*s,deep=columns*s+rows*co;
    const upper=mini?0:innerHeight<=550?2:Math.min(64,h*.16);
    const lower=mini?0:innerHeight<=550?2:w>930 && !top?10:Math.min(63,h*.16);
    const margin=mini?0:innerHeight<=550?154:12;
    // 从每列实际屋顶算取景范围，避免前排高楼在岛后留出大片空白。
    const half=deep*Math.sin(pitch)/2;
    let above=half+(top?0:.26);
    if (!top) land.forEach((col,i)=>{
      if (!col.length) return;
      const [x,z]=coords(i);
      const height=col.length-1+(heights[col.at(-1).key]||1);
      const back=x*Math.sin(yaw)+z*Math.cos(yaw)-(co+s)/2;
      above=Math.max(above,height*Math.cos(pitch)-back*Math.sin(pitch));
    });
    const below=half+(top?0:.95);
    const size=Math.max(1,Math.min((w-margin)/(width+.3),(h-upper-lower)/(above+below+.18)));
    const cx=w/2,cy=upper+(h-upper-lower+(above-below)*size)/2;
    c.clearRect(0,0,w,h);
    const hits=mini?null:[],cam=camera(c,cx,cy,size,yaw,pitch,hits);
    const tiles=land.map((col,i)=>{
      const [x,z]=coords(i);
      return {x,z,i,col,dist:cam.depth(x,z)};
    }).sort((a,b)=>a.dist-b.dist);
    if(!top) {
      cam.box(0,-1.01,0,9.2,.03,5.21,'#1681aa',-1,null,'#0a577852');
      cam.box(0,-.94,0,9.09,.02,5.1,'#6eedfa',-1,null,'#b8ffef');
      cam.box(0,-.88,0,8.91,.72,4.92,'#a46035');
    }
    for(const {x,z,i} of tiles) {
      if (!top && (Math.abs(x)===4 || Math.abs(z)===2)) {
        cam.box(x,-.79,z,.986,.58,.986,i%3?'#b36b39':'#cb844a',i);
        cam.box(x,-.28,z,1,.12,1,'#469f39',i);
      }
      const green=night?(i%2?'#4b9e90':'#55afa0'):(i%2?'#91da45':'#a9e856');
      cam.box(x,-.19,z,1,.19,1,green,i,'#365e3142',green);
      if (!mini) {
        const u=cam.project(x,0,z);
        c.fillStyle=night?'#b0ffdf66':'#589b3966';
        c.fillRect(u[0]-size*.085,u[1]-1,size*.17,2);
        c.fillRect(u[0]-1,u[1]-size*.06,2,size*.12);
        if(i%5===3 || i%7===0) {
          cam.box(x-.26,0,z+.23,.13,.03,.12,i%5===3?'#fffceb':'#eefe88');
          cam.box(x-.26,.03,z+.23,.055,.025,.055,'#ffa921');
        }
      }
    }
    for (const {x,z,col,i} of tiles) {
      if (i===hover) cam.box(x,0,z,.99,.025,.99,'#ffdb4b',i,'#ffffed','#ffef87');
      if (!col.length) continue;
      const active=fx?.cell===i && fx.win?Math.sin(fx.t*Math.PI):0;
      if (top) {
        const [a,b]=cam.project(x,0,z), radius=size*.46;
        const item=col.at(-1);
        let picture=view.icons.get(item.key??item.id);
        if (active) {
          picture=view.animatedIcon??=document.createElement('canvas');
          icon(picture,item,fx.t);
        }
        c.drawImage(picture,a-radius,b-radius,2*radius,2*radius);
        if (col.length>1) {
          c.fillStyle='#163853';c.font=`bold ${size*.29}px Arial`; c.textAlign='center';
          c.fillText(col.length,a+size*.31,b+size*.38);
        }
      } else {
        cam.box(x+.06,0,z+.06,1,.01,1,'#267849',i,null,'#28572855');
        col.forEach((item,n)=>{
          const isLast=n===col.length-1;
          model(cam,x,n+(i===hover && isLast ? .045 : 0),z,item,i,time,isLast?active:0,night,
            isLast && active ? fx.t : 0);
        });
        if (i===hover) {
          const [a,b]=cam.project(x,0,z);
          c.fillStyle='#fff9ae';c.fillRect(a-size*.26,b+size*.23,size*.52,size*.067);
        }
        if ((night || active) && ['灯','家'].includes(col.at(-1).key)) {
          const [a,b]=cam.project(x,col.length-.12,z);
          const glow=c.createRadialGradient(a,b,0,a,b,size*1.25);
          glow.addColorStop(0,'#fff59399');glow.addColorStop(1,'#fff57500');
          c.fillStyle=glow;c.fillRect(a-size*1.25,b-size*1.25,size*2.5,size*2.5);
        }
      }
    }
    // 半透明预览不参与拾取，点下时仍落在原格子上。
    if (!mini && hover>=0 && view.preview && land[hover].length<Craft.rules.height && !land[hover].at(-1)?.key) {
      const [x,z]=coords(hover);
      c.globalAlpha=.42;
      if (top) {
        const [a,b]=cam.project(x,0,z);
        c.drawImage(view.icons.get(view.preview.key??view.preview.id),a-size*.42,b-size*.42,size*.84,size*.84);
      } else model(cam,x,land[hover].length+.06,z,view.preview,-1);
      c.globalAlpha=1;
    }
    if (fx) {
      const [x,z]=coords(fx.cell),col=land[fx.cell],key=col.at(-1)?.key;
      const [a,b]=cam.project(x,top?0:col.length,z);
      const t=fx.t;
      c.globalAlpha=1-t;
      for(let j=0;j<(fx.win?38:12);j++) {
        const radius=(1+j%4*.35)*size*t*(fx.win?1.6:.68);
        const dx=Math.sin(j*2.4)*radius, dy=Math.cos(j*2.4)*radius-size*t*.65;
        c.fillStyle=key==='雪'?'white':key==='水'?'#8efaff':['#ffcc27','#ff6485','#fffceb','#5affef'][j%4];
        if (key==='树' && fx.win) {
          c.fillStyle='#fe4345';c.fillRect(a+dx,b+dy,size*.21,size*.21);
          c.fillStyle='#2e952c';c.fillRect(a+dx+size*.11,b+dy-size*.05,size*.12,size*.067);
        } else if(key==='家' && fx.win) {
          c.font=`bold ${size*.28}px Arial`;c.fillText('♥',a+dx,b+dy);
        } else c.fillRect(a+dx,b+dy,size*.105,size*.105);
      }
      c.globalAlpha=1;
    }
    view.hits=hits;
  }
  function village(canvas,state) {
    if (!state.land.some(col=>col.length)) {canvas.hidden=true;return;}
    canvas.hidden=false;
    canvas.width=432;canvas.height=270;
    scene(canvas,state,{c:canvas.getContext('2d'),w:432,h:270,mini:true,time:0,angle:.53});
  }
  return {scene,icon,resize,sky,village};
})();
