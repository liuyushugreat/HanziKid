// 方块世界原画。场景、角色和物品使用各自的像素网格，全部在本地绘制。
window.CraftArt = (() => {
  'use strict';
  function surface(canvas, w, h) {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    return (x, y, width, height, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), width, height);
    };
  }

  const palette = {
    k:'#223448', d:'#14444a', g:'#308e53', l:'#6cca39', y:'#a9ea40', h:'#ddff83',
    w:'#fffdf0', f:'#ffcc8a', t:'#e78a56', r:'#ff745c', a:'#ffad25', o:'#d65b21', s:'#ffe440',
    b:'#2376b8', c:'#49cbec', n:'#42324a', m:'#9b5733', p:'#ffa5ad', e:'#b8dcf0'
  };
  const sprites = {
    hero: [
      '           kk    kk',
      '          kaak  kaak',
      '         kaaaakkkaaak',
      '        koookkkkkkkkkkk',
      '         kkkyyyyyyyyyyykk',
      '        kyyhhhhyyyyyyyyyyk',
      '       kyhhyyyyyyyyyyyyyyyk',
      '    kkklyyyyyyyyyyyyyyyyyylk',
      '   kaaklyyyyyykkkyyyyyyykkkyk',
      '    koklyyyyyykwkyyyyyyykwkyk',
      '     kgllyyyyykkkyyyyyyykkkyk',
      '     kglllyyyyyyykkkkkkkkkkkkk',
      '     kgllllyyyykkhhhyyyyyylyyyk',
      '     kgllllyyykllyyyydyyyyyydyk',
      '     kggllllyykkkkkkkkkkkkkkkkk',
      '    kokglllllkwwtttttwtttttwk',
      '   kaakgglllkmtfffffffffffffk',
      '    kkkgglllkffffkkkffffkkkfk',
      '      kgglllkffffkwkffffkwkfk',
      '       kglllkffffkkkffffkkkfk',
      '       kggllkffrrffffffffffrk',
      '        kggglkffffffkffkfffk',
      '         kggggkkfffffkkfffk',
      '          kkkgggkkkkkkkkkk',
      '    kk    kmmkklllwwwllkk',
      '   kyk   kmaaklykcwwwkcyk',
      '   kylk  kmmklyykbcccbklyk',
      '   kyllkkkmkglllkabbbakllk',
      '    kylllkgkgggkccccccckggk',
      '     kgggggkfffkccbbccckffk',
      '      kkkkkktttkbbbbbbbkttk',
      '            kkkbbbk kbbkkk',
      '             kmmmk  kmmmk',
      '            kmaaak  kmaaak',
      '            kkkkkk  kkkkkk'
    ],
    bag: [
      '     kkkkkk','    kmmmmmmk','   kkkkaakkkk','  koaaaaaaaook','  kahhhhhhaaok',
      '  kaaaaaaaaook',' kkkkkkkkkkkkkk',' kmmmaaaaaammmk',' kankkkkkkknoak',
      ' kankllllllkoak',' kankhyyyyhkoak',' kmnkkkkkkknoak',' kmmkaaaaookomk',
      ' kmmkooooookomk','  kkkkkkkkkkkk'
    ],
    food: [
      '        kkkkk','      kkaaaaak','     kaahhhaaok','    kahhaaaaaok',
      '    kahaaaaaook','    kaaaaaaoook','    koaaaoooomk','    koooooommk',
      '     kmooommk','    kwkkkkkk',' kkkwek','kwwwek','kweek',' kewek','  kwwk','   kk'
    ],
    sun: [
      '       kk','  kk  kaak  kk','  kak  kk  kak','   k kkkkkk k',
      '    kaswwwsak','   kaswsssssak',' k kawssssssak k','kakassssssssakak',
      'kakassssssssakak',' k kasssssssak k','   koaaaaaaaok','    koaaaaaok',
      '   k kkkkkk k','  kak  kk  kak','  kk  kaak  kk','       kk'
    ],
    flag: [
      ' kk',' kakkkkkk',' kkrarrrokkkkkk',' kkrraarrrrrook',' kkrrrrrrrrrook',' kkrrroorrrrook',
      ' kkoookkoooook',' kk kk  kkkkkk',' kk',' kk',' kk',' kk',' kk',' kk',' kk'
    ],
    hammer: [
      '      kkkk','     kweeek','    kweeeeek','   kweeeekkek','  kweeeebk kk','  kkeeebbk',
      ' kwwkbbkak',' kweekkak','  kekkak','   kkaok','   kaok','  kaok',' kaok','krok','kok',' k'
    ],
    star: [
      '       kk','      khhk','      khyk','     khyyak',' kkkkhyyyakkkkk','khhhyyyyyyyyyak',
      ' kayyyyyyyyyak','  kayyyyyyyak','   kayyyyyak','   kayyyyyak','   kayyyyyaak','  kayyaaaayak',
      '  kaakk kkook','  kok     kkk','  kk'
    ],
    scroll: [
      '   kkkkkkkkkkk','  khhhhhhhhhhak','  khwwwwwwwkyak','  khwwwwwwwkkkk','  khwmmmmwwk',
      '  khwwwwwwwk','  khwmmmmmwk','  khwwwwwwwk','  khwmmmwwwk','  khwwwwwwwk','  khwwwwwwwk',
      ' kkkkkkkkkwk','khaaaaaaakak','kooooooookok',' kkkkkkkkkk'
    ],
    chick: [
      '       oo  o','     ooaaao','    kkkkkkkkk','   kyyhhhhyyyk','  kyhyyyyyyyyyk',
      '  kyyyyyyyyyyyk','  kyyykkyyyykkk','  kyyykkyyaaaak',' kkyrryyyaaaok',
      'kyykryyyyyyyyyk',' kaakywwwwwwwak','  kkawwwwwwwak','    kkkkkkkkk','     o    o','    oo   oo'
    ]
  };

  function pet(canvas, name) {
    const r = surface(canvas,20,20);
    const dark = palette.k, white = palette.w;
    const cat = name==='小猫', dog = name==='小狗', rabbit = name==='小兔', dragon = name==='小龙';
    const fur = cat?palette.a:dog?palette.f:dragon?palette.c:white;
    const accent = cat?palette.o:dog?palette.m:rabbit?palette.p:dragon?palette.b:dark;
    for (const x of [3,13]) {
      r(x,2,4,7,dark);
      r(x+1,3,2,5,accent);
      if (rabbit) {
        r(x,0,4,5,dark); r(x+1,1,2,4,white); r(x+1,2,2,3,accent);
      }
      if (cat || dragon) { r(x+1,1,2,2,dark); r(x+1,2,2,2,fur); }
    }
    r(5,12,10,7,dark); r(6,14,8,4,fur); r(9,17,2,2,dark);
    r(5,15,10,1,palette.r); r(9,15,2,2,palette.s);
    r(2,6,16,8,dark); r(3,5,14,10,dark); r(3,6,14,7,fur); r(4,7,12,7,fur);
    r(7,11,6,3,white); r(9,11,2,1,dark);
    for (const x of [5,13]) {
      if (dog) { r(x===5?1:16,6,3,7,dark); r(x===5?2:16,7,2,5,accent); }
      if (name==='熊猫') r(x-1,8,4,4,dark);
      r(x,9,2,3,dark); r(x,9,1,1,white); r(x,12,2,1,palette.p);
    }
    if(cat) for(const x of [7,9,11]) r(x,6,1,2,accent);
    if(dragon) { r(9,3,2,4,palette.a); r(8,5,4,2,palette.a); }
  }

  function sprite(canvas, name) {
    const rows = sprites[name];
    const rect = surface(canvas, name === 'hero' ? 34 : 16, name === 'hero' ? 35 : 16);
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (palette[ch]) rect(x, y, 1, 1, palette[ch]);
    }));
  }

  const materials = [
    ['#714129','#c77a40','#905230','#faad58'], ['#74351b','#d88539','#aa5026','#ffd076'],
    ['#424356','#9ca4b1','#69718c','#e3ecdf'], ['#993c25','#ffac1f','#ec6b18','#fffbb2'],
    ['#65377c','#ff81b4','#a477ec','#fff7ce'], ['#31357a','#7661cc','#543e9d','#fff7c0'],
    ['#00578b','#40e7f7','#199cdc','#edfffc'], ['#b93417','#fb7529','#ffae1d','#fff870'],
    ['#662585','#cd6cff','#9133ca','#ffe7ff']
  ];
  function tile(rect, x, y, id) {
    const [edge, mid, shadow, light] = materials[id];
    const r = (a,b,w,h,color) => rect(x+a, y+b, w,h,color);
    r(0,0,16,16,edge); r(1,1,14,14,mid); r(1,13,14,2,shadow); r(13,3,2,12,shadow);
    r(1,1,14,2,light); r(1,3,2,9,light);
    if (id === 0) {
      r(1,1,14,6,'#46af2e'); r(1,1,14,3,'#95eb34'); r(2,1,5,1,'#deff81');
      r(3,5,3,4,'#46af2e'); r(10,6,2,2,'#46af2e'); r(6,10,3,2,shadow); r(10,12,2,2,light);
    } else if (id === 1) {
      for (let i=4;i<14;i+=5) {
        r(1,i,14,1,edge); r(2,i+1,11,1,light); r(i-1,i+3,4,1,shadow);
      }
    } else if (id === 2) {
      r(1,7,14,2,edge); r(9,1,1,6,edge); r(5,9,1,6,edge); r(6,9,8,1,light);
    } else if (id === 4) {
      ['#ff5959','#ffb632','#ffee5b','#65dd47','#37bef9','#ac79f1','#eb87ed']
        .forEach((color,i)=>r(1,1+2*i,14,2,color));
    } else {
      const shape = {
        3:['    ##','   ####','##########',' ########','  ######','  ######',' ###  ###',' ##    ##'],
        5:['   ###','  ###',' ###',' ###',' ###',' ####   #','  #######','   #####'],
        6:['  ######',' ########','##  ##  ##',' ########','  ######','   ####','    ##'],
        7:[' #  ##  #','  #    #','   ####','  ######','  ######','   ####','  #    #',' #  ##  #'],
        8:['    ##','   ####','  ### ##',' ###  ###',' ###  ###','  ### ##','   ####','    ##']
      }[id];
      shape.forEach((line,j)=>[...line].forEach((c,i)=>{if(c==='#') r(3+i,4+j,1,1,light);}));
    }
  }
  function block(id) {
    const c = document.createElement('canvas');
    tile(surface(c,16,16), 0, 0, id);
    c.setAttribute('aria-hidden','true');
    return c;
  }

  function village(canvas, land) {
    const rect = surface(canvas, 16 * Craft.rules.columns, 16 * Craft.rules.rows);
    land.forEach((id,i) => {
      if (id !== null) tile(rect, i % Craft.rules.columns * 16, Math.floor(i / Craft.rules.columns)*16, id);
    });
  }

  function landscape(canvas, stage, count) {
    const scale = Math.max(2, Math.round(canvas.clientHeight / 130));
    const w = Math.ceil(canvas.clientWidth / scale), h = Math.ceil(canvas.clientHeight / scale);
    const r = surface(canvas,w,h);
    let seed = 75;
    function rand(n) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 4294967296 * n);
    }
    const ground = Math.floor(h*.77);
    function cloud(x, y, size) {
      const p = (a,b,u,v,col) => r(x+a*size, y+b*size, u*size, v*size, col);
      p(0,4,28,3,'#cff5ff'); p(3,2,19,4,'#e6fcff'); p(9,0,9,4,'#fffef1');
      p(4,2,17,2,'#fffef1'); p(1,4,25,1,'#fffef1'); p(22,7,9,1,'#c2f2ff');
    }
    cloud(w*.14,h*.27,2); cloud(w*.63,h*.34,1); cloud(w*.83,h*.21,2);
    cloud(w*.38,h*.19,1); cloud(-9,h*.46,1); cloud(w*.24,h*.44,1);
    if (stage >= 4) {
      for (let x=-54;x<=54;x+=2) {
        ['#ff9183','#ffe671','#83ed70','#54dfff','#ae92fd'].forEach((c,i) =>
          r(w*.6+x, ground-12-Math.sqrt(54**2-x*x)+i*3,2,4,c));
      }
    }
    // 远山、向阳面、林带。台阶轮廓在宽屏和小屏上使用同一格距。
    for (let layer=0;layer<2;layer++) {
      const colors = layer ? ['#50c1b0','#65d6ad','#92e399'] : ['#77cce3','#95dfee','#b9eeed'];
      for (let x=-20;x<w;x+=6) {
        const wave = Math.cos(x/27+layer)*8+Math.sin(x/15+layer)*4;
        const y = ground- (layer ? 12 : 27) - 3*Math.round(wave/3) - rand(2)*3;
        r(x,y,6,ground-y+1,colors[rand(2)]); r(x,y,6,3,colors[2]);
      }
    }
    if (stage>=2) {
      for (let i=0;i<11;i++) {
        r(w*.65-i*4,ground-61+i*5,8+i*8,6,i<3?'#f8ffff':'#659aae');
        r(w*.65-i*4,ground-61+i*5,5+i*4,6,i<3?'#d4fafc':'#90c6cd');
      }
    }
    function pine(x,y,s) {
      r(x-s,y-s*8,s*2,s*8,'#288d73');
      for(let j=0;j<4;j++) {
        r(x-s*(j+1),y+(j*2-10)*s,(j*2+2)*s,3*s,'#219775');
        r(x-s*(j+1),y+(j*2-10)*s,(j+1)*s,2*s,'#40bd74');
      }
    }
    for (let x=0;x<w;x+=6+rand(12)) pine(x,ground+2,1+rand(2));
    // 两侧的梯田与近景立方树冠
    function cliff(x,y,width) {
      r(x,y,width,ground-y+2,'#995a3a');
      for(let i=0;i<width;i+=4) {
        for(let j=y+6;j<ground;j+=5) r(x+i,j,4,5,['#ba7244','#a76034','#da8c52','#945434'][rand(4)]);
        r(x+i,y,4,6+rand(6),'#378e38');
        r(x+i,y,4,3+rand(4),'#70c934');
        r(x+i,y,4,2,'#b9f148');
      }
    }
    cliff(-3,ground-25,Math.floor(w*.13)); cliff(-2,ground-13,Math.floor(w*.19));
    cliff(w*.84,ground-19,Math.ceil(w*.16)); cliff(w*.78,ground-8, Math.ceil(w*.23));
    function leaves(x,y,u,v) {
      r(x,y,u,v,'#207d42'); r(x,y,u-4,v-4,'#39a531');
      r(x,y,u,4,'#8bd82a'); r(x,y,5,v-5,'#75c629');
      for(let i=0;i<u*v/14;i++) {
        const xx=rand(u-3), yy=rand(v-3);
        r(x+xx,y+yy,3,3,yy<4?'#bff247':yy>v*.61?'#298839':rand(2)?'#63c32c':'#56b431');
      }
    }
    function tree(x,y,s) {
      r(x-4*s,y-29*s,9*s,29*s,'#663b2a'); r(x-4*s,y-26*s,6*s,26*s,'#a1572c');
      r(x-3*s,y-14*s,2*s,11*s,'#d68037'); r(x+2*s,y-18*s,s,12*s,'#824026');
      leaves(x-16*s,y-32*s,32*s,17*s); leaves(x-12*s,y-42*s,24*s,15*s);
      leaves(x-18*s,y-26*s,14*s,10*s);
      if(stage>0) for (const [a,b] of [[-8,-31],[6,-22],[-12,-19]]) {
        r(x+a*s,y+b*s,3*s,3*s,'#f24128'); r(x+a*s,y+b*s,s,s,'#ffb737');
      }
    }
    tree(w*.025,ground-24,1); tree(w*.94,ground-15,w>300?2:1);
    tree(w*.99,ground-6,1); tree(w*.075,ground-11,1);
    for (let x=0;x<w;x+=11+rand(20)) leaves(x,ground-5-rand(5),12+rand(18),11);
    r(0,ground,w,h-ground,'#85cf32');
    r(0,ground,w,3,'#d0f655'); r(0,ground+3,w,4,'#ace743');
    if (stage>=2) {
      r(w*.86,ground-20,10,23,'#34bdea'); r(w*.86+2,ground-20,3,23,'#99faff');
      r(w*.61,ground+1,Math.ceil(w*.39),6,'#41c8ef'); r(w*.68,ground+3,24,2,'#bcffff');
    }
    for(let i=0;i<w*.68;i++){
      const x=rand(w), y=ground+7+rand(Math.max(1,h-ground-7));
      r(x,y,3+rand(7),1+rand(2),['#afe943','#a2e236','#63bd31','#6abd28'][rand(4)]);
    }
    for(let x=1;x<w;x+=5+rand(11)){
      const y=ground+8+rand(Math.max(2,h-ground-8));
      r(x,y,4,1,'#4ba430'); r(x+1,y-2,1,2,'#469f34'); r(x+3,y-1,1,1,'#499d37');
      if(rand(3)===0) {
        const c=['#fff7df','#ffda22','#ff655e'][rand(3)];
        r(x,y-6,3,3,c); r(x-1,y-5,5,1,c); r(x+1,y-5,1,1,'#ff9326');
      }
    }
    if(stage>=1) {
      const x=Math.floor(w*.24);
      r(x,ground-18,27,20,'#a65728'); r(x+2,ground-16,23,18,'#ed9b43');
      for(let i=0;i<6;i++) r(x+2,ground-i*3,23,1,'#c36b35');
      r(x+19,ground-32,5,13,'#884833');
      for(let i=0;i<7;i++) {
        r(x+9-i*2,ground-31+i*2,9+4*i,3,'#a0362c');
        r(x+9-i*2,ground-31+i*2,8+4*i,1,'#fa6639');
      }
      r(x+5,ground-11,7,13,'#663628'); r(x+16,ground-11,7,7,'#79432d'); r(x+17,ground-10,5,5,'#fff48b');
    }
    if(stage>=3) {
      const x=w*.72;
      r(x-3,ground-14,23,14,'#675866'); r(x,ground-18,17,8,'#807991');
      r(x+3,ground-12,11,12,'#382946'); r(x,ground-8,3,7,'#66eaff'); r(x+14,ground-5,4,5,'#dc7df1');
    }
    if(stage>=4) {
      const x=w*.31;
      for (let j=0;j<3;j++) {
        const y=ground-28-(j===1?11:0);
        r(x+j*11,y,11,ground-y,'#ffe6c0'); r(x+j*11+4,y+3,3,6,'#438fc5');
        for(let i=0;i<5;i++) r(x+j*11+4-i*2,y-10+i*2,3+4*i,2,'#3f74c3');
      }
    }
    // 每一轮先长一朵花，第一座木屋要等到收集五句。
    for(let i=0;i<Math.min(5,count);i++) {
      const x=Math.round(w*.32)+i*6;
      r(x,ground+7,1,5,'#3e9f32'); r(x-1,ground+4,3,3,'#fffef4'); r(x,ground+5,1,1,'#ff9b19');
    }
  }
  return {sprite, block, village, landscape, pet};
})();
