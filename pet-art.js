(() => {
  'use strict';
  const {sin, cos, PI} = Math;
  const sides = [-1, 1], ink = '#253860', gold = '#ba672a';
  const palettes = {
    mint:  ['#caffde','#63f2cc','#28c4bf','#138baa','#116981','#ffc2ed','#ac83ef','#7160c9'],
    peach: ['#fff0bf','#ffb48c','#fa8085','#db597d','#963e65','#fff4a5','#ffac67','#e86584'],
    sky:   ['#dcffff','#83defe','#5c9ef6','#5265c5','#354c97','#b8fff6','#53e2da','#308ac7'],
    bud:   ['#ffffc9','#a0f78e','#4bd194','#249f95','#1b7771','#fff9bb','#ffd359','#ff8851'],
    iris:  ['#fff0ff','#cc9afe','#a97bec','#8051c9','#583f96','#fff9ba','#ffaabe','#e55eaa'],
    pearl: ['#fffef5','#a8fcff','#74dafe','#48a2ec','#36509c','#ffb5d5','#ac8cff','#54ccf8']
  };
  const evolution = ['bud','mint','sky','iris','peach','pearl'];
  const smooth = x => (x = Math.max(0, Math.min(1, x)), x*x*(3-2*x));
  const shapes = new Map();

  window.createPetArt = function (canvas) {
    const view = canvas.getContext('2d');
    const scenery = document.createElement('canvas');
    let c = view, half, stage = 0, food = 0;
    let theme = 'mint';
    let [light, mid, shade, deep, edge, silk, wingMid, wingDark] = palettes[theme];

    function at(x, y, angle = 0, sx = 1, sy = sx) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(sx, sy);
    }
    function end() { c.restore(); }
    function gradient(y1, y2, ...colors) {
      const g = c.createLinearGradient(0, y1, 0, y2);
      colors.forEach((color,i) => g.addColorStop(i/(colors.length-1), color));
      return g;
    }
    function skin(x,y,r) {
      const g = c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,light);
      g.addColorStop(.48,mid);
      g.addColorStop(.84,shade);
      g.addColorStop(1,deep);
      return g;
    }
    function paint(p, fill, line, width = 3) {
      if (fill) { c.fillStyle = fill; c.fill(p); }
      if (line) { c.lineWidth = width; c.strokeStyle = line; c.stroke(p); }
    }
    function path(d, ...style) {
      if (!shapes.has(d)) shapes.set(d, new Path2D(d));
      paint(shapes.get(d), ...style);
    }
    function oval(x, y, w, h, ...style) {
      const p = new Path2D();
      p.ellipse(x, y, w, h, 0, 0, PI*2);
      paint(p, ...style);
    }
    function sparkle(x, y, size, color = '#fff') {
      at(x, y, 0, size/10);
      path('M0 -13 Q1 -2 10 0 Q1 2 0 13 Q-1 2 -10 0 Q-1 -2 0 -13Z', color);
      end();
    }
    function star(x, y, size, angle = 0) {
      at(x, y, angle, size/20);
      path('M-4 -17 Q0 -25 4 -17 L8 -9 18 -7 Q25 -6 20 0 L13 7 14 17 Q15 23 8 20 L0 15 -9 20 Q-16 23 -14 15 L-13 7 -20 0 Q-25 -6 -18 -7 L-8 -9Z',
        gradient(-18,20,'#fffcc2','#ffdf52','#ff952e'), gold, 2.6);
      oval(-4,-6,3,4,'#ffffda');
      end();
    }

    // 静景只在画布尺寸变化时重绘。以画面中线为原点，高度固定为 600。
    function halo(x,y,r,color) {
      const g = c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);
      g.addColorStop(1,color.slice(0,7)+'00');
      c.fillStyle = g;
      c.fillRect(x-r,y-r,2*r,2*r);
    }
    function leaves(x,y,k) {
      at(x,y,0,k);
      for (let i=-2; i<=2; i++) {
        at(0,0,.5*i,.7+.25*cos(i*4+x));
        path('M0 0 Q-42 -39 -7 -77 Q38 -62 0 0Z',
          gradient(-77,0,i%2 ? '#ceff74' : '#73ef99','#108779'),'#169b7f',2);
        path('M0 -5 Q6 -30 -4 -57',null,'#dcff9e',3);
        end();
      }
      end();
    }
    function blossom(x,y,k,color) {
      at(x,y,x,k);
      for (let i=0;i<5;i++) {
        c.rotate(.4*PI);
        oval(0,-11,8,11,color);
      }
      oval(0,0,8,8,'#ffb527','#fff59e',2);
      oval(-2,-3,3,2,'#fffac9');
      end();
    }
    function mushroom(x,y,k,lilac) {
      at(x,y,.16*sin(x),k);
      oval(0,0,53,10,'#18806b4d');
      path('M-10 -50 Q-34 1 -4 2 Q29 2 13 -50Z',gradient(-40,0,'#ffb67f','#fff5ca'),'#a36067',3);
      path('M-54 -45 C-38 -119 32 -123 54 -45 C60 -23 -60 -23 -54 -45Z',
        gradient(-100,-28,...(lilac ? ['#ffcbff','#9654ea'] : ['#ffbf81','#fb467d'])),
        lilac ? '#7344ab' : '#bb3c6b',3);
      oval(-18,-76,11,9,'#fff7c6');
      oval(15,-55,14,12,'#fff7c6');
      oval(-35,-51,6,5,'#fff7c6');
      path('M-42 -42 Q0 -30 42 -42',null,'#fff7e792',4);
      end();
    }
    function tree(x,s) {
      at(x,0);
      path('M-102 475 Q13 322 -60 171 Q-140 151 -189 53 L-156 43 Q-114 107 -86 102 L-131 -9 H70 V470Z',
        gradient(75,450,'#61539b','#985e84','#e58b68'));
      path('M-81 456 Q28 253 -73 117 Q-140 104 -160 46 M-8 392 Q43 247 -45 86',null,'#ffcf8c70',14);
      for(let i=0;i<3;i++) {
        const dx=-65-i*72, y=185+43*sin(i*4+s);
        path(`M${dx} 0 q-24 84 0 ${y}`,null,'#467978',4);
        halo(dx,y,51,'#fff896dd');
        star(dx,y,15+3*i,.14*i);
      }
      for (let i=0;i<8;i++) {
        const dx = -i*43, dy=68-21*i+24*sin(i*4+s);
        oval(dx,dy,94,89,gradient(dy-40,dy+86,'#158f89','#41cb86','#a5f178'));
        for(let j=0;j<4;j++) oval(dx+j*14,dy+60-7*j+9*sin(j*i),9,5,'#e1ff938a');
      }
      end();
    }
    function island() {
      path('M-252 460 Q-222 522 -165 524 L-116 558 L-82 551 Q-23 601 19 575 L58 582 L123 544 L144 549 L202 509 Q243 503 252 460Z',
        gradient(482,581,'#4858a1','#7560b8','#af96fe'),'#545da3',4);
      path('M-180 514 L-116 558 -134 513 M-98 507 L-82 551 -32 578 -53 517 M19 575 L58 582 98 512 61 512 M123 544 L144 549 170 500Z','#463d9866');
      path('M-260 449 Q-262 503 -211 491 C-158 498 -196 532 -153 525 S-136 493 -103 509 Q-64 538 -36 521 C0 501 0 554 37 545 S58 504 91 513 Q124 527 153 505 Q194 532 202 491 Q254 501 260 451Z',
        gradient(461,536,'#53d794','#23999b','#2666a0'),'#236e98',4);
      oval(0,450,262,63,gradient(390,513,'#75d575','#aff278','#41d486'),'#2ca794',4);
      oval(0,446,254,56,gradient(390,502,'#95e576','#ffffab','#99ed78'),'#e4ffa7',5);
      oval(0,448,178,38,null,'#fffccc',3);
      oval(0,448,164,33,null,'#fffcce',1.5);
      for (const s of sides) {
        at(0,0,0,s,1);
        leaves(202,436,.85+.08*s);
        leaves(157,432,.47);
        leaves(234,449,.66);
        for (let i=0; i<7; i++) {
          blossom(101+i*23,493-4*i+sin(i*4+s)*6,.42+.19*(i%3),['#fffef4','#ffa1ba','#ffdf61'][i%3]);
          blossom(164+i*13,426+sin(i*2+s)*10,.39+.12*(i%3),i%2 ? '#ff8dbb' : '#fffcfb');
        }
        for (let i=0; i<3; i++) {
          at(44+i*58,515+cos(i+s)*11,.1*s,.47+.17*((i+s+3)%3));
          path('M-15 0 L1 -14 15 0 0 42Z',gradient(-14,42,'#eeffff','#1ffbe2','#bbebff'),'#3677be',3);
          path('M-15 0 L0 42 0 6 15 0Z','#4799fb99');
          end();
        }
        end();
      }
    }
    function background() {
      c.fillStyle = gradient(0,600,'#56bcfa','#94edff','#fffbbf','#fff2b6');
      c.fillRect(-half,0,half*2,600);
      halo(-60,207,356,'#ffffe8');
      ['#ffbfd9','#ffdeb0','#fff9b6','#beffde','#b3e1ff','#ddcfff'].forEach((color,i) => {
        c.beginPath();
        c.arc(-55,401,351-i*10,PI,PI*2);
        c.strokeStyle = color;
        c.lineWidth = 11;
        c.stroke();
      });
      for (const s of sides) {
        at(0,0,0,s,1);
        for (let x=193; x<half+180; x+=242) {
          at(x,148+43*sin(x+s),0,1+.17*s);
          path('M-75 0 Q-98 -35 -51 -32 C-47 -100 44 -98 51 -44 Q97 -62 97 -18 Q151 -21 139 0Z',
            gradient(-70,0,'#fff','#ffffff88'));
          end();
        }
        for (let x=85; x<half+130; x+=90) {
          const y = 234+77*sin(x+s);
          oval(x,y+191,92,198,gradient(y,y+200,'#a9e7f8','#a8b7fd'));
          oval(x+32,y+230,86,179,gradient(y+55,y+235,'#84efd9','#49baca'));
        }
        tree(Math.max(417,half-14),s);
        for (let row=0; row<2; row++) {
          for (let x=70; x<half+120; x+=65) {
            const y = 350+row*42+24*sin(x*3+s)-Math.min(90,x*.16);
            oval(x,y+119,95,132,gradient(y-13,y+120,...[
              ['#91f6bd','#14aaa0'],['#c9ff7c','#49c18e']
            ][row]));
            oval(x+8,y+6,10,5,'#ffffff61');
            oval(x+29,y+12,5,4,'#ffffff61');
          }
        }
        end();
      }
      for (const x of [-320,-216,185,252]) {
        at(x,0);
        path('M0 0 H50 L-80 500 H-200Z',gradient(0,500,'#ffffec52','#ffffec00'));
        end();
      }
      c.fillStyle = gradient(352,600,'#bcffff00','#a0f3ff','#9899fd');
      c.fillRect(-half,352,half*2,248);
      halo(0,364,310,'#ffffeba3');
      for (const s of sides) {
        at(0,0,0,s,1);
        const bank=Math.max(353,half*.8);
        oval(half+40,650,Math.max(1,half-bank+138),173,gradient(477,600,'#87eb9f','#3397b3'));
        leaves(bank,508,1.6);
        mushroom(bank,517,.94+.17*s,s<0);
        mushroom(bank-51,544,.57,s>0);
        for(let x=bank-57;x<half+90;x+=57) {
          const y=585-61*Math.min(1,x/half)+26*sin(x+s);
          leaves(x,y+49,1.1+.5*cos(x*3));
          blossom(x,y,.72+.21*sin(x),['#ff8cba','#fffce0','#e3b4ff'][(x+s+3)%5%3]);
          blossom(x-21,y+15,.46,'#fffbb8');
        }
        end();
      }
      island();
    }

    function wing(t, joy, flight) {
      const flap = .15*sin(t*5)-.14*joy + flight*(.16+.38*sin(t*18));
      at(49,96,flap-.04,stage<3 ? .83*flight : stage===3 ? .9 : stage===4 ? 1 : 1.14);
      if (stage===5) {
        path('M6 2 Q94 -37 153 -4 Q151 15 125 20 Q109 42 83 22 Q69 41 6 2Z',
          gradient(-14,34,'#fffac8','#ff9cbf','#9b77f2'),edge,4);
        path('M80 1 Q105 -3 134 2',null,'#fffcee',4);
      }
      path('M0 0 Q29 -94 140 -118 Q158 -119 147 -102 Q122 -75 134 -50 Q89 -47 96 -14 Q61 -24 51 11 Q31 -3 0 15Z',
        gradient(-116,9,'#fff6ff',silk,wingMid,wingDark),ink,5);
      path('M5 5 Q52 -58 129 -53 Q77 -63 5 5 M8 4 Q61 -34 94 -17',null,'#fff7ec',4);
      path('M5 0 Q45 -87 140 -110',null,'#fff2cc',7);
      sparkle(92,-78,8);
      if (stage>=4) {
        star(142,-111,14);
        sparkle(115,-66,5);
        oval(134,-50,5,5,'#ffdf69',gold,2);
        oval(96,-14,5,5,'#ffdf69',gold,2);
      }
      end();
    }
    function shell() {
      path('M-102 52 L-72 77 -48 55 -20 79 8 58 34 82 66 55 79 74 102 50 C106 201 -104 201 -102 52Z',
        gradient(52,167,'#fffff3','#fff2cb','#fdc392'),'#a95752',5);
      path('M-90 74 L-72 89 -48 68 -21 92 8 71 34 96 64 69 78 87 91 74',null,'#fff',6);
      for(const s of sides) {
        at(0,0,0,s,1);
        oval(64,110,11,14,mid);
        oval(38,135,6,7,shade);
        oval(77,92,4,5,'#ffb572');
        end();
      }
      star(0,116,24,.08);
    }
    function body(t, joy, flight=0, sway=0) {
      at(32,124,.14*sin(t*3),stage ? 1 : .85);
      path('M0 -23 Q88 16 114 -57 Q123 -76 133 -54 Q147 39 9 36Z',gradient(-32,35,light,mid,shade),edge,5);
      path('M48 19 Q92 18 112 -11',null,light,6);
      star(125,-60,stage>=2 ? 23 : 15,.3*sin(t*3));
      end();
      if (stage>=3 || flight>0) for (const s of sides) {
        at(0,0,0,s,1);
        wing(t,joy,flight);
        end();
      }
      if (!stage) {
        shell();
        for (const s of sides) {
          at(68*s,71-13*joy,.24*s);
          oval(0,0,19,15,gradient(-13,15,mid,shade),edge,4);
          path('M-6 10 V5 M5 10 V5',null,deep,2.5);
          end();
        }
        return;
      }
      oval(0,92,71+food,75,skin(-22,73,101),edge,5);
      oval(0,107,50+food,56,gradient(59,164,'#ffca7b','#fffbd7','#ffdb89'),deep,3);
      path('M-30 116 Q0 128 30 116 M-24 137 Q0 145 24 137',null,'#f0bc6e',3);
      for (const s of sides) {
        at(0,0,0,s,1);
        at(54,145+3*sin(t*3+s)-12*Math.max(0,s*sway),.38+.28*s*sway);
        oval(0,0,32,29,skin(-9,-12,44),edge,5);
        oval(0,5,19,16,'#fff0c3');
        for (let i=-1; i<=1; i++) oval(i*11,-12+3*i*i,4.5,5,'#fffddd');
        end();
        at(60,65,-1.35*joy-.12*sin(t*4+s)-.9*s*sway);
        path('M-13 -9 Q-36 11 -25 38 Q-9 59 12 34 Q29 11 11 -6Z',gradient(0,45,deep,mid,light),edge,4);
        path('M-12 39 L-14 33 M-1 39 L-3 33',null,deep,2.5);
        end();
        end();
      }
      if (stage>=4) {
        path('M-75 45 Q0 66 75 45 L70 70 Q0 100 -70 70Z',gradient(45,83,'#be3180','#ff5877'),'#9b3566',4);
        star(0,84,23,.1*sin(t*4));
        oval(0,84,7,8,'#ff507d','#fff9d5',2);
      } else star(0,77,14,.1*sin(t*4));
    }
    function eye(blink, joy, look, side, asleep) {
      at(52,-9);
      if (asleep>.65) {
        path('M-19 2 Q0 19 20 2 L24 3',null,ink,6);
      } else if (blink>.84 || joy>.64) {
        path('M-19 7 Q0 -16 20 6',null,ink,7);
      } else {
        c.scale(1,1-blink);
        oval(0,0,26,32,'#fcffff',ink,4);
        at(look-2,0);
        oval(0,0,21,28,gradient(-24,28,'#222052','#4a3ab0','#4aeaff'),ink,2);
        oval(0,-5,16,21,'#191d47');
        oval(-7*side,-14,8,9,'white');
        oval(10*side,-3,4,4,'white');
        path('M-13 15 Q0 28 13 15',null,'#94ffff',3);
        sparkle(-5*side,18,5,'#fffba8');
        end();
        path('M-21 -18 Q-4 -43 23 -20 L29 -24',null,ink,5);
      }
      end();
    }
    function crown(t) {
      at(0,-109+3*sin(t*3),-.1);
      path('M-37 0 L-53 -46 -23 -28 0 -64 24 -28 53 -46 37 0 Q0 12 -37 0Z',
        gradient(-57,7,'#fffabe','#ffd439','#ff9d2b'),gold,4);
      path('M-36 -10 Q0 0 36 -10',null,'#ffffac',6);
      for (const s of sides) oval(s*52,-46,7,7,'#ffefa0',gold,3);
      path('M0 -40 L12 -23 0 -8 -12 -23Z','#ff5c9d','#fffac9',3);
      star(0,-64,18,.15*sin(t*4));
      end();
    }
    function head(t, blink, joy, mouth, chew, look, asleep=0) {
      for (const s of sides) {
        at(0,0,0,s,1);
        at(91,-44,.07*sin(t*4)-.2*joy+.48*asleep);
        path('M-13 -16 Q19 -49 61 -47 Q68 -45 63 -33 Q49 5 26 12 L40 19 Q18 45 -9 23Z',
          gradient(-48,34,light,shade),edge,5);
        path('M0 -11 Q19 -31 49 -34 Q27 3 1 9Z',gradient(-31,10,silk,wingDark));
        if (stage>=4) {
          path('M32 12 V26',null,gold,3);
          star(32,30,11,.18*sin(5*t));
        }
        end();
        if (stage>=2) {
          path('M50 -79 Q80 -103 77 -142 Q78 -151 88 -142 Q127 -93 93 -58Z',
            gradient(-143,-62,'#fff9c4','#ffce45','#ff8e41'),gold,4);
          path('M76 -119 Q86 -113 102 -116 M68 -100 Q82 -89 104 -94',null,'#fff3aa',5);
        }
        end();
      }
      at(0,0,0,1+.035*chew,1-.025*chew);
      path('M0 -105 C79 -105 105 -67 110 -22 C135 39 87 68 0 68 C-87 68 -135 39 -110 -22 C-105 -67 -79 -105 0 -105Z',
        skin(-35,-62,157),edge,5);
      path('M-93 -51 Q-78 -85 -43 -90 M54 -87 Q73 -80 80 -70',null,'#ffffff80',6);
      path('M-92 21 C-73 13 -49 36 -26 21 Q0 7 26 21 C49 36 73 13 92 21 C88 71 -88 71 -92 21Z',
        gradient(17,66,'#fffef2','#fff1be'));
      for (const s of sides) {
        at(0,0,0,s,1);
        path('M40 -51 Q52 -60 65 -52',null,deep,5);
        eye(blink,joy,s*look,s,asleep);
        halo(79,23,27,'#ff6396bd');
        oval(79,23,19+4*chew,10,'#ff8599');
        oval(73,20,5,2,'#ffd6cb');
        oval(9,13,2.6,3.6,deep);
        for (let i=0; i<3; i++) oval(88+i*6,-23+9*i,3,4,light);
        end();
      }
      if (mouth>.08) {
        at(0,32,0,.8+mouth*.3,.35+.7*mouth);
        path('M-19 -4 Q0 1 19 -4 C19 26 -19 26 -19 -4Z','#712b54',ink,3.5);
        oval(0,12,10,5,'#ff8096');
        path('M7 -2 L11 5 15 -3Z','#fff');
        end();
      } else {
        path('M-18 31 Q-12 43 0 33 Q12 43 18 31',null,ink,4);
      }
      end();
      path('M-37 -87 Q-30 -112 -51 -121 Q-30 -128 -13 -117 Q-6 -135 21 -134 Q9 -123 15 -113 Q39 -118 48 -99 Q14 -107 8 -81 Q-5 -65 -21 -87',
        gradient(-134,-80,light,mid,shade),edge,4);
      path('M-27 -110 Q-9 -104 -6 -93',null,'#f5ffd6',5);
      sparkle(0,-52,16,'#fff8bb');
      sparkle(0,-52,10,'#ffb83c');
      if (stage===5) crown(t);
    }
    function fruit(p,char) {
      // 果子先弹出，再沿弧线缩小到嘴边。
      const a = smooth((p-.34)/.6);
      const size = 1.65*smooth(p/.16)*(1-smooth((p-.69)/.31));
      at(-152*(1-a),88-50*a-42*sin(PI*a),-.1*(1-a),size);
      halo(0,0,56,'#ffe844');
      path('M0 -20 Q0 -47 29 -40 Q23 -17 0 -20Z','#97f361','#27885e',3);
      path('M0 -21 Q-7 -34 -4 -41',null,'#955432',5);
      path('M0 -20 C-42 -39 -38 23 -10 28 Q0 25 10 28 C38 23 42 -39 0 -20Z',
        gradient(-26,29,'#ffb098','#ff466c','#da2465'),'#a52e55',3);
      oval(-21,-13,4,5,'#ffe3d5');
      sparkle(22,-14,5);
      // react('feed') 是无字星果；reward(char) 才显示本次识读的汉字。
      if (char) {
        c.font='900 34px "Microsoft YaHei", "PingFang SC", sans-serif';
        c.textAlign='center';
        c.textBaseline='middle';
        c.lineWidth=3;
        c.strokeStyle='#b62550';
        c.fillStyle='#fffef2';
        c.strokeText(char,0,4,36);
        c.fillText(char,0,4,36);
      } else sparkle(-2,5,11,'#fff79d');
      end();
    }
    function particles(t, progress, hearts=false) {
      for (let i=0; i<12; i++) {
        const p = (progress-i*.026)*1.4;
        if (p<=0 || p>=1) continue;
        const s = i%2 ? 1 : -1;
        at(s*(78+94*sin(p*2)+16*cos(i*2)),42-p*(195+80*cos(i*4)),s*.35*sin(i+t*5),sin(PI*p));
        if (hearts ? i%4===0 : i%3) star(0,0,9+i%7,t+i);
        else path('M0 17 C-39 -7 -12 -27 0 -13 C12 -27 39 -7 0 17Z',gradient(-18,15,'#ff98c6','#ff4175'),'white',3);
        end();
      }
    }

    function butterfly(t,s) {
      const x = Math.min(half-48,326)+23*cos(t+s);
      at(s*x,219+55*sin(t*1.35+s)+8*cos(t*3),.3*sin(t),.75+.16*s);
      for (const side of sides) {
        at(0,0,0,side*(.61+.39*sin(t*12)),1);
        path('M0 0 C8 -38 47 -31 20 -3 C36 13 8 25 0 0Z',
          gradient(-25,17,'#fffac6',s>0 ? '#f76bac' : '#996aff'),'#fff',3);
        oval(16,-13,4,5,'#fffde1');
        end();
      }
      oval(0,0,3,9,'#a45a70');
      end();
    }

    function celebration(p) {
      const colors = ['#ffe55c','#ff85a8','#7afbd8','#b293fe','#fff'];
      at(0,268,p*.66);
      c.globalAlpha = sin(PI*p);
      halo(0,0,335,'#fff9c9');
      for (let i=0;i<14;i++) {
        c.rotate(PI/7);
        path('M-9 -62 L-40 -360 40 -360 9 -62Z',gradient(-62,-360,'#fffdd7ca','#fffbd800'));
      }
      oval(0,0,120+185*p,120+185*p,null,'#fffcc3',6*(1-p));
      end();
      for (let i=0;i<42;i++) {
        const q=(p-.018*(i%9))*1.2;
        if (q<0 || q>=1) continue;
        const x=(i%2 ? 1 : -1)*(96+(.3+.7*Math.abs(sin(i*7)))*Math.min(half-105,415)*q);
        at(x,411-(265+142*cos(i*3))*sin(q*PI)+74*q,8*q+i,sin(PI*q));
        if (i%5===0) star(0,0,16);
        else {
          c.fillStyle=colors[i%colors.length];
          c.fillRect(-4,-9,8,18);
        }
        end();
      }
    }

    // 各动作使用独立的时间起点，最后一口果子可以和进化特效同时播放。
    const start={feed:-10,jump:-10,sleep:-10,fly:-10,dance:-10,love:-10,evolve:-10};
    const treats=[];
    const pulse=(age,duration,ramp) => smooth(age/ramp)*smooth((duration-age)/ramp);
    let clock=0, activeUntil=0, lastFrame, requested=null, dpr=0, visible=true, destroyed=false;
    function draw() {
      const w=canvas.width, scale=canvas.height/600, t=clock;
      c.setTransform(1,0,0,1,0,0);
      c.drawImage(scenery,0,0);
      c.setTransform(scale,0,0,scale,w/2,0);
      c.lineCap = c.lineJoin = 'round';
      if (treats.length && t-start.feed>=1.94) {
        treats.shift();
        if (treats.length) start.feed=t;
      }
      const bite=t-start.feed<1.9 ? (t-start.feed)/1.01 : 0;
      const chew=bite>1 ? Math.abs(sin((bite-1)*PI*4))*smooth((1.75-bite)*3) : 0;
      const jump=t-start.jump, evolve=t-start.evolve, love=t-start.love;
      const asleep=pulse(t-start.sleep,4.4,.52);
      const flight=pulse(t-start.fly,2.75,.58);
      const dance=pulse(t-start.dance,2.6,.31);
      const sway=dance*sin((t-start.dance)*10);
      const lift=sin(PI*smooth((jump-.12)/.67));
      const squash=.11*sin(PI*smooth(jump/.15))+.095*sin(PI*smooth((jump-.75)/.24))
        +asleep*(.09+.025*sin(3*t))+.05*Math.abs(sway);
      const joy=Math.max(pulse(bite-.93,.89,.17),pulse(jump,.95,.2),pulse(love,1.55,.28),
        pulse(evolve,1.3,.34),dance*(.56+.38*sin(t*7)),flight*.48);
      const mouth=bite ? smooth((bite-.49)*4)*smooth((1-bite)*7) : joy;
      const blink=Math.max(asleep,1-Math.abs(t%3.8-3.55)*8);
      const hop=Math.max(lift,flight*(.84+.16*sin(8*t)),.58*pulse(evolve,1.65,.71),.38*Math.abs(sway));
      const bob=sin(t*2.5)*(stage>=3 ? 7 : 4)-hop*(theme ? [70,65,53,48,42,34] : [108,99,87,77,70,41])[stage];
      for (let i=0; i<Math.min(66,Math.round(half/11)); i++) {
        const x = half*2*((i*.618)%1-.5)+8*sin(t+i);
        const y = (i*127+t*(i%3+1)*6)%600;
        sparkle(x,600-y,(3+i%6)*(.65+.35*sin(t*3+i)),i%2 ? 'white' : '#fff7a8');
      }
      for(const s of sides) butterfly(t,s);
      for (let i=0;i<food;i++) {
        const x=[-77,64,-37,24][i], y=493+5*cos(i*4);
        blossom(x,y,.53+.06*sin(t*3+i),i%2 ? '#fffdf9' : '#ff9cbd');
        sparkle(x-4,y-13+4*sin(t*3+i),4);
      }
      const x=4*sin(t*1.6)+34*sway+flight*48*sin(t*3);
      const ground=theme ? 484 : 454;
      oval(x*.6,ground-3,122-38*hop,19-5*hop,'#218b9140');
      oval(x*.6,ground-3,93-41*hop,14-6*hop,'#24828938');
      if (evolve<2.1) celebration(evolve/2.1);
      const size=(theme ? [1.22,1.25,1.27,1.29,1.31,1.16] : [1,1.04,1.07,1.1,1.13,1.08])[stage];
      const y=ground-(stage ? 171 : 163)*size*(1-squash)+bob;
      at(x,y,.024*sin(t*2)+.12*lift+.15*sway,size*(1+squash),size*(1-squash));
      body(t,joy,flight,sway);
      at(0,3*chew+10*asleep,.045*sin(t*1.7)-.07*mouth+.22*asleep-.1*sway);
      head(t,blink,joy,mouth,chew,bite>0 && bite<.85 ? -2.5 : 1.5*sin(t*1.6),asleep);
      if (bite>0 && bite<1) fruit(bite,treats[0]);
      if (asleep>0) {
        const r=asleep*(12+7*sin(t*3));
        oval(10+r,13-r,r,r,'#abf4ff8a','#faffff',2);
        oval(10+.72*r,13-1.4*r,.24*r,.16*r,'#ffffffcd');
      }
      end();
      if (bite>.9) particles(t,bite-.9);
      if (jump<1 || evolve<1) particles(t,Math.min(jump,evolve));
      if (love<1.8) particles(t,love/1.8,true);
      if (dance>0) particles(t,((t-start.dance)/1.3)%1);
      end();
    }

    function schedule() {
      if (!destroyed && visible && half && requested===null) {
        requested=requestAnimationFrame(frame);
      }
    }
    function stop() {
      if (requested!==null) cancelAnimationFrame(requested);
      requested=null;
      lastFrame=undefined;
    }
    function resize() {
      if (destroyed) return;
      dpr=Math.min(3,window.devicePixelRatio || 1);
      const w=Math.round(canvas.clientWidth*dpr), h=Math.round(canvas.clientHeight*dpr);
      if (!w || !h) {
        half=undefined;
        stop();
        return;
      }
      if (half && scenery.width===w && scenery.height===h) return;
      const scale=h/600;
      canvas.width=scenery.width=w;
      canvas.height=scenery.height=h;
      half=w/(2*scale);
      c=scenery.getContext('2d');
      c.setTransform(scale,0,0,scale,w/2,0);
      c.lineCap=c.lineJoin='round';
      background();
      c=view;
      schedule();
    }
    function frame(time) {
      requested=null;
      if (destroyed || !visible || canvas.isConnected===false) return;
      if (!observer || dpr!==Math.min(3,window.devicePixelRatio || 1)) resize();
      if (!half) return;
      // 待机时 30 帧即可，互动时提高到 60 帧。
      const interval=1000/(clock<activeUntil ? 60 : 30);
      if (lastFrame!==undefined && time-lastFrame<interval-1) {
        schedule();
        return;
      }
      if (lastFrame!==undefined) clock+=Math.min(.1,(time-lastFrame)/1000);
      lastFrame=time;
      draw();
      schedule();
    }
    // 指定 stage/theme 时固定龙的配色；冒险页的 level/food 模式按等级自动变色。
    function update({stage: next,theme: color,level,food: count=food}={}) {
      if (destroyed) return;
      if (Number.isFinite(next ?? level)) stage=Math.max(0,Math.min(5,Math.trunc(next ?? level)));
      if (Number.isFinite(count)) food=Math.max(0,Math.min(4,Math.trunc(count)));
      if (['mint','peach','sky'].includes(color)) theme=color;
      else if (level!==undefined && next===undefined) theme=null;
      else if (next!==undefined && !theme) theme='mint';
      [light,mid,shade,deep,edge,silk,wingMid,wingDark]=palettes[theme || evolution[stage]];
      schedule();
    }
    function reward(char) {
      if (destroyed) return;
      if (!treats.length) react('feed');
      treats.push(String(char ?? ''));
    }
    function play() { react('jump'); }
    function tap(event) {
      if (!theme) return;
      const r=canvas.getBoundingClientRect();
      const x=(event.clientX-r.left-r.width/2)/r.height;
      const y=(event.clientY-r.top)/r.height-.5;
      if ((x/.36)**2+(y/.39)**2<1) play();
    }
    function react(action) {
      if (destroyed || !Object.prototype.hasOwnProperty.call(start,action)) return;
      if (action==='sleep' || action==='feed') treats.length=0;
      if (action==='sleep') {
        for (const key of Object.keys(start)) start[key]=-10;
      } else {
        start.sleep=-10;
        if (action==='fly' || action==='dance' || action==='jump') {
          start.fly=start.dance=start.jump=-10;
        }
      }
      start[action]=clock;
      activeUntil=clock+2.8;
      schedule();
    }
    function destroy() {
      if (destroyed) return;
      destroyed=true;
      stop();
      observer?.disconnect();
      visibility?.disconnect();
      canvas.removeEventListener('click',tap);
      window.removeEventListener('resize',resize);
      scenery.width=scenery.height=0;
    }
    const observer=window.ResizeObserver && new ResizeObserver(resize);
    const visibility=window.IntersectionObserver && new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if (visible) schedule();
      else stop();
    });
    visibility?.observe(canvas);
    canvas.addEventListener('click',tap);
    if (observer) observer.observe(canvas);
    else window.addEventListener('resize',resize);
    resize();
    return {update,reward,play,react,destroy};
  };
})();
