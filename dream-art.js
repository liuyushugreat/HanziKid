(() => {
  'use strict';
  const TAU = Math.PI * 2, {sin, cos, abs, min, max} = Math;
  const colors = {red:'#ff5355', blue:'#398bff', green:'#27cd85', gold:'#ffb426', purple:'#9764ff', pink:'#ff72ae'};
  // 草坪、岛沿、主题点缀
  const themes = {
    dino:    ['#b0ec60','#55c957','#ff9142'],
    star:    ['#b7afff','#8971df','#ffda43'],
    candy:   ['#ffcadf','#f575a7','#ed477d'],
    ocean:   ['#92f4f5','#16bbdf','#ff8551'],
    rainbow: ['#99efbc','#36cbb5','#ff77ae'],
    ice:     ['#f5fcff','#8fdbff','#88f7ff'],
    fire:    ['#ffd873','#f49a45','#ffb321'],
    forest:  ['#99e571','#35b979','#f85243']
  };
  const themeColors = {dino:'#12bd88',star:'#7954eb',rainbow:'#f44b97',ice:'#3488fa',forest:'#299e70',fire:'#f34a34'};
  const rainbow = ['#ff6676','#ffa14b','#ffe550','#52da8c','#4ba1ff','#ae79fa'];
  const white = '#fffdf2', sun = '#ffcc36', ink = '#29385f', glass = '#48d5ff', wood = '#bd7247';
  const clamp = n => max(0,min(1,n));
  const shades = new Map();
  function tint(color, amount) {
    const key = color + amount;
    if (!shades.has(key)) {
      const rgb = [1,3,5].map(i => {
        const v = parseInt(color.slice(i,i+2),16);
        return Math.round(v + ((amount < 0 ? 20 : 255)-v)*abs(amount));
      });
      shades.set(key,`rgb(${rgb})`);
    }
    return shades.get(key);
  }

  window.createDreamArt = function (canvas) {
    const view = canvas.getContext('2d');
    let c = view, preview;
    const rise = .37, up = Math.sqrt(1-rise*rise);
    let kind = 'castle', theme = 'dino', paint = colors.blue, level = 0;
    let t, ca, sa, lawn, rim, accent, wet, age, blocks, lift, travel, play;
    let angle = .39, target = angle, built = -10, won = -10, played = -10;
    let frame, last = -1, destroyed = false, seed = 0;

    function gradient(y,h,...stops) {
      const g = c.createLinearGradient(0,y,0,y+h);
      stops.forEach((s,i) => g.addColorStop(i/(stops.length-1),s));
      return g;
    }
    function finish(fill,stroke,line) {
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(); }
    }
    function oval(x,y,w,h,...style) {
      c.beginPath(); c.ellipse(x,y,w,h,0,0,TAU); finish(...style);
    }
    function rect(x,y,w,h,r,...style) {
      c.beginPath(); c.roundRect(x,y,w,h,r); finish(...style);
    }
    function path(points,fill,stroke,line) {
      c.beginPath();
      for (const [x,y] of points) c.lineTo(x,y);
      if (fill) c.closePath();
      finish(fill,stroke,line);
    }
    function star(x,y,r,color,n=4) {
      const points = [];
      for (let i=0;i<n*2;i++) {
        const a = i*Math.PI/n, d = r*(i%2 ? (n===4 ? .28 : .55) : 1);
        points.push([x+d*sin(a),y-d*cos(a)]);
      }
      path(points,color,color,r*.1);
    }
    function cloud(x,y,s) {
      c.save(); c.translate(x,y); c.scale(s,s);
      oval(0,.1,1.52,.38,'#cbeaff');
      oval(-.8,-.13,.68,.52,white);
      oval(.6,-.19,.75,.57,white);
      oval(-.15,-.4,.76,.72,white);
      oval(0,0,1.54,.38,white);
      c.restore();
    }
    function sky(w,h) {
      const night = theme==='star', candy = theme==='candy' || theme==='rainbow';
      c.fillStyle = night ? gradient(0,h,'#28266c','#6966df','#ffa6da')
        : candy ? gradient(0,h,'#98cbff','#ffc9ec','#fff1cf')
        : theme==='fire' ? gradient(0,h,'#ffab85','#ffdfc2','#fff7d0')
        : theme==='ice' ? gradient(0,h,'#7aabff','#abf4ff','#f0f7ff')
        : gradient(0,h,'#52baff','#a1ebff','#fffbda');
      c.fillRect(0,0,w,h);
      const size = min(w,h);
      const sx = .135*w, sy = .18*h;
      const glow = c.createRadialGradient(sx,sy,0,sx,sy,size*.32);
      glow.addColorStop(0,night ? '#ffd1fa88' : '#fffbd9'); glow.addColorStop(1,'#fffbd900');
      c.fillStyle = glow; c.fillRect(0,0,w,h);
      if (theme==='ice') {
        for (let i=1;i<=60;i++) {
          const x = w*(i*.618%1), y = h*((i*.391+t*.045)%1);
          star(x,y,size*(.003+.008*sin(i+t)**2),white);
        }
      } else if (night) {
        for (let i=1;i<=75;i++) {
          const x = w*(i*.618%1), y = h*(.015+.95*sin(i*2.1)**2);
          star(x,y,size*(.003+.008*cos(t*1.6+i)**2),i%4 ? white : sun);
        }
      } else if (candy) {
        rainbow.forEach((color,i)=>{
          c.beginPath(); c.arc(.77*w,.62*h,size*(.46-.029*i),Math.PI,TAU);
          finish(null,color,.031*size);
        });
      }
      c.save(); c.translate(sx,sy); c.scale(size*.073,size*.073);
      if (!night) for (let i=0;i<12;i++) {
        c.rotate(TAU/12);
        rect(-.074,-1.55,.148,.39,.074,'#fff9ac');
      }
      oval(0,0,1,1,gradient(-1,2,'#fffaca',night ? '#f6caff' : '#ffcf37'),white,.045);
      if (night) {
        oval(-.52,-.5,.18,.18,'#e1b4f6');
        oval(.54,.51,.13,.13,'#e1b4f6');
      }
      smile(0,.04,1.28);
      c.restore();
      for (let i=0;i<10;i++) {
        c.globalAlpha = (night ? .17 : .53)+.28*sin(i*3.8)**2;
        cloud(((i*.38197+t*.008)%1*1.4-.2)*w,(.37+.58*(i*7%10)/9)*h,size*(.045+.06*sin(i)**2));
      }
      c.globalAlpha = 1;
      for (let i=0;i<4;i++) {
        const x = w*[.23,.88,.066,.795][i], y = h*(.4+.145*i)+sin(t+i)*size*.009;
        const r = size*(i<2 ? .054 : .088);
        c.save(); c.translate(x,y); c.scale(r,r); c.globalAlpha = .66;
        path([[-1,0],[1,0],[.48,.82],[-.35,1.12]],night ? '#5852ae' : '#76b6c8');
        path([[-1,0],[-.1,0],[-.35,1.12]],'#ffffff44');
        oval(0,0,1,.29,rim);
        for (const j of [-1,1,0]) {
          const u = j*.49, v = -1.06+abs(j)*.33;
          rect(u-.058,v,.116,-v,.03,wood);
          if (candy) oval(u,v+.2,.35,.35,j ? accent : '#fca932',white,.09);
          else path([[u-.36,-.19],[u,v],[u+.36,-.19]],j ? '#209c9e' : '#44c99c');
        }
        c.restore();
      }
    }

    // 正交投影：y 向上，默认看到正面和右侧。
    const project = (x,y,z) => [x*ca-z*sa,(x*sa+z*ca)*rise-y*up];
    function island() {
      const r = 5.45;
      // 分层的岩石切面
      const rings = [[r-.12,.48],[4.58,1.53],[2.9,2.45],[.16,3.24]];
      for (let k=0;k<3;k++) {
        const point = (i,j) => {
          const [d,y] = rings[j], a = i*Math.PI/14;
          return [d*cos(a),y+d*rise*sin(a)+.12*sin(i*12.7+j*8)];
        };
        for (let i=0;i<14;i++) {
          const hue = (theme==='star' ? ['#8063d7','#5f52b6','#47368f']
            : ['#eda25f','#c47553','#915061'])[k];
          const col = tint(hue,Math.round(5*sin(i*4+k)-9*cos(i*.22))*.02);
          path([point(i,k),point(i+1,k),point(i+1,k+1),point(i,k+1)],col,col,.025);
        }
      }
      oval(0,.42,r,r*rise,gradient(0,2.4,rim,tint(rim,-.25)));
      oval(0,.18,r,r*rise,rim);
      const turf = wet ? '#41cef4' : lawn;
      oval(0,0,r,r*rise,gradient(-2,4,tint(turf,.4),turf),tint(turf,.61),.075);
      for (let i=0;i<39;i++) {
        const a = i*2.4+angle, d = 4.22+.88*sin(i*9)**2;
        const x = d*cos(a), y = d*sin(a)*rise;
        if (wet) {
          oval(x+.13*sin(t*1.7+i),y,.09+.18*cos(i)**2,.036,'#ffffffa3');
        } else if (i%4) {
          oval(x,y,.115,.054,'#ffffff65');
        } else {
          for (let j=0;j<5;j++) oval(x+.115*cos(j*TAU/5),y+.09*sin(j*TAU/5),.082,.075,white);
          oval(x,y,.073,.068,accent);
        }
      }
      for (let i=0;i<6;i++) {
        const x = -4.6+i*1.76, y = 2.48+.52*sin(i*7.3)+.09*sin(t*2+i);
        star(x,y,.065+.07*sin(t+i)**2,white);
      }
      if (!level) {
        c.save(); c.setLineDash([.16,.13]);
        oval(0,0,4.5,4.5*rise,'#338bff30',white,.055);
        c.restore();
      }
    }

    // 每块积木以底面中心定位。收顶比例小于 1 时变成斜面屋顶。
    function block(stage,x,y,z,w,h,d,color,detail='',taper=1) {
      if (level && stage>level) return;
      const delay = .18*(.5+.5*sin(x*5+y+z*3))+.035*y;
      const p = stage && stage===level ? clamp((age-delay)/.46) : 1;
      if (!p) return;
      y += lift + (1-p)**3*1.9 + .11*sin(p*Math.PI*3)**2*(1-p);
      x += travel;
      const [u,v] = project(x,y,z);
      const span = (abs(ca)*w+abs(sa)*d)/2, depth = (abs(sa)*w+abs(ca)*d)/2;
      blocks.push({x,y,z,w,h,d,color,detail,taper,ghost:!level && stage>0,alpha:clamp(p*4),
        left:u-span,right:u+span,top:v-h*up-depth*rise,bottom:v+depth*rise,
        order:(x*sa+z*ca)*up+(y+h/2)*rise});
    }
    function panel(type,w,h) {
      const r = min(w,h)*.35;
      if (type==='wheel' || type==='port') {
        const wheel = type==='wheel';
        oval(0,0,r*1.35,r*1.35,wheel ? ink : sun,'#243861',.045);
        oval(0,0,r,r,wheel ? paint : glass,white,.06);
        if (wheel) {
          for (let j=0;j<4;j++) {
            const a = j*Math.PI/4+travel*1.65;
            path([[-r*cos(a),-r*sin(a)],[r*cos(a),r*sin(a)]],null,white,.055);
          }
          oval(0,0,r*.44,r*.44,sun,ink,.045);
        } else oval(-r*.32,-r*.34,r*.35,r*.19,white);
      } else if (type==='gate') {
        const a = min(w*.37,h*.43), b = h*.48;
        rect(-a,-b,2*a,2*b,[a,a,0,0],ink,sun,.15);
        c.save(); c.clip();
        c.translate(0,-play*h);
        rect(-a,-b,2*a,2*b,0,'#864230');
        for (let i=-2;i<=2;i++) rect((i*.4-.18)*a,-b,.36*a,b*2,.04,wood);
        for (const i of [-1,1]) {
          rect(-a,i*b*.54,2*a,.13,.04,'#703429');
          oval(i*.23,b*.16,.107,.107,sun,'#a54d30',.05);
          oval(i*a*.78,b*.54+.06,.062,.062,sun);
        }
        c.restore();
        rect(-a,-b,2*a,2*b,[a,a,0,0],null,sun,.105);
        if (theme==='dino' && kind==='castle') {
          for (let i=-2;i<=2;i++) {
            const x = i*.32*a, y = -b+.08*i*i;
            path([[x-.14,y],[x+.14,y],[x,y+.32]],white,'#f1bd68',.035);
          }
        }
      } else if (type==='window') {
        const arch = kind==='castle' ? [w*.25,w*.25,.04,.04] : .12;
        rect(-w*.32,-h*.35,w*.64,h*.7,arch,ink,white,.09);
        rect(-w*.26,-h*.27,w*.52,h*.56,arch,gradient(-h*.3,h*.6,'#238be7','#92f7fc'));
        path([[-w*.21,0],[-w*.09,-h*.17]],null,white,.07);
        if (kind==='castle') {
          path([[0,-h*.29],[0,h*.31]],null,white,.067);
          path([[-w*.28,.06],[w*.28,.06]],null,white,.063);
        }
      } else if (type==='dragon') {
        for (const s of [-1,1]) {
          oval(s*.68,-.14,.222,sin(t*2.1)>.99 ? .04 : .28,ink,white,.055);
          if (sin(t*2.1)<=.99) oval(s*.68-.058,-.24,.069,.081,white);
          oval(s*.91,.19,.18,.093,'#ff8c85');
        }
        rect(-.78,.04,1.56,.74,.31,'#c8f874','#24af79',.062);
        for (const s of [-1,1]) oval(s*.23,.23,.068,.083,'#38935b');
        c.beginPath(); c.arc(0,.3,.26,.35,Math.PI-.35); finish(null,ink,.06);
        for (const s of [-1,1]) {
          const u = s*.43;
          path([[u-.087,.49],[u+.087,.49],[u,.69]],white);
        }
      } else if (type==='face') {
        rect(-w*.44,-h*.39,w*.88,h*.78,.36,ink,white,.085);
        for (const x of [-.69,.69]) {
          oval(x,-.12,.18,sin(t*2)>.975 ? .04 : .28,'#91fffa');
          oval(x*1.48,.22,.17,.075,'#ff8eae');
        }
        c.beginPath(); c.arc(0,.04,.28,.25,Math.PI-.25); finish(null,white,.085);
      } else if (type==='badge') {
        oval(0,0,r*1.35,r*1.35,white,sun,.095);
        c.save(); c.scale(r*.84,r*.84); mascot(); c.restore();
      } else if (type==='star') star(0,0,r,sun,5);
    }
    function render(b) {
      const {x,y,z,w,h,d,color,detail,taper} = b;
      if (detail==='flame') {
        const [u,v] = project(x,y+h*.5,z);
        oval(u,v,.31,h*(.6+.17*sin(t*21+x*8)),'#ff7839');
        oval(u,v,.21,h*.48,'#fff395');
        return;
      }
      if (detail==='wheel' && abs(ca)>.08) {
        // 轮胎的圆柱侧面用一叠平行圆盘绘制。
        for (let i=0;i<=6;i++) {
          const [u,v] = project(x,y+h/2,z+Math.sign(ca)*d*(i/6-.5));
          c.save();
          c.globalAlpha = b.alpha;
          c.transform(ca,sa*rise,0,up,u,v);
          if (i===6) panel(detail,w,h);
          else oval(0,0,w/2,w/2,ink,'#394974',.06);
          c.restore();
        }
        return;
      }
      const a = w/2, e = d/2, bottom = [], top = [];
      for (const [i,j] of [[-a,-e],[a,-e],[a,e],[-a,e]]) {
        bottom.push(project(x+i,y,z+j));
        top.push(project(x+i*taper,y+h,z+j*taper));
      }
      c.globalAlpha = b.alpha;
      function face(points,light) {
        const fill = gradient(points[0][1],h*up,tint(color,light+.1),tint(color,light-.05));
        path(points,fill,b.ghost ? white : tint(color,light-.29),.055);
        path(points.slice(0,2),null,'#ffffff80',.045);
      }
      for (let i=0;i<4;i++) {
        const j = (i+1)%4, along = i%2===0;
        const normal = [-ca,sa,ca,-sa][i];
        const width = along ? w : d;
        if (normal*up+(1-taper)*(along ? e : a)*rise/h<=0) continue;
        const l = top[j], r = top[i];
        face([l,r,bottom[i],bottom[j]],[-.06,-.23,.02,-.12][i]);
        if (!detail || taper!==1 || normal<.04 || (!along && !['window','port','badge'].includes(detail))) continue;
        c.save();
        c.transform((r[0]-l[0])/width,(r[1]-l[1])/width,0,up,(l[0]+r[0])/2,(l[1]+r[1]+h*up)/2);
        panel(detail,width,h);
        c.restore();
      }
      face(top,.27);
      if (!b.ghost && detail==='stud') {
        const n = max(1,Math.floor(w/.69)), m = max(1,Math.floor(d/.69));
        const rad = min(.21,w*.28,d*.28);
        for (let i=0;i<n;i++) for (let j=0;j<m;j++) {
          const [u,v] = project(x+w*((i+.5)/n-.5),y+h,z+d*((j+.5)/m-.5));
          oval(u,v,rad,rad*rise,tint(color,-.18));
          oval(u,v-.085,rad,rad*rise,tint(color,.38),'#ffffff80',.02);
        }
      }
      if (detail==='flag') {
        const [u,v] = project(x,y+h,z);
        const wave = sin(t*4+x)*.11;
        path([[u,v],[u+.51,v-.07+wave],[u+1.06,v+.12-wave],[u+.52,v+.47+wave],[u,v+.54]],
          accent,white,.05);
        star(u+.31,v+.22+wave,.13,white,5);
        oval(u,v,.125,.125,sun);
      }
      c.globalAlpha = 1;
    }
    // 先画投影重叠且位于当前块背后的积木，避免长桥面遮住前排支柱。
    function paintBlocks(parts) {
      parts.sort((a,b)=>a.order-b.order);
      function visit(a) {
        if (a.done) return;
        a.done = true;
        for (const b of parts) {
          if (b.done || b.left>=a.right || b.right<=a.left || b.top>=a.bottom || b.bottom<=a.top) continue;
          if (b.y+b.h<=a.y+.001 ||
              (a.x-b.x)*Math.sign(sa)>=(a.w+b.w)/2-.001 ||
              (a.z-b.z)*Math.sign(ca)>=(a.d+b.d)/2-.001) visit(b);
        }
        render(a);
      }
      parts.forEach(visit);
    }
    // 先合成整栋预览再统一降低透明度，避免透视时看到后面的每一条砖缝。
    function paintModel() {
      if (level) return paintBlocks(blocks);
      paintBlocks(blocks.filter(b=>!b.ghost));
      if (!preview) preview = canvas.ownerDocument.createElement('canvas');
      if (preview.width!==canvas.width) preview.width = canvas.width;
      if (preview.height!==canvas.height) preview.height = canvas.height;
      c = preview.getContext('2d');
      c.save();
      c.clearRect(0,0,preview.width,preview.height);
      c.setTransform(view.getTransform());
      c.lineJoin = c.lineCap = 'round';
      paintBlocks(blocks.filter(b=>b.ghost));
      c.restore();
      c = view;
      c.save(); c.setTransform(1,0,0,1,0,0);
      c.globalAlpha = .54+.045*sin(t*2.1);
      c.drawImage(preview,0,0);
      c.restore();
    }
    const flag = (x,y,z) => block(5,x,y,z,.1,1.02,.1,ink,'flag');
    function castle() {
      const stone = '#fff0ce', mint = '#48d98c';
      block(0,0,0,0,7.34,.26,3.84,paint,'stud');
      block(1,0,.26,.83,3.1,2.25,1.89,stone,'gate');
      block(1,0,.26,-.98,2.58,2.25,1.73,paint);
      block(1,0,0,2.16,2.39,.23,.72,sun,'stud');
      block(2,0,2.51,.83,3.19,.32,2.04,paint);
      for (const i of [-1,0,1]) block(2,i*1.16,2.83,1.4,.72,.56,.72,stone,'stud');
      for (const x of [-2.59,2.59]) {
        block(1,x,.26,.15,1.94,1.54,2.51,paint,'badge');
        block(2,x,1.8,.15,2,.27,2.56,sun);
        block(2,x,2.07,.15,1.83,1.86,2.36,stone,'window');
        block(3,x,3.93,.15,2.1,.31,2.59,paint,'stud');
        block(3,x,4.24,.15,2.21,.25,2.7,sun);
        const roof = theme==='rainbow' ? rainbow[x<0 ? 3 : 4] : paint;
        block(4,x,4.49,.15,2.24,1.59,2.75,roof,'',.13);
        flag(x,6.08,.15);
      }
      block(2,0,2.51,-.98,2.58,1.11,1.73,stone);
      block(3,0,3.62,-.98,2.58,1.57,1.73,paint,'window');
      block(3,0,5.19,-.98,2.86,.34,2.07,sun,'stud');
      if (theme==='dino') {
        block(4,0,5.53,-.98,2.91,1.57,2.23,mint,'dragon');
        for (const s of [-1,1]) {
          block(4,s*1.11,5.27,.39,.54,.49,.5,mint,'stud');
          block(5,s*1.05,7.1,-.56,.58,.61,.58,white,'',.18);
        }
        for (let i=-1;i<=1;i++) {
          block(5,i*.62,7.1,-1.36,.64,.83-.24*abs(i)+play*.24,.71,accent,'',.16);
        }
      } else {
        block(4,0,5.53,-.98,2.92,1.54,2.17,paint,'',.18);
        flag(0,7.07,-.98);
      }
    }
    function rocket() {
      block(0,0,0,0,3.74,.35,3.74,ink,'stud');
      block(1,0,.35,0,2.95,.28,2.95,sun);
      lift = level===5 ? (.33+.09*sin(t*3)+play**3*3.9)*clamp(age*2) : 0;
      if (lift) for (const x of [-.51,0,.51]) {
        const plume = min(lift,2.3+.25*sin(t*14+x));
        block(1,x,.63-plume,0,.6,plume,.6,sun,'flame');
      }
      block(1,0,.63,0,1.92,.69,1.92,ink,'',.8);
      for (const x of [-1.6,1.6]) {
        block(2,x,.68,0,1.03,1.64,1.61,paint);
        block(2,x,2.32,0,1.03,.99,1.61,accent,'',.16);
      }
      block(2,0,1.32,0,2.28,.62,2.28,paint);
      block(3,0,1.94,0,2.28,1.32,2.28,white,'badge');
      block(4,0,3.26,0,2.28,1.83,2.28,paint,'port');
      block(4,0,5.09,0,2.35,.37,2.35,sun);
      block(5,0,5.46,0,2.38,1.97,2.38,paint,'',.1);
    }
    function train() {
      for (let i=-5;i<=5;i++) block(0,i*.9,0,0,.42,.1,2.37,wood);
      for (const z of [-.78,.78]) block(0,0,.1,z,9.88,.09,.29,ink);
      travel = .84*play*sin((t-played)*4.5);
      block(1,0,.88,0,8.19,.43,1.9,sun);
      for (const x of [-3.29,-1.88,-.13,1.61,3.03]) for (const z of [-1,1])
        block(1,x,.19,z,1.26,1.26,.28,ink,'wheel');
      block(2,2.24,1.31,0,3.37,1.39,1.72,paint,'badge');
      for (const x of [1.11,3.49]) block(2,x,1.31,0,.29,1.47,1.8,sun);
      block(4,2.82,2.7,0,.73,1.21,.74,ink);
      block(5,2.82,3.91,0,1.04,.38,1.04,paint,'stud');
      block(4,1.55,2.7,0,.77,.53,.86,sun,'stud');
      for (const x of [-3.32,-2.03,-.4]) {
        const h = x===-.4 ? 1.92 : 1.38;
        block(2,x,1.31,0,1.29,.72,1.94,paint);
        block(3,x,2.03,0,1.29,h,1.94,white,'window');
      }
      block(4,-2.675,3.41,0,2.87,.4,2.26,paint,'stud');
      block(4,-.4,3.95,0,1.93,.43,2.35,paint,'stud');
      flag(-.4,4.38,0);
      if (level===5 && age>.56) for (let i=0;i<5;i++) {
        const k = (i/5+t*.52)%1, r = .16+k*(.36+play*.34);
        const [x,y] = project(2.82+travel-1.73*k*k,4.32+1.8*k,0);
        c.globalAlpha = 1-k; oval(x,y,r,r,white); c.globalAlpha = 1;
      }
    }
    function tree() {
      block(0,0,0,0,5.17,.23,2.89,'#2cba78','stud');
      block(1,0,.23,0,2.27,2.37,2.08,wood,'gate');
      for (const x of [-1.73,1.73]) block(1,x,.23,0,1.17,.73,1.79,'#62c34d','stud');
      block(2,0,2.6,0,5.43,.42,3.03,sun,'stud');
      for (const x of [-1.14,1.14]) block(3,x,3.02,0,2.28,1.73,2.31,paint,'window');
      block(4,0,4.75,0,5.31,1.03,3.06,'#26ba74','',.77);
      block(5,0,5.78,0,3.57,.91,2.67,theme==='ice' ? white : '#75d63a','stud');
      block(5,0,5.26,1.54,1.15,1.16,.29,paint,'badge');
      for (const x of [-2.78,2.78]) {
        block(3,x,3.02,0,1,1.08,2.92,'#60d857','stud');
        block(4,x,4.1+play*abs(sin(t*7+x))*1.2,0,.66,.62,.66,'#ff5159','stud');
      }
      for (const x of [-2.04,-1.19]) block(2,x,0,1.63,.15,3.03,.17,wood);
      for (let i=0;i<6;i++) block(2,-1.615,.31+i*.47,1.63,.72,.135,.17,sun);
      flag(-.5,6.69,0);
    }
    function ship() {
      lift = level===5 ? .1+.09*sin(t*2)+play*.22*abs(sin(t*5)) : 0;
      travel = play*sin((t-played)*3);
      block(0,0,0,0,5.93,.61,1.94,ink);
      for (let i=-2;i<=2;i++) block(1,i*1.37,.61,0,1.37,1.04,2.31,paint,'port');
      block(2,0,1.65,0,7.69,.34,2.55,sun,'stud');
      block(3,-.58,1.99,0,.22,2.62,.22,wood);
      block(4,-.58,4.61,0,.22,1.76,.22,wood);
      block(2,-2.51,1.99,0,1.69,1.07,1.86,white,'window');
      block(3,-2.51,3.06,0,1.92,.31,2.12,paint,'stud');
      for (let i=0;i<5;i++) {
        const w = 3.37-i*.62;
        const stripe = theme==='rainbow' ? rainbow[i] : i===1 ? paint : white;
        block(i<2 ? 3 : 4,-.44+w/2,2.48+i*.71,0,w,.71,.42,stripe,'stud');
      }
      block(5,.54,3.51,.33,1.26,1.29,.23,paint,'badge');
      flag(-.58,6.37,0);
      block(4,3.48,1.99,0,.59,.54,.59,paint,'stud');
    }
    function bridge() {
      const tower = 2.59;
      for (const x of [-tower,tower]) {
        block(0,x,0,0,1.66,.41,3.28,paint,'stud');
        block(1,x,.41,0,1.4,.76,3.12,white);
        block(1,x,1.17,0,1.61,.35,3.33,sun);
        for (const z of [-1.14,1.14]) {
          block(3,x,2.03,z,.69,2.94,.69,paint);
          block(4,x,4.97,z,.85,.54,.85,sun,'stud');
        }
        block(3,x,4.36,0,.68,.57,1.61,paint);
        flag(x,5.51,1.14);
      }
      block(2,0,1.52,0,9.58,.51,2.86,ink);
      for (const z of [-1.14,1.14]) {
        for (let i=-5;i<=5;i++) {
          const y = 2.84+1.75*(i/5)**2;
          const joint = max(0,.07*(2*abs(i)-1));
          block(4,i*.413,y-joint,z,.424,.24+joint,.23,sun);
          if (!(i%2)) block(4,i*.413,2.03,z,.12,y-2.03,.12,white);
        }
        for (const s of [-1,1]) for (let i=0;i<4;i++)
          block(4,s*(3.16+.43*i),3.98-.57*i,z,.45,.59,.26,sun);
      }
      travel = 3.24*sin(t*.74+TAU*clamp((t-played)/2.5));
      block(5,0,2.35,0,1.92,.51,1.12,accent);
      block(5,0,2.86,0,1.15,.63,1.03,white,'window');
      for (const i of [-.58,.58]) for (const z of [-.55,.55])
        block(5,i,2.03,z,.58,.58,.18,ink,'wheel');
    }

    // 机械臂沿肩关节摆动，手掌跟随；跳起时脚下的底座留在原地。
    function robot() {
      block(0,0,0,0,4.8,.26,2.6,ink,'stud');
      const dance = play;
      lift = .86*dance*abs(sin((t-played)*6));
      for (const s of [-1,1]) {
        block(1,s*.92,.26,.19,1.6,.68,1.94,paint,'stud');
        block(1,s*.92,.94,0,.96,.83,1.13,white);
        block(1,s*.92,1.22,0,1.04,.2,1.23,accent);
        block(3,s*1.99,3.08,0,.82,.9,1.48,paint,'stud');
        const arm = .29+dance*(1.77+.65*sin(11*t+s));
        for (let i=1;i<=3;i++) {
          const d = i*.47;
          block(3,s*(2.05+d*sin(arm)),3.17-d*cos(arm),0,.71,.68,.84,i===3 ? accent : ink);
        }
        block(4,s*2,4.9,0,.36,.96,1.08,accent,'stud');
      }
      block(2,0,1.77,0,3.05,1.97,1.85,paint);
      block(2,0,1.99,1,1.6,1.55,.19,white,'badge');
      block(3,0,3.74,0,1.43,.44,1.28,ink);
      block(4,0,4.18,0,3.64,2.3,2.12,white,'face');
      block(5,0,6.48,0,3.68,.28,2.15,paint,'stud');
      block(5,0,6.76,0,.18,.66,.18,ink);
      block(5,0,7.42,0,.62,.57,.62,accent,'star');
    }

    function smile(x,y,s) {
      c.save(); c.translate(x,y); c.scale(s,s);
      for (const side of [-1,1]) {
        oval(side*.27,0,.084,.119,ink);
        oval(side*.27-.018,-.048,.03,.035,white);
        oval(side*.44,.14,.105,.057,'#ff8994');
      }
      c.beginPath(); c.arc(0,.084,.119,.21,Math.PI-.21); finish(null,ink,.041);
      c.restore();
    }
    // 岛边的小伙伴始终朝向孩子，不随建筑转到背面。
    function buddy() {
      c.save();
      c.translate(kind==='train' || kind==='ship' ? -4.23 : 4.04,1.12);
      if (kind==='train' || kind==='ship') c.scale(-.83,.83);
      oval(0,0,1,.19,'#164ca22e');
      c.translate(0,-.96-.08*sin(3*t)-(level===5 ? .36*max(0,sin(4*t)) : 0));
      c.rotate(.056*sin(2*t));
      mascot();
      c.restore();
    }
    function mascot() {
      const green = '#45d77a', blue = '#408ff2';
      if (theme==='dino') {
        path([[0,.34],[1.39,.05],[1.06,.53],[.42,.77]],green,'#26ad67',.065);
        for (let i=0;i<4;i++) {
          const x = .03+.22*i, y = -1.16+.37*i;
          path([[x-.33,y+.18],[x+.28,y-.31],[x+.45,y+.28]],accent,accent,.13);
        }
        oval(.1,.1,.68,.83,green);
        oval(-.04,.33,.49,.53,'#fff6ac');
        oval(-.22,-.55,.81,.78,green);
        oval(-.59,-.26,.68,.44,green);
        for (const x of [-.38,.5]) oval(x,.75,.28,.2,'#24b967');
        oval(.49,.14,.19,.24,'#27bf68');
        smile(-.53,-.48,1.15);
      } else if (theme==='star') {
        oval(0,0,1.24,1.24,'#fffa844d');
        star(0,.02,1.13,'#ffad23',5); star(0,-.08,1.06,'#ffe54c',5);
        smile(0,-.14,1.19);
        for (let i=0;i<3;i++) star(1.29*sin(t+i*2.1),.93*cos(t+i*2.1),.15,white);
      } else if (theme==='candy') {
        for (const s of [-1,1]) {
          path([[s*.58,0],[s*1.26,-.49],[s*1.16,0],[s*1.26,.49]],'#ff63ab',white,.067);
        }
        oval(0,0,.91,.91,white,'#ff73a5',.07);
        c.save();
        c.rotate(t*.46);
        for (let i=0;i<7;i++) {
          c.rotate(TAU/7);
          path([[0,0],[.44,-.47],[.81,-.27],[.86,.09],[.46,-.14]],accent);
        }
        c.restore();
        oval(0,0,.59,.59,'#fff0c7'); smile(0,-.07,.94);
      } else if (theme==='rainbow') {
        rainbow.forEach((color,i)=>{
          c.beginPath(); c.arc(0,.24,1.19-.14*i,Math.PI,TAU); finish(null,color,.16);
        });
        cloud(0,.48,.7); smile(0,.2,.92);
      } else if (theme==='fire') {
        c.beginPath();
        c.moveTo(-.98,.16);
        c.bezierCurveTo(-1,-.54,-.55,-.63,-.62,-1.13);
        c.lineTo(-.27,-.65);
        c.quadraticCurveTo(.24,-.98,.05+.13*sin(t*6),-1.58);
        c.quadraticCurveTo(1,-.84,.76,-.3);
        c.lineTo(1,-.62);
        c.bezierCurveTo(1.6,1.26,-.97,1.55,-.98,.16);
        finish(gradient(-1.5,2.5,'#fff156','#ff913a','#ff4526'),'#ff682c',.06);
        oval(0,.26,.73,.62,'#fff081');
        smile(0,.13,1.16);
      } else if (theme==='ocean') {
        path([[.53,0],[1.41,-.7],[1.41,.7]],accent);
        oval(0,0,1,.8,accent,white,.06);
        oval(-.15,0,.65,.62,'#ffefb8');
        smile(-.18,-.1,.96);
        for (let i=0;i<3;i++) oval(-1.1-.2*sin(t+i),-.27-.39*i,.12,.12,'#bdffff',white,.04);
      } else if (theme==='forest') {
        rect(-.62,-.38,1.24,1.28,.49,white,'#f0b78d',.06);
        oval(0,-.55,1.13,.8,accent);
        for (const i of [-1,0,1]) oval(.68*i,-.97+.32*abs(i),.188,.175,white);
        smile(0,.4,.9);
      } else {
        oval(0,.4,.77,.64,'#e4f7ff',blue,.045);
        oval(0,-.44,.69,.64,white,blue,.045);
        rect(-.68,.03,1.36,.22,.11,paint);
        rect(-.49,-1.29,.98,.48,.23,paint);
        rect(-.67,-1,1.34,.24,.1,paint);
        oval(0,-1.32,.18,.18,white);
        smile(0,-.49,.97);
        oval(0,-.44,.09,.074,'#ff9831');
      }
    }
    const models = {castle,rocket,tree,train,ship,robot,bridge};
    const heights = {castle:8.12,rocket:8.45,tree:7.45,train:6.05,ship:7.45,robot:8.35,bridge:6.85};
    // 每个字决定彩屑配色和方向，游戏界面自己负责显示文字。
    function burst(x,y,r,p,offset) {
      if (p<=0 || p>=1) return;
      c.save();
      c.globalAlpha = min(1,(1-p)*3);
      const spread = r*(1-(1-p)**3);
      oval(x,y,spread,spread,null,'#fffbd677',.06*(1-p));
      for (let i=0;i<22;i++) {
        const a = i*2.4+offset, d = spread*(.59+.53*sin(i*6.8)**2);
        const u = x+d*cos(a), v = y+d*sin(a)+r*.69*p*p;
        const color = i%4 ? rainbow[(i+offset)%6] : white;
        if (i%3) {
          c.save(); c.translate(u,v); c.rotate(a+p*8);
          rect(-.057,-.13,.114,.26,.024,color); c.restore();
        } else star(u,v,.18,color,5);
      }
      c.restore();
    }
    function effects(top) {
      const p = (t-won)/1.37;
      for (const s of [-1,1]) {
        burst(3.66*s,-top*.56,1.96,p,seed+(s+1));
        burst(2.83*s,-top*.78,1.57,p-.47,seed+4+s);
      }
      if (age>=0 && age<1.15) for (let i=0;i<24;i++) {
        const f = clamp((age-.28*sin(i)**2)/.86);
        const x = sin(i*7.6)*(2.26+f*2.45);
        const y = -.14*level*top+.67*cos(i*1.23)-1.52*sin(f*Math.PI);
        star(x,y,(.11+.13*sin(i)**2)*sin(f*Math.PI),i%2 ? white : sun);
      }
      if (play>0) {
        const elapsed = t-played;
        if (kind==='castle' || kind==='robot') {
          for (let i=0;i<6;i++)
            burst((i%2 ? 1 : -1)*(3.25+.68*sin(i*4)),-top*(.64+.19*cos(i)),1.98,elapsed-.39*i,i);
        } else if (kind==='tree') {
          for (let i=0;i<36;i++) {
            const f = (elapsed*.68+i*.381)%1;
            const x = 3.65*cos(i*4.1)+.47*sin(i+f*7), y = -6.58+7.2*f;
            const r = play*(.12+.12*sin(i)**2);
            for (let j=0;j<5;j++) oval(x+r*cos(j*TAU/5),y+r*sin(j*TAU/5),r*.67,r*.67,rainbow[i%6]);
            oval(x,y,r*.67,r*.67,white);
          }
        } else if (kind==='ship' || kind==='rocket') {
          for (let i=0;i<30;i++) {
            const f = (elapsed*1.43+i*.643)%1, water = kind==='ship';
            const x = (i%2 ? -1 : 1)*(water ? 3+f*1.3 : .3+3*f)+travel;
            const y = .48-(water ? 1.36 : .75)*sin(f*Math.PI)*sin(i)**2;
            const r = play*(water ? .17 : .47)*(1-f*.8);
            oval(x,y,r,r,water ? '#ddfcff' : '#fffbe3c9');
          }
        }
      }
      if (level===5) for (let i=0;i<15;i++) {
        const f = (t*.53+i*.39)%1, x = sin(31*i)*(3.6+.91*f);
        const y = -f*top*.85+sin(i)*.62;
        star(x,y,(.094+.14*sin(i)**2)*sin(f*Math.PI),i%2 ? white : '#ffe964');
      }
    }
    function draw(time) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const dpi = min(3,window.devicePixelRatio || 1);
      const width = Math.round(w*dpi), height = Math.round(h*dpi);
      if (canvas.width!==width) canvas.width = width;
      if (canvas.height!==height) canvas.height = height;
      t = time/1000;
      [lawn,rim,accent] = themes[theme];
      age = t-built;
      const f = (t-played)/3;
      play = f>0 && f<1 ? sin(Math.PI*f) : 0;
      wet = kind==='bridge' || kind==='ship' || theme==='ocean';
      const dt = last<0 ? 16 : min(90,max(0,time-last));
      angle += (target-angle)*(1-Math.exp(-dt/123));
      const heading = angle+.025*sin(t*.84)+play*.09*sin(5*t);
      ca = cos(heading); sa = sin(heading);
      c.save();
      c.setTransform(width/w,0,0,height/h,0,0);
      c.lineJoin = c.lineCap = 'round';
      sky(w,h);
      // 发射时同步拉远镜头；上下各留 10% 给游戏界面覆盖。
      const top = heights[kind]+(kind==='rocket' ? 3.4*play**3 : 0);
      const unit = min(w/11.64,h*.79/(top+1.35));
      c.translate(w/2,h/2+(top-1.35)*unit/2+.052*unit*sin(1.75*t));
      c.scale(unit,unit);
      island();
      oval(0,.18,kind==='rocket' ? 2.54 : 4.13,.94,'#14427724');
      blocks = []; lift = travel = 0;
      models[kind]();
      paintModel();
      buddy();
      effects(top);
      c.restore();
    }
    const now = () => performance.now()/1000;
    function update(plan={}) {
      if (destroyed) return;
      const nextKind = Object.hasOwn(models,plan.kind) ? plan.kind : kind;
      const style = plan.style ?? plan.theme;
      const nextTheme = Object.hasOwn(themes,style) ? style : theme;
      const nextLevel = min(5,max(0,Math.trunc(plan.steps ?? plan.step ?? level) || 0));
      const color = colors[plan.color] || (plan.theme && themeColors[nextTheme]) || paint;
      if (kind===nextKind && theme===nextTheme && level===nextLevel && paint===color) return;
      built = nextLevel===level+1 && kind===nextKind && theme===nextTheme ? now() : -10;
      won = played = -10;
      if (kind!==nextKind) angle = target = nextKind==='train' ? .25 : .39;
      kind = nextKind; theme = nextTheme; level = nextLevel; paint = color;
      if (level && preview) preview = null;
      last = -1;
    }
    function react(action) {
      if (destroyed) return;
      if (action==='build') built = now();
      if (action==='win') { won = now(); seed++; }
      if (action==='play' && level===5) played = now();
      if (action==='left') target -= TAU/8;
      if (action==='right') target += TAU/8;
      last = -1;
    }
    function tick(ms) {
      if (destroyed) return;
      const active = abs(target-angle)>.002 || ms/1000-max(built,won,played)<3;
      if (last<0 || ms-last>=(active ? 15 : 32)) {
        draw(ms); last = ms;
      }
      frame = requestAnimationFrame(tick);
    }
    const observer = typeof ResizeObserver==='function' ? new ResizeObserver(() => { last = -1; }) : null;
    observer?.observe(canvas);
    frame = requestAnimationFrame(tick);
    return {
      update, react,
      reward(char) {
        seed = String(char || '').codePointAt(0) || 0;
        won = built = now();
      },
      play() { if (level===5) played = now(); },
      destroy() {
        destroyed = true;
        cancelAnimationFrame(frame);
        observer?.disconnect();
        preview = null;
      }
    };
  };
})();
