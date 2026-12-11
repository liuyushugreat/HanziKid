/* =====================================================================
 * 儿童识字 · 100句趣味汉字数据
 * 每个条目：t = 句子(含标点)，p = 与汉字一一对应的拼音(空格分隔，标点无拼音)
 * 轻声用无调号标出(如 de、le、men、zi)；多音字与"一/不"变调已按规范标注
 * ===================================================================== */
window.SENTENCE_GROUPS = [
  {
    name: "动物乐园",
    emoji: "🐼",
    items: [
      { t: "一二三四五，上山打老虎。", p: "yī èr sān sì wǔ shàng shān dǎ lǎo hǔ" },
      { t: "小兔子，白又白，两只耳朵竖起来。", p: "xiǎo tù zi bái yòu bái liǎng zhī ěr duo shù qǐ lái" },
      { t: "两只老虎跑得快，跑得快，真奇怪。", p: "liǎng zhī lǎo hǔ pǎo de kuài pǎo de kuài zhēn qí guài" },
      { t: "小猫喵喵叫，爱吃小鱼。", p: "xiǎo māo miāo miāo jiào ài chī xiǎo yú" },
      { t: "小狗汪汪叫，摇摇尾巴。", p: "xiǎo gǒu wāng wāng jiào yáo yáo wěi ba" },
      { t: "小鸭嘎嘎嘎，游到水里去。", p: "xiǎo yā gā gā gā yóu dào shuǐ lǐ qù" },
      { t: "小鸡叽叽叽，忙着啄米粒。", p: "xiǎo jī jī jī jī máng zhe zhuó mǐ lì" },
      { t: "小马哒哒哒，跑得真快。", p: "xiǎo mǎ dā dā dā pǎo de zhēn kuài" },
      { t: "小鸟飞飞飞，飞上蓝天。", p: "xiǎo niǎo fēi fēi fēi fēi shàng lán tiān" },
      { t: "小青蛙，呱呱呱，跳进池塘。", p: "xiǎo qīng wā guā guā guā tiào jìn chí táng" },
      { t: "鱼儿水里游，自由又自在。", p: "yú er shuǐ lǐ yóu zì yóu yòu zì zài" },
      { t: "大象鼻子长，会喷水洗澡。", p: "dà xiàng bí zi cháng huì pēn shuǐ xǐ zǎo" },
      { t: "长颈鹿脖子长，爱吃树叶。", p: "cháng jǐng lù bó zi cháng ài chī shù yè" },
      { t: "熊猫胖乎乎，爱吃竹子。", p: "xióng māo pàng hū hū ài chī zhú zi" },
      { t: "猴子爱爬树，树上摘香蕉。", p: "hóu zi ài pá shù shù shàng zhāi xiāng jiāo" },
      { t: "小蜜蜂嗡嗡嗡，忙着采花蜜。", p: "xiǎo mì fēng wēng wēng wēng máng zhe cǎi huā mì" },
      { t: "蝴蝶花丛中，飞来又飞去。", p: "hú dié huā cóng zhōng fēi lái yòu fēi qù" },
      { t: "小蚂蚁力气大，能搬大米粒。", p: "xiǎo mǎ yǐ lì qi dà néng bān dà mǐ lì" },
      { t: "小蜗牛慢慢爬，背着房子走。", p: "xiǎo wō niú màn màn pá bēi zhe fáng zi zǒu" },
      { t: "小乌龟爬得慢，游泳游得快。", p: "xiǎo wū guī pá de màn yóu yǒng yóu de kuài" }
    ]
  },
  {
    name: "大自然",
    emoji: "🌈",
    items: [
      { t: "弯弯的月亮像小船。", p: "wān wān de yuè liang xiàng xiǎo chuán" },
      { t: "太阳公公起得早，笑眯眯。", p: "tài yáng gōng gong qǐ de zǎo xiào mī mī" },
      { t: "一闪一闪小星星，眨着眼睛亮晶晶。", p: "yì shǎn yì shǎn xiǎo xīng xing zhǎ zhe yǎn jing liàng jīng jīng" },
      { t: "春天来了，花儿开了。", p: "chūn tiān lái le huā er kāi le" },
      { t: "夏天到，吃西瓜，真凉快。", p: "xià tiān dào chī xī guā zhēn liáng kuài" },
      { t: "秋天到，树叶黄，一片一片落下来。", p: "qiū tiān dào shù yè huáng yí piàn yí piàn luò xià lái" },
      { t: "冬天下雪啦，我们一起堆雪人。", p: "dōng tiān xià xuě la wǒ men yì qǐ duī xuě rén" },
      { t: "下雨啦，撑把小花伞。", p: "xià yǔ la chēng bǎ xiǎo huā sǎn" },
      { t: "彩虹出来了，七种颜色真好看。", p: "cǎi hóng chū lái le qī zhǒng yán sè zhēn hǎo kàn" },
      { t: "风吹树叶，沙沙沙地响。", p: "fēng chuī shù yè shā shā shā de xiǎng" },
      { t: "云朵白白的，像棉花糖。", p: "yún duǒ bái bái de xiàng mián huā táng" },
      { t: "大海蓝蓝的，浪花一朵朵。", p: "dà hǎi lán lán de làng huā yì duǒ duǒ" },
      { t: "河水清清的，小鱼游来游去。", p: "hé shuǐ qīng qīng de xiǎo yú yóu lái yóu qù" },
      { t: "高高的大山，绿绿的大树。", p: "gāo gāo de dà shān lǜ lǜ de dà shù" },
      { t: "小草发芽了，绿油油的。", p: "xiǎo cǎo fā yá le lǜ yóu yóu de" },
      { t: "花园里开满花，五颜六色真漂亮。", p: "huā yuán lǐ kāi mǎn huā wǔ yán liù sè zhēn piào liang" }
    ]
  },
  {
    name: "好习惯 · 生活",
    emoji: "🏠",
    items: [
      { t: "我的家，真温暖。", p: "wǒ de jiā zhēn wēn nuǎn" },
      { t: "我有两只手，十根手指头。", p: "wǒ yǒu liǎng zhī shǒu shí gēn shǒu zhǐ tou" },
      { t: "眼睛看世界，耳朵听声音。", p: "yǎn jing kàn shì jiè ěr duo tīng shēng yīn" },
      { t: "鼻子闻香味，嘴巴吃东西。", p: "bí zi wén xiāng wèi zuǐ ba chī dōng xi" },
      { t: "早上起床，先刷牙后洗脸。", p: "zǎo shang qǐ chuáng xiān shuā yá hòu xǐ liǎn" },
      { t: "吃饭不挑食，身体棒棒的。", p: "chī fàn bù tiāo shí shēn tǐ bàng bàng de" },
      { t: "早睡早起，身体好。", p: "zǎo shuì zǎo qǐ shēn tǐ hǎo" },
      { t: "多喝水，多吃菜，身体壮。", p: "duō hē shuǐ duō chī cài shēn tǐ zhuàng" },
      { t: "勤洗手，讲卫生，不生病。", p: "qín xǐ shǒu jiǎng wèi shēng bù shēng bìng" },
      { t: "红灯停，绿灯行，黄灯等一等。", p: "hóng dēng tíng lǜ dēng xíng huáng dēng děng yì děng" },
      { t: "过马路，左右看，安全第一。", p: "guò mǎ lù zuǒ yòu kàn ān quán dì yī" },
      { t: "自己的事情自己做。", p: "zì jǐ de shì qing zì jǐ zuò" },
      { t: "小朋友，排好队，不推也不挤。", p: "xiǎo péng you pái hǎo duì bù tuī yě bù jǐ" },
      { t: "你好谢谢对不起，文明用语记心里。", p: "nǐ hǎo xiè xie duì bu qǐ wén míng yòng yǔ jì xīn lǐ" },
      { t: "我是中国娃，爱讲普通话。", p: "wǒ shì zhōng guó wá ài jiǎng pǔ tōng huà" },
      { t: "我是爱干净的好宝宝。", p: "wǒ shì ài gān jìng de hǎo bǎo bao" }
    ]
  },
  {
    name: "快乐儿歌",
    emoji: "🎵",
    items: [
      { t: "摇啊摇，摇到外婆桥。", p: "yáo a yáo yáo dào wài pó qiáo" },
      { t: "小老鼠，上灯台，偷油吃，下不来。", p: "xiǎo lǎo shǔ shàng dēng tái tōu yóu chī xià bu lái" },
      { t: "找啊找啊找朋友，找到一个好朋友。", p: "zhǎo a zhǎo a zhǎo péng you zhǎo dào yí gè hǎo péng you" },
      { t: "丢手绢，轻轻地放在小朋友的后面。", p: "diū shǒu juàn qīng qīng de fàng zài xiǎo péng you de hòu miàn" },
      { t: "拉大锯，扯大锯，姥姥家唱大戏。", p: "lā dà jù chě dà jù lǎo lao jiā chàng dà xì" },
      { t: "你拍一，我拍一，一个小孩开飞机。", p: "nǐ pāi yī wǒ pāi yī yí gè xiǎo hái kāi fēi jī" },
      { t: "一二一，走起来，我们从小爱运动。", p: "yī èr yī zǒu qǐ lái wǒ men cóng xiǎo ài yùn dòng" },
      { t: "小白兔，白又白，爱吃萝卜和青菜。", p: "xiǎo bái tù bái yòu bái ài chī luó bo hé qīng cài" },
      { t: "小燕子，穿花衣，年年春天来这里。", p: "xiǎo yàn zi chuān huā yī nián nián chūn tiān lái zhè lǐ" },
      { t: "拔萝卜，拔萝卜，嘿哟嘿哟拔萝卜。", p: "bá luó bo bá luó bo hēi yō hēi yō bá luó bo" },
      { t: "小白兔乖乖，把门开开。", p: "xiǎo bái tù guāi guai bǎ mén kāi kāi" },
      { t: "排排坐，吃果果，你一个，我一个。", p: "pái pái zuò chī guǒ guǒ nǐ yí gè wǒ yí gè" }
    ]
  },
  {
    name: "学习天地",
    emoji: "📚",
    items: [
      { t: "打开书本，认真学习。", p: "dǎ kāi shū běn rèn zhēn xué xí" },
      { t: "老师教我写字，我认真听。", p: "lǎo shī jiāo wǒ xiě zì wǒ rèn zhēn tīng" },
      { t: "我爱读书，书里有好多故事。", p: "wǒ ài dú shū shū lǐ yǒu hǎo duō gù shi" },
      { t: "我有一双小巧手，会画画来会写字。", p: "wǒ yǒu yì shuāng xiǎo qiǎo shǒu huì huà huà lái huì xiě zì" },
      { t: "画个太阳红又红。", p: "huà gè tài yáng hóng yòu hóng" },
      { t: "唱歌跳舞，真快乐。", p: "chàng gē tiào wǔ zhēn kuài lè" },
      { t: "搭积木，盖高楼。", p: "dā jī mù gài gāo lóu" },
      { t: "一二三，三二一，数字朋友真有趣。", p: "yī èr sān sān èr yī shù zì péng you zhēn yǒu qù" },
      { t: "拼音宝宝真可爱，学拼音，认汉字。", p: "pīn yīn bǎo bao zhēn kě ài xué pīn yīn rèn hàn zì" },
      { t: "认识的字越来越多，我真开心。", p: "rèn shi de zì yuè lái yuè duō wǒ zhēn kāi xīn" },
      { t: "铅笔细细，橡皮擦擦，写字真方便。", p: "qiān bǐ xì xì xiàng pí cā cā xiě zì zhēn fāng biàn" },
      { t: "读书写字画画，我样样都喜欢。", p: "dú shū xiě zì huà huà wǒ yàng yàng dōu xǐ huan" }
    ]
  },
  {
    name: "游戏运动",
    emoji: "⚽",
    items: [
      { t: "大家一起做游戏。", p: "dà jiā yì qǐ zuò yóu xì" },
      { t: "玩滑梯，坐秋千，真开心。", p: "wán huá tī zuò qiū qiān zhēn kāi xīn" },
      { t: "踢足球，拍皮球，做运动。", p: "tī zú qiú pāi pí qiú zuò yùn dòng" },
      { t: "跳绳跳得高，身体更健康。", p: "tiào shéng tiào de gāo shēn tǐ gèng jiàn kāng" },
      { t: "放风筝，风筝飞得高。", p: "fàng fēng zheng fēng zheng fēi de gāo" },
      { t: "骑小车，转啊转，真有趣。", p: "qí xiǎo chē zhuàn a zhuàn zhēn yǒu qù" },
      { t: "吹泡泡，泡泡飞上天。", p: "chuī pào pào pào pào fēi shàng tiān" },
      { t: "丢沙包，你丢我躲真热闹。", p: "diū shā bāo nǐ diū wǒ duǒ zhēn rè nao" },
      { t: "跳房子，单脚跳，真好玩。", p: "tiào fáng zi dān jiǎo tiào zhēn hǎo wán" },
      { t: "捉迷藏，藏猫猫，找到啦。", p: "zhuō mí cáng cáng māo māo zhǎo dào la" }
    ]
  },
  {
    name: "节日快乐",
    emoji: "🎉",
    items: [
      { t: "过生日，吹蜡烛，吃蛋糕。", p: "guò shēng rì chuī là zhú chī dàn gāo" },
      { t: "新年到，放鞭炮，穿新衣。", p: "xīn nián dào fàng biān pào chuān xīn yī" },
      { t: "中秋节，吃月饼，看月亮。", p: "zhōng qiū jié chī yuè bǐng kàn yuè liang" },
      { t: "六一儿童节，是我们的节日。", p: "liù yī ér tóng jié shì wǒ men de jié rì" },
      { t: "国庆节，升国旗，我爱祖国。", p: "guó qìng jié shēng guó qí wǒ ài zǔ guó" },
      { t: "元宵节，吃汤圆，看花灯。", p: "yuán xiāo jié chī tāng yuán kàn huā dēng" }
    ]
  },
  {
    name: "梦想与品德",
    emoji: "⭐",
    items: [
      { t: "小小年纪，大大梦想。", p: "xiǎo xiǎo nián jì dà dà mèng xiǎng" },
      { t: "我想当医生，帮助病人。", p: "wǒ xiǎng dāng yī shēng bāng zhù bìng rén" },
      { t: "我想当老师，教小朋友。", p: "wǒ xiǎng dāng lǎo shī jiāo xiǎo péng you" },
      { t: "我想当飞行员，开大飞机。", p: "wǒ xiǎng dāng fēi xíng yuán kāi dà fēi jī" },
      { t: "失败不要怕，勇敢再试一次。", p: "shī bài bú yào pà yǒng gǎn zài shì yí cì" },
      { t: "坚持就是胜利，团结力量大。", p: "jiān chí jiù shì shèng lì tuán jié lì liàng dà" },
      { t: "帮助别人，快乐自己。", p: "bāng zhù bié rén kuài lè zì jǐ" },
      { t: "相信自己，好好学习，天天向上。", p: "xiāng xìn zì jǐ hǎo hǎo xué xí tiān tiān xiàng shàng" }
    ]
  }
];
