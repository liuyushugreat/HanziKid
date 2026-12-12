// 小型体素装配台。把每个面的顶点绕飞车旋转、透视投影，按深度从远到近绘制。
window.drawRocket = function (ctx, width, height, parts, palette, yaw, time, lift, reduced) {
  const unit = Math.min(height*.096,width*.153);
  const cx = width/2, cy = height*.495;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const bob = reduced ? 0 : Math.sin(time*2.6)*.055;
  const faces = [];

  // 发射台的同心光环
  ctx.save();
  ctx.translate(cx,cy+unit*2.16);
  for (const [size,offset,fill,line] of [
    [3,.13,'#101a59','#151139'],[3,0,'#263575','#5feaff'],
    [2.6,0,'#243175','#6678f0'],[1.85,0,'#19355d','#4cfde3']
  ]) {
    ctx.beginPath();
    ctx.ellipse(0,unit*offset,unit*size,unit*size*.162,0,0,2*Math.PI);
    ctx.fillStyle=fill;
    ctx.fill();
    ctx.strokeStyle=line;
    ctx.lineWidth=unit*.04;
    ctx.stroke();
  }
  ctx.restore();

  function vertex(x,y,z) {
    const depth = z*cos-x*sin;
    const d = depth*.99+y*.14;
    const scale = unit*14/(14-d);
    return [cx+(x*cos+z*sin)*scale,cy-(y*.99-depth*.14+bob+lift)*scale,d];
  }
  function box(x,y,z,w,h,d,paint,label='',ghost=false) {
    const points = [];
    for (const k of [1,-1]) for (const j of [1,-1]) for (const i of [-1,1]) {
      points.push(vertex(x+i*w/2,y+j*h/2,z+k*d/2));
    }
    const sides = [[0,1,3,2],[5,4,6,7],[4,0,2,6],[1,5,7,3],[4,5,1,0],[2,3,7,6]];
    sides.forEach((indices,side)=>{
      const pts=indices.map(i=>points[i]);
      const [a,b,c]=pts;
      if ((b[0]-a[0])*(c[1]-a[1]) <= (c[0]-a[0])*(b[1]-a[1])) return;
      const depth=pts.reduce((sum,p)=>sum+p[2],0)/4;
      faces.push({pts,depth,side,paint,ghost,label:side<2?label:''});
    });
  }

  // 中央机身、两个侧翼，共五个各自独立的汉字舱位。
  const slots=[[0,-1.04],[-1.02,-1.04],[1.02,-1.04],[0,-.02],[0,1]];
  for (const [i,[x,y]] of slots.entries()) {
    const part = parts[i];
    const ghost = !part;
    box(x,y,0,.99,.99,1,ghost?'#1459a8':palette[part.id],ghost?'+':part.char,ghost);
  }
  const white='#fffce8', red='#ff483e', dark='#21194c';
  box(0,1.59,0,1.08,.18,1.06,white);
  box(0,1.82,0,.88,.31,.88,red);
  box(0,2.07,0,.55,.21,.55,'#ff7745');
  box(0,2.26,0,.25,.21,.25,'#ffe875');
  for (const side of [-1,1]) {
    box(side*1.02,-.44,0,.88,.18,.94,white);
    box(side*1.02,-.2,0,.6,.32,.65,red);
    box(side*1.02,.05,0,.28,.19,.3,'#ffd347');
    box(side*1.66,-1.27,0,.27,.72,.65,red);
    box(side*1.92,-1.5,0,.26,.30,.65,'#ff9941');
    box(side*1.02,-1.67,0,.81,.25,.8,dark);
    box(side*1.02,-1.85,0,.58,.13,.64,'#64ffff');
    if (lift>0) box(side*1.02,-2.45,0,.4,1+.28*Math.sin(time*31),.48,'#fff15e');
  }
  box(0,-1.72,0,.92,.36,.95,white);
  box(0,-1.96,0,.72,.15,.74,'#ffb328');

  faces.sort((a,b)=>a.depth-b.depth);
  for (const {pts,side,paint,label,ghost} of faces) {
    ctx.save();
    ctx.beginPath();
    pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();
    ctx.fillStyle=paint;
    ctx.globalAlpha=ghost?.77:1;
    ctx.fill();
    if (side>=2) {
      ctx.fillStyle=side===4?'#ffffff60':'#120f5370';
      ctx.fill();
    }
    ctx.strokeStyle=ghost?'#a0ffff':dark;
    ctx.lineWidth=Math.max(1,unit*.028);
    if (ghost) ctx.setLineDash([unit*.085,unit*.04]);
    ctx.stroke();
    if (label) {
      const [a,b,c,d]=pts;
      ctx.transform(b[0]-a[0],b[1]-a[1],d[0]-a[0],d[1]-a[1],(a[0]+b[0]+c[0]+d[0])/4,(a[1]+b[1]+c[1]+d[1])/4);
      ctx.scale(.01,.01);
      ctx.strokeStyle='#ffffff99';
      ctx.lineWidth=4;
      ctx.strokeRect(-44,-44,88,88);
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      ctx.font='900 72px "Microsoft YaHei",sans-serif';
      ctx.fillStyle=ghost?'#dcfdff':dark;
      ctx.fillText(label,0,4);
    }
    ctx.restore();
  }
};
