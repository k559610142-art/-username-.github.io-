// 用法：node tools/kungfu-santa/build-battle.cjs（在 天堂網頁版 執行；先由 puppet.html 輸出每個階段的 .webp.json 到本資料夾）
const HD=2.4; // 圖集是遊戲內大小的幾倍：越大人物越小、越銳利（手機橫向要看得到臉）
// 變身階段：依血量由高到低。加新階段就加一列，並上傳圖集與立繪
const FORMS=[
 {gfx:990905,hp:80,title:'爆衣變身',sheet:'kungfu-santa-battle2.webp',art:'assets/interface/kungfu-santa-battle.webp?v=1'},
 {gfx:990906,hp:70,title:'賽亞老人1',say:'變身賽亞老人1',tone:'gold',sheet:'kungfu-santa-saiyan1.webp',art:'assets/interface/kungfu-santa-saiyan1.webp?v=1'},
 {gfx:990907,hp:60,title:'賽亞老人2',say:'變身賽亞老人2',tone:'gold',sheet:'kungfu-santa-saiyan2.webp',art:'assets/interface/kungfu-santa-saiyan2.webp?v=1'},
 {gfx:990908,hp:50,title:'賽亞老人3',say:'變身賽亞老人3',tone:'gold',sheet:'kungfu-santa-saiyan3.webp',art:'assets/interface/kungfu-santa-saiyan3.webp?v=1'},
 {gfx:990909,hp:30,title:'終極賽亞老人',say:'變身終極賽亞老人',tone:'gold',sheet:'kungfu-santa-ultimate.webp',art:'assets/interface/kungfu-santa-ultimate.webp?v=1'}
];
for(const f of FORMS)f.side=f.sheet.replace('.webp','-side.webp'); // 側面圖集（puppet.html?form=N&side=1）
// 攻擊倍率（使用者 2026-12-26）：未變身 1 倍，boss-combat.js 的 strength() 讀取
FORMS.forEach((f,i)=>f.power=[1.5,2,2.5,3,5][i]);
for(const f of FORMS.slice(3))f.ki=1; // 會龍拳／龜派氣功／元氣彈
// 變身影片與原聲（使用者 2026-12-26 提供）：爆衣、賽亞老人1～3 各一段；終極沒有影片，只借用第 4 段的聲音
FORMS.forEach((f,i)=>{f.roar='santa-morph'+Math.min(4,i+1);if(i<4){f.film='assets/interface/kungfu-santa-morph'+(i+1)+'.mp4?v=1';f.filmMs=[2083,2750,4333,4583][i];}});
const fs=require('fs'),read=file=>file&&Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(__dirname+'/'+file+'.json','utf8'))).map(([k,l])=>[k,l.map(r=>r.map((v,i)=>i===4?v:+(v*2/HD).toFixed(3)))]));
fs.writeFileSync(__dirname+'/../../data/kungfu-santa-battle.js',`// 功夫聖誕老人的變身階段（使用者 2026-12-26）：世界 BOSS 血量剩 hp% 時換成該階段外觀，演出與切換在 arena-battle.js 的 battleForm。
// 圖集由 tools/kungfu-santa/puppet.html 拆使用者原圖輸出（${HD} 倍解析度，只存原圖朝向，面向右側的方向由遊戲鏡射），build-battle.cjs 產生本檔，不要手改。
(() => {
 const forms=${JSON.stringify(FORMS)};
 // 每階段的動作影格：[x偏移,y偏移,寬,高,毫秒,圖集x,圖集y]（1 倍值）
 const frames=${JSON.stringify(FORMS.map(f=>read(f.sheet)))};
 // 側面圖集（面向左）
 const sides=${JSON.stringify(FORMS.map(f=>read(f.side)||null))};
 forms.forEach((form,i)=>{
  nativeMonsterFiles.add(form.sheet);if(form.side)nativeMonsterFiles.add(form.side);
  // 方向 0＝左上、順時針；1～4 面向右側用鏡射。1（正上）與 5（正下）的待機、走路用正面圖，其餘用側面圖；變身、旋風只有正面，普攻、出掌、倒地與三招氣功只有側面。走路 16 格＝左右各一步，走兩格地圖播完一輪（island-monsters.js 的 stride）。最後一欄＝[圖集倍率, 鏡射]
  islandMonsterFrames[form.gfx]=Object.fromEntries([0,1,2,3,4,5,6,7].flatMap(d=>{const flip=d>0&&d<5;const front=d===1||d===5,side=sides[i]||{};return Object.keys({...frames[i],...side}).map(clip=>{const use=side[clip]&&(!front||!frames[i][clip]);return ['d'+d+'/'+clip,(use?side:frames[i])[clip].map(([x,y,w,...r])=>[use?form.side:form.sheet,flip?-x-w:x,y,w,...r,4096,[${HD},flip]])];});}));
  combatSoundData[form.gfx]=combatSoundData[990901];
 });
 islandMonsterTemplates[990901].battle=forms;
})();
`);
