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
  function align(ref,input,single,limit=Infinity) {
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
      let min=Infinity;
      for(let j=lo;j<=hi;j++){
        const cost=distance(ref[i-1],input[j-1]);
        row[j]=Math.min(prev[j-1]+2*cost,prev[j]+cost+4,row[j-1]+cost+4);
        min=Math.min(min,row[j]);
      }
      // 后续路径只会增加代价；候选读音已经不可能胜出时可提前结束。
      if(min>=limit*(n+m))return Infinity;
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
  function syllableCost(key,variants,tone,limit=Infinity) {
    const ref=unpack(key),a=contour(ref);
    const penalty=a&&tone?Math.min(4,a.reduce((sum,v,i)=>sum+Math.abs(v-tone[i]),0)*.3):0;
    let best=limit-penalty;
    for(const frames of variants){
      if(best<=0)break;
      best=Math.min(best,align(ref,frames,true,best));
    }
    return best+penalty;
  }
  function sentenceCost(ref,frames) {
    const cost=align(ref,frames,false);
    if(!Number.isFinite(cost))return cost;
    const n=Math.ceil(ref.length*.15),m=Math.ceil(frames.length*.15);
    const start=align(ref.slice(0,n),frames.slice(0,m),true);
    const end=align(ref.slice(-n),frames.slice(-m),true);
    // 整句均值会掩盖漏读：分段再对齐，单个局部的偏差可容忍，多段不合则累加。
    let mismatch=0;
    for(let i=0;i<4;i++){
      const part=a=>a.slice(i*a.length/4,(i+1)*a.length/4);
      const local=align(part(ref),part(frames),true);
      mismatch+=Math.max(0,local-12);
    }
    return Math.max(cost,.85*start,.85*end)+mismatch/4;
  }
  function voice(samples,sampleRate,single,canShift=true) {
    const pitches=[],raw=features(samples,sampleRate,1,pitches);
    let start=0;
    if(single){
      // 在最后一次停顿处分开拼读，不能按目标字的时长截掉另一个字的声母。
      for(let i=raw.length-1;i>0;i--){
        if(raw[i].t-raw[i-1].t>7){start=i;break;}
      }
    }
    const frames=raw.slice(start);
    const voiced=frames.filter(f=>f.pitch).length;
    if(voiced<(single?3:4)){
      // 短促的浊音可能跨帧边界。平移半个帧移再独立检测一次，不拼凑两次的帧数。
      if(!voiced || !canShift)return null;
      return voice(samples.slice(Math.round(hop*sampleRate/rate/2)),sampleRate,single,false);
    }
    // 持续的单频声也有稳定基频，但没有可供比较的音色变化。
    if(!frames.some(f=>distance(f,frames[0])>1))return null;
    return [frames,...[1.12,.9].map(w=>features(samples,sampleRate,w,pitches).slice(start))];
  }
  function score(samples,sampleRate,key,single) {
    const variants=voice(samples,sampleRate,single);
    if(!variants)return null;
    const ref=unpack(key),frames=variants[0];
    if(!single){
      const best=Math.min(...variants.map(v=>sentenceCost(ref,v)));
      return clamp(Math.round(100-Math.max(0,best-3)*2.15),0,100);
    }
    // 部分示范（如「门」）不到 0.3 秒。给慢读的孩子至少一秒，
    // 仍比较整个音节和竞争读音，不截掉开头来凑答案。
    if(frames.length>Math.max(67,ref.length*2.65))return 0;
    // 目标和竞争音都在同一组频带缩放下比较声母、韵母和声调。
    const tone=contour(frames),best=syllableCost(key,variants,tone);
    if(!Number.isFinite(best))return 0;
    let other=best;
    if(best>1){
      for(const py of Object.keys(window.lessonReadings)){
        if(py!==key)other=syllableCost(py,variants,tone,other);
      }
    }
    // 比较相对优势：都不太像时不苛求，另一读音明显更吻合时才重扣。
    const margin=Math.max(0,best-other-1)/(other+2);
    return clamp(Math.round(100-Math.max(0,best-3)*1.65-60*margin),0,100);
  }
  const flat=py=>py.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g,'');
  // SenseVoice 有时把声母、韵母也写成汉字（如「鸡衣啊家」）。
  // 只接受可拼出本题音节的前缀，不能因为闲聊的最后一个字碰巧相同就通过。
  function spelling(py,prefix) {
    if(!prefix.length || prefix.length>3)return false;
    const target=flat(py),parts=prefix.map(flat);
    const initial=target.match(/^(?:[zcs]h|[bpmfdtnlgkhjqxrzcsyw])/u)?.[0];
    if(!initial)return false;
    const first=parts.shift();
    if(first!==initial && first!==initial+'i' && first!==initial+'o' && first!==initial+'e')return false;
    return initial+parts.join('').replace(/^yi/,'i').replace(/^wu/,'u')===target;
  }
  function answer(item,heard) {
    if(!heard || typeof heard.han!=='string' || !Array.isArray(heard.pinyin) ||
      heard.han.length!==heard.pinyin.length || heard.pinyin.some(p=>typeof p!=='string'||!p))return null;
    const target=item.char||Array.from(item.chars).join('');
    // 始终同步移动汉字和原转写拼音，既不按题目补字，也不从中间搜答案。
    let han='',pinyin=[];
    for(let i=0;i<heard.han.length;i++){
      const ch=heard.han[i];
      if('嗯呃唔'.includes(ch) && !target.includes(ch))continue;
      han+=ch;
      pinyin.push(heard.pinyin[i]);
    }
    const drop=n=>{han=han.slice(n);pinyin=pinyin.slice(n);};
    // 明确改口才重新起算，最后一次作答即使读错也必须保留。
    const correction=/不对|(?:说|读|念)错了?|错了|重来|重新(?:读|念)|再(?:来|读|念)一(?:遍|次)|不是[^是]{0,6}是/g;
    let restart=0;
    for(const m of han.matchAll(correction)){
      if(!target.includes(m[0]))restart=m.index+m[0].length;
    }
    drop(restart);
    const lead=/^(?:我知道[了啦]?|我会(?:读|念)[了啦]?|我来(?:读|念)|这个字(?:读|念|叫|是)|答案是|应该是|我觉得是|[哦噢啊])/;
    while(han && han!==target){
      const m=han.match(lead);
      if(!m || target.startsWith(m[0]))break;
      drop(m[0].length);
    }
    if(han.startsWith('是') && !target.startsWith('是') && han.length>1)drop(1);
    while(han && /[呀啊啦呢哦噢哟吧嘛呐哈吗了哇咯]$/.test(han)){
      // 即使前面有同音转写，也要保留课文本身的「来了」「找到啦」等尾字。
      if(han.length<=target.length && target.endsWith(han.at(-1)))break;
      han=han.slice(0,-1);
      pinyin.pop();
    }
    if(item.char && spelling(item.pinyin,pinyin.slice(0,-1)))drop(han.length-1);
    return {han,pinyin,text:han};
  }
  // 同音字如「家」「加」等价。保留单字取末音的接口，联合计分另核验前缀。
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
    if(!Number.isFinite(acoustic))return null;
    if(!heard)return acoustic;
    // 极短孤立音的听写缺乏上下文（如 wǒ 常被转成「过」）。仅限 VAD 确认的
    // 一次短发声，且音色、声调和与竞争音的差距都达标；长句或改口不能走此分支。
    if(item.char && heard.voice && heard.han?.length<=1 && heard.end-heard.start<=16000 &&
       acoustic>=93)return acoustic;
    const clean=answer(item,heard);
    if(!clean?.han)return null;
    const match=coverage(item,clean);
    if(item.char){
      if(clean.han.length!==1)return 0;
      if(match<1){
        // 轻微的平翘舌、前后鼻音或声调偏差，由声学证据共同决定。
        const near=py=>flat(py).replace(/^([zcs])h/,'$1').replace(/([aei]n)g$/,'$1');
        if(near(item.pinyin)===near(clean.pinyin[0]))return Math.round(.75*acoustic+18);
        return Math.round(.65*acoustic);
      }
    }else if(clean.han.length>item.chars.length){
      // 不允许一段闲聊包含正确句子就过关。
      return Math.round(.65*acoustic*match);
    }
    // 转写吻合可以鼓励发音尚不熟练的孩子，但不能单凭文字或高声学分过关。
    return Math.round(Math.min(match*100,acoustic+35,70*match+.3*acoustic));
  }
  return {features,score,coverage,combine,answer,threshold:maze=>70};
})();
