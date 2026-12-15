// 语音创造世界 · 浮岛玩具剧场。只依赖全局 THREE，不请求外部贴图或模型。
(() => {
  'use strict';
  const {PI, sin, cos, abs, min, max, sqrt} = Math;
  const TAU = 2 * PI, sides = [-1, 1];
  const clamp = (n, a = 0, b = 1) => min(b, max(a, n));
  const mix = (a, b, p) => a + (b - a) * p;
  const smooth = n => (n = clamp(n), n * n * (3 - 2 * n));
  const white = '#fffaf0', gold = '#ffbf26', ink = '#2b2958', wood = '#b56038';
  const pink = '#ff758d', sea = '#43daff', jade = '#29d68b', lemon = '#fff5a5';
  const spectrum = ['#ff576b', '#ff943d', '#ffdf42', '#48dd96', '#499fff', '#b77bff'];
  const colors = {red:'#ff4258', blue:'#317aff', green:'#0ab773', purple:'#9350f6', gold:'#ffa512', pink:'#ff60a4'};
  // 天顶、天际线、草坪、岛沿、点缀
  const themes = {
    dino:    ['#59baff','#fffbde','#aeec59','#38be71','#ff8037'],
    star:    ['#2c227d','#ffb8e6','#bcacff','#7853db','#ffe052'],
    rainbow: ['#83c6ff','#ffe5de','#9ef6c4','#29c9ae','#ff568b'],
    ocean:   ['#298dff','#bcfffc','#93f3eb','#1bbad9','#ff7553'],
    forest:  ['#61d7ef','#fffac6','#90e45f','#31ae62','#ff4a52'],
    ice:     ['#6898ff','#edffff','#f1fcff','#73caff','#57e5ff']
  };
  const heights = {castle:8.1, rocket:7.8, train:5.6, tree:7.5, ship:7.2, bridge:6.3};

  window.createDream3D = function (canvas) {
    const T = window.THREE;
    if (!T) throw new Error('请先加载 three.min.js');
    const renderer = new T.WebGLRenderer({canvas, antialias:true, powerPreference:'low-power'});
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(34, 1, .035, 140);
    const key = new T.DirectionalLight(0xfff0d8, 2.02);
    key.position.set(-6, 10, 7);
    key.castShadow = true;
    Object.assign(key.shadow.camera, {left:-8, right:8, bottom:-8, top:8, near:.5, far:28});
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = .035;
    key.shadow.bias = -.00035;
    const small = matchMedia('(pointer:coarse)').matches;
    key.shadow.mapSize.setScalar(small ? 512 : 1024);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    const rimLight = new T.DirectionalLight(0xbdefff, 1.36);
    rimLight.position.set(3, 5, -6);
    const lantern = new T.PointLight(0xffdfab,0,4.8);
    lantern.position.set(-.89,2.72,.758);
    scene.add(key, rimLight, lantern, new T.HemisphereLight(0xfffaff, 0xd0c1ff, 1.8));

    const solid = new T.MeshPhongMaterial({vertexColors:true, specular:0x303043, shininess:32});
    // 蓝图先只写最近表面的深度，再着色，避免半透明砖块层层叠黑。
    const depth = new T.MeshBasicMaterial({colorWrite:false});
    const ghost = solid.clone();
    ghost.transparent = true;
    ghost.depthWrite = false;
    ghost.emissive.setHex(0x16477a);
    const backdrop = document.createElement('canvas'), sky = new T.CanvasTexture(backdrop);
    sky.colorSpace = T.SRGBColorSpace;
    scene.background = sky;

    let kind, style, paint, lawn, rim, accent, level = 0;
    let time = 0, built = -10, won = -10, played = -10, play = 0, travel = 0;
    let playing = false, progress = 0, trainAngle = 0;
    let yaw = .3, heading = yaw, pitch = .31, tilt = pitch, zoom = 1, magnify = 1;
    let inside = false, entry = 0, look = 0, pan = 0, peek = 0;
    let width = 0, height = 0, frame = 0, last = null, shadowTime = -1;
    let stopped = false, visible = true, lost = false;
    const island = new T.Group(), layers = [], moving = [], batches = [];
    const shapes = new Map(), pigments = new Map();
    scene.add(island);

    // 小部件可以按局部坐标装配。静态部分按层合批，关节、车轮等单独保留。
    function group(parent, x = 0, y = 0, z = 0, motion) {
      const g = new T.Group();
      parent.add(g);
      g.position.set(x, y, z);
      if (motion) {
        moving.push(() => motion(g));
        for (let p = g; p && p !== island; p = p.parent) p.userData.joint = true;
      }
      return g;
    }
    function shape(id, create) {
      if (!shapes.has(id)) shapes.set(id, create());
      return shapes.get(id);
    }
    function piece(g, geo, color, x, y, z, w = 1, h = 1, d = 1) {
      const mesh = new T.Mesh(geo, solid);
      if (!pigments.has(color)) pigments.set(color, new T.Color(color));
      mesh.userData.tint = pigments.get(color);
      mesh.position.set(x, y, z);
      mesh.scale.set(w, h, d);
      g.add(mesh);
      return mesh;
    }
    function ball(g, c, x, y, z, w, h = w, d = w) {
      const big = max(w, h, d) > .58;
      return piece(g, shape('ball'+big, () => new T.SphereGeometry(1, big ? 24 : 12, big ? 16 : 8)), c, x,y,z,w,h,d);
    }
    function box(g, c, x, y, z, w, h, d, r = .065) {
      r = min(w/2, h/2, d/2, r);
      if (!r) return piece(g, shape('cube', () => new T.BoxGeometry()), c,x,y,z,w,h,d);
      const geo = shape([w,h,d,r].join(':'), () => {
        const geo = new T.BoxGeometry(2,2,2,4,4,4), {position, normal} = geo.attributes;
        const dir = new T.Vector3(), p = new T.Vector3();
        const inner = new T.Vector3(w/2-r, h/2-r, d/2-r);
        for (let i=0; i<position.count; i++) {
          p.fromBufferAttribute(position,i);
          dir.copy(p).normalize();
          p.set(Math.sign(p.x), Math.sign(p.y), Math.sign(p.z)).multiply(inner).addScaledVector(dir,r);
          position.setXYZ(i,p.x,p.y,p.z);
          normal.setXYZ(i,dir.x,dir.y,dir.z);
        }
        return geo;
      });
      return piece(g, geo, c, x,y,z);
    }
    function tube(g, c, x, y, z, r, h, top = r, n = 24) {
      const ratio = top/r;
      return piece(g, shape(`c${ratio}:${n}`, () => new T.CylinderGeometry(ratio,1,1,n)), c,x,y,z,r,h,r);
    }
    function rod(g, c, a, b, r) {
      const v = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a));
      const m = tube(g,c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,v.length(),r,10);
      m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
      return m;
    }
    function curve(g, c, points, r) {
      const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
      const geo = shape('line'+points.join(':')+r, () => new T.TubeGeometry(path, max(10,points.length*3),r,8));
      return piece(g,geo,c,0,0,0);
    }
    function disc(g, c, x, y, z, r, d = .1) {
      const m = tube(g,c,x,y,z,r,d);
      m.rotation.x = PI/2;
      return m;
    }
    function relief(points, d, bevel) {
      const outline = new T.Shape(points.map(p => new T.Vector2(...p)));
      const geo = new T.ExtrudeGeometry(outline,{depth:d,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,bevelEnabled:!!bevel});
      return geo.translate(0,0,-d/2);
    }
    function plaque(g, c, x, y, z, points, d = .1, bevel = .025) {
      return piece(g,shape('p'+JSON.stringify([points,d,bevel]), () => relief(points,d,bevel)),c,x,y,z);
    }
    const starPoints = Array.from({length:10}, (_,i) => {
      const a = i*PI/5, r = i%2 ? .51 : .94;
      return [sin(a)*r,cos(a)*r];
    });
    function star(g, c, x, y, z, r) {
      return piece(g,shape('star', () => relief(starPoints,.19,.09)), c,x,y,z,r,r,r);
    }
    function pack(root, model) {
      const parts = [];
      function collect(node, base) {
        node.updateMatrix();
        const matrix = base.clone().multiply(node.matrix);
        if (node.isMesh) parts.push({node,matrix});
        else for (const child of node.children) collect(child,matrix);
      }
      for (const child of [...root.children]) {
        if (child.userData.joint) pack(child,model);
        else { collect(child,new T.Matrix4()); root.remove(child); }
      }
      if (!parts.length) return;
      const count = parts.reduce((s,p) => s+p.node.geometry.attributes.position.count,0);
      const pos = new Float32Array(count*3), norm = new Float32Array(count*3), rgb = new Float32Array(count*3);
      const ids = [], v = new T.Vector3(), n = new T.Matrix3();
      let offset = 0;
      for (const {node,matrix} of parts) {
        const {attributes:{position,normal},index} = node.geometry;
        n.getNormalMatrix(matrix);
        for (let j=0; j<position.count; j++) {
          const i = (offset+j)*3;
          v.fromBufferAttribute(position,j).applyMatrix4(matrix).toArray(pos,i);
          v.fromBufferAttribute(normal,j).applyNormalMatrix(n).toArray(norm,i);
          node.userData.tint.toArray(rgb,i);
        }
        for (let j=0; j<(index ? index.count : position.count); j++) ids.push(offset+(index ? index.getX(j) : j));
        offset += position.count;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position',new T.BufferAttribute(pos,3));
      geo.setAttribute('normal',new T.BufferAttribute(norm,3));
      geo.setAttribute('color',new T.BufferAttribute(rgb,3));
      geo.setIndex(ids);
      const mesh = new T.Mesh(geo,solid);
      mesh.receiveShadow = mesh.castShadow = true;
      root.add(mesh);
      const mask = model ? new T.Mesh(geo,depth) : null;
      if (mask) { mask.renderOrder = 1; root.add(mask); }
      batches.push({mesh,mask});
    }

    // 天空只在主题或画布比例改变时重绘。近景的树、花、水面和岛屿均为立体模型。
    function drawSky() {
      if (!width || !height) return;
      const ratio = min(1280/width,1600/height);
      const w = max(1,Math.round(width*ratio)), h = max(1,Math.round(height*ratio));
      // r160 在 WebGL 2 下使用固定尺寸的纹理存储，横竖屏切换后需要重新分配。
      if (backdrop.width!==w || backdrop.height!==h) sky.dispose();
      backdrop.width=w; backdrop.height=h;
      const u = min(w,h), c = backdrop.getContext('2d'), night = style==='star';
      const [top,bottom] = themes[style];
      const gradient = c.createLinearGradient(0,0,0,h);
      gradient.addColorStop(0,top);
      gradient.addColorStop(.65,night ? '#8071ee' : style==='rainbow' ? '#ffcbec' : '#a8edff');
      gradient.addColorStop(1,bottom);
      c.fillStyle = gradient; c.fillRect(0,0,w,h);
      function oval(x,y,a,b,color) {
        c.beginPath(); c.ellipse(x,y,a,b,0,0,TAU); c.fillStyle=color; c.fill();
      }
      if (style==='rainbow' || style==='dino') {
        c.globalAlpha = style==='rainbow' ? .88 : .38;
        spectrum.forEach((color,i) => {
          c.beginPath(); c.arc(w*.79,h*.62,u*(.43-i*.022),PI,TAU);
          c.strokeStyle=color; c.lineWidth=u*.024; c.stroke();
        });
      }
      const x = .86*w, y = .18*h;
      c.globalAlpha = 1;
      const glow = c.createRadialGradient(x,y,0,x,y,u*.26);
      glow.addColorStop(0,'#fffad8'); glow.addColorStop(1,'#fffad800');
      oval(x,y,u*.26,u*.26,glow);
      if (!night) for (let i=0; i<12; i++) {
        const a = i*PI/6;
        oval(x+.096*u*cos(a),y+.096*u*sin(a),u*.007,u*.007,'#fff9ad');
      }
      oval(x,y,.072*u,.072*u,night?'#fff6e8':'#ffde53');
      for (const s of sides) {
        oval(x+s*.022*u,y,.006*u,.009*u,ink);
        oval(x+s*.04*u,y+.013*u,.01*u,.005*u,pink);
      }
      c.beginPath(); c.arc(x,y+.006*u,.011*u,.2,PI-.2); c.strokeStyle=ink; c.lineWidth=.003*u; c.stroke();
      for (let i=0;i<90;i++) {
        const a = (i*.618%1)*w, b = (i*.371%1)*h, r = u*(.001+.006*sin(i*5)**6);
        c.globalAlpha = night || style==='ice' ? .9 : .55;
        oval(a,b,r*.26,r,white); oval(a,b,r,r*.26,white);
      }
      for (let i=0;i<13;i++) {
        const a = w*((i*.382)%1), b = h*(.31+.66*(i*7%13)/12), r = u*(.038+.045*cos(i)**2);
        c.globalAlpha = night ? .24 : .62;
        for (const s of sides) oval(a+s*r*.8,b,r*.75,r*.49,white);
        oval(a,b-.27*r,r*.82,r*.75,white); oval(a,b+.24*r,r*1.78,r*.32,white);
      }
      for (const [a,b,r] of [[.13,.44,.062],[.89,.62,.076],[.055,.78,.095]]) {
        c.save(); c.translate(w*a,h*b); c.scale(u*r,u*r); c.globalAlpha=.52;
        c.beginPath(); c.moveTo(-1,0); c.lineTo(0,1.14); c.lineTo(1,0); c.fillStyle=night?'#443589':'#56a7c6'; c.fill();
        oval(0,0,1,.28,rim);
        for (const j of [-1,1,0]) {
          c.beginPath(); c.moveTo(j*.52-.33,-.08); c.lineTo(j*.52,j?-.94:-1.46); c.lineTo(j*.52+.33,-.08);
          c.fillStyle=j?'#159da7':lawn; c.fill();
        }
        c.restore();
      }
      sky.needsUpdate = true;
    }
    function landscape(g) {
      const wet = kind==='ship' || kind==='bridge', night = style==='star', ice = style==='ice';
      tube(g,night?'#7650be':'#c67858',0,-1.09,0,3.5,1.32,5.12,17);
      tube(g,night?'#53379d':'#98536a',0,-2.356,0,.51,1.22,3.54,17);
      tube(g,wet?'#198dd9':rim,0,-.38,0,5.06,.55,5.38,56);
      tube(g,wet?'#56dff7':lawn,0,-.11,0,5.4,.22,5.25,56);
      for (let i=0;i<34;i++) {
        const a = TAU*i/34, x = cos(a), z = sin(a);
        ball(g,wet?'#92efff':lawn,x*5.04,-.19,z*5.04,.42,.19+.15*sin(i)**2,.42);
        if (!(i%3)) tube(g,night?'#bca2fa':ice?'#85eaff':'#fcc07a',x*4.45,-1.204,z*4.45,.04,1+.39*sin(i)**2,.279,6);
        const d = 3.85+.99*cos(i*7.6)**2;
        if (wet) {
          ball(g,'#ddfbff',x*d,.012,z*d,.18+.17*sin(i)**2,.022,.057);
        } else if (abs(x)>.34 || z<0) {
          const flower = group(g,x*d,.055,z*d);
          if (i%3) {
            for (const s of sides) ball(flower,i%2?rim:'#fffdb0',s*.063,0,0,.055,.15,.05).rotation.z=-s*.49;
          } else {
            for (let j=0;j<5;j++) ball(flower,i%2?white:pink,.116*cos(j*TAU/5),.06,.116*sin(j*TAU/5),.091);
            ball(flower,gold,0,.105,0,.104);
          }
        }
      }
      if (kind==='train') {
        for (let i=-1;i<=1;i++) {
          tube(g,wood,i,.39,-.5,.141,.78);
          ball(g,i?rim:jade,i,1.06,-.5,.668,i ? .844 : 1.267,.65);
        }
      } else if (!wet) for (const s of sides) for (let i=0;i<2;i++) {
        const tree = group(g,s*(4.12-i*1.27),0,-1.48-1.85*i);
        tube(tree,wood,0,.34,0,.115,.66);
        const foliage = ice?white:style==='rainbow'?spectrum[(i+(s+1)*2)%6]:i?'#26c78b':'#089d78';
        if (style==='forest' || ice) {
          for (let j=0;j<3;j++) tube(tree,foliage,0,.83+j*.46,0,.72-j*.11,1.04,.018,12);
        } else ball(tree,foliage,0,.99,0,.62,.72+i*.19,.61);
        if (night) star(tree,gold,0,1.81,0,.24);
      }
    }

    function smile(g, r, z) {
      for (const s of sides) {
        ball(g,ink,s*.31*r,0,z,.086*r,.12*r,.061*r);
        ball(g,white,(s*.31-.022)*r,.044*r,z+.058*r,.029*r);
        ball(g,pink,s*.46*r,-.16*r,z-.025*r,.107*r,.052*r,.04*r);
      }
      curve(g,ink,[[-.123*r,-.082*r,z+.04*r],[0,-.16*r,z+.054*r],[.123*r,-.082*r,z+.04*r]],.025*r);
    }
    // 恐龙的眼睛独立眨动，吻部、虎牙和橙色背棘从侧面也能看到。
    function dragon(g) {
      ball(g,jade,0,0,0,1.22,1,1.03);
      for (let i=0;i<4;i++) {
        const a = i*.56;
        const spine = tube(g,accent,0,1.1*cos(a),-1.09*sin(a),.315,.66-i*.055,.048,12);
        spine.rotation.x=-a;
      }
      const eyes = group(g,0,.135,.95,m => {
        m.scale.y = 1-.96*max(0,cos(time*1.84+1.2))**110;
      });
      for (const s of sides) {
        tube(g,lemon,s*.82,.77,.15,.238,.69,.043,16).rotation.z=-s*.43;
        ball(g,'#1ebe74',s*1.11,.11,-.25,.105,.172,.178);
        ball(eyes,white,s*.492,0,-.02,.231,.296,.123);
        ball(eyes,ink,s*.487,-.011,.057,.17,.231,.103);
        ball(eyes,white,s*.487-.05,.068,.153,.057);
        ball(g,'#ff8791',s*.853,-.164,.72,.174,.091,.084);
      }
      ball(g,'#b7f980',0,-.31,.925,.798,.46,.571);
      for (const s of sides) {
        ball(g,'#27956b',s*.218,-.183,1.457,.066,.077,.039);
        tube(g,white,s*.369,-.579,1.36,.02,.215,.097,12);
      }
      curve(g,ink,[[-.411,-.424,1.397],[0,-.548,1.433],[.411,-.424,1.397]],.029);
    }
    function mascot(parent,x,y,z,r) {
      const g = group(parent,x,y,z);
      g.scale.setScalar(r);
      if (style==='dino') dragon(g);
      if (style==='star') {
        star(g,gold,0,0,0,1.33); star(g,'#ffdf44',0,.026,.12,1.2); smile(g,1,.346);
      }
      if (style==='ocean') {
        for (const s of sides) ball(g,accent,s*.97,0,0,.39,.26,.18).rotation.z=s*.46;
        ball(g,'#429afa',0,0,0,.99,.79,.81);
        ball(g,'#d4ffff',0,-.27,.58,.725,.445,.277);
        tube(g,sea,0,.89,-.18,.23,.48,.02,9);
        smile(g,1,.816);
      }
      if (style==='forest') {
        ball(g,white,0,-.21,0,.754,.793,.696);
        ball(g,accent,0,.457,0,1.15,.68,1);
        for (const i of [-1,0,1]) ball(g,white,.651*i,.76-.2*abs(i),.837-.1*abs(i),.18,.16,.095);
        smile(group(g,0,-.245,0),1,.653);
      }
      if (style==='ice') {
        ball(g,'#effaff',0,0,0,.94,.94,.9);
        tube(g,paint,0,.807,0,.68,.59,.53); tube(g,sea,0,.568,0,.89,.16);
        ball(g,white,0,1.145,0,.225);
        smile(g,1,.881);
        ball(g,'#ff923c',0,-.018,.938,.104,.083,.165);
      }
      if (style==='rainbow') {
        spectrum.forEach((c,i) => {
          const arc = shape('arc',()=>new T.TorusGeometry(1,.079,8,28,PI));
          const a = 1.19-i*.15;
          piece(g,arc,c,0,-.23,0,a,a,1.2);
        });
        for (const j of [-1,1,0]) ball(g,white,j*.728,-.275,0,j ? .591 : .75,j ? .43 : .58,.46);
        smile(group(g,0,-.244,0),1,.445);
      }
      return g;
    }
    function flag(parent,x,y,z) {
      tube(parent,ink,x,y+.545,z,.048,1.16);
      ball(parent,gold,x,y+1.126,z,.105);
      const g = group(parent,x,y+1.05,z,m => { m.rotation.y=.24*sin(4*time+x); });
      plaque(g,accent,0,0,0,[[0,0],[1,.038],[.77,-.27],[1,-.573],[0,-.505]],.053);
      star(g,white,.35,-.26,.07,.183);
    }
    function porthole(g,x,y,z,r) {
      disc(g,gold,x,y,z,r,.157);
      disc(g,ink,x,y,z+.053,r*.81,.106);
      disc(g,'#319be9',x,y,z+.107,r*.69,.057);
      ball(g,sea,x,y-.19*r,z+.135,.562*r,.372*r,.022);
      ball(g,white,x-.18*r,y+.24*r,z+.15,.222*r,.098*r,.036).rotation.z=.54;
    }

    function arch(r,h) {
      const points = [[-r,0]];
      for (let i=0; i<=16; i++) points.push([-r*cos(i*PI/16), h+r*sin(i*PI/16)]);
      points.push([r,0]);
      return points;
    }
    function windowPane(g,x,y,z,r) {
      plaque(g,gold,x,y,z,arch(r,r*1.57));
      plaque(g,ink,x,y+.07,z+.065,arch(r*.81,r*1.53));
      plaque(g,'#4dc5ff',x,y+.11,z+.124,arch(r*.64,r*1.44));
      box(g,white,x,y+r*1.23,z+.213,.064,r*1.85,.05);
      box(g,white,x,y+r*1.29,z+.21,r*1.47,.068,.058);
    }
    // 王座、彩窗、宝箱和红毯都在门后的实际房间里。进门时镜头穿过拱门。
    function palace(g) {
      const velvet = '#df285c';
      box(g,'#645296',0,1.91,-1.78,4.68,3.21,.1);
      box(g,gold,0,.316,0,1.83,.036,3.76);
      box(g,velvet,0,.338,0,1.68,.035,3.76);
      for (let i=0;i<5;i++) star(g,lemon,0,.365,.07+i*.36,.131).rotation.x=-PI/2;
      tube(g,gold,0,.435,-1,.97,.17);
      tube(g,paint,0,.537,-1,.94,.095);
      box(g,gold,0,1.433,-1.493,1.39,1.85,.25,.12);
      box(g,velvet,0,1.45,-1.382,1.21,1.695,.21,.104);
      box(g,pink,0,.745,-.945,1.32,.33,.92,.16);
      star(g,gold,0,2.46,-1.29,.38);
      for (const s of sides) {
        windowPane(g,s*1.51,1.24,-1.655,.475);
        box(g,gold,s*.637,.94,-.969,.155,.565,.91);
        ball(g,lemon,s*.634,1.264,-.572,.124);
        box(g,paint,s*2.12,1.812,-1.47,.29,3.01,.26);
        for (const z of [-.68,.62]) {
          const side = group(g,s*2.256,.97,z);
          side.rotation.y=-s*PI/2;
          windowPane(side,0,0,0,.53);
        }
        const chest = group(g,s*1.48,.32,-.61);
        chest.rotation.y=-.38*s;
        box(chest,wood,0,.243,0,.83,.475,.609);
        box(chest,gold,0,.41,0,.882,.089,.64);
        box(chest,wood,0,.587,-.284,.865,.45,.135).rotation.x=-.52;
        box(chest,gold,0,.32,.34,.23,.21,.093);
        for (let j=0;j<6;j++) ball(chest,j%2?gold:sea,.24*sin(j),.555+.07*sin(3*j),.12*cos(j),.135);
      }
      const royal = group(g,0,1.42,-.822,m => {
        m.position.y=1.42+.033*sin(3*time)+play*.238*abs(sin(6*time));
        m.rotation.z=.055*sin(time*2.1);
      });
      mascot(royal,0,0,0,.493);
      for (const s of sides) ball(royal,lemon,s*.283,-.448,.277,.144,.117,.147);
    }
    function castle() {
      const [,base,walls,gate,tower,top] = layers, stone = '#ffe7bb';
      box(base,paint,0,.15,0,7.64,.3,4.04,.15);
      box(base,stone,0,.219,0,5,.17,3.95);
      for (let i=0;i<3;i++) box(base,i%2?gold:stone,0,.045+i*.051,3.29-i*.475,2.79-i*.18,.127,.56);
      for (const s of sides) {
        box(walls,stone,s*2.453,1.84,0,.32,3.11,3.53);
        box(walls,paint,s*2.915,1.318,-.64,1.49,2.04,2.12);
        for (let j=0;j<3;j++) box(walls,stone,s*3.326,2.527,-1.445+j*.689,.49,.42,.405);
      }
      box(walls,stone,0,1.839,-1.916,4.92,3.12,.257);
      box(walls,paint,0,3.473,0,5.01,.26,4.15);
      box(walls,gold,0,3.303,0,5,.14,4.126);
      for (let i=-2;i<=2;i++) box(walls,stone,i*.856,3.819,1.72,.546,.509,.546);
      const opening = arch(1.053,1.486);
      plaque(walls,stone,0,.303,1.862,[[-2.46,0],...opening,[2.46,0],[2.46,3.04],[-2.46,3.04]],.312,.01);
      palace(walls);
      const door = group(gate,0,.314,1.817,m => {
        const reveal=blocks.at(-1)?.name==='门' ? smooth((time-built-.35)/.55)*(1-smooth((time-built-2.3)/.8)) : 0;
        const open = max(smooth(entry*3),smooth(play*1.65),reveal);
        m.scale.y=max(.002,1-open);
        m.position.y=.314+open*2.62;
        m.visible=open<.999;
      });
      plaque(door,'#8a4031',0,0,0,arch(1.036,1.456),.166);
      for (let i=-3;i<=3;i++) {
        const h=1.433+sqrt(1-(.275*abs(i)+.12)**2);
        box(door,i%2?'#c6703b':'#d58248',i*.274,h/2,.103,.258,h,.053);
      }
      for (const s of sides) {
        for (const h of [.457,1.545]) box(door,ink,s*.535,h,.152,.893,.107,.08);
        ball(door,gold,s*.211,1,.234,.122);
        box(gate,gold,s*1.105,1.063,2.066,.192,1.52,.23);
        for (let i=0;i<3;i++) box(gate,white,s*1.106,.48+i*.62,2.08,.29,.177,.24);
        if (style==='dino') tube(gate,white,s*.47,2.647,2.118,.015,.484,.145,12);
      }
      for (let i=0;i<13;i++) {
        const a=PI*i/12;
        box(gate,i%2?gold:lemon,1.107*cos(a),1.785+1.107*sin(a),2.067,.214,.294,.248).rotation.z=a;
      }
      star(gate,gold,0,3.01,2.242,.365);
      for (const s of sides) {
        const x=2.876*s, z=1.063;
        tube(walls,paint,x,1.17,z,1.056,1.787,.961);
        tube(walls,gold,x,.542,z,1.071,.22);
        tube(walls,gold,x,2.043,z,1.038,.189);
        const crest = group(walls,x,1.321,z);
        crest.rotation.y=s*.279;
        disc(crest,white,0,0,.996,.489,.102);
        star(crest,gold,0,0,1.114,.382);
        tube(tower,stone,x,3.063,z,.958,1.918,.883);
        for (let i=0;i<4;i++) {
          const pane = group(tower,x,2.493,z);
          pane.rotation.y=i*PI/2+s*.285;
          windowPane(pane,0,0,.909,.41);
        }
        tube(tower,paint,x,4.064,z,.988,.287,1.137);
        tube(tower,gold,x,4.256,z,1.214,.154);
        for (let i=0;i<3;i++) {
          const r=1.221-i*.37;
          tube(tower,style==='rainbow'?spectrum[i+(s+1)]:paint,x,4.661+i*.6,z,r,.7,r-.466);
        }
        ball(tower,gold,x,6.222,z,.176);
        flag(top,x,6.21,z);
      }
      tube(tower,stone,0,4.187,-.48,1.724,1.33,1.66);
      tube(tower,paint,0,4.884,-.48,1.83,.394);
      tube(tower,gold,0,5.092,-.48,1.876,.152);
      for (let i=0;i<7;i++) {
        const pane = group(tower,0,3.724,-.48);
        pane.rotation.y=i*TAU/7;
        windowPane(pane,0,0,1.657,.335);
      }
      const buddy = group(top,0,6.16,-.25,m => {
        m.position.y=6.16+.076*sin(2.6*time)+play*.55*abs(sin(time*6));
        m.rotation.y=.18*sin(1.71*time)+.49*play*sin(5*time);
        m.rotation.z=.056*sin(time*2.74);
      });
      mascot(buddy,0,0,0,1.286);
      for (const s of sides) {
        ball(top,style==='dino'?jade:white,s*1.095,5.237,.985,.456,.364,.469);
        for (let i=-1;i<=1;i++) ball(top,lemon,s*1.095+i*.193,5.165,1.384,.085,.112,.107);
      }
    }

    function rocket() {
      const [,pad,engine,hull,glass,nose] = layers;
      tube(pad,ink,0,.196,0,2.68,.392,2.467,12);
      tube(pad,gold,0,.43,0,2.413,.116);
      tube(pad,paint,0,.553,0,1.92,.154);
      for (let i=0;i<12;i++) ball(pad,lemon,2.19*cos(i*PI/6),.526,2.19*sin(i*PI/6),.127,.081,.127);
      tube(engine,ink,0,1.102,0,1.046,.88,.716);
      tube(engine,gold,0,.774,0,1.094,.166);
      for (let i=0;i<3;i++) {
        const fin=group(engine);
        fin.rotation.y=i*TAU/3-PI/6;
        plaque(fin,paint,0,0,0,[[.791,1.444],[1.987,.687],[1.921,1.883],[1.059,3.062],[.797,2.799]],.411,.084);
        ball(fin,accent,1.83,.813,0,.302,.197,.336);
      }
      tube(hull,white,0,3.377,0,1.195,3.872,1.21,36);
      for (const y of [1.537,3.207,5.198]) tube(hull,paint,0,y,0,1.234,.223);
      disc(hull,paint,0,2.379,1.132,.541,.198);
      star(hull,gold,0,2.379,1.298,.441);
      for (let i=0;i<3;i++) {
        const port=group(glass);
        port.rotation.y=i*TAU/3;
        porthole(port,0,4.252,1.139,.886);
      }
      mascot(glass,0,4.222,1.411,.487);
      tube(nose,gold,0,5.396,0,1.267,.23);
      tube(nose,paint,0,5.86,0,1.251,.742,1.024,36);
      tube(nose,paint,0,6.753,0,1.024,1.069,.167,36);
      ball(nose,gold,0,7.288,0,.215);
      const flame=group(nose,0,.719,0,m=>{
        m.visible=travel>.01;
        m.scale.y=min(1,travel/2.657)*(.955+.045*sin(time*36));
      });
      tube(flame,'#ff7026',0,-1.36,0,.025,2.72,.908);
      tube(flame,'#ffea36',0,-.789,0,.033,1.58,.984);
    }
    function wheels(g,x,y,z,r,rotation) {
      const hub = group(g,x,y,0,m => { m.rotation.z=rotation(); });
      for (const s of sides) {
        disc(hub,ink,0,0,s*z,r,.207);
        disc(hub,paint,0,0,s*(z+.083),r*.798,.124);
        for (let i=0;i<3;i++) box(hub,white,0,0,s*(z+.156),r*1.389,.055,.052).rotation.z=i*PI/3;
        disc(hub,gold,0,0,s*(z+.18),r*.316,.078);
      }
    }
    function train() {
      const [,track,chassis,coach,engine,chimney] = layers, radius=3.397;
      for (let i=0;i<38;i++) {
        const tie = group(track);
        tie.rotation.y=TAU*i/38;
        box(tie,wood,0,.088,radius,.304,.157,2.12);
      }
      for (const s of sides) {
        const r = radius+s*.704;
        piece(track,shape('rail'+s,()=>new T.TorusGeometry(r,.091,8,80)),ink,0,.192,0).rotation.x=PI/2;
      }
      function car(g,front) {
        const swivel=group(g);
        swivel.rotation.y=front ? .574 : -.557;
        return group(swivel,0,0,radius);
      }
      for (const front of [true,false]) {
        const base=car(chassis,front);
        box(base,gold,0,1.055,0,front?3.726:3.149,.32,1.701);
        for (const s of sides) wheels(base,s*(front?1.031:.872),.744,.756,.531,()=>-travel*radius/.531);
      }
      box(chassis,ink,0,1.043,3.669,1.063,.157,.173);
      const wagon=car(coach,false), loco=car(engine,true), stack=car(chimney,true);
      box(wagon,paint,0,1.528,0,3.034,.702,1.644);
      box(wagon,white,0,2.414,0,3.015,1.237,1.617);
      box(wagon,paint,0,3.09,0,3.326,.376,1.984,.182);
      for (const s of sides) for (let i=-1;i<=1;i++) {
        box(wagon,ink,.918*i,2.409,s*.809,.755,.911,.104);
        box(wagon,sea,.918*i,2.409,s*.865,.619,.762,.079);
        box(wagon,white,.918*i-.164,2.518,s*.914,.057,.262,.017).rotation.z=-.482;
      }
      box(loco,paint,-1.049,2.277,0,1.406,2.224,1.765);
      box(loco,white,-1.049,2.677,0,1.419,1.175,1.786);
      box(loco,paint,-1.049,3.435,0,1.916,.367,2.036,.18);
      for (const s of sides) {
        const side=group(loco,-1.049,2.703,.887*s);
        if (s<0) side.rotation.y=PI;
        porthole(side,0,0,0,.497);
        star(loco,gold,.878,2.057,.872*s,.415);
      }
      tube(loco,paint,.601,2.028,0,.854,2.171).rotation.z=PI/2;
      for (const x of [.223,1.548]) tube(loco,gold,x,2.028,0,.876,.151).rotation.z=PI/2;
      const face=group(loco,1.677,2.028,0);
      face.rotation.y=PI/2;
      disc(face,white,0,0,0,.764);
      smile(face,1,.086);
      tube(stack,ink,1.06,3.13,0,.288,.86,.393);
      tube(stack,accent,1.06,3.615,0,.51,.275);
      mascot(stack,-1.054,4.14,0,.609);
      for (let i=0;i<5;i++) {
        const puff=group(stack,0,0,0,m=>{
          const p=(time*.62+i/5+travel*.24)%1;
          m.position.set(1.06-p*p*1.568,3.803+p*1.996,0);
          m.scale.setScalar(.041+.304*sin(p*PI));
        });
        ball(puff,white,0,0,0,1);
      }
    }
    function tree() {
      const [,roots,trunk,branches,house,leaves]=layers;
      for (let i=0;i<7;i++) {
        const root=group(roots);
        root.rotation.y=i*TAU/7;
        ball(root,wood,1.146,.345,0,1.312,.469,.546).rotation.z=-.223;
        ball(root,rim,2.533,.372,0,.716,.586,.571);
      }
      tube(trunk,wood,0,1.753,0,1.224,3.462,.849,13);
      plaque(trunk,paint,0,.199,1.132,arch(.642,1.039),.198);
      ball(trunk,gold,.373,.944,1.289,.114);
      for (const s of sides) {
        rod(branches,wood,[s*.479,1.673,0],[s*2.27,3.353,0],.312);
        box(branches,wood,-1.74+s*.412,1.792,1.81,.122,3.715,.161);
      }
      for (let i=0;i<8;i++) box(branches,gold,-1.74,.299+i*.443,1.819,.856,.116,.135);
      box(branches,gold,0,3.458,0,5.648,.316,3.393);
      box(house,paint,0,4.544,0,4.647,1.893,2.83,.191);
      for (const s of sides) {
        windowPane(house,1.353*s,3.91,1.437,.481);
        ball(branches,jade,2.639*s,3.477,-.214,.897,.83,1.189);
      }
      plaque(house,white,0,3.665,1.417,arch(.549,1.015));
      star(house,gold,0,4.539,1.575,.34);
      box(house,wood,0,5.408,0,5.167,.32,3.228);
      for (let i=-2;i<=2;i++) {
        const c=style==='ice'?white:style==='rainbow'?spectrum[i+2]:i%2?'#52c454':'#92e64a';
        ball(leaves,c,i*1.142,6.299-.329*abs(i),0,1.271,1.096,1.618);
        for (const s of sides) {
          const apple=group(leaves,i*1.24,0,s*1.412,m=>{
            m.position.y=6.098-.387*abs(i)+play*.623*abs(sin(time*6+i));
          });
          ball(apple,accent,0,0,0,.259);
          ball(apple,rim,.084,.27,0,.149,.071,.054).rotation.z=.51;
        }
      }
      mascot(leaves,0,5.986,1.664,.849);
    }
    function ship() {
      const [,hull,deck,mast,sail,top]=layers;
      const profile=[[-3.866,1.546],[-3.306,.347],[-2.523,.054],[2.218,.054],[3.163,.688],[3.933,1.546]];
      plaque(hull,paint,0,0,0,profile,2.016,.102);
      for (const s of sides) {
        const side=group(hull);
        side.rotation.y=s<0?PI:0;
        for (let i=-2;i<=2;i++) porthole(side,i*1.136,.924,1.093,.406);
      }
      box(deck,gold,0,1.689,0,7.958,.242,2.466,.108);
      box(deck,white,-2.207,2.391,0,1.837,1.271,1.798);
      box(deck,paint,-2.207,3.074,0,2.074,.265,2.081);
      porthole(deck,-2.207,2.431,.898,.457);
      tube(mast,wood,-.614,4.059,0,.117,4.623);
      box(mast,gold,1.055,2.402,0,3.63,.134,.162);
      for (let i=0;i<6;i++) {
        const a=3.281-i*.495;
        const c=style==='rainbow'?spectrum[5-i]:i%3===1?paint:white;
        plaque(sail,c,-.446,2.571+i*.569,0,[[0,0],[a,0],[a-.486,.557],[0,.557]],.192);
      }
      plaque(sail,white,-.78,3.357,0,[[-2.271,0],[0,0],[0,2.56]],.155);
      mascot(top,.353,3.651,.295,.737);
      flag(top,-.614,6.278,0);
      for (const s of sides) ball(top,white,3.279,.458,s*.954,.526,.252,.28);
    }
    function bridge() {
      const [,piers,deck,rails,towers,top]=layers;
      for (const s of sides) {
        box(piers,paint,s*2.676,.636,0,1.477,1.272,3.033);
        box(piers,white,s*2.676,1.347,0,1.653,.259,3.237);
        box(rails,paint,0,2.31,s*1.271,9.36,.164,.179);
        for (let i=-7;i<=7;i++) box(rails,white,i*.65,2.046,s*1.273,.118,.525,.116);
        for (const j of sides) {
          const x=2.676*j, z=s*1.261;
          box(towers,paint,x,3.395,z,.677,3.295,.677);
          box(towers,gold,x,4.967,z,.839,.309,.839);
          tube(towers,accent,x,5.492,z,.565,.819,.066,8);
          const cable=[[0,3,z],[1.49*j,3.51,z],[x,4.84,z],[j*4.64,2.295,z]];
          curve(towers,gold,cable,.084);
          for (let k=0;k<4;k++) {
            const u=k*.596;
            rod(towers,white,[j*u,2.369,z],[j*u,3+.247*u*u,z],.044);
          }
        }
        box(towers,paint,s*2.676,4.579,0,.633,.582,2.642);
        star(top,gold,s*2.676,5.826,1.27,.417);
      }
      box(deck,ink,0,1.643,0,9.52,.362,2.829);
      for (let i=-5;i<=5;i++) box(deck,white,i*.827,1.832,0,.46,.035,.093);
      const car=group(top,0,0,0,m=>{m.position.x=travel;});
      box(car,accent,0,2.42,0,2.091,.658,1.126,.244);
      for (const s of sides) wheels(car,s*.64,2.143,.523,.32,()=>-travel/.32);
      mascot(car,0,3.168,0,.633);
    }

    const builders = {castle,rocket,train,bridge,tree,ship};
    // 只用本轮已经读对的字做积木。作品集复用原来的五个字，不依赖当前课题。
    const blocks=[], cube=new T.BoxGeometry(.91,.91,.91);
    function setLetters(letters) {
      if (blocks.map(b=>b.name).join('')===letters.join('')) return;
      for (const block of blocks) {
        scene.remove(block);
        block.material.map.dispose();
        block.material.dispose();
      }
      blocks.length=0;
      letters.forEach((ch,i)=>{
        const face=document.createElement('canvas');
        face.width=face.height=256;
        const c=face.getContext('2d');
        c.fillStyle=spectrum[i]; c.fillRect(0,0,256,256);
        c.fillStyle=white; c.beginPath(); c.roundRect(14,14,228,228,33); c.fill();
        c.fillStyle=ink; c.font='bold 183px "Microsoft YaHei",sans-serif';
        c.textAlign='center';c.textBaseline='middle';c.fillText(ch,128,139);
        const map=new T.CanvasTexture(face);
        map.colorSpace=T.SRGBColorSpace;
        const block=new T.Mesh(cube,new T.MeshPhongMaterial({map,shininess:22}));
        block.name=ch; scene.add(block); blocks.push(block);
      });
    }
    function clearWorld() {
      island.clear();
      for (const {mesh} of batches) mesh.geometry.dispose();
      moving.length = layers.length = batches.length = 0;
    }
    function update(plan = {}) {
      if (stopped) return;
      const next = Object.hasOwn(builders,plan.kind) ? plan.kind : kind || 'castle';
      const theme = Object.hasOwn(themes,plan.style) ? plan.style : style || 'dino';
      const tint = Object.hasOwn(colors,plan.color) ? colors[plan.color] : paint || colors.green;
      const steps = clamp(Math.trunc(plan.steps ?? level) || 0,0,5);
      setLetters((plan.letters||[]).slice(0,steps));
      const rebuild = kind!==next || style!==theme || paint!==tint;
      if (!rebuild && steps===level) return;
      if (rebuild) {
        clearWorld();
        if (kind!==next) {
          yaw=heading=next==='train' ? .048 : next==='castle' ? .243 : .313;
          pitch=tilt=next==='train' ? .374 : .252;
        }
        kind=next; style=theme; paint=tint;
        [, ,lawn,rim,accent]=themes[style];
        drawSky();
        for (let i=0;i<=5;i++) layers.push(group(island));
        landscape(layers[0]);
        builders[kind]();
        layers.forEach((g,i)=>pack(g,i!==0));
        shapes.clear();
        pigments.clear();
      }
      built=!rebuild && steps===level+1 ? time : -10;
      played=won=-10;
      playing=inside=false;
      play=travel=progress=trainAngle=0;
      entry=look=pan=peek=0;
      zoom=magnify=1;
      level=steps;
      layers.forEach((g,i)=>{g.visible=!level || i<=level;});
      if (kind==='castle' && blocks[0]?.name==='门') layers[3].visible=true;
      for (const {mesh,mask} of batches) if (mask) {
        mesh.material=level ? solid : ghost;
        mesh.castShadow=!!level;
        mask.visible=!level;
      }
      shadowTime=-1;
    }
    function rotate(angle) {
      if (inside) pan+=angle;
      else heading+=angle;
    }
    function scaleBy(factor) {
      magnify=clamp(magnify*factor,.76,inside?1.56:2.1);
    }
    function react(action) {
      if (stopped) return;
      switch (action) {
        case 'build': built=time; break;
        case 'win': won=time; break;
        case 'left': rotate(-PI/4); break;
        case 'right': rotate(PI/4); break;
        case 'in': case 'near': scaleBy(1.22); break;
        case 'out': case 'far': scaleBy(1/1.22); break;
        case 'play':
        case 'enter':
        case 'exit':
          if (level!==5) break;
          playing=action==='play' ? !playing : action==='enter';
          inside=playing && kind==='castle';
          if (playing) played=time;
          pan=peek=0;
          magnify=playing && !inside && action==='enter' ? 1.24 : 1;
          break;
      }
    }

    // 造好一层时从斜上方飞入；所有可动部件共用暂停时冻结的场景时钟。
    function animate(dt) {
      const age = time-built, elapsed = time-played;
      progress=clamp(progress+(playing?1:-1)*dt/(kind==='rocket'?1.84:.84));
      play=smooth(progress);
      if (kind==='rocket') travel=play*(4.1+.12*sin(time*3));
      else if (kind==='train') {
        // 再点一次时驶回起始站，车轮仍与行进距离同步。
        if (playing) trainAngle+=dt*play*TAU/6;
        else if (trainAngle%TAU) trainAngle=min(Math.ceil(trainAngle/TAU)*TAU,trainAngle+dt*2.2);
        travel=trainAngle;
      }
      else if (kind==='bridge') travel=play*3.52*sin(elapsed*1.63);
      else if (kind==='ship') travel=play*1.36*sin(elapsed*2.057);
      else travel=0;
      island.position.y=.056*sin(time*1.91);
      ghost.opacity=.645+.047*sin(time*2.4);
      for (let i=1;i<=5;i++) {
        const g=layers[i], f=i===level?clamp(age/.775):1;
        const drop=(1-f)**3, bounce=sin(f*PI*3)*sin(f*PI);
        g.position.set((i%2?1:-1)*3*drop,5.4*drop+.217*abs(bounce),0);
        g.rotation.set(0,drop*1.21,0);
        g.scale.setScalar(1-.72*drop+.04*bounce);
        if (kind==='rocket' && i>1) g.position.y+=travel;
        if (kind==='train' && i>1) g.rotation.y+=travel;
        if (kind==='ship') {
          g.position.x+=travel;
          g.position.y+=.106+.099*sin(time*2.66);
          g.rotation.z=(.04+.126*play)*sin(time*2.9);
          g.rotation.x=.056*cos(time*2);
        }
        if (kind==='tree' && i>2) g.rotation.z=.095*play*sin(time*6);
      }
      entry=clamp(entry+(inside?1:-1)*dt/.995);
      lantern.intensity=kind==='castle' ? 6.4*max(smooth(entry*2),play) : 0;
      lantern.position.y=2.72+island.position.y;
      for (const move of moving) move();
      const follow=1-Math.exp(-dt*9.5);
      yaw=mix(yaw,heading,follow); pitch=mix(pitch,tilt,follow);
      zoom=mix(zoom,magnify,follow); look=mix(look,pan,follow);
      const align=smooth(entry*2.4), push=smooth((entry-.38)/.62);
      const a=Math.atan2(sin(yaw),cos(yaw))*(1-align)+.044*sin(.84*time)*(1-align);
      blocks.forEach((block,i)=>{
        block.visible=entry<.15 && play<.15;
        const angle=a+(i-(blocks.length-1)/2)*.234;
        const drop=i===level-1 ? 1-smooth(age/.8):0;
        block.position.set(4.73*sin(angle),.66+.055*sin(3*time+i)+drop*3.3,4.73*cos(angle));
        block.rotation.set(-.08,angle+drop*TAU,.04*sin(2*time+i));
      });
      const b=mix(pitch,.04,align);
      const top=heights[kind]+(kind==='rocket'?travel:0);
      const focus=(top-(kind==='train'?3.45:2.66))*.5+island.position.y;
      const distance=max(12.5/camera.aspect,top+5.34)/(2*Math.tan(17*PI/180))/(inside?1:zoom);
      const floor=island.position.y;
      camera.position.set(sin(a)*cos(b)*distance*(1-push),mix(focus+sin(b)*distance,1.443+floor,push),
        mix(cos(a)*cos(b)*distance,1.335,push));
      const gaze=look*smooth((entry-.9)*10);
      camera.lookAt(push*sin(gaze)*2.373,mix(focus,1.478+floor+peek,push),push*(1.335-2.373*cos(gaze)));
      camera.fov=mix(34,clamp(98/camera.aspect,62,85)/(inside?zoom:1),push);
      camera.updateProjectionMatrix();
    }

    // 星尘与多段烟花共用一次实例化绘制。
    const sparks = new T.InstancedMesh(relief(starPoints,.11,.02),new T.MeshBasicMaterial(),168);
    const spark = new T.Object3D();
    sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
    sparks.frustumCulled=false;
    for (let i=0;i<168;i++) sparks.setColorAt(i,new T.Color(i%3===0?white:i<40?gold:spectrum[i%6]));
    scene.add(sparks);
    function effects() {
      let n=0;
      function emit(x,y,z,r,angle) {
        spark.position.set(x,y,z);
        spark.scale.setScalar(r);
        spark.quaternion.copy(camera.quaternion);
        spark.rotateZ(angle);
        spark.updateMatrix();
        sparks.setMatrixAt(n++,spark.matrix);
      }
      for (let i=0;i<24;i++) {
        const a=i*2.4+time*.17, p=(time*.238+i*.437)%1;
        emit(4.38*cos(a),p*5.47,4.38*sin(a),(.045+.076*cos(4*i)**2)*sin(PI*p),time+i);
      }
      if (time-built<1.23) for (let i=0;i<22;i++) {
        const p=clamp((time-built-.22*sin(i)**2)/1.03), a=i*2.4, r=2.33+p*2.41;
        emit(r*sin(a),level*.164*heights[kind]+1.78*sin(PI*p),r*cos(a),.17*sin(PI*p),a+5*p);
      }
      const start=max(won,kind==='castle'?played:-10);
      for (let i=0;i<4;i++) {
        const p=(time-start-i*.424)/1.13;
        if (p<=0 || p>=1) continue;
        const side=i%2?1:-1;
        for (let j=0;j<26;j++) {
          const a=j*2.4+i, d=(1-(1-p)**3)*(1.15+sin(j)**2);
          const x=3.887*side+d*cos(a), y=heights[kind]*(i<2 ? .659 : .863)+d*sin(a)-1.76*p*p;
          if (entry>.94) emit(x*.279,1.46+(y-5)*.263+island.position.y,-.254,.048*sin(PI*p),a+8*p);
          else emit(x*cos(yaw),y,-x*sin(yaw),.159*sin(PI*p),a+8*p);
        }
      }
      sparks.count=n;
      sparks.instanceMatrix.needsUpdate=true;
    }

    const pointers=new Map(), oldTouch=canvas.style.touchAction;
    let dragged=false, ignoreUntil=0;
    canvas.style.touchAction='none';
    function down(e) {
      if (e.button!==0 || pointers.size>=2) return;
      if (!pointers.size) { dragged=false; ignoreUntil=0; }
      else dragged=true;
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      canvas.setPointerCapture?.(e.pointerId);
    }
    function move(e) {
      const point=pointers.get(e.pointerId);
      if (!point) return;
      const dx=e.clientX-point.x, dy=e.clientY-point.y;
      if (!dragged && dx*dx+dy*dy<36) return;
      dragged=true;
      if (pointers.size===2) {
        const other=[...pointers.values()].find(p=>p!==point);
        const dist=Math.hypot(point.x-other.x,point.y-other.y);
        if (dist>5) scaleBy(Math.hypot(e.clientX-other.x,e.clientY-other.y)/dist);
      } else {
        rotate(-dx*TAU/max(360,width));
        if (inside) peek=clamp(peek+dy*.009,-.96,.96);
        else tilt=clamp(tilt+dy*.006,.065,.985);
      }
      point.x=e.clientX; point.y=e.clientY;
    }
    function up(e) {
      if (pointers.delete(e.pointerId) && dragged) ignoreUntil=performance.now()+380;
    }
    function afterDrag(e) {
      // 只过滤浏览器在拖拽结束后合成的点击，普通点击和键盘激活仍交给主程序。
      if (e.detail && performance.now()<ignoreUntil) {
        e.stopImmediatePropagation();
        ignoreUntil=0;
      }
    }
    function wheel(e) {
      e.preventDefault();
      scaleBy(Math.exp(clamp(-e.deltaY*(e.deltaMode ? .035 : .0015),-.35,.35)));
    }
    function resize() {
      const w=canvas.clientWidth, h=canvas.clientHeight;
      if (!w || !h) { width=height=0; return; }
      if (width===w && height===h) return;
      width=w; height=h;
      camera.aspect=w/h;
      const dpr=min(window.devicePixelRatio||1,small?1.55:2,sqrt(1280000/(w*h)));
      renderer.setSize(Math.round(w*dpr),Math.round(h*dpr),false);
      drawSky();
    }
    function tick(ms) {
      frame=requestAnimationFrame(tick);
      const active=playing || progress>0 || pointers.size || abs(heading-yaw)+abs(tilt-pitch)+abs(magnify-zoom)+abs(pan-look)>.002 ||
        (entry>0 && entry<1) || time-max(won,built)<2.8 || time-played<6.2;
      if (last!==null && ms-last<(active?15:32)) return;
      const dt=last===null ? 0 : clamp((ms-last)/1000,0,.083);
      last=ms; time+=dt;
      animate(dt);
      effects();
      if (time-shadowTime>(active ? .085 : .25)) {
        renderer.shadowMap.needsUpdate=true;
        shadowTime=time;
      }
      renderer.render(scene,camera);
    }
    function sync() {
      if (stopped) return;
      resize();
      const run=!document.hidden && visible && width && height && !lost;
      if (run && !frame) { last=null; frame=requestAnimationFrame(tick); }
      if (!run && frame) { cancelAnimationFrame(frame); frame=0; pointers.clear(); }
    }
    const onResize=typeof ResizeObserver==='function' ? new ResizeObserver(sync) : null;
    const onView=typeof IntersectionObserver==='function' ? new IntersectionObserver(entries=>{
      visible=entries[entries.length-1].isIntersecting;
      sync();
    }) : null;
    const events=[
      [canvas,'pointerdown',down],[canvas,'pointermove',move],[canvas,'pointerup',up],
      [canvas,'pointercancel',up],[canvas,'lostpointercapture',up],[canvas,'click',afterDrag,true],
      [canvas,'wheel',wheel,{passive:false}],[window,'resize',sync],[document,'visibilitychange',sync],
      [canvas,'webglcontextlost',()=>{ lost=true; sync(); }],
      [canvas,'webglcontextrestored',()=>{ lost=false; shadowTime=-1; sync(); }]
    ];
    function destroy() {
      if (stopped) return;
      stopped=true;
      cancelAnimationFrame(frame);
      onResize?.disconnect(); onView?.disconnect();
      for (const [el,event,fn,opt] of events) el.removeEventListener(event,fn,opt);
      canvas.style.touchAction=oldTouch;
      pointers.clear();
      clearWorld();
      setLetters([]); cube.dispose();
      for (const resource of [sky,solid,depth,ghost,sparks.geometry,sparks.material,sparks,key.shadow,renderer]) resource.dispose();
    }
    try {
      update();
      for (const [el,event,fn,opt] of events) el.addEventListener(event,fn,opt);
      onResize?.observe(canvas); onView?.observe(canvas);
      sync();
    } catch (error) { destroy(); throw error; }
    return {update,react,destroy};
  };
})();
