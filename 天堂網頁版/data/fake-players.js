// 2026-11-16：假人像真人「經過就離開」：沒事時朝一個方向旅行（fake-player-autonomy.js travel），在玩家 12 格內待 35～80 秒就走開、28 格外才恢復；不搶玩家腳邊 4 格內的怪；新路人 6 成從遠處朝玩家方向路過；走遠 1 分鐘就下線。 2026-11-16 加人：村莊 12～18、野外 5～10，上限 72；1744 個組合 ID，舊面孔只有約 3 成機率回來。
// 2026-11-16：紅名假人會主動攻擊野外 8 格視線內的玩家；約半秒反應後追擊，超過14格、進安全區、失去視線或玩家倒下停戰。
// 假玩家（2026-11-14 第 1 期，參考使用者另一款遊戲「龍脈紀元」的假人）：讓單機地圖看起來有其他玩家。
//  外觀：原版 8 種角色動作圖（CHARACTER_ACTION_ASSETS：騎士、法師、王族、妖精 × 男女），轉成怪物影格格式（[檔, x, y, w, h, 毫秒, sx, sy]）
//   掛在 islandMonsterFrames 的虛擬外觀編號 990000＋，所以沿用 island-monsters.js 的繪製、尋路與走路（spawn.bot）。
//  行為：村莊（安全區）閒逛；野外找附近、等級合適、沒被你鎖定的怪打（近戰／妖精射箭／法師遠距），
//   用 IslandMonsters.botHit 扣血（不激怒怪打你、不給你經驗）；血量低於 25% 喊一句後用回家卷軸消失，過一陣子在你附近重新出現。
//  人口：不同區域有不同數量的路人，舊人留在原地；順飛後不再把同一批人搬回玩家身邊。隊友與交易對象由社交系統管理。
//  聊天：每 35～90 秒按所在地、職業、補給及戰鬥狀態選擇發言；公開回話延遲後再次核對場合與距離。
//  不能點選、不會被 AUTO／技能選到、不會被怪打死。
// 第 4 期（2026-11-14 使用者規則）：
//  名單存檔：一般假人的名字、外觀、等級、血盟存在 localStorage lineage-fake-roster，重登後同一批人回來（位置仍在你附近）。
//  擺攤商人：約 55 人的商人池（名字＝人名＋店名，跟外觀性別對得上），時間表存在 localStorage lineage-fake-stalls，照真實時間走（重登不影響）：
//   每次擺 30 分鐘～3 小時，到時間就下線消失；下線 3 小時後才再出來，開攤那一刻才決定去「奇岩村莊」（約 8 成）或「銀騎士村莊」，不固定點；
//   同時在攤人數不固定：奇岩上限 20、平常 10～20 人；銀騎士上限 6、平常 1～6 人（兩村都滿就這輪不擺）。
//   擺攤時只喊【賣】／【收】，不聊天、不回公開對話、不回密語；點他開攤位：可以買他賣的，也可以把他收的東西賣給他。
//  時間線（2026-11-14 使用者規則）：localStorage lineage-fake-world-start 記開服第一天，強化值跟著天數慢慢變高：
//   第 1 天沒有強化裝備、第 2 天 +3、第 3 天 +4、第 4～5 天 +5、第 6～7 天 +6、第 8～13 天 +7、第 14 天起 +8（防具最多 +6）；聊天台詞的 +N 也照這個過濾。
//  強化裝備：只賣一般人會衝的（長劍、銀長劍、大馬士革刀、武士刀、雙手劍、巨劍、闊矛、戰斧、巨斧；鋼盔、騎士面甲、抗魔斗篷、金屬盔甲、鱗甲、
//   鋼鐵手套、鋼鐵長靴、大盾、塔盾），不賣匕首、弓、皮甲；價格照衝裝成本：武捲 8 萬、防捲 4 萬，+7 武器約 100～150 萬。不賣高級、稀有裝備。
//  收購（防洗錢）：只收對武器施法的卷軸（7.5～7.9 萬）、對盔甲施法的卷軸（3.7～3.95 萬），一攤最多收幾張，收購價一定低於任何攤位賣價與商店價。
// 第 3 期（2026-11-14）：（設定開關已拿掉，玩家不能控制假人）；妖精箭矢／法師魔法彈飛行特效（drawShots）；
//  假人被打時頭上短暫顯示血條；地監裡說地監台詞；擺攤商人：玩家附近有安全區時 1 個假人在安全區固定擺攤，
//  3～5 件貨（NPC 商店有賣的東西，價格 0.9～1.6 倍），每 40～90 秒喊「【賣】…」，點他打開攤位用金幣買，賣完或 4～7 分鐘換貨。
// 第 2 期（2026-11-14）：
//  紅名：每張地圖 2 個（血手、夜梟…，血盟「血月」，只有名字紅色、身體不染色），只在野外；冷卻到了且你在野外 8 格內就盯上你
//   （訊息框【警告】），追著打（命中看等級差與你的防禦），你進安全區、倒下或跑出 14 格就放棄。玩家必須開啟強制攻擊才能點選、攻擊假人，
//   被打會反擊；擊敗得到 等級×40 金幣，紅名消失一分鐘後在別處出現。
//  寶物公告：遊戲沒有地上掉落物，改成假人殺怪時照那隻怪的掉寶表擲骰（掉率 ≤ 2% 的道具、機率 ×2），打到就發【全服】公告。
//  打王：名字有 BOSS、或單隻生成且血量 ≥ 1500 的怪出現在你 30 格內時，14 級以上的一般假人有機會喊「王出了!集合!」跑去打。
const FakePlayers=(()=>{
 const A=window.CHARACTER_ACTION_ASSETS;
 const DIRS=['NW','N','NE','E','SE','S','SW','W'],TICK=40;
 const WEAPON={騎士:['sword1','sword2','blunt'],王族:['sword1','dagger'],法師:['wand','dagger'],妖精:['bow','dagger'],戰士:['blunt'],黑妖:['edoryu','claw'],龍騎士:['chainsword'],幻術師:['kiringku']};
 const RANGED={bow:6,wand:5,chainsword:2};
 // ---- 外觀：每個角色＋武器做一組影格 ----
 const looks=[],avatarLooks=new Map();let gfxId=990000;
 function avatarLook(avatar,a,weapon){
   const key=avatar+'|'+weapon;
   if(avatarLooks.has(key))return avatarLooks.get(key);
   const need=['idle','walk','attack'].map(k=>weapon+'_'+k);
   if(!need.every(c=>a.timelines?.[c]&&DIRS.every(d=>a.directions[d]?.[c])))return null;
   const [W,H]=a.size,foot=a.footY,sw=Math.min(170,W),sx=Math.round(W/2-sw/2),sy=Math.max(0,foot-100),sh=Math.min(H-sy,foot+22-sy);
   const frames={};
   DIRS.forEach((dir,d)=>{for(const key of ['idle','walk','attack']){const clip=weapon+'_'+key,count=a.directions[dir][clip];
    frames['d'+d+'/'+key]=a.timelines[clip].frames.filter(f=>f.frame<count).map(f=>['../character-actions/'+avatar+'/'+dir+'/'+clip+'_'+f.frame+'.png',sx-W/2,sy-foot,sw,sh,Math.max(1,f.ticks)*TICK,sx,sy,W]);}});
   const id=gfxId++;islandMonsterFrames[id]=frames;
   const look={id,avatar,role:a.role,weapon,walkProfile:window.SPRITE_MOVEMENT?.profiles[a.role+':'+(a.gender?1:0)]?.actions[A.weapons[weapon].base],attackMs:a.timelines[weapon+'_attack'].frames.reduce((s,f)=>s+Math.max(1,f.ticks)*TICK,0)};
   avatarLooks.set(key,look);
   return look;
 }
 for(const [avatar,a] of Object.entries(A?.avatars||{})){
  for(const weapon of WEAPON[a.role]||['sword1']){
   const look=avatarLook(avatar,a,weapon);
   if(look)looks.push(look);
  }
 }
 // ---- 名字、血盟、台詞 ----
 // 名字跟職業、性別要對得上（使用者 2026-11-14：王子叫「法師老李」不合理）：通用名＋性別名＋職業名，職業名只給那個職業
 const NAMES=['夜行俠','小雨點','劍無痕','黑貓貓','星辰雨','月下影','冰咖啡','焦糖布丁','北風','米漿加蛋','風之谷','咖哩飯','孤狼','雷霆一擊','無名氏','天堂老玩家','肝帝','打寶仔','紅水不夠','閃電貂','銀色月光','喵喵拳','鐵頭','碎星','白目王'];
 const GENDER_NAMES=[['阿翔哥','阿凱','老王出擊','大叔來了','型男一號'],['血色玫瑰','奶茶微糖','小公主喵','櫻花雨','甜心兔']];
 // 2026-11-16 使用者：假人基數要增加，不要總是固定幾個 ID。用前綴＋後綴（偶爾加數字）組出上千個不重複的玩家 ID。
 const ID_HEAD=['暗夜','烈焰','冰雪','狂風','孤獨','流浪','沉默','無敵','傳說','神聖','黑暗','閃電','天空','月光','星空','紅蓮','銀色','黃金','幽靈','鋼鐵','迷途','快樂','憂鬱','傲嬌','可愛','霸氣','佛系','爆肝','課金','平民','午夜','晨曦','落葉','秋風','雪花','楓葉','雷神','火焰','海風','山豬','鹹魚','路過','肥宅','奶油','草莓','珍奶','滷肉','雞腿','阿貓','阿狗'];
 const ID_TAIL=['騎士','劍客','法師','射手','王子','公主','小貓','小狗','勇者','浪人','獵人','戰神','少年','大叔','妹妹','哥哥','阿伯','魔王','精靈','刺客','小熊','布丁','奶茶','雞排','包子','守護者','旅人','俠','君','仔','醬','大大','小白','老大','一號'];
 const ID_MARK=['','','','','','','99','520','168','777','01','TW','x','丶','灬','ㄉ','2026','0817'];
 const GEN_NAMES=(()=>{const out=[];let n=7;for(const h of ID_HEAD)for(const t of ID_TAIL){n=(n*1103515245+12345)>>>0;const mark=ID_MARK[n%ID_MARK.length];const name=mark==='丶'||mark==='灬'?mark+h+t:h+t+mark;if(Array.from(name).length<=8)out.push(name);}return out;})();
 // 擺攤商人名字：人名（男／女／通用）＋店名
 const STALL_FIRST=[['阿福','老張','大雄','阿明','胖虎','老陳','阿德','阿勇','老林','阿達','老吳','阿財','大頭'],['小美','小芳','阿珠','小翠','小倩','米米','阿花','小琪','阿蓮','小鳳'],['肥貓','小黑','阿寶','招財貓','大福','金元寶','旺旺']];
 const STALL_SHOP=['雜貨','商行','小舖','批發','二手','百貨','賣場','當舖','的店','便宜賣','老店','工作室'];
 const stallNames=()=>new Set((stalls||[]).map(s=>s.name));
 const CLASS_NAMES={騎士:{any:['小騎士','鐵壁騎士','聖光之盾'],m:['重甲阿強'],f:['女武神']},法師:{any:['魔導研究生','火球專家','冰封千里'],m:['法師老李'],f:['魔女小玲']},
  妖精:{any:['森林射手','風之箭','月光弓手'],m:['精靈王子'],f:['精靈公主','綠葉小妖']},王族:{any:['血盟君主'],m:['小王子','王者之劍'],f:['公主殿下','女王陛下']},
  油傘女:{any:['雨落花間','撐傘等你','煙雨行'],m:[],f:[]},幻術師:{any:['幻影旅人','鏡花水月'],m:[],f:[]},黑妖:{any:['暗夜雙刃','月下孤影'],m:[],f:[]},
  戰士:{any:['狂戰','斧頭幫','怒吼戰神'],m:[],f:['戰場女神']},龍騎士:{any:['飛龍騎','龍之血','赤焰龍騎'],m:[],f:['龍騎少女']}};
 const CLANS=['風雲','天堂之戰','傲世','夜城','龍騎團','銀月','狂嵐','聖騎士團'];
 const FLEE=['快死了 先跑','血不夠 回村','救命','先回家補一下'];
 const RED_NAMES=['血手','夜梟','狂刀','暗刃','屠夫','毒蛇'],RED_LINES=['嘿嘿 新人','裝備交出來','這條路是我的','跑啊 怎麼不跑','又一個','哈哈哈'],RED_WIN=['嘿嘿 新人','太弱了','下次帶多點紅水','哈哈哈'];
 const isBoss=m=>/BOSS/i.test(m.spawn.npc.name)||(m.spawn.count===1&&m.spawn.npc.hp>=1500);
 const itemById=new Map(INTERFACE_CATALOG.items.map(i=>[i.id,i]));
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const pick=a=>a[Math.floor(Math.random()*a.length)],rnd=(a,b)=>a+Math.random()*(b-a),ri=(a,b)=>Math.floor(rnd(a,b+1));
 const dist=(ax,ay,bx,by)=>Math.max(Math.abs(ax-bx),Math.abs(ay-by));
 const safe=(x,y)=>(tile(x,y)&48)===16;
 // 玩家不能自行開關假人（使用者 2026-11-14 決定）：永遠開啟，不讀本機設定
 let enabled=true,redOn=true;
 const used=new Set(),recentlyDeparted=new Map();let mapNow=null,arrivalAt=0,nextArrival=0,lastObserver=null;
 function say(mob,text){if(window.NpcContext&&!NpcContext.canHear(mob))return;mob.bubble={text,until:movementTime()+4500};if(mob.fp)mob.fp.lastLine=text;window.GameChat?.say(mob.spawn.npc.name+'：'+text,'say');window.NpcSocial?.onSpeech(mob,text);}
 function spotNear(cx,cy,minR,maxR,wantSafe=null){for(let i=0;i<80;i++){const r=rnd(minR,maxR),a=Math.random()*Math.PI*2,x=Math.round(cx+Math.cos(a)*r),y=Math.round(cy+Math.sin(a)*r);
   if(dist(x,y,worldX,worldY)<minR||!TeleportScrolls.canLand(x,y))continue;if(wantSafe!==null&&safe(x,y)!==wantSafe)continue;return [x,y];}return null;}
 const ROSTER_KEY='lineage-fake-roster',STALL_KEY='lineage-fake-stalls';
 const loadJson=k=>{try{const v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:null}catch{return null}};
 const saveJson=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
 const lookKey=l=>l.avatar+'|'+l.weapon,lookOf=k=>looks.find(l=>lookKey(l)===k);
 // 約四成有血盟、六成無血盟；舊名單只調整一次，重登不重抽。
 const rollClan=red=>Math.random()<.4?(red?'血月':pick(CLANS)):null;
 function migrateClans(list,key){let changed=false;for(const r of list)if(r.clanV!==1){r.clan=Math.random()<.4?(r.clan||(r.red?'血月':pick(CLANS))):null;r.clanV=1;changed=true;}if(changed)saveJson(key,list);}
 let roster=loadJson(ROSTER_KEY)||[];
 migrateClans(roster,ROSTER_KEY);
 function remember(mob){const r={name:mob.spawn.npc.name,look:lookKey(mob.fp.look),lv:mob.spawn.npc.level,clan:mob.fp.clan,clanV:1,red:!!mob.fp.red};roster=[r,...roster.filter(x=>x.name!==r.name)].slice(0,300);saveJson(ROSTER_KEY,roster);}
 function make(x,y,red=false){
  const pool=roster.filter(r=>!used.has(r.name)&&!(recentlyDeparted.get(r.name)>movementTime())&&!!r.red===red&&lookOf(r.look)&&!stallNames().has(r.name)),saved=pool.length&&(red||Math.random()<.3)?pick(pool):null; // 舊面孔只有約 3 成機率回來，而且隨機挑，不再總是同幾個
  const look=saved?lookOf(saved.look):pick(looks);const g=look.role==='油傘女'||A.avatars[look.avatar]?.gender?1:0,cls=CLASS_NAMES[look.role]||{any:[],m:[],f:[]},own=[...cls.any,...(g?cls.f:cls.m)].filter(n=>!used.has(n)&&!(recentlyDeparted.get(n)>movementTime()));
  let name=saved?saved.name:pick((red?RED_NAMES:own.length&&Math.random()<.35?own:(Math.random()<.75?GEN_NAMES:[...NAMES,...GENDER_NAMES[g],...own])).filter(n=>!used.has(n)&&!(recentlyDeparted.get(n)>movementTime())));if(!name)return null;used.add(name);const lv=saved?saved.lv:red?ri(18,40):ri(8,62);
  const npc={name,kind:'L1Bot',gfx:look.id,level:lv,hp:40+lv*14,mp:0,ac:0,walk:look.walkProfile?.stepMs||640,attack:look.attackMs,ranged:RANGED[look.weapon]||1,skills:[],regeneration:null,aggressive:false};
  const mob={spawn:{bot:true,mapId:window.activeMapId||0,npc,heading:ri(0,7),respawn:[0,0]},region:[x-50,y-50,x+50,y+50],x,y,homeX:x,homeY:y,hp:npc.hp,heading:ri(0,7),rest:0,phase:Math.random()*1800,step:null,
   fp:{look,red,clan:rollClan(red),state:safe(x,y)?'town':'hunt',think:0,chatAt:movementTime()+rnd(6000,40000),ready:0,target:null,since:movementTime(),pk:false,pkCd:movementTime()+rnd(2500,6500)}};
  if(saved)mob.fp.clan=saved.clan;
  if(!red)combatProfile(mob);
  preloadLook(look);IslandMonsters.addAlly(mob);remember(mob);return mob;}
 // 傭兵（2026-11-16，mercenary.js）：用雇用合約裡的玩家角色資料生成一個由 AI 操控的同伴，不進路人名單。
 function mercenaryLook(spec,item){
  if(spec.role==='油傘女'){
   const appearance=window.OilParasolAppearance;
   const id=appearance?.p.gfx,frames=islandMonsterFrames[id];
   if(!frames)return null;
   const duration=clip=>frames['d0/'+clip].reduce((sum,frame)=>sum+frame[5],0);
   return {id,avatar:'oil-parasol',role:spec.role,weapon:'parasol',renderScale:appearance.renderScale,
    walkProfile:{stepMs:duration('walk')},attackMs:duration('attack')};
  }
  const gender=Number(spec.gender)===1?1:0;
  const match=Object.entries(A?.avatars||{}).find(([,a])=>a.role===spec.role&&Number(a.gender)===gender);
  if(!match)return null;
  const [avatar,a]=match;
  const mode=['bow','singlebow'].includes(item?.type)?'bow':item?.mode;
  const weapon=[item?.type,mode,/staff/.test(item?.type||'')?'blunt':null,'unarmed'].find(key=>a.weapons.includes(key));
  return avatarLook(avatar,a,weapon)||avatarLook(avatar,a,'unarmed');
 }
 function hireBot(spec,x,y){
  const lv=Math.max(1,Math.min(100,spec.level|0||1));
  const rows=spec.equipment||(spec.weapon?[{...spec.weapon,slot:'weapon'}]:[]);
  const gear=rows.flatMap(row=>{
   const item=INTERFACE_CATALOG.items.find(item=>item.kind+':'+item.id===row.key);
   return item?[{...row,item,enchant:row.enchant||0}]:[];
  });
  const weapon=gear.find(row=>row.slot==='weapon');
  const ranged=['bow','singlebow'].includes(weapon?.item.type)?RANGED.bow:weapon?.item.type==='chainsword'?2:1;
  const look=mercenaryLook(spec,weapon?.item);
  if(!look)return null;
  const attack=weapon?ItemProperties.attackModifiers(weapon.item,ranged>1):{hit:0,damage:0};
  const ac=spec.combat?.ac??(10+gear.reduce((sum,row)=>sum+(row.item.kind==='armor'?(row.item.ac||0)-row.enchant:0),0));
  const npc={name:spec.name,kind:'L1Bot',gfx:look.id,level:lv,hp:spec.maxHp>0?spec.maxHp:40+lv*14,mp:spec.maxMp||0,ac,walk:look.walkProfile?.stepMs||640,attack:look.attackMs,ranged,skills:[],regeneration:null,aggressive:false};
  const mob={spawn:{bot:true,mapId:window.activeMapId||0,npc,heading:ri(0,7),respawn:[0,0]},region:[x-50,y-50,x+50,y+50],x,y,homeX:x,homeY:y,hp:npc.hp,heading:ri(0,7),rest:0,phase:Math.random()*1800,step:null,
   fp:{look,red:false,clan:'傭兵團',state:'hunt',think:0,chatAt:movementTime()+rnd(30000,90000),ready:0,target:null,since:movementTime(),pk:false,pkCd:Infinity,merc:spec.id,contractEnd:spec.until}};
  mob.fp.combatProfile={quality:Math.min(.98,lv/90),gear,weapon,attack,mercCombat:spec.combat};
  const learned=Array.isArray(spec.learnedSkills)?spec.learnedSkills:[];
  const skills=[...new Set(learned)].map(id=>playerSkillData.skills[id]).filter(Boolean);
  mob.fp.mercMagic={role:spec.role,wis:spec.wisdom??spec.stats?.wis??12,mp:npc.mp,intelligence:spec.intelligence??spec.stats?.int??10,
   mpRecoveryAt:movementTime()+5000,cooldowns:new Map(),skills};
  preloadLook(look);IslandMonsters.addAlly(mob);return mob;}
 const preloaded=new Set();
 function preloadLook(look){if(preloaded.has(look.id))return;preloaded.add(look.id);const files=new Set();for(const list of Object.values(islandMonsterFrames[look.id]||{}))for(const f of list)files.add(f[0]);IslandMonsters.preload([...files]);}
 function place(mob,x,y){mob.x=mob.homeX=x;mob.y=mob.homeY=y;mob.step=null;mob.fp.route=null;mob.fp.goal=null;mob.fp.huntGoal=null;mob.fp.target=null;mob.fp.state=safe(x,y)?'town':'hunt';mob.fp.since=movementTime();mob.spawn.mapId=window.activeMapId||0;}
 function bots(){return IslandMonsters.botList.filter(m=>(m.spawn.mapId||0)===(window.activeMapId||0));}
 // 路人留在自己所在區域；新區域的人數依地點變化，不把舊人搬到玩家旁邊。
 function areaDemand(map,x,y,town){
  const seed=Math.abs(Math.imul(Math.floor(x/64),73856093)^Math.imul(Math.floor(y/64),19349663)^Math.imul(map,83492791));
  return town?12+seed%7:2+seed%3;
 }
 // 野外補人與村莊分開計時，瞬移不能重置野外冷卻。
 let fieldNext=0,fieldCount=0;
 const fieldVisitor=b=>!b.fp.stall&&!b.fp.partyOwner&&!b.fp.merc&&!b.fp.social;
 const fieldDelay=()=>rnd(60000,120000);
 function addParasolLook(){
  if(!window.OilParasolAppearance||looks.some(l=>l.role==='油傘女'))return;
  const look=mercenaryLook({role:'油傘女'});
  if(look)looks.push(look);
 }
 function maintain(){
  addParasolLook();
  if(window.gameFlowState!=='playing'||!sceneStarted||!looks.length)return;
  const time=movementTime(),map=window.activeMapId||0,all=IslandMonsters.botList;
  if(!enabled){for(const b of all){IslandMonsters.removeAlly(b);used.delete(b.spawn.npc.name);}return;}
  if(window.Colosseum?.inside){for(const b of all)if(!b.fp.stall&&(b.spawn.mapId||0)===4){IslandMonsters.removeAlly(b);used.delete(b.spawn.npc.name);}return;} // 競技場只留真人
  for(const [name,until]of recentlyDeparted)if(time>=until)recentlyDeparted.delete(name);
  for(const b of all){
   if(b.fp.stall||b.fp.social||b.fp.partyOwner)continue;
   if((b.spawn.mapId||0)===map&&dist(b.x,b.y,worldX,worldY)<=32){
    b.fp.lastSeen=time;b.fp.lastSeenTown=safe(worldX,worldY);
   }
   else{b.fp.lastSeen??=time;if(time-b.fp.lastSeen>60000){ /* 2026-11-16：走遠超過 1 分鐘就下線（原 5 分鐘），讓路人經過後真的離開 */claimed.delete(b.fp.target);IslandMonsters.removeAlly(b);used.delete(b.spawn.npc.name);recentlyDeparted.set(b.spawn.npc.name,time+(b.fp.lastSeenTown?180000:600000));}}
  }
  const jumped=!lastObserver||map!==mapNow||dist(lastObserver.x,lastObserver.y,worldX,worldY)>40;
  const town=safe(worldX,worldY);
  if(jumped||lastObserver?.town!==town){
   arrivalAt=time;nextArrival=time;fieldCount=0;
   if(!town)fieldNext=Math.max(fieldNext,time+rnd(15000,30000));
  }
  mapNow=map;lastObserver={x:worldX,y:worldY,town};
  const list=bots();
  if(!redOn)for(const b of list.filter(b=>b.fp.red)){IslandMonsters.removeAlly(b);used.delete(b.spawn.npc.name);if(IslandMonsters.target===b){IslandMonsters.setTarget(null);IslandCombat.stop();}}
  stallTick(); // 村莊商人仍留在原定村莊，不受路人人口影響。
  if(town&&(time<arrivalAt||time<nextArrival))return;
  const near=list.filter(b=>(town?!b.fp.stall:fieldVisitor(b))&&!b.fp.hidden&&!b.fp.vanish&&dist(b.x,b.y,worldX,worldY)<=32);
  const want=areaDemand(map,worldX,worldY,town);
  if(!town){
   if(near.length<fieldCount)fieldNext=Math.max(fieldNext,time+fieldDelay());
   fieldCount=near.length;
   if(time<fieldNext)return;
  }
  if(near.length>=want||all.filter(b=>!b.fp.stall).length>=72)return;
  if(town)nextArrival=time+rnd(2500,6000);
  // 先讓普通路人在視野內出現，後續路人從外圍走入。紅名仍保持安全距離。
  const nearby=near.filter(b=>!b.fp.red&&dist(b.x,b.y,worldX,worldY)<=12).length;
  const red=nearby>0&&redOn&&!safe(worldX,worldY)&&near.filter(b=>b.fp.red).length<1&&Math.random()<.18;
  const spot=red?spotNear(worldX,worldY,20,22,false):
   (nearby<2&&spotNear(worldX,worldY,5,9))||spotNear(worldX,worldY,12,20);
  const mob=spot&&make(...spot,red);
  if(mob)window.FakePlayerAutonomy?.arrive(mob);
  if(!town){
   fieldNext=time+(mob?fieldDelay():10000);
   if(mob)fieldCount++;
  }
 }
 // 2026-11-19 設定「路人數量」：多＝原本人數、少＝約四成、關＝不出現。擺攤商人、傭兵、組隊中的不算路人，不會被移走。
 try{localStorage.removeItem('lineage-bot-density')}catch{} // 2026-11-19 使用者要求移除「路人數量」設定，清掉舊設定、路人固定照原本數量
 setInterval(maintain,2000);
 // ---- 每隻假人的行為（island-monsters.js advance 呼叫） ----
 const claimed=new WeakMap();
 function face(mob,tx,ty){const dx=Math.sign(tx-mob.x),dy=Math.sign(ty-mob.y),h=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]].findIndex(([x,y])=>x===dx&&y===dy);if(h>=0)mob.heading=h;}
 function wander(mob,now,stepToward,r){const f=mob.fp;if(now<f.think)return;f.think=now+rnd(1500,5000);if(Math.random()<.35)return;
  for(let i=0;i<6;i++){const x=mob.homeX+ri(-r,r),y=mob.homeY+ri(-r,r);if(stepToward(mob,x,y,now)){f.goal=[x,y];return;}}}
 // 村莊雙向保護：出手與傷害落下時都檢查，踏入安全區立即停戰。
 function canFight(mob){if(mob?.spawn?.peer)return !!window.ArenaBattle?.canHit(mob);return !!mob?.fp&&!mob.fp.hidden&&!mob.fp.vanish&&!mob.fp.stall&&mob.fp.partyOwner!==window.activeCharacterId&&mob.hp>0&&(mob.spawn.mapId||0)===(window.activeMapId||0)&&!safe(worldX,worldY)&&!(typeof movementTween!=='undefined'&&movementAnimating()&&safe(movementTween.fromTileX,movementTween.fromTileY))&&!safe(mob.x,mob.y)&&(!mob.step||!safe(mob.step.x,mob.step.y));}
 // 手動強制攻擊和掛機反擊都受安全區保護。
 function canAttack(mob){if(mob?.spawn?.peer)return !!window.ArenaBattle?.canHit(mob);return (window.ForceAttack?.on||IslandCombat.canRetaliate(mob))&&canFight(mob);}
 function canPartyAttack(mob){
  return !!mob?.fp?.red&&canFight(mob)&&
   (mob.fp.pk&&mob.fp.enemyId===window.activeCharacterId||IslandMonsters.target===mob&&canAttack(mob));
 }

 const gearPools=new Map();
 function combatProfile(mob){
  const f=mob.fp,n=mob.spawn.npc;
  if(f.combatProfile)return f.combatProfile;
  const role=f.look.role,mode=f.look.weapon,key=role+'/'+mode;
  if(!gearPools.has(key)){
   const valid=INTERFACE_CATALOG.items.filter(i=>(i.kind==='weapon'||i.kind==='armor')&&i.allowed?.includes(role)&&!/試煉|失去|封印|任務|修練者|劍身/.test(i.name)&&i.sourceRules?.safenchant>=0);
   const byPower=(a,b)=>(a.damage[0]+a.damage[1]-b.damage[0]-b.damage[1])||a.id-b.id;
   const weapons=valid.filter(i=>i.kind==='weapon'&&(mode==='wand'?i.type==='staff':i.type===mode||i.mode===mode)).sort(byPower);
   const armor=['helm','armor','cloak','glove','boots','tshirt'].map(type=>valid.filter(i=>i.kind==='armor'&&i.type===type&&i.ac<0).sort((a,b)=>b.ac-a.ac||a.id-b.id));
   gearPools.set(key,{weapons,armor});
  }
  let seed=2166136261;
  for(const char of n.name+'|'+n.level)seed=Math.imul(seed^char.charCodeAt(0),16777619);
  const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const quality=Math.min(.98,Math.max(.05,n.level/90+(next()-.5)*.5));
  const pool=gearPools.get(key),piece=list=>list[Math.floor((list.length-1)*Math.max(0,Math.min(.99,quality+(next()-.5)*.18)))];
  const gear=[piece(pool.weapons),...pool.armor.map(piece)].filter(Boolean).map(item=>{
   const cap=Math.max(0,Math.min(item.sourceRules.safenchant,Math.floor(n.level/9)));
   return {item,enchant:Math.floor(next()*(cap+1))};
  });
  const weapon=gear.find(g=>g.item.kind==='weapon'),ranged=mode==='bow'||mode==='wand';
  if(role==='戰士'&&weapon?.item.type==='blunt'&&!weapon.item.twoHand)gear.push({...weapon,slot:'weapon2'});
  const attack=weapon?ItemProperties.attackModifiers(weapon.item,ranged):{hit:0,damage:0};
  const bonusHp=gear.reduce((sum,g)=>sum+(g.item.bonuses?.hp||0),0);
  n.hp+=Math.round(n.level*(2+quality*3))+bonusHp;
  mob.hp=Math.min(n.hp,mob.hp+Math.round(n.level*(2+quality*3))+bonusHp);
  n.ac=10-Math.floor(n.level/6)+gear.reduce((sum,g)=>sum+(g.item.kind==='armor'?g.item.ac-g.enchant:0),0);
  f.combatProfile={quality,gear,weapon,attack};
  return f.combatProfile;
 }
 function attackDamage(mob,target){
  const profile=combatProfile(mob),n=mob.spawn.npc,t=mob.fp.partyOwner?window.ClassBuffs?.targetNpc?.(target)||target.spawn.npc:target.spawn.npc,weapon=profile.weapon;
  if(mob.fp.partyOwner&&weapon?.item.type==='kiringku'&&window.PlayerAbilityRules?.kiringkuDamage){
   const int=mob.fp.mercMagic?.intelligence??12;
   const damage=PlayerAbilityRules.kiringkuDamage({weapon:weapon.item,attributes:{int},initialInt:int},target,weapon.enchant||0);
   return window.PartyJobs?.strike(mob,target,damage)??damage;
  }
  const merc=profile.mercCombat;
  const hitBonus=merc?(n.ranged>1?merc.rangedHitBonus:merc.meleeHitBonus):profile.attack.hit+Math.floor((weapon?.enchant||0)/2)+Math.floor(n.level/6);
  const hitChance=clamp((n.level+hitBonus+(mob.fp.partyOwner&&mob.fp.jobUntil?.get(89)>movementTime()?3:0)+10+(t.ac||0))*5+(mob.fp.partyOwner?window.PetSkills?.teamHit()||0:0),5,95);
  if(Math.random()*100>=hitChance)return 0;
  const max=Math.max(1,weapon?.item.damage?.[t.size==='large'?1:0]||5);
  const baseDamage=merc?(n.ranged>1?merc.rangedBonus:merc.meleeBonus):Math.max(2,Math.floor(n.level*.65))+profile.attack.damage+(weapon?.enchant||0);
  const damage=Math.max(1,ri(1,max)+baseDamage);
  return window.PartyJobs?.strike(mob,target,damage)??damage;
 }
 const partyPotions=[[40012,75],[40011,45],[40010,22]];
 const partySpeedPotions=[
  ['haste',['40013','40018','140013','140018','42023','82196']],
  ['brave',['40733','82186']]
 ];
 function usePartySpeedPotions(mob,now){
  const f=mob.fp;
  if(!f.partyOwner||f.partyOwner!==window.activeCharacterId||now<(f.speedPotionAt||0)
   ||window.ClassBuffs?.canUsePotions?.(mob)===false)return;
  if(f.partySpeedOwner!==f.partyOwner){
   f.partySpeedOwner=f.partyOwner;
   f.partySpeedBuffs={};
  }
  const needs=partySpeedPotions.filter(([buff])=>!(f.partySpeedBuffs?.[buff]>now));
  if(!needs.length)return;
  f.speedPotionAt=now+2000;
  const inventory=OwnedInventory.snapshot,used=[];
  for(const [buff,ids] of needs){
   for(const id of ids){
    const key='etcitem:'+id;
    const [handler,seconds,gfx]=ITEM_USE_RULES.definitions[key]?.handler?.split(/\s+/)||[];
    if(handler!==(buff==='haste'?'brave.StatusHaste':'brave.StatusBrave')||!(Number(seconds)>0)
     ||!DBGameRules.takeItem(inventory,key,1))continue;
    used.push({buff,until:now+Number(seconds)*1000,gfx:Number(gfx)});
    break;
   }
  }
  if(!used.length||!OwnedInventory.applyChange(inventory,{skipAutoSell:true}))return;
  const timers=f.partySpeedBuffs??={};
  for(const {buff,until,gfx} of used){
   timers[buff]=until;
   if(gfx)IslandMonsters.playEffect(gfx,mob.x,mob.y,now,{follow:mob});
  }
 }
 function partySpeedFactor(mob,now){
  const f=mob?.fp;
  if(!f?.partyOwner||f.partyOwner!==window.activeCharacterId||f.partySpeedOwner!==f.partyOwner)return 1;
  const timers=f.partySpeedBuffs;
  return (timers?.haste>now ? .755 : 1)*(timers?.brave>now ? .755 : 1);
 }
 function partyPotion(mob,now){
  const f=mob.fp,max=mob.spawn.npc.hp;
  if(f.partyOwner!==window.activeCharacterId||!f.partyOwner||mob.hp<=0||mob.hp>=max*.82||now<(f.healAt||0)||window.ClassBuffs?.canUsePotions?.(mob)===false)return false;
  prices();
  const profile=combatProfile(mob);
  const choices=profile.quality>=.65?partyPotions:profile.quality>=.4?partyPotions.slice(1):partyPotions.slice(2);
  for(const [id,heal] of choices){
   const price=Math.ceil(SHOP_PRICE.get(id)||0);
   if(!price)continue;
   const inventory=OwnedInventory.snapshot;
   if(!DBGameRules.takeItem(inventory,'etcitem:40308',price))continue;
   if(!OwnedInventory.applyChange(inventory))return false;
   mob.hp=Math.min(max,mob.hp+Math.max(1,Math.round(heal*rnd(.8,1.2))));
   f.healAt=now+1800;f.hpShow=now+3000;
   IslandMonsters.playEffect(189,mob.x,mob.y,now,{follow:mob});
   return true;
  }
  return false;
 }
 function survival(mob,now,stepToward){
  const f=mob.fp,max=mob.spawn.npc.hp;
  if(f.partyOwner){
   combatProfile(mob);
   partyPotion(mob,now);
   return false;
  }
  f.potions??=ri(5,12);f.nerve??=rnd(.25,.48);
  if(safe(mob.x,mob.y)){f.potions=Math.max(f.potions,8);}
  if(mob.hp<max*.7&&now>=(f.healAt||0)&&f.potions>0&&window.ClassBuffs?.canUsePotions?.(mob)!==false){
   const magic=f.look.role==='法師'&&Math.random()<.5;
   mob.hp=Math.min(max,mob.hp+Math.round(max*(magic ? .3 : .22)));f.potions--;f.healAt=now+(magic?4500:1800);f.hpShow=now+3000;
   IslandMonsters.playEffect(magic?(typeof playerSkillData!=='undefined'?playerSkillData.skills[1]?.gfx:0)||189:189,mob.x,mob.y,now,{follow:mob});
  }
  const fighting=f.pk||f.target||f.partyTarget;
  if(!f.retreatUntil&&fighting&&mob.hp/max<f.nerve){f.retreatUntil=now+rnd(4000,7500);f.escapeAt=now+rnd(800,2200);f.escapeMap=window.activeMapId||0;f.pk=false;claimed.delete(f.target);f.target=null;f.partyTarget=null;f.boss=null;f.goal=null;f.route=null;f.state='hunt';say(mob,pick(FLEE));}
  if(!f.retreatUntil)return false;
  if(now>=f.escapeAt&&!mob.step){
   const spot=spotNear(mob.x,mob.y,10,20,null);
   if(spot){IslandMonsters.playEffect(169,mob.x,mob.y,now);place(mob,...spot);IslandMonsters.playEffect(169,mob.x,mob.y,now);f.pkCd=now+60000;f.retreatUntil=0;if(IslandMonsters.target===mob){IslandCombat.stop();IslandMonsters.setTarget(null);}return true;}
   f.escapeAt=now+1000;
  }
  if(now>=f.retreatUntil){f.retreatUntil=0;f.pkCd=now+30000;return false;}
  if(!mob.step){const dx=Math.sign(mob.x-worldX)||1,dy=Math.sign(mob.y-worldY);stepToward(mob,mob.x+dx*5,mob.y+dy*5,now);}
  return true;
 }
 function update(mob,now,stepToward){
  const f=mob.fp;if(!f||(mob.spawn.mapId||0)!==(window.activeMapId||0))return;
  if(mob.bubble&&now>mob.bubble.until)mob.bubble=null;
  if(now>=f.chatAt){f.chatAt=now+rnd(35000,90000);const lines=(window.NpcContext?.ambient(mob)||[]).filter(lineOk);if(lines.length&&Math.random()<.45)say(mob,pick(lines));}
  if(f.vanish){
   const field=fieldVisitor(mob)&&!safe(mob.homeX,mob.homeY);
   if(field&&!f.fieldReturn){
    f.fieldReturn=now+rnd(180000,300000);
    f.vanish=Math.max(f.vanish,f.fieldReturn);
   }
   if(now>=f.vanish){
    if(field&&!safe(worldX,worldY)&&dist(mob.homeX,mob.homeY,worldX,worldY)<=40){
     const count=bots().filter(b=>fieldVisitor(b)&&!b.fp.hidden&&!b.fp.vanish&&dist(b.x,b.y,worldX,worldY)<=32).length;
     if(now<fieldNext||count>=areaDemand(window.activeMapId||0,worldX,worldY,false)){
      f.vanish=Math.max(now+10000,fieldNext);return;
     }
    }
    const s=spotNear(mob.homeX,mob.homeY,2,8,f.red?false:null);if(s&&(!window.FakePlayerAutonomy||FakePlayerAutonomy.canReturn(mob,s,now))){
     if(field&&dist(s[0],s[1],worldX,worldY)<=32)fieldNext=now+fieldDelay();
     f.fieldReturn=0;f.vanish=0;f.hidden=false;f.pk=false;mob.hp=mob.spawn.npc.hp;
     window.FakePlayerAutonomy?.onReturn(mob,now);place(mob,...s);
    }else f.vanish=now+5000;
   }
   return;
  }
  if(now<(mob.ready||0))return;
  if(f.red&&!f.pk&&!f.stall&&!f.social&&!f.partyOwner&&!f.retreatUntil)pk(mob,now,stepToward);
  if(!f.stall&&!f.pk&&!f.social&&!f.partyOwner&&window.FakePlayerAutonomy?.update(mob,now,stepToward,{say,face,shoot,loot,claimed}))return;
  if(!f.stall&&survival(mob,now,stepToward))return;
  if(window.NpcSocial?.update(mob,now,stepToward))return;
  if(mob.step)return;
  if(f.stall){mob.hp=mob.spawn.npc.hp;if(now>=f.shoutAt){f.shoutAt=now+rnd(40000,90000);shout(mob);}return;}
  if((f.red||f.pk)&&pk(mob,now,stepToward))return;
  // 各自在所在地搜尋 BOSS，不以玩家位置集合
  const lvl=mob.spawn.npc.level;
  if(!f.red&&lvl>=14&&f.state!=='boss'&&now>=(f.bossLook||0)){f.bossLook=now+3000;const boss=IslandMonsters.around(mob.x,mob.y,14).find(isBoss);
   if(boss&&Math.random()<.2){claimed.delete(f.target);f.state='boss';f.boss=boss;f.target=boss;f.goal=null;if(Math.random()<.45)say(mob,pick(['王出了!集合!','衝王!','打王打王','有王!']));}}
  if(f.state==='boss'){if(!f.boss?.hp||dist(mob.x,mob.y,f.boss.x,f.boss.y)>40){if(f.boss&&!f.boss.hp&&Math.random()<.4)say(mob,pick(['王倒了!!','太爽了','有掉什麼嗎']));f.state='hunt';f.boss=null;f.target=null;}else f.target=f.boss;}
  // A hunting destination stops being valid when the player engages it or another bot claims it.
  if(f.huntGoal&&(!f.huntGoal.hp||f.huntGoal===IslandMonsters.target||f.huntGoal.alert||claimed.has(f.huntGoal))){f.goal=null;f.route=null;f.huntGoal=null;f.think=now;}
  // 繼續走向目標點（每步走完一格，下一格接著走）
  if(f.goal&&!f.target){if(dist(mob.x,mob.y,...f.goal)<=0||!stepToward(mob,...f.goal,now)){f.goal=null;f.think=now+rnd(900,3500);}return;}
  if(f.state==='town'){
   wander(mob,now,stepToward,5);
   if(now-f.since>rnd(25000,70000)){f.state='hunt';f.since=now;const s=spotNear(mob.x,mob.y,8,16,false);if(s){mob.homeX=s[0];mob.homeY=s[1];f.goal=s;}}
   return;}
  // 打怪
  if(f.state!=='boss'&&f.target&&(!f.target.hp||dist(mob.x,mob.y,f.target.x,f.target.y)>14||f.target===IslandMonsters.target)){claimed.delete(f.target);f.target=null;}
  if(!f.target&&now>=f.think){f.think=now+800;const lv=mob.spawn.npc.level;
   const c=IslandMonsters.around(mob.x,mob.y,10).filter(m=>!claimed.has(m)&&m!==IslandMonsters.target&&!m.alert&&(m.spawn.npc.level||1)<=lv+4&&!safe(m.x,m.y))
    .sort((a,b)=>dist(mob.x,mob.y,a.x,a.y)-dist(mob.x,mob.y,b.x,b.y))[0];
   if(c){f.target=c;claimed.set(c,mob);}else{const far=IslandMonsters.around(mob.x,mob.y,24).filter(m=>!claimed.has(m)&&m!==IslandMonsters.target&&!m.alert&&!safe(m.x,m.y)&&(m.spawn.npc.level||1)<=lv+4).sort((a,b)=>dist(mob.x,mob.y,a.x,a.y)-dist(mob.x,mob.y,b.x,b.y))[0];if(far){mob.homeX=far.x;mob.homeY=far.y;f.goal=[far.x,far.y];f.huntGoal=far;return;}f.think=now;wander(mob,now,stepToward,8);if(now-f.since>rnd(60000,120000)&&Math.random()<.4){f.state='town';f.since=now;}}}
  const t=f.target;if(!t)return;
  const reach=mob.spawn.npc.ranged||1,d=dist(mob.x,mob.y,t.x,t.y);
  if(d>reach||!IslandCombat.clearShot(mob.x,mob.y,t.x,t.y)){if(!stepToward(mob,t.x,t.y,now)){claimed.delete(t);f.target=null;f.think=now+1500;}return;}
  if(d===0){for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]])if(stepToward(mob,mob.x+dx*2,mob.y+dy*2,now))return;}
  if(now<f.ready)return;
  face(mob,t.x,t.y);const dur=f.look.attackMs;mob.action={clip:'attack',start:now,end:now+dur};f.ready=now+dur+rnd(150,500);
  const lv=mob.spawn.npc.level;
  if(reach>1)shoot(mob,t,now+dur*.45,f.merc?'bow':f.look.weapon);
  setTimeout(()=>{if(!t.hp||!mob.hp||f.hidden||f.retreatUntil||f.target!==t||(mob.spawn.mapId||0)!==(window.activeMapId||0))return;IslandMonsters.botHit(t,ri(3,9)+Math.floor(lv*.6),{attacker:mob});if(!t.hp){claimed.delete(t);if(f.target===t)f.target=null;loot(mob,t);if(Math.random()<.08)say(mob,pick(['又一隻','好爽','經驗+1','掉寶吧拜託']));}},dur*.45);
  survival(mob,now,stepToward);
 }
 // ---- 紅名 PK ----
 function pk(mob,now,stepToward){const f=mob.fp,name=mob.spawn.npc.name,lv=mob.spawn.npc.level,pd=dist(mob.x,mob.y,worldX,worldY);
  const ok=window.gameFlowState==='playing'&&!CharacterActions.dead&&canFight(mob);
  const visible=pd<=(window.ClassBuffs?.vision?.(mob)??14)&&IslandCombat.clearShot(mob.x,mob.y,worldX,worldY)&&!window.ClassBuffs?.invisible?.();
  if(f.pk){
   if(!ok||f.enemyId!==window.activeCharacterId||pd>14||safe(mob.x,mob.y)){if(CharacterActions.dead)say(mob,pick(RED_WIN));f.pk=false;f.pkCd=now+rnd(45000,90000);return false;}
   if(visible)f.pkLastSeen={x:worldX,y:worldY,until:now+3500};
   if(!visible&&(!f.pkLastSeen||now>=f.pkLastSeen.until)){f.pk=false;f.pkCd=now+rnd(15000,30000);f.goal=f.route=null;return false;}
   if(now<(f.pkReactAt||0))return true;
   const reach=mob.spawn.npc.ranged||1;
   if(pd===0){for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]])if(stepToward(mob,mob.x+dx*2,mob.y+dy*2,now))return true;}
   if(pd>reach||!visible){const point=visible?{x:worldX,y:worldY}:f.pkLastSeen;if(point)stepToward(mob,point.x,point.y,now);return true;}
   if(now<f.ready)return true;
   face(mob,worldX,worldY);const dur=f.look.attackMs;mob.action={clip:'attack',start:now,end:now+dur};f.ready=now+dur+rnd(200,600);
   if(reach>1)shoot(mob,{x:worldX,y:worldY},now+dur*.45,f.look.weapon);
   const attackMap=window.activeMapId||0,attackOwner=window.activeCharacterId;
   setTimeout(()=>{if(!f.pk||f.retreatUntil||CharacterActions.dead||!canFight(mob)||(window.activeMapId||0)!==attackMap||window.activeCharacterId!==attackOwner||dist(mob.x,mob.y,worldX,worldY)>reach||!IslandCombat.clearShot(mob.x,mob.y,worldX,worldY))return;
    const bonuses=window.activeTransformCard?.specialBonuses;
    const ac=(typeof previewArmorClass==='function'?Number(previewArmorClass())||10:10)-(bonuses?.pkAc||0),plv=window.activeCharacterLevel||1;
    if(Math.random()<clamp(.6+(lv-plv)*.02+(ac-10)*.025,.1,.95)){const n=window.ClassBuffs?.targetNpc?.(mob)||mob.spawn.npc,delta=(n.dmgup||0)-(mob.spawn.npc.dmgup||0)+Math.floor(((n.str||0)-(mob.spawn.npc.str||0))/2),raw=Math.max(0,ri(3,9)+Math.floor(lv*.6)+4+delta-(bonuses?.pkReduction||0)-(bonuses?.reduction_dmg||0)),dealt=window.ClassBuffs?.onHurt?.(mob,raw,null)??raw;if(dealt>0){
      CharacterActions.damage(dealt,{animate:!movementAnimating()&&!navigationPath.length});
      IslandCombat.retaliateAgainst(mob);
     }
     if(CharacterActions.dead){say(mob,pick(RED_WIN));window.GameChat?.say('【系統】你被 '+name+' 擊倒了。','sys');f.pk=false;f.pkCd=movementTime()+rnd(60000,120000);}}},dur*.45);
   return true;}

  // 紅名在野外視線內主動找玩家；不穿牆發現、不追安全區。
  if(f.red&&!['restock','retreat'].includes(f.intent)&&ok&&pd<=8&&visible&&now>=(f.pkCd||0)&&!f.retreatUntil&&!f.stall&&!f.social&&!f.partyOwner&&mob.hp>mob.spawn.npc.hp*.55&&(f.potions??8)>0){
   claimed.delete(f.target);f.target=f.partyTarget=f.huntGoal=f.goal=f.route=null;f.pk=true;f.enemyId=window.activeCharacterId;f.pkReactAt=now+rnd(450,900);f.pkLastSeen={x:worldX,y:worldY,until:now+3500};f.ready=Math.max(f.ready||0,f.pkReactAt);f.intent='pk';if(f.brain){f.brain.target=null;f.brain.last=null;}
   say(mob,pick(RED_LINES));window.GameChat?.say('【警告】紅名 '+name+' 盯上了你！','sys');return true;
  }
  return false;}
 function monsterHurt(mob,amount,now=movementTime(),attacker=null){const f=mob?.fp;if(!f||f.hidden||!mob.hp)return;amount=window.ClassBuffs?.allyIn?.(mob,amount)??amount;amount=window.PartyJobs?.defend(mob,amount,now)??amount;if(!(amount>0))return;if(!f.red&&!f.stall){combatProfile(mob);amount*=1-Math.min(.45,Math.max(0,10-mob.spawn.npc.ac)*.012);}mob.hp=Math.max(0,mob.hp-Math.max(1,Math.floor(amount)));f.hpShow=now+3000;window.CombatSound?.monsterHit?.(mob);window.FakePlayerAutonomy?.remember(mob,'hurt',attacker,now);if(mob.hp)return;window.FakePlayerAutonomy?.remember(mob,'death',attacker||f.target,now);claimed.delete(f.target);f.target=f.partyTarget=null;f.pk=false;f.goal=f.route=null;f.hidden=true;f.vanish=now+60000;mob.hp=mob.spawn.npc.hp;mob.step=mob.action=null;mob.bubble=null;if(IslandMonsters.target===mob){IslandMonsters.setTarget(null);IslandCombat.stop();}}
 // 玩家開啟強制攻擊後打到假人：被打就反擊；打倒得金幣，消失一分鐘
 function hurt(mob,amount){if(canAttack(mob))applyPkDamage(mob,amount);}
 function partyHit(mob,amount){if(amount>0&&canPartyAttack(mob))applyPkDamage(mob,amount);}
 function applyPkDamage(mob,amount){const f=mob.fp;mob.hp=Math.max(0,mob.hp-Math.max(1,Math.floor(amount)));f.hpShow=movementTime()+3000;window.CombatSound?.monsterHit?.(mob);
  if(!f.pk&&!f.retreatUntil&&mob.hp>0&&!CharacterActions.dead){f.pk=true;f.enemyId=window.activeCharacterId;claimed.delete(f.target);f.target=null;f.goal=null;f.route=null;say(mob,pick(['你敢打我?','找死','來啊']));}
  if(mob.hp>0)return;
  window.ClassBuffs?.clearTarget?.(mob);
  window.FakePlayerAutonomy?.remember(mob,'death',null,movementTime());
  const gold=f.red?mob.spawn.npc.level*40:0;IslandMonsters.playEffect(169,mob.x,mob.y,movementTime());
  if(gold)window.OwnedInventory?.receive('etcitem',40308,gold);
  window.GameChat?.say('【系統】你擊敗了 '+mob.spawn.npc.name+(gold?'，獲得 '+gold.toLocaleString()+' 金幣。':'。'),'sys');
  mob.hp=mob.spawn.npc.hp;f.retreatUntil=0;f.pk=false;f.target=null;f.goal=null;f.hidden=true;f.vanish=movementTime()+60000;mob.bubble=null;
  if(!IslandCombat.finishRetaliation(mob)&&IslandMonsters.target===mob){IslandMonsters.setTarget(null);IslandCombat.stop();}}
 // 寶物公告：照怪物掉寶表擲骰（只看掉率 ≤ 2% 的道具，機率 ×2）
 function loot(mob,t){const drops=(typeof killRewardData!=='undefined'?killRewardData:window.killRewardData)?.drops?.[t.spawn.npcId]||[];
  for(const d of drops){if(d.id===40308||!(d.chance>0)||d.chance>20000||Math.random()*1e6>=d.chance*2)continue;const item=itemById.get(d.id);if(!item)continue;
   window.GameChat?.say('【全服】'+mob.spawn.npc.name+' 打倒了 '+t.spawn.npc.name+'，獲得了【'+item.name+'】！','drop');
   if(dist(mob.x,mob.y,worldX,worldY)<=18)say(mob,pick(['哈哈哈 我的了!!!','發財了','感謝施主','出了出了!!']));return;}}
 // ---- 遠程飛行物：妖精的箭、法師的魔法彈 ----
 const shots=[];
 function shoot(mob,t,at,weapon){shots.push({fx:mob.x,fy:mob.y,tx:t.x,ty:t.y,start:at,end:at+Math.max(160,dist(mob.x,mob.y,t.x,t.y)*55),kind:weapon==='bow'?'arrow':'bolt',map:window.activeMapId||0});if(shots.length>40)shots.shift();}
 function drawShots(pen,view,now){if(!shots.length)return;const s=typeof characterRenderScale==='function'?characterRenderScale():1;
  for(let i=shots.length-1;i>=0;i--){const k=shots[i];if(now>=k.end||k.map!==(window.activeMapId||0)){shots.splice(i,1);continue;}if(now<k.start)continue;
   const p=(now-k.start)/(k.end-k.start),wx=k.fx+(k.tx-k.fx)*p,wy=k.fy+(k.ty-k.fy)*p,[px,py]=project(wx,wy),x=px*view.zoom+view.ox,y=py*view.zoom+view.oy-34*s;
   const [qx,qy]=project(k.tx,k.ty),ang=Math.atan2(qy*view.zoom+view.oy-34*s-y,qx*view.zoom+view.ox-x);
   pen.save();pen.translate(x,y);pen.rotate(ang);
   if(k.kind==='arrow'){pen.strokeStyle='#e8dcb0';pen.lineWidth=2*s;pen.beginPath();pen.moveTo(-12*s,0);pen.lineTo(8*s,0);pen.stroke();pen.fillStyle='#f4f0e0';pen.beginPath();pen.moveTo(10*s,0);pen.lineTo(5*s,-3*s);pen.lineTo(5*s,3*s);pen.fill();}
   else{const g=pen.createRadialGradient(0,0,0,0,0,9*s);g.addColorStop(0,'rgba(220,240,255,1)');g.addColorStop(.4,'rgba(120,190,255,.9)');g.addColorStop(1,'rgba(60,120,255,0)');pen.fillStyle=g;pen.beginPath();pen.arc(0,0,9*s,0,Math.PI*2);pen.fill();}
   pen.restore();}}
 // ---- 擺攤商人 ----
 // 商店資料（native-npc-dialog-data.js）比這支晚載入，第一次擺攤時才建價目表
 let SHOP_PRICE=null,stallPool=[],usefulPool=[];
 function prices(){if(SHOP_PRICE)return;SHOP_PRICE=new Map();for(const rows of [...Object.values((typeof NATIVE_NPC_DIALOGS!=='undefined'?NATIVE_NPC_DIALOGS:null)?.shops||{}),(typeof islandNpcServiceData!=='undefined'?islandNpcServiceData:null)?.shop||[]])for(const [id,,buy,pack,,ench] of rows){if(!(buy>0)||ench||id===40308)continue;const unit=buy/Math.max(1,pack|0);if(!SHOP_PRICE.has(id)||unit<SHOP_PRICE.get(id))SHOP_PRICE.set(id,unit);}
  stallPool=[...SHOP_PRICE.keys()].filter(id=>itemById.get(id)?.icon&&SHOP_PRICE.get(id)>=5&&SHOP_PRICE.get(id)<=30000&&stallOk(itemById.get(id)));
  usefulPool=stallPool.filter(id=>{const it=itemById.get(id),h=ITEM_USE_RULES.definitions[it.kind+':'+id]?.handler||'';return /^(hp.|mp.|brave.|teleport.)/.test(h)||it.type==='arrow'});}
 // 擺攤白名單（使用者 2026-11-14：假人不該賣家具這類）：裝備、箭、魔法書／精靈水晶、魔法材料、藥水、實用卷軸、磨刀石；家具、煙火、食物、船票、骰子、花束等不賣
 const STALL_HANDLER=/^(hp.|mp.|brave.|teleport.|magicreel.|Disintoxicat_Potion|Water_Essence|Appraisal_Reel|Scroll_CurseRemoval|Reactivating_Reel|Blank_MagicReel|Hone)/;
 function stallOk(it){if(!it)return false;if(it.kind==='weapon'||it.kind==='armor')return !/結婚|活動|紀念/.test(it.name);if(['arrow','material','spellbook'].includes(it.type))return true;const h=ITEM_USE_RULES.definitions[it.kind+':'+it.id]?.handler||'';if(it.type==='other'&&!/^Hone/.test(h))return false;return STALL_HANDLER.test(ITEM_USE_RULES.definitions[it.kind+':'+it.id]?.handler||'');}
 // ---- 時間線：開服第幾天決定市面上最高強化值 ----
 const WORLD_KEY='lineage-fake-world-start',DAY=86400000;
 function worldDay(){let s=0;try{s=Number(localStorage.getItem(WORLD_KEY))}catch{}if(!(s>0)){s=Date.now();try{localStorage.setItem(WORLD_KEY,String(s))}catch{}}return Math.floor((Date.now()-s)/DAY)+1;}
 function maxEnchant(day=worldDay()){return day<=1?0:day===2?3:day===3?4:day<=5?5:day<=7?6:day<=13?7:8;}
 const armorMax=()=>Math.min(6,Math.max(0,maxEnchant()-1));
 const lineOk=l=>{const m=l.match(/\+(\d+)/);return !m||Number(m[1])<=maxEnchant();};
 // ---- 擺攤貨品 ----
 // 強化裝備白名單：一般人會衝的武器／防具（不賣匕首、弓、皮甲；不賣高級、稀有裝備）
 const ENCH_WEAPONS=[31,29,37,41,52,64,98,143,148],ENCH_ARMORS=[20043,20006,20056,20154,20122,20163,20194,20242,20231];
 const W_SCROLL=40087,A_SCROLL=40074;
 // 價格＝衝裝成本：武捲 8 萬、防捲 4 萬；安定值內照張數，過安定值要算蒸發風險（+7 武器約 100～150 萬）
 function enchPrice(id,n,weapon){const base=Math.max(500,Math.round((SHOP_PRICE.get(id)||20000)*rnd(.9,1.2)));let p;
  if(weapon)p=n<=6?80000*n*rnd(1,1.15):n===7?560000*rnd(1.8,2.7):640000*rnd(4,5.5);
  else p=n<=4?40000*n*rnd(1,1.15):n===5?200000*rnd(1.8,2.6):240000*rnd(3.5,5);
  return Math.round((p+base)/1000)*1000;}
 function enchItem(){const weapon=Math.random()<.6,max=weapon?maxEnchant():armorMax();if(max<1)return null;
  let n=ri(Math.max(1,max-3),max);if(n>=7&&Math.random()<.5)n=ri(4,6);/* 高強化比較少見 */
  const id=pick(weapon?ENCH_WEAPONS:ENCH_ARMORS),item=itemById.get(id);if(!item)return null;
  return {id,key:item.kind+':'+id,qty:1,price:enchPrice(id,n,weapon),enchant:n};}
 const stallName=it=>(it.enchant?'+'+it.enchant+' ':'')+(itemById.get(it.id)?.name||'道具');
 function genStall(){prices();const items=[],ids=new Set();
  // 約 4 成攤位有強化裝備（第 1 天沒有）
  if(maxEnchant()>0&&Math.random()<.4)for(let i=ri(1,2);i>0;i--){const e=enchItem();if(e&&!ids.has(e.key+'+'+e.enchant)){ids.add(e.key+'+'+e.enchant);items.push(e);}}
  // 施法卷軸：武捲 8～8.4 萬、防捲 4～4.1 萬（商店 8.5 萬／4.1 萬）
  if(Math.random()<.45){const w=Math.random()<.5,id=w?W_SCROLL:A_SCROLL;ids.add(id);items.push({id,key:'etcitem:'+id,qty:ri(1,5),price:w?ri(80,84)*1000:ri(400,410)*100});}
  const n=items.length+ri(2,4);let guard=0;
  while(items.length<n&&guard++<200){const id=pick(usefulPool.length&&Math.random()<.7?usefulPool:stallPool);/* 七成賣實用品：藥水、卷軸、箭 */if(ids.has(id))continue;ids.add(id);const item=itemById.get(id),stack=!!ITEM_USE_RULES.definitions[item.kind+':'+id]?.stackable;
   const unit=SHOP_PRICE.get(id),qty=stack?Math.max(1,Math.min(pick([5,10,20,50,100]),Math.floor(200000/unit))):1,price=Math.max(1,Math.round(unit*rnd(.9,1.6)));items.push({id,key:item.kind+':'+id,qty,price});}
  return {items,restock:movementTime()+rnd(240000,420000)};}
 function shout(mob){const st=mob.fp.stall,b=st?.buys?.length&&Math.random()<.35?pick(st.buys):null;
  if(b){say(mob,'【收】'+(itemById.get(b.id)?.name||'道具')+' 每張 '+b.price.toLocaleString()+' 金');return;}
  const it=st?.items?.length&&pick(st.items);if(!it)return;
  say(mob,'【賣】'+stallName(it)+(it.qty>1?' ×'+it.qty:'')+' '+it.price.toLocaleString()+' 金');}
 // 收購（防洗錢，使用者 2026-11-14）：只收武捲、防捲，價錢低於任何攤位賣價（武 8 萬起、防 4 萬起）與商店價，一攤最多收幾張
 function genBuys(){if(Math.random()<.5)return [];const out=[];
  if(Math.random()<.6)out.push({id:W_SCROLL,key:'etcitem:'+W_SCROLL,want:ri(1,5),price:ri(750,790)*100});
  if(!out.length||Math.random()<.4)out.push({id:A_SCROLL,key:'etcitem:'+A_SCROLL,want:ri(1,5),price:ri(370,395)*100});
  return out;}
 // ---- 擺攤商人時間表（只在奇岩村莊、銀騎士村莊）----
 const STALL_TOWNS={giran:{name:'奇岩村莊',map:4,x:33421,y:32813,cap:20,r:[3,16]},silver:{name:'銀騎士村莊',map:4,x:33080,y:33395,cap:6,r:[2,9]}};
 const H=3600000,MIN=60000,STALL_POOL=55,STALL_VER=2;
 let stalls=loadJson(STALL_KEY);
 if(stalls)migrateClans(stalls,STALL_KEY);
 function stallInit(){if(stalls&&stalls.length&&stalls.every(s=>s.v===STALL_VER&&lookOf(s.look)))return;const now=Date.now(),pool=looks.filter(l=>l.weapon!=='bow'),names=new Set();stalls=[];
  for(let i=0;i<STALL_POOL*4&&stalls.length<STALL_POOL;i++){const look=pick(pool),g=A.avatars[look.avatar]?.gender?1:0,name=pick([...STALL_FIRST[g],...STALL_FIRST[2]])+pick(STALL_SHOP);if(names.has(name))continue;names.add(name);
   // 一開始就是「穩定狀態」：每人隨機落在自己週期（擺攤＋休息 3 小時）的某一點
   const d=rnd(30*MIN,3*H),start=now-rnd(0,d+3*H);stalls.push({v:STALL_VER,name,look:lookKey(look),clan:rollClan(false),clanV:1,town:null,spot:null,start,end:start+d,items:null,buys:null});}
  saveJson(STALL_KEY,stalls);}
 function roll(s,now){let changed=false;while(now>=s.end){const off=s.end+3*H;s.start=off;s.end=off+rnd(30*MIN,3*H);s.town=null;s.spot=null;s.items=null;s.buys=null;changed=true;}return changed;}
 const isLive=(s,now)=>now>=s.start&&now<s.end;
 // 開攤時才選村：奇岩約 8 成；奇岩不到 10 人優先補奇岩、銀騎士沒人優先補銀騎士；滿了去另一村，兩村都滿這輪不擺
 function pickTown(now){const c={giran:0,silver:0};for(const o of stalls)if(o.town&&isLive(o,now))c[o.town]++;
  let t=c.giran<10?'giran':c.silver<1?'silver':Math.random()<.8?'giran':'silver';if(c[t]>=STALL_TOWNS[t].cap)t=t==='giran'?'silver':'giran';return c[t]>=STALL_TOWNS[t].cap?null:t;}
 function stallSpot(s){const t=STALL_TOWNS[s.town];for(let i=0;i<160;i++){const r=rnd(...t.r),a=Math.random()*Math.PI*2,x=Math.round(t.x+Math.cos(a)*r),y=Math.round(t.y+Math.sin(a)*r);
   if(!TeleportScrolls.canLand(x,y)||!safe(x,y))continue;if(stalls.some(o=>o!==s&&o.town===s.town&&o.spot&&dist(o.spot[0],o.spot[1],x,y)<2))continue;return [x,y];}return null;}
 let stallSaveAt=0;
 function stallTick(){if(!looks.length)return;stallInit();const now=Date.now(),map=window.activeMapId||0;let dirty=false;
  // 舊版時間表留下的攤位假人（已不在名單）直接收掉
  for(const m of [...IslandMonsters.botList])if(m.fp?.stall&&!stalls.includes(m.fp.stallRef)){IslandMonsters.removeAlly(m);used.delete(m.fp.stallName);}
  for(const s of stalls){if(roll(s,now))dirty=true;let live=isLive(s,now);
   if(live&&!s.town){s.town=pickTown(now);if(!s.town){s.end=now;live=false;}dirty=true;}
   const t=live&&STALL_TOWNS[s.town],mob=IslandMonsters.botList.find(m=>m.fp?.stallRef===s||m.fp?.stallName===s.name);
   if(live&&map===t.map){if(!s.spot){s.spot=stallSpot(s);dirty=true;}if(!s.items){s.items=genStall().items;s.buys=genBuys();dirty=true;}}
   const near=live&&map===t.map&&s.spot&&dist(s.spot[0],s.spot[1],worldX,worldY)<=32;
   if(near&&!mob)makeStallMob(s);
   else if(mob&&!near){if(!live&&dist(mob.x,mob.y,worldX,worldY)<=20)IslandMonsters.playEffect(169,mob.x,mob.y,movementTime());IslandMonsters.removeAlly(mob);used.delete(s.name);}
   else if(mob)mob.fp.stall=s;}
  if(dirty||now-stallSaveAt>30000){stallSaveAt=now;saveJson(STALL_KEY,stalls);}}
 // 買強化裝備：一般交易沒有強化值，這裡自己扣金幣、放一筆帶 enchant 的物品
 function buyEnchanted(it){const next=OwnedInventory.snapshot,gold=next.find(e=>e.key==='etcitem:40308'&&!e.slot);
  if(!gold||gold.count<it.price)return '天幣不足。';gold.count-=it.price;if(!gold.count)next.splice(next.indexOf(gold),1);
  next.push({uid:'item-'+Date.now().toString(36)+'-fp'+Math.random().toString(36).slice(2,7),key:it.key,count:1,slot:null,enchant:it.enchant});
  return OwnedInventory.applyChange(next)?'':'背包欄位不足，交易未完成。';}
 function makeStallMob(s){const look=lookOf(s.look)||pick(looks),[x,y]=s.spot;used.add(s.name);
  const npc={name:s.name,kind:'L1Bot',gfx:look.id,level:ri(20,45),hp:500,mp:0,ac:0,walk:640,attack:look.attackMs,ranged:1,skills:[],regeneration:null,aggressive:false};
  const mob={spawn:{bot:true,mapId:STALL_TOWNS[s.town].map,npc,heading:4,respawn:[0,0]},region:[x-5,y-5,x+5,y+5],x,y,homeX:x,homeY:y,hp:npc.hp,heading:ri(3,5),rest:0,phase:Math.random()*1800,step:null,
   fp:{look,clan:s.clan,stall:s,stallRef:s,stallName:s.name,state:'stall',think:0,chatAt:Infinity,ready:0,target:null,since:movementTime(),shoutAt:movementTime()+rnd(3000,15000)}};
  preloadLook(look);IslandMonsters.addAlly(mob);return mob;}
 const saveStalls=()=>saveJson(STALL_KEY,stalls);
 let stallWin=null;
 function openStall(mob){if(window.gameFlowState!=='playing')return;stallWin?.remove();const f=mob.fp;if(!f?.stall)return;
  const el=(t,c,x)=>uiElement(t,c,x),w=el('section','fp-stall');w.style.zIndex=String(window.FloatingWindows?.frontLevel?.()||40);
  const head=el('div','fp-stall-head'),x=el('button','','✕');x.type='button';x.onclick=()=>{w.remove();stallWin=null;};head.append(el('b','',mob.spawn.npc.name+' 的攤位'),x);
  const list=el('div','fp-stall-list'),msg=el('div','fp-stall-msg');
  const gold=()=>OwnedInventory.items.filter(e=>e.key==='etcitem:40308').reduce((n,e)=>n+e.count,0);
  const have=key=>OwnedInventory.items.filter(e=>e.key===key&&!e.slot).reduce((n,e)=>n+e.count,0);
  function render(){list.replaceChildren();list.append(el('div','fp-stall-msg','【賣】'));for(const it of f.stall.items){const item=itemById.get(it.id),row=el('div','fp-stall-row'),buy=el('button','','買 1 個');buy.type='button';
    row.append(itemIcon(item),el('span','nm',stallName(it)+(it.qty>1?'（剩 '+it.qty+'）':'')),el('span','pr',it.price.toLocaleString()+' 金'),buy);
    buy.disabled=gold()<it.price;buy.onclick=()=>{if(dist(mob.x,mob.y,worldX,worldY)>8){msg.textContent='離攤位太遠了。';return;}const err=it.enchant?buyEnchanted(it):OwnedInventory.trade(it.key,1,it.price,false);
     if(err){msg.textContent=err;return;}it.qty--;if(!it.qty)f.stall.items.splice(f.stall.items.indexOf(it),1);msg.textContent='買到 '+stallName(it)+'。';saveStalls();render();};
    list.append(row);}
   if(!f.stall.items.length)list.append(el('div','fp-stall-msg','（賣完了）'));
   if(f.stall.buys?.length){list.append(el('div','fp-stall-msg','【收】把你身上的東西賣給他'));
    for(const b of f.stall.buys){const item=itemById.get(b.id),row=el('div','fp-stall-row'),sell=el('button','','賣給他 1 個');sell.type='button';
     row.append(itemIcon(item),el('span','nm',item.name+'（還收 '+b.want+'，你有 '+have(b.key)+'）'),el('span','pr',b.price.toLocaleString()+' 金'),sell);
     sell.disabled=have(b.key)<1;sell.onclick=()=>{if(dist(mob.x,mob.y,worldX,worldY)>8){msg.textContent='離攤位太遠了。';return;}const err=OwnedInventory.trade(b.key,1,b.price,true);
      if(err){msg.textContent=err;return;}b.want--;if(!b.want)f.stall.buys.splice(f.stall.buys.indexOf(b),1);msg.textContent='賣出 '+item.name+'，得到 '+b.price.toLocaleString()+' 金。';saveStalls();render();};
     list.append(row);}}
   msg.dataset.gold='目前金幣 '+gold().toLocaleString();}
  w.append(head,list,msg);game.append(w);stallWin=w;render();msg.textContent='目前金幣 '+gold().toLocaleString();}
 const stallCss=document.createElement('style');stallCss.textContent='.fp-stall{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(340px,92%);padding:8px 10px 10px;box-sizing:border-box;pointer-events:auto;background:linear-gradient(#1b1d21,#121417);border:1px solid #6e5a33;border-radius:8px;box-shadow:0 10px 30px #000c;color:#e8dcc0}'
  +'.fp-stall-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}.fp-stall-head b{color:#f0cf7c;font-size:15px}.fp-stall-head button{width:26px;height:24px;min-height:0!important;padding:0!important;background:linear-gradient(#4a3d26,#2a2216)!important;border:1px solid #9b8150!important;border-radius:4px;color:#f0dcae!important}'
  +'.fp-stall-list{display:grid;gap:5px;max-height:52vh;overflow:auto}.fp-stall-row{display:flex;align-items:center;gap:8px;padding:5px 8px;background:#0e0f11;border:1px solid #2e2c28;border-radius:6px;font-size:13px}'
  +'.fp-stall-row img{width:28px;height:28px;object-fit:contain;image-rendering:pixelated}.fp-stall-row .nm{flex:1;min-width:0}.fp-stall-row .pr{color:#ffd77a;font-variant-numeric:tabular-nums}'
  +'.fp-stall-row button{min-height:0!important;height:26px;padding:0 10px!important;font-size:12px!important;background:linear-gradient(#5e4c2a,#3b2f1b)!important;color:#ffe2a0!important;border:1px solid #a3864d!important;border-radius:5px!important}.fp-stall-row button:disabled{opacity:.45}'
  +'.fp-stall-msg{margin-top:6px;text-align:center;font-size:12px;color:#c9bd9c;min-height:16px}';document.head.append(stallCss);
 // ---- 名牌與對話泡泡（island-monsters.js 繪製時呼叫） ----
 function label(pen,mob,x,y,now){if(mob.fp?.vanish&&now>=mob.fp.vanish-150)return;y+=36*(typeof characterRenderScale==='function'?characterRenderScale():1); /* 影格上方留了武器揮動的空間，名牌往下貼近頭頂 */
  const name=mob.spawn.npc.name,clan=mob.fp?.clan;pen.textAlign='center';pen.lineWidth=3;pen.strokeStyle='#101010';
  pen.font='12px sans-serif';pen.fillStyle=mob.fp?.red?'#ff6a5a':'#e9f1ff';pen.strokeText(name,x,y);pen.fillText(name,x,y);
  let top=y-14;

  if(mob.fp?.hpShow>now){const w=36,h=4,r=Math.max(0,mob.hp/mob.spawn.npc.hp);pen.fillStyle='#1a1410';pen.fillRect(x-w/2-1,y+3,w+2,h+2);pen.fillStyle=mob.fp.red?'#e04030':'#c83a32';pen.fillRect(x-w/2,y+4,w*r,h);}
  if(clan){pen.font='10px sans-serif';pen.fillStyle=mob.fp?.red?'#d05050':'#9fd18b';pen.strokeText('['+clan+']',x,top);pen.fillText('['+clan+']',x,top);top-=13;}
  const b=mob.bubble;if(b&&now<b.until){pen.font='12px sans-serif';const w=Math.min(190,pen.measureText(b.text).width+14),h=20,bx=x-w/2,by=top-h-2;
   pen.fillStyle='rgba(255,252,240,.94)';pen.strokeStyle='#5a4a2a';pen.lineWidth=1;pen.beginPath();pen.roundRect?pen.roundRect(bx,by,w,h,6):pen.rect(bx,by,w,h);pen.fill();pen.stroke();
   pen.fillStyle='#2a2216';pen.fillText(b.text.length>14?b.text.slice(0,14)+'…':b.text,x,by+14);top=by;}
  return top;
 }
 // ---- 回話 ----
 document.addEventListener('player-chat',e=>{
  const text=String(e.detail||'');if(window.NpcSocial?.handlePublic(text))return;
  const near=bots().filter(b=>window.NpcContext?.available(b));if(!near.length)return;
  const b=pick(near),owner=window.activeCharacterId;const reply=window.NpcContext?.reply(b,text);if(!reply)return;
  setTimeout(()=>{if(owner!==window.activeCharacterId||!window.NpcContext?.available(b))return;const current=NpcContext.reply(b,text);if(current)say(b,current);},rnd(900,2200));
 });
 // ---- 密語：玩家 /密 名字 內容 → 找同名假人（任何地圖），1.5～4 秒後回密語；找不到就「不在線上」 ----
 function whisperReply(b,text){
  const f=b.fp||{};if(f.stall)return null;
  if(f.red)return f.pk?'別跑，野外見！':'有事嗎？';
  if(window.NpcContext?.busy(b))return f.retreatUntil||b.hp<b.spawn.npc.hp*.4?'我在撤退補血，等安全了再聊。':'正在打怪，等我打完再聊。';
  const reply=window.NpcContext?.reply(b,text);if(reply)return reply;
  if(/組|隊|一起|交易|買|賣|收/.test(text))return '我不在你附近，要集合或交易先約個村莊。';
  if(/王|boss|巴風特|死亡騎士/i.test(text))return '我看不到你那邊，先確認是哪個地點。';
  if(/哈囉|你好|嗨|安安|hi|hello/i.test(text))return '嗨，有什麼事嗎？';
  if(/謝/.test(text))return '不客氣。';
  return '你想問什麼？可以說清楚一點。';
 }
 document.addEventListener('player-whisper',e=>{const to=String(e.detail?.to||''),text=String(e.detail?.text||'');
  if(window.NpcSocial?.handleWhisper(to,text))return;
  const b=IslandMonsters.botList.find(x=>x.spawn.npc.name===to);
  if(!b||b.fp?.hidden){setTimeout(()=>window.GameChat?.say('【系統】'+to+' 目前不在線上。','sys'),300);return;}
  const reply=whisperReply(b,text);if(reply)setTimeout(()=>window.GameChat?.say('[密語] '+to+'：'+reply,'whisper'),rnd(1500,4000));});
 function setEnabled(on){enabled=!!on;maintain();}
 function setRed(on){redOn=!!on;maintain();}
 return {hireBot,shoot,canFight,canPartyAttack,partyHit,combatProfile,attackDamage,partyPotion,usePartySpeedPotions,partySpeedFactor,canAttack,update,label,hurt,monsterHurt,drawShots,openStall,get stalls(){stallInit();return stalls;},get stallItemIds(){prices();return [...stallPool,...ENCH_WEAPONS,...ENCH_ARMORS];},sampleStall:()=>genStall().items.map(i=>itemById.get(i.id)?.name),setRed,get redOn(){return redOn;},get count(){return bots().length;},get enabled(){return enabled;},setEnabled,looks};
})();window.FakePlayers=FakePlayers;
