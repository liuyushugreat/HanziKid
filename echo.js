// 录音只用于本次本地比对；退出、切后台和录完时释放麦克风。
'use strict';
window.createEcho=function({onChange=()=>{},audible=()=>true,onGrade=()=>{}}={}) {
  const panel=document.createElement('dialog');
  panel.id='echo';
  panel.setAttribute('aria-label','魔法跟读');
  panel.innerHTML=`
    <button class="echo-close" aria-label="返回，不提交本次跟读">×</button>
    <div class="echo-badge">✦ 魔法跟读 ✦</div>
    <div class="echo-words"></div>
    <div class="echo-status" role="status"></div>
    <div class="echo-level"><i></i></div>
    <div class="echo-controls">
      <button class="echo-retry">再听一遍</button>
      <button class="echo-action">我读完了</button>
    </div>
    <small></small>`;
  document.body.append(panel);
  const $=s=>panel.querySelector('.echo-'+s);
  const retry=$('retry'),action=$('action'),bar=$('level').firstChild;
  const players=new Map();
  let attempt,finish,context,stream,stopCapture,stopAudio,narrating=false,verdict=null;
  const busy=()=>panel.open||narrating;
  function status(phase,message){
    panel.dataset.phase=phase;
    $('status').textContent=message;
    bar.style.width='0%';
    action.hidden=phase!=='listen' && phase!=='retry';
    retry.hidden=phase!=='listen';
    action.textContent=phase==='listen'?'我读完了':'再试一次';
  }
  function release(){
    stopCapture?.();
    stream?.getTracks().forEach(t=>t.stop());
    stream=null;
  }
  function cancel(){
    attempt?.abort();
    attempt=null;
    stopAudio?.();
    release();
    context?.close().catch(()=>{});
    context=null;
  }
  function close(value){
    cancel();
    panel.close();
    onChange(false);
    finish(value);
  }
  $('close').onclick=()=>close(verdict);
  panel.oncancel=e=>{e.preventDefault();close(verdict);};
  function interrupt(){
    if(!panel.open){stopAudio?.();return;}
    if(verdict!==null)return close(verdict);
    cancel();
    status('retry','已暂停，请重新跟读');
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();});
  window.addEventListener('pagehide',interrupt);

  function clip(file,times){
    if(document.hidden || !audible() || !times)return Promise.resolve();
    if(!players.has(file))players.set(file,new Audio(file+'.mp3'));
    const audio=players.get(file),[from,to]=times;
    return new Promise(resolve=>{
      const end=()=>{
        if(stopAudio!==end)return;
        clearTimeout(limit);
        clearInterval(watch);
        audio.pause();
        audio.onloadedmetadata=audio.onerror=audio.onended=null;
        stopAudio=null;
        resolve();
      };
      stopAudio=end;
      const limit=setTimeout(end,(to-from)*1000+3500);
      const watch=setInterval(()=>{
        if(!audio.paused && !audio.seeking && audio.currentTime>=to)end();
      },22);
      const start=()=>{
        audio.currentTime=from;
        audio.play().catch(end);
      };
      audio.onerror=audio.onended=end;
      if(audio.error)end();
      else if(audio.readyState)start();
      else audio.onloadedmetadata=start;
    });
  }
  const say=key=>clip('echo-voice',window.echoVoiceClips[key]);
  async function announce(key){
    if(busy())return;
    narrating=true;
    onChange(true);
    await Promise.all([say(key),new Promise(resolve=>setTimeout(resolve,1500))]);
    narrating=false;
    onChange(false);
  }

  // ScriptProcessor 也能在直接双击打开的 file:// 页面中工作，无需下载录音脚本。
  function record(single,limit){
    const input=context.createMediaStreamSource(stream);
    const processor=context.createScriptProcessor(2048,1,1);
    const rate=context.sampleRate;
    const samples=new Float32Array(Math.ceil(rate*limit));
    let length=0,lastVoice=0,voiced=0;
    stream.getAudioTracks()[0].enabled=true;
    return new Promise(resolve=>{
      const timeout=setTimeout(()=>stopCapture?.(),limit*1000+500);
      stopCapture=()=>{
        stopCapture=null;
        clearTimeout(timeout);
        processor.onaudioprocess=null;
        input.disconnect();
        processor.disconnect();
        resolve({rate,samples:samples.subarray(0,length)});
      };
      processor.onaudioprocess=e=>{
        const data=e.inputBuffer.getChannelData(0).subarray(0,samples.length-length);
        samples.set(data,length);
        length+=data.length;
        let sum=0;
        for(const v of data)sum+=v*v;
        const rms=Math.sqrt(sum/data.length);
        bar.style.width=`${Math.min(100,rms*1100)}%`;
        if(rms>.007){lastVoice=length;voiced+=data.length;}
        if(length>=samples.length || (voiced>rate*.11 && length-lastVoice>rate*(single?1.05:1.45)))stopCapture();
      };
      input.connect(processor);
      processor.connect(context.destination);
    });
  }

  // 只连接当前电脑，不将音频交给系统在线听写或聊天模型。
  const endpoint='http://127.0.0.1:18765';
  async function available(signal){
    if(location.protocol!=='file:' && location.origin!==endpoint)return false;
    try{
      const res=await fetch(endpoint+'/health',{signal:AbortSignal.any([signal,AbortSignal.timeout(1500)]),
        credentials:'omit',redirect:'error',cache:'no-store'});
      return res.ok && (await res.json()).engine==='HanziKid-SenseVoice';
    }catch{return false;}
  }
  // “j，i，ā，家”只送最后一段给转写器。留出辅音和尾音，未停顿时保留整段。
  function lastSound(samples,rate){
    const hop=Math.round(rate*.02);
    let end=0,quiet=0;
    for(let i=samples.length-hop;i>=0;i-=hop){
      let energy=0;
      for(let j=i;j<i+hop;j++)energy+=samples[j]**2;
      if(energy>hop*.006**2){
        if(!end)end=i+hop;
        quiet=0;
      }else if(end && ++quiet>=9 && end-i>rate*.32){
        return samples.subarray(i,Math.min(samples.length,end+6*hop));
      }
    }
    return samples;
  }
  async function recognize(samples,rate,signal){
    const pcm=new Int16Array(Math.floor(samples.length*16000/rate));
    for(let i=0;i<pcm.length;i++){
      const pos=i*rate/16000,lo=Math.floor(pos),f=pos-lo;
      const v=samples[lo]*(1-f)+(samples[lo+1]??samples[lo])*f;
      pcm[i]=Math.round(Math.min(1,Math.max(-1,v))*32767);
    }
    const res=await fetch(endpoint+'/recognize/zh',{method:'POST',body:pcm,
      headers:{'Content-Type':'application/octet-stream'},credentials:'omit',redirect:'error',
      signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])});
    if(!res.ok)throw new Error('model');
    return res.json();
  }
  async function run(item,maze){
    cancel();
    verdict=null;
    const token=attempt=new AbortController();
    const single=!!item.char;
    const key=single?item.pinyin:item.text;
    const current=()=>attempt===token;
    const threshold=window.EchoScore.threshold(maze);
    const describe=mode=>{
      panel.querySelector('small').textContent=`${threshold} 分过关 · ${mode} · 录音不保存`;
    };
    describe('本机比对');
    const modelReady=available(token.signal).then(ready=>{
      if(current())describe(ready?'本机 SenseVoice + 声音比对':'仅本机声音比对');
      return ready;
    });
    status('demo',item.blind?'自己试着读一读！':'小朋友，跟我读！');
    try {
      context=new AudioContext();
      context.resume().catch(()=>{});
      const permission=navigator.mediaDevices?.getUserMedia({
        audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false
      }).then(media=>{
        if(!current()){media.getTracks().forEach(t=>t.stop());return;}
        stream=media;
        stream.getAudioTracks()[0].enabled=false;
      }).catch(()=>{});
      if(!item.blind){
        await say('follow');
        if(!current())return;
        if(single){
          const [start,,phrase]=window.snakeVoiceClips[key];
          await clip('snake-voice',[start,phrase-.07]);
        }else await clip('lesson-voice',window.lessonSentences[key]);
      }
      if(!current())return;
      status('waiting','请允许浏览器使用麦克风');
      await permission;
      if(!current())return;
      if(!stream||stream.getAudioTracks()[0].readyState!=='live'||context.state!=='running')
        throw new Error('mic');
      status('listen',single?'轮到你啦！读出最后的字音':'轮到你啦！读完整句话');
      const {samples,rate}=await record(single,single?7:Math.max(12,item.chars.length*1.5));
      if(!current())return;
      const disconnected=stream.getAudioTracks()[0].readyState!=='live';
      release();
      if(disconnected)throw new Error('mic');
      status('scoring','正在听你的读音…');
      const acoustic=window.EchoScore.score(samples,rate,key,single);
      const ready=await modelReady;
      if(!current())return;
      const heard=acoustic!==null && ready
        ? await recognize(single?lastSound(samples,rate):samples,rate,token.signal) : null;
      if(!current())return;
      const score=window.EchoScore.combine(acoustic,item,heard);
      if(score===null){
        status('quiet','没听清，不算错哦！');
        await say('quiet');
        if(current())status('retry','靠近麦克风，再读一次吧！');
        return;
      }
      const ok=score>=threshold;
      onGrade(item,ok,heard);
      // 结果已经判定，播放反馈时按返回也不能撤销本次迷宫失误。
      if(maze)verdict=ok;
      status(ok?'pass':'miss',`${score} 分 · ${ok?(maze?'好棒好棒！':'真棒，继续学习吧！'):(maze?'读错了啦，科秒！':'拼错啦，科秒，再读一遍。')}`);
      bar.style.width=`${score}%`;
      await say(maze?(ok?'mazePass':'mazeMiss'):(ok?'pass':'miss'));
      if(!current())return;
      if(ok||maze||item.blind)close(ok);
      else status('retry',`${score} 分 · 再读一遍吧！`);
    } catch(error) {
      if(!current())return;
      release();
      const missing=error.message==='mic'||!context;
      const message=missing?'请打开麦克风，允许浏览器录音后重试':'比对中断，不算错。请检查本机语音服务后重试。';
      status('error',message);
      if(missing)await say('mic');
      if(current())status('retry',message);
    }
  }
  // 自由说话也共用跟读的录音器和中断流程，不将愿望当成跟读成绩。
  function listen(prompt){
    if(busy()||document.hidden)return Promise.resolve(null);
    verdict=null;
    panel.classList.remove('echo-single');
    panel.querySelector('.echo-badge').textContent='✦ 说给我听 ✦';
    retry.textContent='重新说';
    $('words').textContent=prompt;
    panel.querySelector('small').textContent='只在本机听写 · 不保存录音';
    panel.showModal();
    onChange(true);
    async function capture(){
      cancel();
      const token=attempt=new AbortController();
      status('waiting','请允许使用麦克风');
      let message='请打开麦克风，允许浏览器录音后重试';
      try{
        context=new AudioContext();
        context.resume().catch(()=>{});
        if(!await available(token.signal)){
          message='请先双击「启动语音版.cmd」，也可以返回打字。';
          throw new Error();
        }
        if(attempt!==token)return;
        const media=await navigator.mediaDevices.getUserMedia({
          audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false
        });
        if(attempt!==token){media.getTracks().forEach(t=>t.stop());return;}
        stream=media;
        if(context.state!=='running')throw new Error();
        status('listen','我在听啦！');
        action.textContent='我说完了';
        const {samples,rate}=await record(false,10);
        if(attempt!==token)return;
        release();
        status('scoring','正在听写…');
        message='没听清，再说一次吧！';
        if(samples.length<rate*.15 || !samples.some(v=>Math.abs(v)>.012))throw new Error();
        const result=await recognize(samples,rate,token.signal);
        if(attempt!==token)return;
        if(!result.han)throw new Error();
        close(result.text.slice(0,100));
      }catch{
        if(attempt!==token)return;
        cancel();
        status('retry',message);
      }
    }
    retry.onclick=capture;
    action.onclick=()=>stopCapture?stopCapture():capture();
    return new Promise(resolve=>{finish=resolve;capture();});
  }
  function check(item,maze=false){
    if(busy()||document.hidden)return Promise.resolve(null);
    panel.querySelector('.echo-badge').textContent=item.blind?'✦ 自己读一读 ✦':'✦ 魔法跟读 ✦';
    const chars=item.char?[item.char]:item.chars,pys=item.char?[item.pinyin]:item.pinyin;
    $('words').replaceChildren(...chars.map((ch,i)=>{
      const word=document.createElement('b'),py=document.createElement('span');
      py.textContent=item.blind?'':pys[i];
      word.append(py,ch);
      return word;
    }));
    panel.classList.toggle('echo-single',!!item.char);
    panel.showModal();
    onChange(true);
    retry.textContent=item.blind?'重新录音':'再听一遍';
    retry.onclick=()=>run(item,maze);
    action.onclick=()=>stopCapture?stopCapture():run(item,maze);
    return new Promise(resolve=>{finish=resolve;run(item,maze);});
  }
  return {check,busy,announce,listen};
};
