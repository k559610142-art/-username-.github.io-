// Local monster combat. Never scale the player's pets or regular monsters.
window.BossCombat=(()=>{
 const dragons=new Map([[45681,[1.7,1.15,.38]],[45682,[1.9,1.25,.35]],[45683,[1.65,1.1,.4]],[45684,[1.8,1.2,.39]]]);
 const is=m=>!!m?.spawn&&!m.spawn.ally&&!m.spawn.bot&&!m.spawn.minion&&(m.spawn.boss||/BOSS/i.test(m.spawn.npc?.name||''));
 // 競技場世界 BOSS（使用者 2026-12-26）：必定命中；普通攻擊擴散到目標周圍 3 格，傷害技能範圍至少 8 格
 const world=m=>!!m?.spawn?.arena&&!!m.spawn.boss,SPREAD=3,WIDE=8,WAVE=990904;
 // 必定命中：世界 BOSS，以及無限大戰第 6 關起的所有怪物（arena-battle.js create 設定 spawn.arena.sure）
 const sure=m=>world(m)||!!m?.spawn?.arena?.sure;
 const rage=m=>is(m)&&m.hp>0&&m.hp*10<m.spawn.npc.hp*3;
 // 變身階段的攻擊倍率（範本 battle[].power；尚未變身＝1）。有變身倍率時不再疊加低血量的 1.2 倍，倍率就是最終值
 const strength=m=>m?.form&&[].concat(m.spawn?.npc?.battle||[])[m.form-1]?.power||1;
 function scale(m,k,amount){
  const form=strength(m);if(m?.spawn?.arena)amount*=m.spawn.arena.power*form; // 無限大賽每關提高攻擊；世界 BOSS 再乘變身階段
  if(!is(m)||amount<=0)return amount;
  const level=m.spawn.npc.level,dragon=dragons.get(m.spawn.npcId);
  const factors=dragon||(level<50?[1.3,1.2,1.1]:level<70?[1.6,1.4,1.2]:level<90?[2,1.6,1.3]:level<110?[2.3,1.8,1.4]:level>=170?[1.8,1.35,1.12]:[2,1.5,1.2]);
  const magic=k?.type===2,ultimate=dragon&&k?.spell?.name?.includes('安息');
  const permille=ultimate?85:Math.round(factors[magic?2:k?1:0]*1000);
  const raw=amount*permille*(rage(m)&&form===1?12:10)/10000;
  return Math.floor(dragon?Math.min(raw,ultimate?1200:magic?950:800):raw);
 }
 const effects=new Map();
 const active=key=>effects.get(key)?.end>movementTime()&&!CharacterActions.dead;
 function effect(key,name,ms,id,value){
  const now=movementTime();
  if(now<(effects.get(key)?.guard||0))return;
  effects.set(key,{name,end:now+ms,guard:now+ms+3000,id,value});
  window.toast?.(name);
 }
 function list(now){
  return [...effects.values()].filter(e=>e.end>now).map(e=>({name:e.name,id:'boss-'+e.id,icon:'assets/interface/skills/'+e.id+'.png',description:e.name,remainingMs:e.end-now}));
 }
 function special(k){
  return [3,4,5,8,10,13,14,15].includes(k.type)||k.type===2&&[44,87,167].includes(k.id);
 }
 // skills.area from database/table-138, restricted to BOSS spells.
 const radii={"25":3,"53":4,"65":4,"70":3,"10012":5,"11064":7,"12035":3,"12046":4,"12057":3,"12066":4,"12067":3,"12068":3,"12071":10,"12072":3,"12073":4,"12077":3,"12079":3,"12081":3,"12088":3,"12091":3,"12093":3,"12095":3,"12097":3,"12098":3,"12099":3,"12102":4,"12107":6,"12111":6,"12117":15,"12120":3,"12121":15,"12122":3,"12123":3,"12125":6,"12126":15,"12128":3,"12129":4,"12130":15,"12131":3,"12133":15,"12134":3,"12135":10,"12136":6,"14012":15,"14013":15,"14014":15,"14015":15,"14016":6,"14017":3,"14020":3,"14044":5,"14045":6,"14046":5,"14047":4,"14048":3,"14049":3,"14050":6,"14051":6,"14052":3,"14053":6,"14054":5,"14078":5,"14086":10,"14112":6,"14114":10,"20002":3,"41437":3,"41450":3,"41452":3,"41458":4,"41459":10,"41477":3,"41478":2,"41480":6,"41482":6,"41484":3,"41487":3,"41489":3,"41523":3,"41524":10,"41526":3,"41548":12,"41549":12,"41550":18,"41551":12,"41552":18,"41568":2,"41604":3,"46172":5,"46173":8,"46177":2,"46179":5,"46180":1,"46182":4,"46183":3,"46185":5,"46187":4,"46190":3,"46193":5,"46194":8,"46195":6,"46197":8};
 function reach(m,k,r){
  if(!is(m))return r;
  if(k.type===3)return 14;
  if(k.type===1)return r;
  if(k.spell?.target==='none'&&radii[k.id])return radii[k.id];
  return Math.max(r,k.type===2&&!special(k)?6:4);
 }
 const fields=[];
 function tick(now){
  if(CharacterActions.dead){clear();return;}
  for(let i=fields.length-1;i>=0;i--){
   const f=fields[i];
   if(now>=f.end||f.map!==window.activeMapId||!f.mob.hp){fields.splice(i,1);continue;}
   if(now<f.next)continue;
   f.next=now+1000;
   IslandMonsters.playEffect(f.fire?762:169,f.x,f.y,now);
   if(Math.max(Math.abs(worldX-f.x),Math.abs(worldY-f.y))>2||!IslandCombat.clearShot(f.x,f.y,worldX,worldY))continue;
   if(f.fire)CharacterActions.damage(60,{animate:false});
   else if(!IslandNpcAi.poisoned)IslandNpcAi.infectPoison(now);
  }
 }
 function clear(){effects.clear();fields.length=0;}
 function cast(m,k,now){
  if(k.type===3){IslandMonsters.summonMinions(m,k,now);return;}
  if(window.ClassBuffs?.blocksNegative?.(k))return;
  if(k.type===15){
   fields.push({mob:m,x:worldX,y:worldY,map:window.activeMapId,fire:k.summon[0]===81157,next:now,end:now+5000});
   tick(now);return;
  }
  if(k.type===4)return effect('poly','強制變形（無法施法）',5000,67,{p:{gfx:k.poly},f:{},s:{}});
  if(k.type===5||k.id===87)return effect('stun','衝擊之暈',2000,87);
  if(k.type===8)return effect('potion','藥水侵蝕（回復量減半）',8000,71);
  if(k.type===10)return effect('heal','治癒侵蝕（治療量減半）',8000,19);
  if(k.type===13||k.id===167)return effect('wind','風之枷鎖（攻擊間隔增加）',6000,167);
  if(k.id===44){ClassBuffs.dispelBoss();NativePotions.cancelHaste();window.toast?.('魔法相消術');return;}
  if(k.id===64)return effect('silence','魔法封印',4000,64);
  if(k.id===71)return effect('frost','藥霜（禁止使用藥水）',5000,71);
  if(k.id===39){
   const drain=Math.min(mp,Math.ceil(m.spawn.npc.level/2));
   mp-=drain;m.mp=Math.min(m.spawn.npc.mp,m.mp+drain);stats();window.toast?.('魔力奪取 -'+drain+' MP');
  }
 }
 function splash(m,k,primary=null){
  if(!k||!is(m)||special(k)||!window.Summons)return;
  const area=Math.max(...(k.area||[]),0);
  const radius=radii[k.id]||area;
  const self=k.spell?.target==='none',cx=self?m.x:(primary?.x??worldX),cy=self?m.y:(primary?.y??worldY);
  if(!radius&&!primary)return;
  const targets=new Set([...Summons.battlePets,...Summons.healingSummons]);
  if(primary)targets.add(primary);
  for(const a of targets){
   if(!a.hp||(a!==primary&&(!radius||Math.max(Math.abs(a.x-cx),Math.abs(a.y-cy))>radius))||!IslandCombat.clearShot(m.x,m.y,a.x,a.y))continue;
   const npc=a.spawn.npc,def={ac:npc.ac||0,mr:npc.mr||0,reduction:npc.damageReduction||0};
   const r=k.type===2?NativeCombatRules.magical(m.spawn.npc,k,def):NativeCombatRules.physical(m.spawn.npc,def,Math.random,k);
   if(r.hit)Summons.hurt(a,scale(m,k,r.damage));
  }
 }
 function radius(k,m){
  const own=k?radii[k.id]||Math.max(...(k.area||[]),0):0;if(!world(m))return own;
  return k?k.type===1||k.type===2&&!special(k)&&k.spell?.damage?.some(Boolean)?Math.max(WIDE,own):own:SPREAD;
 }
 return {is,world,sure,WAVE,rage,strength,scale,radius,active,list,clear,cast,special,reach,tick,splash,get morph(){return active('poly')?effects.get('poly').value:null;}};
})();