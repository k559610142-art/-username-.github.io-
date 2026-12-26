const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
test('同圖真人、移動、變身、寵物、聊天去重、換圖與離線清除',async()=>{
 let now=1000,loop,paint,layer,rows=[],sent=[],chat=[],events={};
 function el(){return {style:{},children:[],append(...nodes){for(const n of nodes){n.remove();n.parent=this;this.children.push(n)}},remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this)},replaceChildren(){this.children=[]}}}
 const c={document:{createElement:el,querySelector:()=>({append(n){layer=n}}),addEventListener(k,fn){events[k]=fn}},
 setInterval(fn){loop=fn},addEventListener(){},requestAnimationFrame(fn){paint=fn;return 1},
 TmCloud:{signedIn:true,async nearby(owner,id,scene){sent.push(scene);return rows}},
 crypto,performance:{now:()=>now},worldX:300,worldY:400,activeMapId:4,activeCharacterId:'A',gameFlowState:'playing',
 nativeClassAppearance:()=>null,characterHeading:'S',characterLastAction:'idle',activeCharacterWeapon:()=>'unarmed',
 Summons:{mobs:[{hp:10,x:300,y:400,heading:5,spawn:{mapId:4,npc:{gfx:12}}}]},
 nativeMonsterFiles:new Set(),islandMonsterFrames:{12:{'d0/idle':[['sample.png',1,1,10,12,100]]}},
 GameChat:{say:t=>chat.push(t)},project:(x,y)=>[x,y],getRenderedSceneView:()=>({zoom:1,ox:0,oy:0}),characterRenderScale:()=>1,
 MonsterActions:{has:g=>g===10,draw:n=>{n.style.top='-80px';return true}}};
 c.window=c;vm.createContext(c);
 for(const f of ['character-data','character-action-data','character-motion'])vm.runInContext(read(f),c);
 c.characterCatalog=c.CHARACTER_ASSETS;c.fullCharacterAssets=c.CHARACTER_ACTION_ASSETS;
 const actions=read('character-actions');
 vm.runInContext(actions.slice(actions.indexOf('function fullCharacterPose'),actions.indexOf('const characterIncapacitated'))+actions.slice(actions.indexOf('function fullCharacterPath'),actions.indexOf('const characterFrameResources')),c);
 vm.runInContext(read('nearby-players'),c);
 const peer={id:'other',name:'B',role:'騎士',gender:0,x:303,y:400,look:{dir:'N'},pets:[{x:304,y:400,gfx:12}],messages:[{id:'1',text:'你好'}]};
 rows=[peer];await loop();paint(now);
 assert.equal(sent[0].pets.length,1);assert.equal(layer.children.length,2);
 const box=layer.children[0];assert.equal(box.children[1].textContent,'[真人] B');assert.match(box.children[0].style.backgroundImage,/男騎士/);
 now+=1600;peer.x=306;await loop();paint(now+400);assert.match(box.style.transform,/304/);
 assert.deepEqual(chat,['[附近] B：你好']);
 now+=1200;peer.look.gfx=10;peer.pets=[];await loop();paint(now);assert.equal(layer.children.length,1);assert.equal(box.children[1].style.top,'-80px');
 // 持續攻擊：動作播完會再播，不會停在最後一格；沒有新資料就停
 peer.look={dir:'S',action:'attack',weapon:'unarmed'};now+=1500;await loop();const at=now,body=box.children[0].style,len=c.fullCharacterAssets.avatars['男騎士'].timelines.unarmed_attack.durationMs;assert.ok(len>0&&len<1500);
 paint(at+1);const first=body.backgroundImage;paint(at+len-1);const last=body.backgroundImage;assert.notEqual(first,last);now=at+len+1;paint(now);assert.equal(body.backgroundImage,first);paint(at+3000);assert.equal(body.backgroundImage,last);
 events['player-chat']({detail:'/密 B test'});now+=1500;await loop();assert.equal(sent.at(-1).say,undefined);
 c.activeMapId=70;rows=[];await loop();assert.equal(layer.children.length,0);assert.equal(sent.at(-2),null);
 c.TmCloud.offlineOnly=true;await loop();assert.equal(sent.at(-1),null);
 // 世界 BOSS 場內不顯示名字；無限大戰照舊
 c.TmCloud.offlineOnly=false;for(const faint of [true,false]){c.NearbyPlayers.arena([peer],faint);const n=layer.children[0].children[1].style;assert.equal(n.display==='none',faint);c.NearbyPlayers.arena([]);assert.equal(layer.children.length,0);}
 // 世界 BOSS：動作圖每 50ms 最多換一次，人物位置仍每格更新
 c.NearbyPlayers.arena([peer],true);{const b=layer.children[0],st=b.children[0].style;paint(now+1000);st.backgroundImage='x';b.style.transform='x';paint(now+1020);assert.equal(st.backgroundImage,'x');assert.notEqual(b.style.transform,'x');paint(now+1060);assert.notEqual(st.backgroundImage,'x');}
});
