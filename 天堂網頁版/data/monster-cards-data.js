// 怪物卡片資料：200 種怪物。欄位：怪物名稱|顯示名|部位|階級|種族|能力。編號依順序固定，已進存檔與後台，只能往後新增。
(()=>{
const raw=`
蘑菇||飾品|N|植物|hpr:1
妖魔||武器|N|妖魔|modifier_dmg:1
妖魔弓箭手||武器|N|妖魔|bow_modifier_dmg:1
侏儒||盔甲|N|人形|hp:20
狼||長靴|N|獸族|dex:1
熊||盔甲|N|獸族|hp:30
哈士奇||飾品|N|獸族|petAtk:3
暴走兔||長靴|N|獸族|move:2
鴿子||斗篷|N|獸族|dodge:1
海葵||盾牌|N|水族|defense_water:3
人形殭屍||盔甲|N|不死|hpr:2
鬼火||斗篷|N|元素|defense_fire:3
漂浮之眼||頭盔|N|惡魔|wis:1
殺人蜂||武器|N|昆蟲|poison:2
骷髏||盾牌|N|不死|from不死:3
妖魔鬥士||武器|N|妖魔|hit:1
寇拉坎||斗篷|N|水族|defense_water:2,hp:10
狼人||武器|N|獸族|vs獸族:3
侏儒戰士||盾牌|N|人形|ac:-1
鱷魚||長靴|N|水族|hp:20,defense_water:2
冰之女王侍女||斗篷|N|元素|defense_water:4
巨蟻||長靴|N|昆蟲|weight:3
妖魔法師||頭盔|N|妖魔|mp:20
骷髏弓箭手||武器|N|不死|bowHit:1
蟑螂人||飾品|N|昆蟲|exp昆蟲:5
高崙石頭怪||盔甲|N|元素|ac:-1,hp:10
骷髏槍兵||武器|N|不死|vs不死:3
夏洛伯||武器|N|昆蟲|slow:3
雪人||盾牌|N|元素|freeze:5
蜥蜴人||盾牌|N|水族|reduction_dmg:1
歐熊||盔甲|N|獸族|hp:40
美人魚||頭盔|N|水族|mp:25
死神||武器|N|不死|paralyze:1
魔蝙蝠||斗篷|N|惡魔|mr:3
黑騎士||武器|N|人形|modifier_dmg:2
萊肯||飾品|N|獸族|str:1
毒蠍||盔甲|N|昆蟲|stone:5
蛇女||頭盔|N|水族|cha:1
食人妖精||長靴|N|妖魔|con:1
卡司特||飾品|N|惡魔|killHp:5
地獄犬||武器|R|獸族|fireHit:15
龍龜||盾牌|R|龍族|ac:-2
骷髏神射手||武器|R|不死|bow_modifier_dmg:2,bowHit:1
冰人||斗篷|R|元素|defense_water:6,freeze:5
鯊魚||武器|R|水族|vs水族:6
黑暗精靈||頭盔|R|人形|int:1,mp:20
歐吉||盔甲|R|妖魔|hp:50,con:1
多羅||盾牌|R|妖魔|hpr:4
骷髏鬥士||武器|R|不死|modifier_dmg:2,hit:1
雪怪||盔甲|R|獸族|hp:50,defense_water:5
莫妮亞||頭盔|R|惡魔|mp:40
格利芬||長靴|R|獸族|move:3,defense_wind:3
活鎧甲||盾牌|R|不死|reduction_dmg:2
闇精靈王||頭盔|R|人形|sp:1
巨人||武器|R|人形|vsSmall:5
火蜥蜴||斗篷|R|水族|defense_fire:6
變形怪||飾品|R|惡魔|cha:1,polyHp:50
卡司特王||飾品|R|惡魔|killMp:3
熔岩高崙||盔甲|R|元素|ac:-2,defense_fire:4
強盜頭目||飾品|R|人形|gold:5
梅杜莎||盾牌|R|惡魔|stone:15
思克巴||飾品|R|惡魔|drain:2
黑暗妖精巡守||長靴|R|人形|dex:1,bowHit:1
奇美拉||武器|R|獸族|vs獸族:6
烈炎獸||武器|R|元素|fireHit:25
獨眼巨人||武器|R|人形|vsLarge:5
夢魘||長靴|R|惡魔|sleep:15
思克巴女皇||頭盔|R|惡魔|int:1,sp:1
血刺客||武器|R|人形|crit:2
幼龍||盔甲|R|龍族|hp:50,mp:30
骨龍||盔甲|E|龍族|hp:60,from龍族:8
伊弗利特||武器|E|元素|fireHit:60
飛龍||斗篷|E|龍族|defense_wind:10,dodge:1
黑虎||長靴|E|獸族|dex:2,move:3
火精靈王||斗篷|E|元素|defense_fire:12,hp:40
水精靈王||斗篷|E|元素|defense_water:12,mp:40
風精靈王||斗篷|E|元素|defense_wind:12,dodge:1
土精靈王||斗篷|E|元素|defense_earth:12,ac:-1
深淵之花||飾品|E|植物|killHp:15,killMp:3
血騎士||武器|E|人形|modifier_dmg:3,hit:2
黑暗復仇者||武器|E|人形|vs人形:8
巨斧牛人||武器|E|獸族|vsLarge:8
食人妖精王||盔甲|E|妖魔|hp:120,con:1
阿魯巴||頭盔|E|惡魔|int:2,mp:60
亞力安||盾牌|E|龍族|reduction_dmg:3
底比斯 斯芬克斯 (A)|斯芬克斯|頭盔|E|獸族|wis:2,mr:6
底比斯 阿努斯 (A)|阿努斯|武器|E|人形|vs不死:8
提卡爾 艾庫巴拉|艾庫巴拉|飾品|E|人形|expAll:5
[BOSS] 巴風特|巴風特|武器|B|惡魔|splash:20
【BOSS】死亡騎士|死亡騎士|武器|B|不死|modifier_dmg:5,crit:3
[BOSS] 冰之女王|冰之女王|盾牌|B|元素|freeze:40,defense_water:15
[BOSS] 變形怪首領|變形怪首領|長靴|B|惡魔|aspd:5
[BOSS] 巨蟻女皇|巨蟻女皇|飾品|B|昆蟲|petAtk:10,petHp:10
[BOSS] 獨角獸|獨角獸|頭盔|B|獸族|heal:10,mpr:5
[BOSS] 不死鳥|不死鳥|盔甲|B|元素|revive:10
[BOSS] 安塔瑞斯|安塔瑞斯|盔甲|B|龍族|hp:300,reduction_dmg:3,defense_earth:15
[BOSS] 法利昂|法利昂|頭盔|B|龍族|mp:200,sp:3,defense_water:15
[BOSS] 林德拜爾|林德拜爾|斗篷|B|龍族|dodge:3,move:5,defense_wind:15
[BOSS] 巴拉卡斯|巴拉卡斯|武器|B|龍族|allDmg:5,defense_fire:15
【BOSS】邪惡的鐮刀死神|鐮刀死神|武器|B|不死|execute:1
史萊姆||盔甲|N|元素|hp:15
甘地妖魔||盔甲|N|妖魔|hp:20
阿吐巴妖魔||武器|N|妖魔|hit:1
污濁安特||盾牌|N|植物|defense_earth:3
柯利||飾品|N|獸族|petHp:3
聖伯納犬||盔甲|N|獸族|petHp:3
牛||盔甲|N|獸族|hp:25
狐狸||長靴|N|獸族|dodge:1
袋鼠||武器|N|獸族|modifier_dmg:1
青蛙||長靴|N|水族|move:2
安普||飾品|N|人形|gold:2
安普長老||頭盔|N|人形|wis:1
葛林||斗篷|N|妖魔|dodge:1
冰原狼人||斗篷|N|獸族|freeze:5
密密||飾品|N|惡魔|gold:3
蟹人||盾牌|N|水族|ac:-1
鼠人||武器|N|獸族|crit:1
穴居人||武器|N|人形|hit:1
魟魚||斗篷|N|水族|defense_water:3
水母||斗篷|N|水族|sleep:5
海星||盔甲|N|水族|hpr:2
爆彈花||武器|N|植物|fireHit:8
龍蠅||長靴|N|昆蟲|move:2
艾爾摩法師||頭盔|N|人形|mp:20
艾爾摩將軍||武器|N|人形|modifier_dmg:1,hp:10
艾爾摩士兵||盾牌|N|人形|from人形:3
魔狼||武器|N|獸族|vs獸族:3
紙人||斗篷|N|惡魔|mr:2
妖魔殭屍||盔甲|N|不死|from不死:3
骷髏斧手||武器|N|不死|vsSmall:2
多眼怪||頭盔|N|惡魔|int:1
魔熊||盔甲|N|獸族|hp:40
鼴鼠||長靴|N|獸族|weight:3
犰狳||盾牌|N|獸族|ac:-1
奇異鸚鵡||頭盔|N|獸族|exp獸族:5
藍尾蜥蜴||長靴|N|水族|dex:1
狂野之魔||武器|N|獸族|vs妖魔:3
巨大白螞蟻||盾牌|N|昆蟲|from昆蟲:3
海賊骷髏||飾品|N|不死|gold:2,hp:10
高等蜥蜴人||盾牌|N|水族|ac:-1,hp:10
巨大兵蟻||武器|R|昆蟲|vs昆蟲:6
邪惡蜥蜴||盔甲|R|水族|hp:60
鏈鎚牛人||武器|R|獸族|modifier_dmg:2
鋼鐵高崙||盾牌|R|元素|ac:-2
巨大鱷魚||長靴|R|水族|hp:40,move:2
伊娃 希爾黛斯||頭盔|R|元素|mp:40
伊萊克頓||飾品|R|水族|mp:20,killMp:2
受詛咒的 人魚|詛咒人魚|頭盔|R|水族|mp:25,defense_water:4
奎斯坦修||盾牌|R|水族|reduction_dmg:2
暗黑火焰戰士||武器|R|元素|fireHit:20
冷酷冰原老虎|冰原老虎|長靴|R|獸族|dex:1,freeze:8
小惡魔||飾品|R|惡魔|killHp:8
馬昆斯吸血鬼||飾品|R|不死|drain:2
小幻象眼魔||頭盔|R|惡魔|int:1,mp:20
黑暗妖精將軍||武器|R|人形|modifier_dmg:2,hp:20
黑暗妖精法師||頭盔|R|人形|sp:1
金屬蜈蚣||盔甲|R|昆蟲|ac:-1,hp:30
歐姆裝甲兵||盔甲|R|人形|hp:50,weight:3
地底魔蠍||武器|R|昆蟲|poison:4
狂暴蜥蜴人||武器|R|水族|vs水族:6
重裝蜥蜴人||盾牌|R|水族|ac:-2
海賊骷髏首領||飾品|R|不死|gold:5
墳墓守護者騎士|墳墓騎士|盔甲|R|不死|from不死:6
深淵弓箭手||武器|R|不死|bow_modifier_dmg:2
底比斯 凱比斯 (A)|凱比斯|武器|R|昆蟲|crit:2
底比斯 曼陀羅草 (A)|曼陀羅草|飾品|R|植物|hpr:3,mpr:1
底比斯 尼荷斯 (A)|尼荷斯|長靴|R|獸族|defense_wind:5,dodge:1
底比斯 尖碑石奴 (A)|尖碑石奴|盾牌|R|元素|defense_earth:6
精銳 侏儒將軍|侏儒將軍|盔甲|R|人形|hp:50,str:1
食腐獸||飾品|R|惡魔|killHp:10
炎魔的惡魔||武器|E|惡魔|fireHit:50
炎魔的分身||斗篷|E|惡魔|defense_fire:12
巨大墳墓守護者||盾牌|E|不死|reduction_dmg:3
地獄束縛犬||武器|E|獸族|fireHit:55
深紅飛龍||斗篷|E|龍族|defense_wind:8,dodge:1
魂騎士||武器|E|人形|modifier_dmg:3,hit:1
血色術師||頭盔|E|人形|sp:2
闇黑君王||頭盔|E|人形|int:2,mp:40
翼龍||長靴|E|龍族|move:4,dodge:1
瑪依奴||盔甲|E|妖魔|hp:100,str:1
提卡爾 艾庫卡伊拉|艾庫卡伊拉|斗篷|E|獸族|mr:5
提卡爾 艾庫艾托|艾庫艾托|盾牌|E|植物|ac:-3
提卡爾 薩德提歐|薩德提歐|盔甲|E|元素|hp:90,ac:-1
藍哈維||長靴|E|獸族|move:4,dex:1
海洋飛龍||斗篷|E|龍族|defense_water:12
恐怖的阿葛妮|阿葛妮|武器|E|惡魔|vs惡魔:8
傲慢的阿斯摩太|阿斯摩太|飾品|E|惡魔|killHp:15,killMp:3
菲爾菲爾||飾品|E|獸族|expAll:3
[BOSS] 不滅的巫妖|不滅的巫妖|頭盔|B|不死|sp:3,mp:100
[BOSS] 冰魔|冰魔|斗篷|B|惡魔|freeze:30,defense_water:12
[BOSS] 魔獸軍王．巴蘭卡|巴蘭卡|武器|B|獸族|modifier_dmg:4,hp:50
[BOSS] 法令軍王．蕾雅|蕾雅|頭盔|B|人形|int:3,mpr:3
[BOSS] 墮落|墮落|武器|B|惡魔|crit:4
[BOSS] 底比斯 阿努比斯|阿努比斯|飾品|B|人形|expAll:8
[BOSS] 杰弗雷庫(雄)|杰弗雷庫|盔甲|B|獸族|hp:250,ac:-2
【BOSS】扭曲的潔尼斯女王|潔尼斯女王|武器|B|昆蟲|poison:8
【BOSS】殘忍的殭屍王|殭屍王|盔甲|B|不死|hp:200,hpr:8
【BOSS】恐怖的吸血鬼|吸血鬼|飾品|B|不死|drain:4
【BOSS】不幸的幻象眼魔|幻象眼魔|盾牌|B|惡魔|reduction_dmg:4
【BOSS】死亡的黑豹|死亡黑豹|長靴|B|獸族|move:6,dex:2`;
const s=v=>(v>0?'+':'')+v;
const have={ac:v=>'AC '+v,hp:v=>'最大 HP '+s(v),mp:v=>'最大 MP '+s(v),hpr:v=>'HP 回復 '+s(v),mpr:v=>'MP 回復 '+s(v),str:v=>'力量 '+s(v),dex:v=>'敏捷 '+s(v),con:v=>'體質 '+s(v),int:v=>'智力 '+s(v),wis:v=>'精神 '+s(v),cha:v=>'魅力 '+s(v),mr:v=>'魔防 '+s(v),modifier_dmg:v=>'近戰傷害 '+s(v),bow_modifier_dmg:v=>'遠程傷害 '+s(v),hit:v=>'近戰命中 '+s(v),bowHit:v=>'遠程命中 '+s(v),sp:v=>'魔法攻擊 '+s(v),reduction_dmg:v=>'受到的傷害減少 '+v+' 點',defense_water:v=>'水屬性抗性 '+s(v),defense_fire:v=>'火屬性抗性 '+s(v),defense_wind:v=>'風屬性抗性 '+s(v),defense_earth:v=>'地屬性抗性 '+s(v)};
const add={petAtk:v=>`寵物攻擊力 +${v}%`,petHp:v=>`寵物最大 HP +${v}%`,move:v=>`移動速度 +${v}%`,aspd:v=>`攻擊速度 +${v}%`,dodge:v=>`迴避 +${v}`,poison:v=>`攻擊時 ${v}% 機率使目標中毒 5 秒`,slow:v=>`攻擊時 ${v}% 機率使目標緩速 3 秒`,paralyze:v=>`攻擊時 ${v}% 機率使目標麻痺 1 秒（BOSS 無效）`,weight:v=>`負重上限 +${v}%`,freeze:v=>`冰凍抗性 +${v}`,stone:v=>`石化抗性 +${v}`,sleep:v=>`睡眠抗性 +${v}`,killHp:v=>`擊敗怪物時回復 ${v} HP`,killMp:v=>`擊敗怪物時回復 ${v} MP`,fireHit:v=>`攻擊時 5% 機率追加 ${v} 點火焰傷害`,vsSmall:v=>`對小型怪物傷害 +${v}%`,vsLarge:v=>`對大型怪物傷害 +${v}%`,polyHp:v=>`變身期間最大 HP +${v}`,gold:v=>`怪物掉落的天幣 +${v}%`,drain:v=>`攻擊時 ${v}% 機率回復造成傷害的 5% HP（每次最多 30）`,crit:v=>`爆擊率 +${v}%`,expAll:v=>`狩獵經驗 +${v}%`,splash:v=>`攻擊時 ${v}% 機率波及周圍 1 格，造成 30% 傷害`,heal:v=>`受到的治癒效果 +${v}%`,revive:v=>`死亡時 ${v}% 機率原地復活，回復 30% HP（冷卻 10 分鐘）`,allDmg:v=>`造成的所有傷害 +${v}%`,execute:v=>`攻擊時 ${v}% 機率直接擊敗目標（BOSS 與玩家無效）`};
function text(k,v){if(have[k])return[have[k](v),0];if(add[k])return[add[k](v),1];let m;if(m=k.match(/^vs(.+)/))return[`對${m[1]}怪物傷害 +${v}%`,1];if(m=k.match(/^from(.+)/))return[`受到${m[1]}怪物的傷害 -${v}%`,1];if(m=k.match(/^exp(.+)/))return[`擊敗${m[1]}怪物的經驗 +${v}%`,1];throw Error(k)}
window.MONSTER_CARDS=raw.trim().split('\n').map((l,i)=>{const [mob,show,slot,tier,race,e]=l.split('|');const eff=e.split(',').map(x=>{const j=x.lastIndexOf(':'),k=x.slice(0,j),v=+x.slice(j+1);const [t,n]=text(k,v);return{k,v,t,n}});return{no:i+1,mob,name:show||mob,slot,tier,race,eff}});
})();
// 閃光卡／鑽石卡的額外能力。保留原卡能力，再多一項加成。依部位與稀有度取值：[普通, 稀有, 英雄, BOSS]
(()=>{const I={N:0,R:1,E:2,B:3};
const F={武器:[{dmg:1,mp:10},{dmg:1,mp:10},{dmg:1,mp:15},{dmg:2,mp:20}],盔甲:[{hp:20},{hp:30},{hp:40},{hp:60}],頭盔:[{mp:15},{mp:20},{mp:30},{mp:40}],盾牌:[{ac:-1},{ac:-1},{ac:-1},{ac:-2}],斗篷:[{mr:1},{mr:1},{mr:2},{mr:3}],長靴:[{hpr:1},{hpr:1},{hpr:2},{hpr:3}],飾品:[{hp:10,mp:10},{hp:15,mp:10},{hp:20,mp:15},{hp:30,mp:20}]};
const D={武器:[{dmg:2,sp:1},{dmg:2,sp:1},{dmg:2,sp:1},{dmg:3,sp:1}],盔甲:[{hp:40},{hp:60},{hp:80},{hp:120}],頭盔:[{mp:30},{mp:40},{mp:60},{mp:80}],盾牌:[{ac:-2},{ac:-2},{ac:-2},{ac:-3}],斗篷:[{mr:2},{mr:2},{mr:3},{mr:5}],長靴:[{hpr:2},{hpr:2},{hpr:3},{hpr:5}],飾品:[{hp:20,mp:20},{hp:30,mp:20},{hp:40,mp:30},{hp:60,mp:40}]};
const T={dmg:v=>'近遠程傷害 +'+v,sp:v=>'魔攻 +'+v,hp:v=>'最大 HP +'+v,mp:v=>'最大 MP +'+v,ac:v=>'AC '+v,mr:v=>'魔防 +'+v,hpr:v=>'HP 回復 +'+v};
const g=(c,f)=>f?({F,D})[f][c.slot][I[c.tier]]:{};
const rare=window.MONSTER_CARDS.filter(c=>c.tier==='R').map(c=>c.no),of=c=>c.tier==='N'||c.tier==='R'&&rare.indexOf(c.no)%3===0?'F':'D';
window.CARD_FINISH={of,get:g,text:(c,f)=>Object.entries(g(c,f)).map(([k,v])=>T[k](v)).join('、'),limit:6}})();
