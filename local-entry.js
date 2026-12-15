// file: 的授权可能在关闭标签后失效。语音版的所有页面都使用同一个固定的本机站点。
(() => {
  'use strict';
  const origin = 'http://127.0.0.1:18765';
  const keys = ['shizi-mastered-v1','hanzikid-voxel-game-v1','hanzikid-magic-maze-v1',
    'hanzikid-adventure-pet-v1','hanzikid-adventure-build-v1'];
  const marker = 'hanzikid-local-site-v1';
  const pages = ['index.html','game.html','adventure.html'];
  function destination(page,query) {
    const url = new URL(pages.includes(page) ? page : 'game.html',origin);
    url.search = query || '';
    return url.href;
  }
  const transfer = document.currentScript.dataset.progress;
  if (location.origin===origin && location.pathname==='/import-progress' && transfer) {
    const {page,query,values} = JSON.parse(transfer);
    try {
      for (const key of keys) {
        if (typeof values[key]==='string' && localStorage.getItem(key)===null)
          localStorage.setItem(key,values[key]);
      }
    } catch { /* 旧存档仍保留在 file: 页面。 */ }
    location.replace(destination(page,query));
    return;
  }
  if (location.protocol!=='file:') return;
  const page=location.pathname.split('/').pop(), query=location.search;
  const values={};
  try {
    if (!localStorage.getItem(marker)) {
      for (const key of keys) {
        const value=localStorage.getItem(key);
        if (value!==null) values[key]=value;
      }
    }
  } catch { /* 隐私模式下可能无法访问存档。 */ }
  let attempts=0;
  async function enter() {
    try {
      const res=await fetch(origin+'/health',{cache:'no-store',credentials:'omit',redirect:'error',
        signal:AbortSignal.timeout(1800)});
      if (!res.ok) throw new Error('not ready');
      const health=await res.json();
      if (!health.game || health.engine!=='HanziKid-SenseVoice') return;
      if (!Object.keys(values).length) return location.replace(destination(page,query));
      const form=document.createElement('form'), field=document.createElement('input');
      form.method='post';
      form.action=origin+'/import-progress';
      field.type='hidden'; field.name='progress';
      field.value=JSON.stringify({page,query,values});
      form.append(field);
      document.documentElement.append(form);
      form.submit();
      try { localStorage.setItem(marker,'1'); } catch { /* 重复迁移也不会覆盖新进度。 */ }
    } catch {
      // 登录后 Windows 可能晚几秒启动后台服务。保持本地入口，恢复后再转到同一页。
      if (!attempts && document.readyState!=='loading')
        window.HanziTalk?.message('正在连接豆豆的本机语音服务…');
      attempts++;
      setTimeout(enter,attempts<8?1500:10000);
    }
  }
  enter();
})();
