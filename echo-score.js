// 本地跟读相似度（不是语音识别置信度）。参考音与麦克风使用同一套特征。
'use strict';
window.EchoScore=(()=>{
  const rate=16000,N=512,hop=240,bands=24,order=12;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const table=(length,f)=>Float64Array.from({length},(_,i)=>f(i));
  const cos=table(N,k=>Math.cos(2*Math.PI*k/N)),sin=table(N,k=>Math.sin(2*Math.PI*k/N));
  const dct=Array.from({length:order},(_,k)=>table(bands,b=>Math.cos(Math.PI*(b+.5)*(k+1)/bands)));
  const edges=table(bands+2,k=>700*((1+7000/700)**(k/(bands+1))-1)*N/rate);
  function spectrum(re,im) {
    im.fill(0);
    for(let i=1,j=0;i<N;i++){
      let bit=N>>1;
      while(j&bit){j^=bit;bit>>=1;}
      j^=bit;
      if(i<j){const t=re[i];re[i]=re[j];re[j]=t;}
    }
    for(let n=2;n<=N;n*=2) for(let p=0;p<N;p+=n) for(let j=p;j<p+n/2;j++){
      const k=(j-p)*N/n,r=j+n/2;
      const x=re[r]*cos[k]+im[r]*sin[k],y=im[r]*cos[k]-re[r]*sin[k];
      re[r]=re[j]-x;im[r]=im[j]-y;re[j]+=x;im[j]+=y;
    }
    for(let k=0;k<=N/2;k++)re[k]=re[k]**2+im[k]**2;
  }
  // 在有效人声频率范围寻找第一个足够强的周期，不比较说话人音高的绝对值。
  function pitch(samples,p) {
    let best=.46,lag=0;
    for(let d=31;d<190;d++){
      let xx=0,yy=0,xy=0;
      for(let i=0;i<N-d;i+=2){
        const a=samples[p+i],b=samples[p+i+d];
        xx+=a*a;yy+=b*b;xy+=a*b;
      }
      const v=xy/Math.sqrt(xx*yy+1e-15)-d*.00065;
      if(v>best){best=v;lag=d;}
    }
    return lag ? Math.round(12*Math.log2(rate/lag)) : 0;
  }
  function features(samples,sampleRate,warp=1,pitches=[]) {
    const stride=sampleRate/rate;
    // 非整数采样间隔（如 44.1 kHz）用线性插值，避免直接取整引入额外高频。
    const x=stride===1?samples:table(Math.floor(samples.length/stride),i=>{
      const p=i*stride,j=Math.floor(p);
      return samples[j]+(p-j)*((samples[j+1]??samples[j])-samples[j]);
    });
    const energies=[];
    for(let p=0;p+N<=x.length;p+=hop){
      let sum=0;
      for(let i=p;i<p+N;i++)sum+=x[i]*x[i];
      energies.push(Math.sqrt(sum/N));
    }
    const max=Math.max(0,...energies),frames=[];
    if(max<.003) return frames;
    const re=new Float64Array(N),im=new Float64Array(N),mel=new Float64Array(bands);
    for(let t=0;t<energies.length;t++){
      if(energies[t]<Math.max(.001,max*.056)) continue;
      const p=t*hop;
      for(let i=0;i<N;i++)re[i]=(x[p+i]-.96*(x[p+i-1]||0))*(.5-.5*cos[i]);
      spectrum(re,im);
      for(let j=0;j<bands;j++){
        const lo=edges[j]*warp,mid=edges[j+1]*warp,hi=edges[j+2]*warp;
        let power=0;
        for(let k=Math.ceil(lo);k<hi&&k<=N/2;k++)
          power+=re[k]*Math.min((k-lo)/(mid-lo),(hi-k)/(hi-mid));
        mel[j]=Math.log(power+energies[t]**2*.02);
      }
      const vector=new Int8Array(order);
      for(let k=0;k<order;k++){
        let value=0;
        for(let j=0;j<bands;j++)value+=mel[j]*dct[k][j];
        vector[k]=clamp(Math.round(value*2),-127,127);
      }
      // 同一段录音的各个频带缩放共用基频，缓存只在本次比对中有效。
      if(pitches[t]===undefined)pitches[t]=pitch(x,p);
      frames.push({t,vector,pitch:pitches[t]});
    }
    return frames;
  }
  const cache=new Map();
  function unpack(key) {
    if(cache.has(key))return cache.get(key);
    const raw=atob(window.echoRefs[key]),data=Int8Array.from(raw,c=>c.charCodeAt(0)),frames=[];
    for(let i=0;i<data.length;i+=order+1)
      frames.push({pitch:data[i],vector:data.subarray(i+1,i+order+1)});
    cache.set(key,frames);
    return frames;
  }
  function distance(a,b) {
    let total=0;
    for(let i=0;i<order;i++){
      const d=a.vector[i]-b.vector[i];
      total+=d*d*(i===0 ? .35 : 1);
    }
    return Math.sqrt(total/order)+(!!a.pitch!==!!b.pitch?3:0);
  }
  // 动态时间规整：容许语速差异，整句必须覆盖首尾；单字只取拼读的最后一个音节。
  function align(ref,input,single) {
    const n=ref.length,m=input.length;
    if(single ? m<n*.42 : m<n*.68 || m>n*2.65)return Infinity;
    const prev=new Float64Array(m+1),row=new Float64Array(m+1);
    prev.fill(Infinity);prev[0]=0;
    // 拼读已在停顿处切分，不再免费跳过声母。整句限制相对进度差，
    // 避免把缺失的半句全匹配到录音的最后一帧。
    const margin=single?m:Math.ceil(m*.16);
    for(let i=1;i<=n;i++){
      row.fill(Infinity);
      const lo=Math.max(1,Math.ceil(i*m/n-margin)),hi=Math.min(m,Math.floor(i*m/n+margin));
      for(let j=lo;j<=hi;j++){
        const cost=distance(ref[i-1],input[j-1]);
        row[j]=Math.min(prev[j-1]+2*cost,prev[j]+cost+4,row[j-1]+cost+4);
      }
      prev.set(row);
    }
    return prev[m]/(n+m);
  }
  function contour(frames) {
    const voiced=frames.map(f=>f.pitch).filter(Boolean);
    if(voiced.length<4)return null;
    const median=a=>a.sort((x,y)=>x-y)[a.length>>1];
    const bins=Array.from({length:4},(_,i)=>median(voiced.slice(Math.floor(i*voiced.length/4),Math.floor((i+1)*voiced.length/4))));
    const center=median([...bins]);
    return bins.map(v=>clamp(v-center,-7,7));
  }
  function score(samples,sampleRate,key,single) {
    const ref=unpack(key),pitches=[];
    let best=Infinity,closest;
    for(const warp of [1,1.12,.9]){
      let frames=features(samples,sampleRate,warp,pitches);
      if(single){
        let start=Math.max(0,frames.length-Math.ceil(ref.length*1.6));
        for(let i=frames.length-1;i>start;i--){
          if(frames[i].t-frames[i-1].t>7){start=i;break;}
        }
        frames=frames.slice(start);
      }
      if(frames.filter(f=>f.pitch).length<(single?3:4))return null;
      let cost=align(ref,frames,single);
      if(single) {
        const a=contour(ref),b=contour(frames);
        if(a && b)cost+=Math.min(4,a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)*.3);
      }else if(Number.isFinite(cost)){
        // 整句均值会掩盖漏读开头或结尾；另比对两端，各允许一定局部语速差。
        const n=Math.ceil(ref.length*.15),m=Math.ceil(frames.length*.15);
        const start=align(ref.slice(0,n),frames.slice(0,m),true);
        const end=align(ref.slice(-n),frames.slice(-m),true);
        cost=Math.max(cost,.85*start,.85*end);
      }
      if(cost<best){best=cost;closest=frames;}
    }
    if(single && closest && best>2){
      // 同音不同调也有单独模板。更像另一种读音时，不能仅因韵母相近给高分。
      let other=Infinity;
      for(const py of Object.keys(window.lessonReadings)){
        if(py!==key)other=Math.min(other,align(unpack(py),closest,true));
      }
      // 相近时留出容差；只有另一模板的距离不到目标的一半时才追加扣分。
      const excess=Math.max(0,best-other-2);
      best+=1.55*excess+Math.max(0,excess-other);
    }
    return clamp(Math.round(100-Math.max(0,best-3)*(single?1.65:2.15)),0,100);
  }
  // 识别模型可能把「家」写成「加」；比较读音而不是要求听写字形完全相同。
  // 单字允许先读声母和韵母，整句对齐则将漏字、重复和错序都计入距离。
  const flat=py=>py.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g,'');
  function coverage(item,heard) {
    const chars=item.char?[item.char]:item.chars,py=item.char?[item.pinyin]:item.pinyin;
    const text=Array.from(heard.han),spoken=heard.pinyin;
    if(!text.length || text.length!==spoken.length)return null;
    function cost(i,j){
      if(chars[i]===text[j] || py[i]===spoken[j])return 0;
      return flat(py[i])===flat(spoken[j]) ? .4 : 1;
    }
    if(item.char)return 1-cost(0,text.length-1);
    let row=Array.from({length:text.length+1},(_,i)=>i);
    for(let i=0;i<chars.length;i++){
      const next=[i+1];
      for(let j=0;j<text.length;j++)
        next.push(Math.min(row[j]+cost(i,j),row[j+1]+1,next[j]+1));
      row=next;
    }
    return 1-row.at(-1)/Math.max(chars.length,text.length);
  }
  function combine(acoustic,item,heard) {
    if(acoustic===null || !heard)return acoustic;
    const match=coverage(item,heard);
    // 极短音节识别易错，尤其是轻声。与标准录音高度吻合时优先信任声学证据。
    if(match===null || acoustic>=95)return acoustic;
    if(item.char && match<1){
      // 单音节转写不稳定，读音接近参考音时仍用声音比对，避免因模型选错字卡关。
      return Math.round(acoustic*.85+15*match);
    }
    // 内容和声学两部分均需有证据；模型只识别文本，不能用其置信度代替发音分。
    return Math.round(Math.min(match*100,acoustic+45,80*match+.2*acoustic));
  }
  return {features,score,coverage,combine,threshold:maze=>maze?80:90};
})();
