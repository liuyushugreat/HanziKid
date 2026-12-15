(() => {
  'use strict';
  const {PI, sin, cos, abs, max, min} = Math, tau = 2 * PI;
  const sides = [-1, 1];
  const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
  const smooth = x => (x = clamp(x), x*x*(3-2*x));
  const pulse = (t, duration, edge) => smooth(t/edge)*smooth((duration-t)/edge);
  // 果果、花苞、彩翼、飞天、星光、魔法龙王：高光、主色、背光、翼尖、翼根
  const colors = [
    ['#deff8e','#72eb94','#1bb59d','#fff595','#ff9043'],
    ['#bbffdd','#48eaca','#149bc4','#ffdcfa','#a970f4'],
    ['#b6ffff','#58c6ff','#5960d4','#fffbb8','#ff80ab'],
    ['#f7caff','#c593ff','#7557dd','#fff0b4','#ff72aa'],
    ['#ffe9a3','#ff978c','#da497e','#fff68d','#ff8d44'],
    ['#fffff8','#8fecff','#6477e9','#ffafd9','#9367ed']
  ];

  window.createPet3D = function (canvas) {
    const T = window.THREE;
    let renderer;
    try {
      renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:'low-power'});
    } catch (error) {
      if (window.createPetArt) return window.createPetArt(canvas);
      throw error;
    }
    const scene = new T.Scene(), camera = new T.OrthographicCamera(-3,3,3,-3,.1,50);
    const resources = new Set();
    const keep = item => (resources.add(item), item);
    const vec = (x,y,z) => new T.Vector3(x,y,z);
    const paint = (color, options) => keep(new T.MeshPhongMaterial({
      color, shininess:32, specular:0x252031, ...options
    }));
    const flat = (color, options) => keep(new T.MeshBasicMaterial({color,...options}));
    function put(parent, obj, x=0,y=0,z=0) {
      parent.add(obj);
      obj.position.set(x,y,z);
      return obj;
    }
    const group = (...args) => put(args[0],new T.Group(),...args.slice(1));
    function mesh(parent, geometry, material, x,y,z) {
      return put(parent,new T.Mesh(keep(geometry),material),x,y,z);
    }
    const sphere = new T.SphereGeometry(1,24,16);
    const bead = new T.SphereGeometry(1,12,8);
    function oval(parent, mat, x,y,z, w,h=w,d=w, geometry = w<.16 ? bead : sphere) {
      const obj = mesh(parent,geometry,mat,x,y,z);
      obj.scale.set(w,h,d);
      return obj;
    }
    // 沿弧线变粗、收尖。角、尾巴、鬃毛都是真正闭合的圆截面。
    function sweep(parent, mat, points, radii, flatten=1, steps=18) {
      const curve = new T.CatmullRomCurve3(points.map(p=>vec(...p)));
      const geo = new T.TubeGeometry(curve,steps,1,12);
      const pos = geo.attributes.position, normal = geo.attributes.normal;
      for(let j=0;j<=steps;j++) {
        const center = curve.getPointAt(j/steps);
        const p = j/steps*(radii.length-1), i = Math.floor(p);
        const r = radii[i]+((radii[i+1] ?? radii[i])-radii[i])*(p-i);
        for(let k=j*13;k<(j+1)*13;k++) {
          pos.setXYZ(k,center.x+normal.getX(k)*r,center.y+normal.getY(k)*r,
            center.z+normal.getZ(k)*r*flatten);
        }
      }
      geo.computeVertexNormals();
      return mesh(parent,geo,mat);
    }
    function relief(shape, depth=.04, bevel=.018) {
      return keep(new T.ExtrudeGeometry(shape,{depth,bevelThickness:bevel,bevelSize:bevel,
        bevelSegments:3,curveSegments:6}));
    }
    const starShape = new T.Shape();
    for(let i=0;i<10;i++) {
      const a = i*PI/5, r = i%2 ? .49 : .93;
      starShape[i?'lineTo':'moveTo'](sin(a)*r,cos(a)*r);
    }
    starShape.closePath();
    const starGeo = relief(starShape,.18,.105);
    starGeo.center();
    const gold = paint('#ffcd38',{specular:0xffeed5,shininess:26});
    const ivory = paint('#fff4c7'), pink = paint('#ff79a1'), white = flat('#fffeef');
    const navy = flat('#2b204f'), glint = flat('#ffffde');
    const star = (parent,x,y,z,size,mat=gold) => oval(parent,mat,x,y,z,size,size,size,starGeo);

    // 顶点色用线性空间插值，让身体和天空的冷暖反射随视角变化。
    function tint(geometry, low, middle, high, axis='y') {
      const pos = geometry.attributes.position;
      const attr = geometry.attributes.color || new T.BufferAttribute(new Float32Array(pos.count*3),3);
      const c = new T.Color(), a = new T.Color(low), b = new T.Color(middle), d = new T.Color(high);
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      for(let i=0;i<pos.count;i++) {
        const u = ((axis==='y'?pos.getY(i):pos.getX(i))-box.min[axis])/(box.max[axis]-box.min[axis]);
        if(u<.5) c.lerpColors(a,b,u*2);
        else c.lerpColors(b,d,u*2-1);
        attr.setXYZ(i,c.r,c.g,c.b);
      }
      geometry.setAttribute('color',attr);
      attr.needsUpdate=true;
      return geometry;
    }
    const satin = paint(0xffffff,{vertexColors:true,shininess:24});
    function texture(w,h) {
      const image = document.createElement('canvas');
      image.width=w; image.height=h;
      const tex = keep(new T.CanvasTexture(image));
      tex.colorSpace=T.SRGBColorSpace;
      return tex;
    }
    const context = tex => tex.image.getContext('2d');
    function gradient(c,y1,y2,...stops) {
      const g = c.createLinearGradient(0,y1,0,y2);
      stops.forEach((color,i)=>g.addColorStop(i/(stops.length-1),color));
      return g;
    }
    function dot(c,x,y,w,h,color) {
      c.fillStyle=color;
      c.beginPath(); c.ellipse(x,y,w,h,0,0,tau); c.fill();
    }
    function light(c,x,y,r,color) {
      const g = c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);
      g.addColorStop(1,color.slice(0,7)+'00');
      dot(c,x,y,r,r,g);
    }
    function shine(c,x,y,r,color) {
      c.save(); c.translate(x,y); c.scale(r,r);
      c.fillStyle=color;
      c.fill(new Path2D('M0 -1.3 Q.14 -.12 1 0 Q.14 .12 0 1.3 Q-.14 .12 -1 0 Q-.14 -.12 0 -1.3'));
      c.restore();
    }
    const sky = texture(1,1);
    scene.background = sky;
    // 背景只在尺寸改变时绘制。亮色区域始终衬在小龙身后。
    function skyDome(aspect) {
      const h = min(900,Math.round(2048/aspect)), w = Math.round(h*aspect);
      sky.image.width=w; sky.image.height=h;
      const c=context(sky), edge=300*aspect;
      c.setTransform(h/600,0,0,h/600,w/2,0);
      c.fillStyle=gradient(c,0,600,'#5849ba','#778dff','#83defc','#fff4c9','#ffc7df','#8a9af8');
      c.fillRect(-edge,0,edge*2,600);
      light(c,-40,290,380,'#fffcccee');
      for(let i=0;i<92;i++) {
        const x = ((i*.618034)%1*2-1)*edge, y=(i*89)%295;
        if(i%4) dot(c,x,y,1+i%2,1+i%2,'#ffffffa0');
        else shine(c,x,y,3+i%5,'#fffbd6');
      }
      c.save();
      c.globalAlpha=.65;
      c.lineWidth=12;
      ['#ff93ba','#ffb388','#fff491','#82ffd2','#80dfff','#d7a2ff'].forEach((color,i)=>{
        c.strokeStyle=color;
        c.beginPath(); c.arc(-34,424,367-i*11,PI,tau); c.stroke();
      });
      c.restore();
      for(const s of sides) {
        for(let i=0;i<3;i++) {
          c.fillStyle=gradient(c,120,500,'#fffaff00','#fff5fe47');
          const x = s*(240+i*124);
          c.beginPath(); c.moveTo(x,80); c.lineTo(x+s*45,70); c.lineTo(x*.46,520); c.lineTo(x*.36,520); c.fill();
        }
        for(let x=226;x<edge+180;x+=235) {
          const y=170+46*sin(x+s);
          light(c,s*x,y,100,'#ffffffb0');
          for(let i=-2;i<=2;i++) {
            const r=48-8*abs(i);
            dot(c,s*(x+i*31),y-r*.63,r,r*.87,gradient(c,y-r*1.4,y+9,'#fffef9','#e2f1ff'));
          }
        }
      }
      for(let row=0;row<3;row++) {
        for(let x=-edge-50,i=0;x<edge+120;x+=69,i++) {
          const y=440+row*74+39*sin(i*7+row*2)-min(103,abs(x)*.21), r=60+21*cos(i+row);
          dot(c,x,y+r,r,r*1.19,gradient(c,y-8,y+116,'#fffaff','#ffdff8','#baaaff'));
        }
      }
      sky.needsUpdate=true;
    }
    scene.add(new T.HemisphereLight(0xfffaff,0xd4c5fc,2.05));
    put(scene,new T.DirectionalLight(0xfff4d8,2.18),-4,7,4);
    put(scene,new T.DirectionalLight(0xc1faff,2.75),4,3,-4);

    // 花草、蘑菇、岩石用批量实例绘制，不为每片花瓣单独提交绘制指令。
    const island = group(scene);
    const moss = paint('#6fd990'), turf = paint('#beee77');
    oval(island,moss,0,-.28,0,2.82,.36,2.82,new T.SphereGeometry(1,56,20));
    oval(island,turf,0,-.17,0,2.73,.26,2.73,new T.SphereGeometry(1,56,20));
    const rock = new T.CylinderGeometry(2.66,.54,1.13,16,1);
    mesh(island,tint(rock,'#9e80ff','#5852ac','#325a99'),satin,0,-.96,0);
    const garden = [], gems = [];
    function sprig(x,y,z,w,h,d,color,rx=0,ry=0,rz=0) {
      garden.push({x,y,z,w,h,d,color,rx,ry,rz});
    }
    for(let i=0;i<40;i++) {
      const a=i*tau/40, x=sin(a), z=cos(a);
      const r=2.5+.06*sin(i*13);
      sprig(x*2.56,-.29,z*2.56,.29,.21+.1*sin(3*i),.3,i%3?'#51cb91':'#7ce78b');
      if(i%2===0) gems.push({x:2.44*x,y:-.59,z:2.44*z,w:.105,h:.28+.08*sin(i),d:.1,
        color:i%4?'#7cfcff':'#cfadff',rx:0,ry:a,rz:0});
      if(abs(x)<.44) continue;
      for(let j=-1;j<=1;j++) {
        const size=.16+.07*cos(i*9+j*4);
        sprig(r*x,.015,r*z,.07,size,.064,j?'#45c78a':'#a6ff6b',.3,a,j*.75);
      }
      if(i%2) continue;
      const color=['#ff89bb','#fffaff','#ffce48','#c495ff'][i/2%4];
      const y=.096+.045*cos(i);
      for(let k=0;k<5;k++) {
        const b=k*tau/5;
        sprig(x*r+.086*sin(b),y+.077*cos(b),z*r-.043*cos(b),.066,.092,.062,color,-.51,0,-b);
      }
      sprig(x*r,y+.034,z*r+.052,.069,.067,.066,'#ffb630');
    }
    for(const s of sides) {
      for(let i=0;i<2;i++) {
        const x=(2.13+.33*i)*s, z=-.23+.54*i, r=i?.15:.255;
        sprig(x,.056,z,r*.46,r,r*.46,'#ffe7bb');
        sprig(x,.056+r*.9,z,r,r*.72,r,s<0?'#ff6086':'#ad7bfd');
        for(let j=-1;j<=1;j++) sprig(x+r*.48*j,.056+r*(1.4-.16*j*j),z+r*.68,r*.145,r*.126,r*.122,'#fff6d0');
      }
    }
    const batchMat = paint(0xffffff,{specular:0x111111});
    function batch(geometry,items) {
      const instances=keep(new T.InstancedMesh(keep(geometry),batchMat,items.length));
      const temp=new T.Object3D();
      items.forEach(({x,y,z,w,h,d,color,rx,ry,rz},i)=>{
        temp.position.set(x,y,z); temp.scale.set(w,h,d); temp.rotation.set(rx,ry,rz);
        temp.updateMatrix(); instances.setMatrixAt(i,temp.matrix); instances.setColorAt(i,new T.Color(color));
      });
      island.add(instances);
    }
    batch(bead,garden);
    batch(new T.OctahedronGeometry(),gems);
    const ringMat=flat('#fffbb6');
    for(const r of [1.72,1.83]) {
      const ring = mesh(island,new T.RingGeometry(r,r+.024,80),ringMat,0,.041,0);
      ring.rotation.x=-PI/2;
    }
    const blossoms=Array.from({length:4},(_,i)=>{
      const bud=group(island,[-.74,.74,-.25,.25][i],.045,i<2?1.93:2.09);
      for(let j=0;j<5;j++) oval(bud,j%2?pink:ivory,.1*sin(j*tau/5),.1*cos(j*tau/5),0,.075);
      oval(bud,gold,0,0,.049,.077);
      return bud;
    });
    const shadowMap=texture(128,128);
    light(context(shadowMap),64,64,64,'#16575dea');
    const shade=flat(0xffffff,{map:shadowMap,transparent:true,depthWrite:false});
    const shadow=mesh(scene,new T.PlaneGeometry(3.35,2.37),shade,0,.099,.13);
    shadow.rotation.x=-PI/2;

    // 豆豆的脚底是动作支点；头、耳、眼、嘴、爪子和翼有各自的局部坐标系。
    const dragon=group(scene,0,.075,0), head=group(dragon,0,2.24,0);
    const skin=paint('#72eb94'), markings=paint('#deff8e'), inner=paint('#ffbb8f');
    const roundFace=new T.SphereGeometry(1,56,36);
    const points=roundFace.attributes.position;
    for(let i=0;i<points.count;i++) {
      const y=points.getY(i);
      points.setX(i,points.getX(i)*(1-.095*y+.042*cos(5*y+1)));
      points.setZ(i,points.getZ(i)*(1-.105*y));
    }
    roundFace.computeVertexNormals();
    oval(head,satin,0,0,0,1.305,1.056,1.048,roundFace);
    const bodyGeo=new T.SphereGeometry(1,36,24);
    const body=oval(dragon,satin,0,.944,-.06,.873,.964,.77,bodyGeo);
    const grown=group(dragon);
    const belly=oval(grown,ivory,0,.819,.38,.624,.749,.425);
    const tail=group(dragon,.28,.59,-.4);
    const tailSkin=sweep(tail,satin,[[0,0,0],[.51,-.19,-.45],[1.17,-.15,-.62],
      [1.52,.11,-.57],[1.67,.56,-.48]],[.36,.34,.24,.155,.039]);
    const tailStar=star(tail,1.67,.57,-.48,.24);
    for(let i=0;i<3;i++) {
      oval(tail,markings,.49+i*.32,.096-.033*i,-.47-.065*i,.134,.183-i*.012,.116).rotation.z=-.56;
    }
    const scarf=group(grown,0,1.245,0);
    mesh(scarf,new T.TorusGeometry(.771,.115,12,42),pink).rotation.x=PI/2;
    const pendant=star(grown,0,1.01,.83,.187);
    const ruby=oval(grown,pink,0,1.02,.897,.065);

    // 初生阶段：有锯齿边和糖果斑点的半枚蛋壳。
    const egg=group(dragon);
    const shellGeo=new T.SphereGeometry(1,64,20,0,tau,PI*.46,PI*.54);
    const shellPos=shellGeo.attributes.position;
    for(let i=0;i<shellPos.count;i++) {
      const y=shellPos.getY(i);
      shellPos.setY(i,y+max(0,(y+.4)*1.9)*.12*cos(i%65*PI/2));
    }
    shellGeo.computeVertexNormals();
    const shell=paint('#ffffff',{side:T.DoubleSide,vertexColors:true});
    oval(egg,shell,0,1.06,0,1.055,1.07,.944,tint(shellGeo,'#ffad78','#ffe2ad','#fffff0'));
    star(egg,0,.735,.913,.264);
    for(let i=0;i<16;i++) {
      const a=(i+.5)*tau/16, y=i%2 ? .54 : .84;
      if(abs(a-PI)>2.55) continue;
      const r=Math.sqrt(1-((1.06-y)/1.07)**2);
      oval(egg,i%3?skin:pink,1.049*r*sin(a),y,.94*r*cos(a),i%2?.062:.096);
    }
    const wingPath=new T.Shape();
    wingPath.moveTo(0,0);
    wingPath.bezierCurveTo(.31,.82,.98,1.18,1.72,1.23);
    wingPath.bezierCurveTo(1.48,.98,1.47,.7,1.55,.54);
    wingPath.quadraticCurveTo(1.07,.61,1.11,.18);
    wingPath.quadraticCurveTo(.72,.33,.63,-.06);
    wingPath.quadraticCurveTo(.29,.07,0,-.13);
    const wingGeo=relief(wingPath,.048,.037);
    const wingMat=paint('#ffffff',{vertexColors:true,side:T.DoubleSide});
    const crown=group(head,0,1.015,0);
    const band=new T.CylinderGeometry(.51,.401,.39,40,4, true);
    const bandPos=band.attributes.position;
    for(let i=0;i<bandPos.count;i++) {
      const y=bandPos.getY(i);
      bandPos.setY(i,y+.157*cos(i%41*PI/4)*smooth((y+.02)*5));
    }
    band.computeVertexNormals();
    const crownMat=paint('#ffca24',{side:T.DoubleSide,specular:0xffedab});
    mesh(crown,band,crownMat,0,.189,0);
    mesh(crown,new T.TorusGeometry(.41,.05,10,36),gold).rotation.x=PI/2;
    for(let i=0;i<5;i++) oval(crown,ivory,.51*sin(i*tau/5),.55,.51*cos(i*tau/5),.068);
    star(crown,0,.32,.525,.18,pink);
    const tuft=group(head,0,.89,.35);
    for(let i=-1;i<=1;i++) {
      sweep(tuft,i?skin:markings,[[i*.14,-.11,.035],[i*.2,.089,.09],
        [i*.29-.025,.285-.092*abs(i),.03],[i*.477-.127,.536-.25*abs(i),-.05]],[.085,.19,.12,0],.77);
    }
    const gemGeo=new T.OctahedronGeometry();
    oval(head,gold,0,.57,.853,.135,.205,.065,gemGeo);
    oval(head,glint,0,.578,.91,.063,.114,.025,gemGeo);

    // 对球面做正投影贴图，正面字形不会被球面经线拉伸，转到侧面仍有体积。
    function dome(segments=32) {
      const g=new T.SphereGeometry(1,segments,segments/2);
      const {position:p,uv}=g.attributes;
      for(let i=0;i<p.count;i++) uv.setXY(i,.5+.5*p.getX(i),.5+.5*p.getY(i));
      return g;
    }
    const eyeMap=texture(256,256), ec=context(eyeMap);
    ec.fillStyle='#261b48'; ec.fillRect(0,0,256,256);
    dot(ec,128,134,117,115,gradient(ec,20,235,'#a89bdf','#fafcff','#fffdf5'));
    dot(ec,128,126,103,113,'#2a2158');
    dot(ec,128,126,97,107,gradient(ec,22,228,'#151539','#45329e','#6462f6','#49fbf9'));
    dot(ec,128,105,75,88,gradient(ec,16,190,'#16112c','#191435','#292266'));
    for(let i=-4;i<=4;i++) {
      dot(ec,128+77*sin(i*.26),126+88*cos(i*.26),3,5,'#c4ecff8c');
    }
    light(ec,76,69,61,'#b6bfff99');
    dot(ec,79,69,34,33,'white'); dot(ec,96,54,9,9,'white');
    dot(ec,182,110,13,13,'#fffdf9'); dot(ec,62,157,8,8,'#a1faff');
    shine(ec,157,194,18,'#fffdd0');
    const eyeMat=flat('#ffffff',{map:eyeMap}), eyeGeo=dome();
    const smileMap=texture(512,256);
    const muzzle=oval(head,paint('#ffffff',{map:smileMap,specular:0x101010}),0,-.355,.889,
      .726,.342,.213,dome(48));
    const mouthAnchor=group(head,0,-.419,1.109);
    let lastSmile=-1;
    function smile(amount) {
      const index=Math.round(clamp(amount)*16);
      if(index===lastSmile) return;
      lastSmile=index;
      const c=context(smileMap);
      c.fillStyle=gradient(c,0,256,'#fffdee','#fff6d9','#ffe1a1');
      c.fillRect(0,0,512,256);
      for(const s of sides) dot(c,256+38*s,70,9,12,'#8f5a54');
      c.strokeStyle='#3c2444'; c.lineWidth=14; c.lineCap='round';
      c.beginPath();
      if(index<2) {
        c.moveTo(170,130); c.bezierCurveTo(196,173,233,163,256,143);
        c.bezierCurveTo(279,163,316,173,342,130); c.stroke();
      } else {
        const w=74+index*1.7, h=20+index*5.1;
        c.moveTo(256-w,113);
        c.quadraticCurveTo(256,131-index,256+w,113);
        c.bezierCurveTo(256+w*.87,113+h*1.31,256-w*.87,113+h*1.31,256-w,113);
        c.fillStyle='#682048'; c.fill();
        c.save(); c.clip();
        dot(c,256,113+h,65,h*.46,'#ff7991');
        dot(c,241,120+h*.63,15,4,'#ffafbe');
        if(index>6) {
          c.fillStyle='#fffef5'; c.fill(new Path2D('M298 110 L315 148 L333 110Z'));
        }
        c.restore(); c.stroke();
      }
      smileMap.needsUpdate=true;
    }
    const parts=sides.map(s=>{
      const side=group(head);
      side.scale.x=s;
      const ear=group(side,1.022,.406,-.023);
      sweep(ear,skin,[[0,0,0],[.275,.08,0],[.55,.284,-.03],[.83,.548,-.09]],[.166,.315,.226,0],.52);
      sweep(ear,inner,[[.116,.039,.127],[.322,.116,.15],[.548,.283,.092],[.698,.432,.019]],[0,.172,.11,0],.36);
      const earring=star(ear,.419,-.221,.026,.122);
      const horn=group(side,.747,.682,-.123);
      const cone=sweep(horn,satin,[[0,0,0],[.145,.294,0],[.165,.603,-.062],[.072,.909,-.093]],
        [.247,.231,.176,.113,0]);
      tint(cone.geometry,'#ff8b35','#ffce42','#fffcbd');
      for(let i=0;i<2;i++) {
        mesh(horn,new T.TorusGeometry(.231-i*.041,.024,8,24),ivory,.133+i*.025,.27+i*.179,-.024*i)
          .rotation.set(PI/2,0,.13);
      }
      const eyeSocket=group(head,.572*s,.11,.944);
      eyeSocket.rotation.y=s*.381;
      const eye=oval(eyeSocket,eyeMat,0,0,-.012,.331,.389,.151,eyeGeo);
      const lid=sweep(eyeSocket,navy,[[-.26,-.037,.031],[-.158,.058,.062],[0,.094,.076],
        [.158,.058,.062],[.26,-.037,.031]],[.012,.041,.044,.041,.012]);
      const brow=sweep(side,navy,[[.421,.561,.801],[.561,.611,.744],[.719,.542,.698]],[.009,.029,.008]);
      const cheek=group(side,.914,-.282,.758);
      cheek.rotation.y=.57;
      oval(cheek,pink,0,0,0,.25,.123,.062);
      oval(cheek,white,-.064,.035,.061,.054,.024,.012);
      for(let i=0;i<3;i++) oval(side,markings,1.053+i*.056,.261-i*.116,.554-i*.044,.047-i*.005);
      const arm=group(dragon,.707*s,1.102,.366);
      oval(arm,skin,0,-.192,0,.247,.426,.256);
      for(let i=-1;i<=1;i++) oval(arm,ivory,.096*i,-.466+.024*abs(i),.167,.049,.063,.045);
      const foot=group(grown,.572*s,.32,.437);
      oval(foot,skin,0,0,0,.37,.316,.444);
      oval(foot,ivory,0,-.034,.39,.206,.158,.067);
      for(let i=-1;i<=1;i++) oval(foot,ivory,.139*i,.139-.03*i*i,.373-.03*i*i,.061,.069,.064);
      const hinge=group(dragon,.58*s,1.043,-.38);
      const wing=group(hinge);
      wing.scale.x=s;
      mesh(wing,wingGeo,wingMat);
      sweep(wing,ivory,[[0,0,.063],[.411,.706,.067],[1,1.1,.066],[1.707,1.235,.06]],[.062,.047,.039,.022]);
      for(const [x,y] of [[1.55,.54],[1.11,.18]]) {
        sweep(wing,ivory,[[0,0,.064],[x*.55,y*.78+.122,.089],[x,y,.072]],[.028,.022,.011]);
      }
      const tip=star(wing,1.689,1.22,.1,.152);
      return {s,ear,earring,horn,eye,lid,brow,arm,foot,hinge,tip};
    });

    // 果皮与汉字共用同一张贴图。队列只在上一颗吃完后换字，不会串字。
    const apple=group(scene), fruitMap=texture(384,384), appleGeo=dome(40);
    const ap=appleGeo.attributes.position;
    for(let i=0;i<ap.count;i++) {
      const x=ap.getX(i), y=ap.getY(i), z=ap.getZ(i);
      ap.setXYZ(i,x*(1+.107*y),y*(1-.236*Math.exp(-7*(x*x+z*z))),z);
    }
    appleGeo.computeVertexNormals();
    oval(apple,paint('#ffffff',{map:fruitMap,shininess:40,specular:0x171118}),0,0,0,.607,.58,.533,appleGeo);
    sweep(apple,paint('#854039'),[[0,.403,0],[-.016,.552,0],[-.086,.775,0]],[.053,.043,.033]);
    oval(apple,paint('#95ef51'),.137,.653,0,.241,.115,.08).rotation.z=.557;
    oval(apple,glint,-.393,.302,.319,.063,.107,.038).rotation.z=-.54;
    function label(char) {
      const c=context(fruitMap);
      c.fillStyle=gradient(c,0,384,'#ffa384','#fb345c','#c51c59');
      c.fillRect(0,0,384,384);
      if(char) {
        c.font='900 223px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
        c.textAlign='center'; c.textBaseline='middle'; c.lineJoin='round';
        c.lineWidth=12; c.strokeStyle='#a41e45'; c.fillStyle='#fffde4';
        c.strokeText(char,192,209,238);
        c.fillText(char,192,209,238);
      } else shine(c,192,192,84,'#fff099');
      fruitMap.needsUpdate=true;
    }
    const sleepMap=texture(192,192), sc=context(sleepMap);
    sc.font='bold 126px Arial'; sc.lineWidth=13; sc.lineJoin='round';
    sc.strokeStyle='#6651ae'; sc.fillStyle='#ffffff';
    sc.strokeText('Z',57,140); sc.fillText('Z',57,140);
    const sleepMat=keep(new T.SpriteMaterial({map:sleepMap,transparent:true,depthWrite:false}));
    const snores=[0,1,2].map(()=>put(scene,new T.Sprite(sleepMat)));
    const heartShape=new T.Shape();
    heartShape.moveTo(0,-.88);
    heartShape.bezierCurveTo(-2,.53,-.68,1.39,0,.51);
    heartShape.bezierCurveTo(.68,1.39,2,.53,0,-.88);
    const heartGeo=relief(heartShape,.2,.048);
    const magic=group(scene);
    const sparks=Array.from({length:22},(_,i)=> i%3===0 ?
      mesh(magic,heartGeo,pink) : star(magic,0,0,0,.1,i%3===1?gold:ivory));
    const twinkleMap=texture(64,64), tc=context(twinkleMap);
    light(tc,32,32,32,'#fffe95aa');
    shine(tc,32,32,23,'#fffce0');
    const motes=keep(new T.InstancedMesh(keep(new T.PlaneGeometry(1,1)),flat(0xffffff,
      {map:twinkleMap,transparent:true,depthWrite:false}),44));
    motes.frustumCulled=false;
    scene.add(motes);
    const temp=new T.Object3D();
    const butterflies=sides.map(s=>{
      const butterfly=group(scene);
      const wings=sides.map(k=>{
        const pivot=group(butterfly);
        oval(pivot,s>0?pink:markings,k*.119,.065,0,.091,.161,.046).rotation.z=-k*.68;
        oval(pivot,ivory,k*.084,-.073,0,.081,.092,.046);
        oval(pivot,white,k*.157,.11,.049,.034);
        return pivot;
      });
      oval(butterfly,navy,0,0,.003,.028,.118,.025);
      return {s,butterfly,wings};
    });

    let level=-1, food=0, clock=0, talking=false, disposed=false;
    let angle=0, target=0, pitch=.153, wantedPitch=pitch, drag=null;
    let halfWidth=3, halfHeight=2.87, last, pending=null, activeUntil=0;
    let inView=true, sized=false, dpr=0, lost=false;
    const queue=[];
    const starts={jump:-10,dance:-10,sleep:-10,fly:-10,love:-10,evolve:-10,spin:-10};
    let feedStart=-10;
    function update({level:next=level,food:count=food}={}) {
      if(disposed) return;
      if(Number.isFinite(count)) food=clamp(Math.trunc(count),0,4);
      blossoms.forEach((obj,i)=>obj.visible=i<food);
      body.scale.x=.873+food*.02;
      belly.scale.x=.624+food*.017;
      const stage=Number.isFinite(next)?clamp(Math.trunc(next),0,5):level;
      if(stage!==level) {
        level=stage;
        const [light,mid,deep,silk,wing]=colors[level];
        skin.color.set(mid); markings.color.set(light); inner.color.set(silk);
        for(const geo of [roundFace,bodyGeo,tailSkin.geometry]) tint(geo,deep,mid,light);
        tint(wingGeo,wing,silk,'#fff6ed');
        egg.visible=level===0; grown.visible=!egg.visible;
        crown.visible=level===5;
        scarf.visible=ruby.visible=level>=4;
        pendant.scale.setScalar(level>=4?.247:.163);
        tuft.scale.setScalar(level===5?.536:1);
        for(const p of parts) {
          p.earring.visible=p.tip.visible=level>=4;
          p.horn.scale.setScalar([.52,.67,.9,1,1,.92][level]);
          p.arm.position.set(p.s*(level?.707:.784),level?1.102:1.254,level?.366:.578);
          p.arm.scale.setScalar(level?1:.834);
        }
        resize();
      }
      schedule();
    }
    const morselTime=1.84;
    function feed(char) {
      starts.sleep=-10;
      if(!queue.length) {
        label(char);
        feedStart=clock;
        // 从背面喂食时先回到正面，果子落点始终跟随当前口型。
        target=Math.round(angle/tau)*tau;
        wantedPitch=.153;
      }
      queue.push(char);
    }
    function react(action) {
      if(disposed) return;
      if(action==='talk' || action==='idle') {
        talking=action==='talk';
        if(talking) starts.sleep=-10;
      } else if(action==='left' || action==='right') {
        target+=(action==='left'?-1:1)*PI/4;
      } else if(action==='feed') {
        feed('');
      } else if(Object.hasOwn(starts,action)) {
        if(action==='sleep') {
          for(const key of Object.keys(starts)) starts[key]=-10;
          talking=false; queue.length=0;
        } else {
          starts.sleep=-10;
          if(['jump','dance','fly'].includes(action)) starts.jump=starts.dance=starts.fly=-10;
        }
        starts[action]=clock;
      } else return;
      activeUntil=clock+2.88;
      schedule();
    }
    function reward(char) {
      if(disposed) return;
      feed(String(char??''));
      schedule();
    }
    const landing=vec(0,0,0);
    function animate(dt) {
      const t=clock;
      const follow=1-Math.exp(-dt*(drag?23:9));
      angle+=(target-angle)*follow; pitch+=(wantedPitch-pitch)*follow;
      const focus=level===5?1.78:1.687;
      camera.position.set(10*sin(angle)*cos(pitch),focus+10*sin(pitch),10*cos(angle)*cos(pitch));
      camera.lookAt(0,focus,0);
      if(queue.length && t-feedStart>=morselTime) {
        queue.shift();
        if(queue.length) { label(queue[0]); feedStart=t; }
      }
      const bite=queue.length?t-feedStart:0;
      const run=pulse(bite,1.74,.6),stride=run*sin(23*bite);
      const spin=smooth((t-starts.spin)/1.37);
      const jumping=t-starts.jump, flying=t-starts.fly, dancing=t-starts.dance;
      const love=t-starts.love, evolve=t-starts.evolve;
      const nap=pulse(t-starts.sleep,4.6,.54);
      const hop=sin(PI*smooth((jumping-.118)/.763));
      const fly=pulse(flying,2.84,.58), dance=pulse(dancing,2.71,.31);
      const sway=dance*sin(dancing*9.6);
      const magicUp=pulse(evolve,2.12,.65);
      const lift=max(hop,fly*(.85+.15*sin(t*8)),.56*magicUp,.36*abs(sway));
      const joy=max(pulse(bite-1.09,.698,.15),pulse(jumping,.997,.21),pulse(love,1.71,.26),
        pulse(evolve,1.71,.35),dance*(.63+.37*sin(7*t)),fly*.47);
      const biteOpen=pulse(bite-.655,.59,.16);
      const chew=pulse(bite-1.14,.655,.138)*abs(sin((bite-1.14)*17));
      const speech=talking ? clamp(.43+.34*sin(t*17)+.231*sin(t*26.3)) : 0;
      const open=bite ? biteOpen : max(speech,.93*joy);
      smile(open);
      const blink=max(nap,1-abs(t%3.87-3.58)*8.6,joy>.78?1:0);
      const squash=.102*sin(PI*smooth(jumping/.146))+.092*sin(PI*smooth((jumping-.83)/.262))
        +nap*(.115+.019*sin(t*3))+.042*abs(sway);
      const breath=.013*sin(t*2.83);
      const growth=[1.025,1.029,1.019,1,1,.967][level];
      const x=.029*sin(t*1.52)+.253*sway+.409*fly*sin(t*3.1)-run*min(.98,halfWidth*.27);
      dragon.scale.set(growth*(1+squash*.59),growth*(1-squash+breath),growth);
      dragon.position.set(x,.075+lift*(level===5?.425:.537)+.09*abs(stride),.21*run);
      dragon.rotation.set(-.062*hop,.087*sin(t*1.446)+.277*sway-.32*run+tau*spin,.023*sin(t*2)+.115*sway+.077*hop+.04*stride);
      shadow.position.x=x*.8;
      shadow.scale.setScalar(1-lift*.326);
      shade.opacity=.73-.36*lift;
      const watching=pulse(bite,.983,.3);
      head.rotation.set(-.099+.053*sin(t*1.714)+.247*nap+.216*watching+.026*speech,
        .143*sin(t*1.126)-.269*watching+.058*speech,.058*cos(t*1.596)+.188*nap-.125*sway);
      head.position.y=2.24-.114*nap-.037*chew+.027*speech;
      head.scale.set(1+chew*.046,1-chew*.038,1);
      muzzle.scale.y=.342+.02*open;
      tail.rotation.set(0,.235*sin(t*2.412),.083*sin(t*3.257));
      tailStar.rotation.z=.2*sin(4*t);
      tuft.rotation.x=.11*sin(4.93*t);
      crown.rotation.z=.038*sin(t*3.1);
      pendant.rotation.z=.139*sin(t*3.91);
      for(const p of parts) {
        const {s,arm,eye,ear,lid,hinge,foot,brow}=p;
        const scale=max([0,0,.775,.96,1.015,1.13][level],.948*fly);
        hinge.visible=scale>.01;
        hinge.scale.setScalar(scale);
        hinge.rotation.set(0,s*(.214+.142*sin(t*4.467)+fly*.62*sin(t*17)),
          s*(.114*sin(t*4.47)+fly*.337*sin(t*17)+.079*joy));
        arm.rotation.z=s*((level?.284:.645)+.891*joy+.123*sin(t*3.93+s)+sway*.736);
        arm.rotation.x=-.241-.232*joy-.51*s*stride;
        foot.position.y=.32+.21*max(0,s*sway)+.093*fly+.24*max(0,s*stride);
        foot.rotation.x=.12*lift+.63*s*stride;
        ear.rotation.z=.074*sin(t*3.7+s)-.342*nap+.154*joy+.11*speech;
        brow.position.y=.068*speech+.063*joy;
        eye.visible=blink<.815;
        eye.scale.y=.389*(1-.93*blink);
        eye.position.x=.026*sin(t*1.71)-.032*watching;
        lid.visible=!eye.visible;
        lid.scale.y=nap>.54?-1:1;
      }
      for(let i=0;i<food;i++) blossoms[i].scale.setScalar(.91+.104*sin(t*3+i));
      apple.visible=bite>0 && bite<1.156;
      if(apple.visible) {
        const a=smooth((bite-.55)/.606);
        mouthAnchor.getWorldPosition(landing);
        apple.position.set(-min(1.48+.79*smooth(bite/.53),halfWidth-.655),
          1.224+.22*abs(sin(10*bite)),1.967).lerp(landing,a);
        apple.position.y+=.439*sin(a*PI);
        apple.scale.setScalar(smooth(bite/.162)*(1-smooth((bite-.766)/.39)));
        apple.quaternion.copy(camera.quaternion);
        apple.rotateZ(-.072*(1-a));
      }
      snores.forEach((obj,i)=>{
        obj.visible=nap>0;
        if(!obj.visible) return;
        const u=(t*.55+i/3)%1;
        obj.position.set(1.24+.576*u,2.47+1.246*u,.989);
        obj.scale.setScalar(nap*sin(PI*u)*(.435+.19*u));
      });
      // 爱心、跳跃、进化与咀嚼共用固定粒子池。
      const progress=min(love/1.918,evolve/2.127,jumping/1.07,dance?dancing/1.4%1:2,bite>1?bite-1:2);
      magic.visible=progress<1;
      if(magic.visible) sparks.forEach((spark,i)=>{
        const q=clamp((progress-.029*(i%7))*1.24);
        const r=sin(PI*q);
        const sx=i%2?-1:1;
        spark.position.set(sx*(.685+(1.161+.41*cos(i*5))*sin(2.09*q)),
          .6+q*(2.71+.628*cos(i*4))+sin(q*PI)*.848,1.37+.27*cos(i));
        spark.rotation.set(0,angle,i%3?i+q*3:.302*sin(t*5+i));
        spark.scale.setScalar(r*(i%3?.112:love<1.918?.219:.139));
      });
      for(const {s,butterfly,wings} of butterflies) {
        const bx=s*(min(3.152,halfWidth-.499)+.16*cos(t*1.97+s));
        butterfly.position.set(bx*cos(angle)-.829*sin(angle),2.21+.466*sin(t*1.51+s)+.084*sin(t*4),
          -bx*sin(angle)-.829*cos(angle));
        butterfly.quaternion.copy(camera.quaternion);
        butterfly.rotateZ(.34*sin(t*2+s));
        wings.forEach((wing,i)=>wing.rotation.y=sides[i]*(.69+.607*sin(t*14.88)));
      }
      for(let i=0;i<motes.count;i++) {
        const x=halfWidth*2*((i*.618034)%1-.5)+.065*sin(t+i);
        temp.position.set(x*cos(angle)-1.733*sin(angle),(i*.735+t*(i%3+1)*.066)%(halfHeight*2)-halfHeight+focus,
          -x*sin(angle)-1.733*cos(angle));
        temp.quaternion.copy(camera.quaternion); temp.scale.setScalar(.132+.093*sin(t*3+i));
        temp.updateMatrix(); motes.setMatrixAt(i,temp.matrix);
      }
      motes.instanceMatrix.needsUpdate=true;
    }

    // 不监听 click：触摸、键盘和单击互动仍由冒险页决定。
    const originalTouch=canvas.style.touchAction;
    canvas.style.touchAction='pan-y';
    function down(e) {
      if(e.button!==0 || drag) return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,a:target,p:wantedPitch};
      canvas.setPointerCapture?.(e.pointerId);
    }
    function move(e) {
      if(drag?.id!==e.pointerId) return;
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      if(dx*dx+dy*dy<25) return;
      target=drag.a-dx*5/max(260,canvas.clientWidth);
      wantedPitch=clamp(drag.p+dy*1.2/max(210,canvas.clientHeight),.041,.467);
      activeUntil=clock+.62;
      schedule();
    }
    function up(e) {
      if(drag?.id===e.pointerId) drag=null;
    }
    function stop() {
      if(pending!==null) cancelAnimationFrame(pending);
      pending=null; last=undefined;
    }
    function schedule() {
      if(!disposed && !document.hidden && !lost && inView && sized && pending===null)
        pending=requestAnimationFrame(frame);
    }
    function resize() {
      if(disposed) return;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      sized=!!(w && h);
      if(!sized) { stop(); return; }
      dpr=window.devicePixelRatio||1;
      const scale=min(2,dpr,Math.sqrt(1100000/(w*h)));
      const width=max(1,Math.round(w*scale)), height=max(1,Math.round(h*scale));
      if(canvas.width!==width || canvas.height!==height || sky.image.width===1) {
        renderer.setSize(width,height,false);
        skyDome(w/h);
      }
      halfHeight=max(level===5?2.916:2.8,2.476*h/w);
      halfWidth=halfHeight*w/h;
      camera.left=-halfWidth; camera.right=halfWidth;
      camera.top=halfHeight; camera.bottom=-halfHeight;
      camera.updateProjectionMatrix();
      schedule();
    }
    function frame(now) {
      pending=null;
      if(disposed || document.hidden || !inView || lost || !sized || canvas.isConnected===false) return;
      if(dpr!==(window.devicePixelRatio||1)) resize();
      const fps=queue.length || talking || clock<activeUntil || drag ? 60:30;
      if(last!==undefined && now-last<1000/fps-1) { schedule(); return; }
      const dt=last===undefined?0:min(.1,(now-last)/1000);
      last=now; clock+=dt;
      animate(dt);
      renderer.render(scene,camera);
      schedule();
    }
    const observer=window.ResizeObserver && new ResizeObserver(resize);
    const visibility=window.IntersectionObserver && new IntersectionObserver(([entry])=>{
      inView=entry.isIntersecting;
      if(inView) schedule(); else stop();
    });
    function visible() { if(document.hidden) stop(); else resize(); }
    function contextLost(e) { e.preventDefault(); lost=true; stop(); }
    function restored() { lost=false; resize(); }
    const events={pointerdown:down,pointermove:move,pointerup:up,pointercancel:up,lostpointercapture:up,
      webglcontextlost:contextLost,webglcontextrestored:restored};
    function destroy() {
      if(disposed) return;
      disposed=true; stop();
      observer?.disconnect(); visibility?.disconnect();
      window.removeEventListener('resize',resize);
      document.removeEventListener('visibilitychange',visible);
      for(const [event,fn] of Object.entries(events)) canvas.removeEventListener(event,fn);
      canvas.style.touchAction=originalTouch;
      queue.length=0;
      for(const resource of resources) resource.dispose();
      resources.clear();
      renderer.dispose();
    }
    for(const [event,fn] of Object.entries(events)) canvas.addEventListener(event,fn);
    window.addEventListener('resize',resize);
    document.addEventListener('visibilitychange',visible);
    observer?.observe(canvas); visibility?.observe(canvas);
    update({level:0});
    return {update,reward,react,destroy};
  };
})();
