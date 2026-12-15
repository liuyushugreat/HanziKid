// 开发时更新配音后执行 node make-echo-refs.js（需要 ffmpeg）。只提取项目自带的标准音。
'use strict';
const {execFileSync}=require('node:child_process');
const {writeFileSync}=require('node:fs');
global.window={};
require('./lesson-voice.js');
require('./echo-score.js');
const pcm=execFileSync('ffmpeg',['-loglevel','error','-i','lesson-voice.mp3','-ar','16000','-ac','1','-f','f32le','-'],{maxBuffer:64*1024*1024});
const audio=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4);
const refs={};
for(const [key,[a,b]] of Object.entries({...window.lessonReadings,...window.lessonSentences})){
  const frames=window.EchoScore.features(audio.subarray(Math.round(a*16000),Math.round(b*16000)),16000);
  if(frames.length<4)throw new Error(`缺少参考音：${key}`);
  refs[key]=Buffer.from(frames.flatMap(frame=>[frame.pitch,...frame.vector])).toString('base64');
}
writeFileSync('echo-refs.js',`// 由 make-echo-refs.js 从 lesson-voice.mp3 生成。\nwindow.echoRefs=${JSON.stringify(refs,null,1)};\n`);
console.log(Object.keys(refs).length,'个参考音');
