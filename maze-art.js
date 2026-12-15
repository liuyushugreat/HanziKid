(() => {
  'use strict';
  const tau = Math.PI * 2;
  const font = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
  const mix = (a,b,t) => a + (b-a)*t;
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

  window.createMazePainter = function (canvas,size,start) {
    const c = canvas.getContext('2d');
    const X = i => i % size, Y = i => Math.floor(i / size);
    let width, height, unit, cx, cy, px, py, sky;
    const targets = [];

    function gradient(y,h,...colors) {
      const g = c.createLinearGradient(0,y,0,y+h);
      colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
      return g;
    }
    function fill(color,edge,weight) {
      if (color) { c.fillStyle = color; c.fill(); }
      if (edge) { c.strokeStyle = edge; c.lineWidth = weight; c.stroke(); }
    }
    function box(x,y,w,h,r,...style) {
      c.beginPath();
      c.roundRect(x,y,w,h,r);
      fill(...style);
    }
    function oval(x,y,w,h,...style) {
      c.beginPath();
      c.ellipse(x,y,w,h,0,0,tau);
      fill(...style);
    }
    function polygon(points,...style) {
      c.beginPath();
      for (const [x,y] of points) c.lineTo(x,y);
      c.closePath();
      fill(...style);
    }
    function star(x,y,r,color,edge,n=5) {
      const points = [];
      for (let i=0;i<2*n;i++) {
        const a = i*Math.PI/n, d = i%2 ? r*(n===4?.28:.51) : r;
        points.push([x+Math.sin(a)*d,y-Math.cos(a)*d]);
      }
      polygon(points,color,edge,r*.11);
    }
    function glow(x,y,r,color) {
      const g = c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);
      g.addColorStop(1,color.slice(0,7)+'00');
      c.fillStyle = g;
      c.fillRect(x-r,y-r,2*r,2*r);
    }
    function sprite(x,y,scale) {
      c.save();
      c.translate(x,y);
      c.scale(scale,scale);
    }

    // 星海、月亮和远处的城堡只在窗口尺寸改变时重画。
    function backdrop() {
      const w = width, h = height, u = Math.min(w,h);
      c.fillStyle = gradient(0,h,'#171655','#5745af','#d791ee','#6556c3','#222571');
      c.fillRect(0,0,w,h);
      glow(w*.3,h*.32,u*.54,'#39e2ffac');
      glow(w*.83,h*.25,u*.42,'#ff97ed94');
      let seed = 127;
      const random = () => (seed = seed*16807%2147483647)/2147483647;
      for (let i=0;i<w*h/2600;i++) {
        const x = random()*w, y = random()*h;
        if (i%10) oval(x,y,1.35,1.35,'#e0eaff9c');
        else star(x,y,3+random()*5,'#fff9d7',null,4);
      }
      sprite(w*.77,h*.14,u*.001);
      glow(0,0,119,'#ffe3a0ab');
      c.beginPath();
      c.arc(0,0,39,-.52,Math.PI*1.23);
      c.bezierCurveTo(-25,11,11,18,34,-19);
      fill('#fff3b2');
      star(9,-15,12,'#fffadd',null,4);
      c.restore();
      for (const [x,y,s] of [[.14,.33,.001],[.88,.35,.0008],[.63,.31,.00055]]) {
        sprite(x*w,h*y,u*s);
        for (const [dx,dy,r] of [[-64,-72,18],[62,-60,19],[0,-142,30],[-33,-104,17],[31,-88,20]]) {
          box(dx-r,dy,2*r,180,3,gradient(dy,180,'#433292','#8976da'));
          polygon([[dx-r-5,dy],[dx,dy-r*2.25],[dx+r+5,dy]],'#372983');
          polygon([[dx-r-5,dy],[dx,dy-r*2.25],[dx-6,dy]],'#6c60d5');
          oval(dx,dy-r*2.25,3,3,'#ffd07b');
          box(dx-4,dy+9,8,17,4,'#ffda88');
        }
        star(0,-222,11,'#ffe693',null,4);
        c.restore();
      }
      for (let i=0;i<50;i++) {
        oval(w*random(),h*(.32+.09*random()),u*.12,u*(.025+.055*random()),'#bca4fa77');
      }
      sky = document.createElement('canvas');
      sky.width = canvas.width;
      sky.height = canvas.height;
      sky.getContext('2d').drawImage(canvas,0,0);
    }

    // 与地面平行的每一行共享一个透视比例。h 为相对地面的高度（以格为单位）。
    const pitch = .94, depth = .115;
    const scale = y => unit/(1-(y-py)*depth);
    const point = (x,y,h=0) => [cx+(x-px)*scale(y),cy+((y-py)*pitch-h)*scale(y)];
    function tile(x,y,h,inset,color,edge) {
      const a = .5-inset;
      polygon([point(x-a,y-a,h),point(x+a,y-a,h),point(x+a,y+a,h),point(x-a,y+a,h)],
        color,edge,unit*.012);
    }
    function crystal(x,y,w,h,color) {
      polygon([[x-w,y-h*.68],[x,y-h],[x+w,y-h*.68],[x+w*.65,y],[x-w*.65,y]],color);
      polygon([[x-w,y-h*.68],[x,y-h],[x-w*.16,y-h*.61],[x,y],[x-w*.65,y]],'#ffffff88');
      polygon([[x,y-h],[x+w,y-h*.68],[x-w*.16,y-h*.61]],'#fcffff');
      polygon([[x+w,y-h*.68],[x+w*.65,y],[x,y]],'#42208b63');
    }
    function wall(x,y,id,road) {
      const r = scale(y), [a,b] = point(x,y,.33);
      const l = x-.5, t = y-.5, d = y+.5;
      const bottom = y===size-1 ? -.32 : 0;
      const side = x<px ? x+.5 : l;
      if (road[id+(x<px?1:-1)]) {
        polygon([point(side,t,.33),point(side,d,.33),point(side,d),point(side,t)],'#3e3b8f');
      }
      if (road[id+size] || y===size-1) {
        const top = point(x,d,.33)[1];
        polygon([point(l,d,.33),point(l+1,d,.33),point(l+1,d,bottom),point(l,d,bottom)],
          gradient(top,r*(.33-bottom),'#654dc2','#493798','#302d74'),'#292669',r*.02);
        polygon([point(l,d,.31),point(l+1,d,.31),point(l+1,d,.24),point(l,d,.24)],'#8c82ee');
        if (y===size-1) {
          const [mx,my] = point(x,d,-.02);
          star(mx,my,r*.09,'#ae9cff',null,4);
        }
      }
      tile(x,y,.33,0,'#5044a6','#3a3686');
      tile(x,y,.33,.019,'#b8c4ff');
      tile(x,y,.33,.056,(id*17%13)<6?'#817ce7':'#8985ee');
      tile(x,y,.33,.095,(id*17%13)<6?'#7870db':'#8079e1');
      if (id===start+size) {
        sprite(a,b,r/100);
        box(-43,-19,86,40,13,'#342475','#a3ffff',2);
        c.font = `bold 23px ${font}`;
        c.fillStyle = '#baffff';
        c.fillText('入口',0,0);
        c.restore();
      } else if ((id*71)%43<6) {
        sprite(a,b,r/100);
        oval(0,10,28,9,'#2c1c845e');
        glow(0,-13,49,'#79ffff9d');
        crystal(-12,10,10,31,'#77cbff');
        crystal(4,10,13,52,id%2?'#3defe7':'#ff94e4');
        crystal(18,12,8,23,'#7defff');
        star(-11,-28,7,'#fff',null,4);
        c.restore();
      } else if (id%5===0) {
        star(a,b,r*.105,'#a6aeff',null,4);
      }
    }
    function floor(x,y,id,road) {
      tile(x,y,0,0,'#a5b1e6','#969cd7');
      tile(x,y,0,.018,'#f0f1ff');
      tile(x,y,0,.045,id%2?'#d8e1ff':'#dfe7ff');
      if (!road[id-size]) {
        polygon([point(x-.5,y-.5),point(x+.5,y-.5),point(x+.5,y-.34),point(x-.5,y-.34)],'#6854ba40');
      }
      const [a,b] = point(x,y);
      star(a,b,scale(y)*.095,'#c1cbf6',null,4);
    }
    function trailDots(trail,cell) {
      for (const id of trail) {
        const x = X(id), y = Y(id);
        if (y-py< -7 || y-py>4) { cell=id; continue; }
        for (const k of [.5,1]) {
          const row = mix(Y(cell),y,k), r = scale(row);
          const [a,b] = point(mix(X(cell),x,k),row);
          oval(a,b,.135*r,.122*r,'#ffbc1a','#dc7625',.024*r);
          star(a,b,.103*r,'#fffbd5');
        }
        cell = id;
      }
    }

    function portal(x,y,r) {
      sprite(x,y,r/100);
      glow(0,-46,105,'#fffa8ddd');
      box(-48,-97,96,121,[46,46,8,8],gradient(-95,120,'#fffb9f','#ffae34'),'#843964',4);
      box(-36,-85,72,109,[36,36,0,0],gradient(-85,110,'#6144d1','#60cdff','#ffffd9'),'#fffde1',4);
      for (const sign of [-1,1]) {
        box(42*sign-9,9,18,16,4,'#ffe664','#af4a40',2);
        star(42*sign,-36,8,'#fff',null,4);
      }
      star(0,-96,31,'#ffde3c','#a75228');
      star(0,-96,24,'#ffbf35','#fffabc');
      star(-7,-104,7,'#fff',null,4);
      c.font = `900 24px ${font}`;
      c.fillStyle = '#fff';
      c.fillText('出口',0,-37);
      c.restore();
    }

    // 以百格为局部坐标绘制正面；字和音节不随地面倾斜。
    function cube(id,word,x,y,r,active,misses=0) {
      targets.push({id,x,y,r});
      sprite(x,y,r/100);
      const edge = active ? '#ac4d24' : '#3547a3';
      if (active) glow(0,0,88,'#ffc42bea');
      box(-49,-49,98,101,13,active?'#ff9323':'#6288ed',edge,3);
      box(-49,-51,98,95,13,active?'#ffcf39':'#94dfff',edge,2);
      box(-46,-49,92,90,11,gradient(-49,90,'#fff','#ffffff33'));
      box(-42,-45,84,82,8,active?'#fff9d7':'#f4fcff',active?'#ffb437':'#87b9ff',1.8);
      c.fillStyle = active ? '#a34213' : '#294cac';
      c.font = 'bold 21px Arial,sans-serif';
      c.fillText(word.pinyin,0,-29,77);
      c.font = `900 49px ${font}`;
      c.fillStyle = '#252153';
      c.fillText(word.char,0,8);
      if (active) {
        star(-46,-45,12,'#fffbe0','#f9a921',4);
        star(44,36,9,'#fffbe0','#f9a921',4);
        for (let i=0;i<misses;i++) oval((i-2)*11,43,3.6,3.6,'#f25459','#ad2929',1);
      }
      c.restore();
    }

    function child(x,y,r,hop,side) {
      const ink = '#332048', hair = '#532c34';
      sprite(x,y,r/100);
      oval(0,28,38,14,'#54317f59');
      c.translate(0,-hop*8);
      c.rotate(hop*side*.085);
      for (const s of [-1,1]) {
        const step = hop*side*s;
        box(s*(12+hop*5)-10,15+step*7,20,18,7,'#984528',ink,3);
        box(s*(12+hop*5)-9,23+step*7,18,7,3,'#ec8843');
        oval(s*26,10-step*10,7,9,'#ffd297',ink,3);
      }
      box(-22,-5,44,30,10,gradient(0,23,'#0db9ac','#126db4'),ink,3);
      polygon([[9,0],[30,-1],[41+hop*6,11],[23,14]],'#f04b56',ink,2.5);
      box(-24,-7,48,18,8,'#ff5a50',ink,2.5);
      star(0,10,9,'#ffe56d','#9d5021');
      oval(0,-16,34,25,hair,ink,3);
      oval(0,-13,29,21,gradient(-29,39,'#ffae72','#ffe6b6'),ink,2);
      for (const s of [-1,1]) {
        oval(s*19,-8,6,3.8,'#fe917b');
        oval(s*12,-14,4.5,6.4,ink);
        oval(s*12-1,-16,1.7,2,'#fff');
      }
      c.beginPath();
      c.arc(0,-9,4.7,.12*Math.PI,.88*Math.PI);
      fill('#f07072',ink,2);
      c.beginPath();
      c.moveTo(-32,-14);
      c.quadraticCurveTo(-34,-55,31,-31);
      c.lineTo(31,-12);
      c.lineTo(16,-25);
      c.quadraticCurveTo(8,-20,-4,-22);
      c.lineTo(0,-27);
      c.quadraticCurveTo(-16,-19,-22,-22);
      c.closePath();
      fill(hair,ink,2);
      c.rotate(-.08);
      oval(0,-31,40,9,'#1fb5b2',ink,3);
      c.beginPath();
      c.moveTo(-30,-33);
      c.quadraticCurveTo(-22,-73,21,-60);
      c.lineTo(12,-53);
      c.lineTo(30,-33);
      c.quadraticCurveTo(0,-27,-30,-33);
      fill(gradient(-62,34,'#98ffdc','#09b892','#1d749e'),ink,3);
      box(-28,-41,55,9,4,'#ffc437',ink,2);
      star(8,-39,10,'#fff17a','#b46318');
      star(22,-60,10,'#ffe965',ink);
      c.restore();
    }
    function explosion(x,y,r,t) {
      sprite(x,y,r);
      const d = 1-(1-t)**3;
      c.globalAlpha = 1-t*t;
      glow(0,0,.9+d,'#fffcd6');
      oval(0,0,.3+d,.3+d,null,'#fff9aa',.12*(1-t));
      for (let i=0;i<23;i++) {
        const angle = i*2.4;
        const distance = (.7+i%7*.16)*d;
        const a = distance*Math.sin(angle), b = distance*Math.cos(angle)+t*t*.42;
        const color = ['#ffce28','#ff6995','#f6ffff','#57ffee'][i%4];
        if (i%2) star(a,b,.16*(1-t*.6),color,'#fff');
        else {
          sprite(a,b,.12*(1-t*.7));
          c.rotate(angle+t*6);
          box(-.5,-.5,1,1,.15,color,'#fff',.13);
          c.restore();
        }
      }
      c.restore();
    }

    function paint(maze,state,x,y,hop,trail,burst,now) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      const dpi = Math.min(2,window.devicePixelRatio || 1);
      const w = Math.round(width*dpi), h = Math.round(height*dpi);
      if (canvas.width!==w || canvas.height!==h || !sky) {
        canvas.width = w;
        canvas.height = h;
        c.scale(w/width,h/height);
        c.lineJoin = 'round';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        backdrop();
      } else c.drawImage(sky,0,0,width,height);
      targets.length = 0;
      px=x; py=y;
      unit = Math.min(width*.22,height*.158);
      cx = width/2;
      cy = height*(height>width*1.18?.51:.56);
      const {road,gates,exit} = maze;
      const current = burst?.cell ?? gates[state.passed];
      const t = burst ? clamp((now-burst.time)/560,0,1) : 0;
      const growth = 1.2 ** (burst?.misses ?? state.misses);
      const extra = unit*.47*(growth-1)*(1-t);
      const dx = Math.sign(X(current)-x) || 0, dy = Math.sign(Y(current)-y) || 0;
      // 放大时镜头向方块稍移，给小朋友和文字各留一个完整的位置。
      cx -= dx*extra*.5;
      cy -= dy*extra*.84;
      const cells = [];
      for (let row=Math.max(0,Math.floor(y)-7);row<=Math.min(size-1,y+5);row++) {
        const half = width/scale(row-.5)/2+1;
        for (let col=Math.max(0,Math.floor(x-half));col<=Math.min(size-1,x+half);col++) {
          const id = row*size+col;
          if (road[id]) floor(col,row,id,road);
          else cells.push([col,row,id]);
        }
      }
      for (const [col,row,id] of cells) wall(col,row,id,road);
      trailDots(trail,state.cell);
      if (Math.abs(Y(exit)-y)<7) portal(...point(X(exit),Y(exit)),scale(Y(exit)));
      for (let i=state.passed+1;i<gates.length;i++) {
        const id = gates[i], row = Y(id);
        if (Math.abs(row-y)>5) continue;
        const [a,b] = point(X(id),row,.08), r = scale(row)*.78;
        if (a > -r && a < width+r && b < height+r) cube(id,state.words[i],a,b,r,false);
      }
      const horizon = height*.155, mist = height*.24;
      c.fillStyle = gradient(horizon,mist,'#bda5ff','#aaa1ff88','#8c92ff00');
      c.fillRect(0,horizon,width,mist);
      c.drawImage(sky,0,0,w,h*.155,0,0,width,horizon);
      child(cx,cy,unit*.91,hop,(X(state.cell)+Y(state.cell))%2?1:-1);
      if (current!=null && Math.abs(Y(current)-y)<6) {
        const [a,b] = point(X(current),Y(current),.09);
        const r = unit*.935*growth;
        const bx = a+dx*extra, by = b+dy*(extra+.09*unit);
        if (burst) explosion(bx,by,r,t);
        else cube(current,state.words[state.passed],bx,by,r,true,state.misses);
      }
    }

    function hit(x,y) {
      for (let i=targets.length-1;i>=0;i--) {
        const p = targets[i];
        if (Math.abs(p.x-x)<=p.r*.52 && Math.abs(p.y-y)<=p.r*.53) return p.id;
      }
      const row = py+(y-cy)/(unit*pitch+(y-cy)*depth);
      const col = Math.round(px+(x-cx)/scale(row));
      return col>=0 && col<size && y>height*.155 ? Math.round(row)*size+col : -1;
    }
    return {paint,hit};
  };
})();
