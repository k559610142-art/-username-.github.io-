// Live party and summon bars below the player's HUD; all values come from current game state.
const PartyHud=(()=>{
 const game=document.querySelector('.game'),root=document.createElement('aside');root.className='party-hud';root.hidden=true;root.setAttribute('aria-label','目前隊伍與召喚怪物');game.append(root);
 const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const controls=el('div','party-hud-controls'),panels=el('div','party-hud-panels');
 const groups=[['party','隊伍'],['summons','寵物']].map(([key,label])=>{
  const button=el('button','party-hud-toggle'),panel=el('section','party-hud-panel');
  button.type='button';panel.id='party-hud-'+key;button.setAttribute('aria-controls',panel.id);
  button.hidden=true;panel.hidden=true;button.setAttribute('aria-expanded','false');
  button.onclick=()=>{setExpanded({button,panel},panel.hidden);position();};
  controls.append(button);panels.append(panel);return {key,label,button,panel,signature:''};
 });
 root.append(controls,panels);
 let owner=null;
 function setExpanded({button,panel},expanded){
  panel.hidden=!expanded;button.setAttribute('aria-expanded',String(expanded));
  panels.hidden=groups.every(group=>group.panel.hidden);
 }
 const actors=new WeakMap(),summonIds=new WeakMap();
 let serial=0;
 function snapshot(){
  if(window.gameFlowState!=='playing'||!window.activeCharacterId)return {party:[],summons:[]};
  const party=[];
  for(const b of window.NpcSocial?.party||[]){if(b.fp?.partyOwner!==window.activeCharacterId||b.fp?.hidden)continue;party.push({id:String(b.spawn.spawnId??b.spawn.npcId??b.spawn.npc.name),name:b.spawn.npc.name,hp:b.hp,maxHp:b.spawn.npc.hp,label:b.fp.merc?'傭兵':'NPC',online:true,mode:window.PartySupport?.mode(b),mp:b.fp.mercMagic?.mp});actors.set(party[party.length-1],b);}
  for(const p of window.LocalServerClient?.party||[])party.push({...p,label:'玩家'});
  const summons=(window.Summons?.hudMobs??(window.Summons?.snapshot.length?Summons.mobs:[])).filter(m=>m.hp>0&&(m.spawn.mapId||0)===(window.activeMapId||0)).map(m=>{
   const selected=window.IslandMonsters?.support===m;
   const fast=window.ClassBuffs?.allyHasted?.(m);
   if(!summonIds.has(m))summonIds.set(m,++serial);
   const member={instance:summonIds.get(m),id:String(m.spawn.npcId),name:m.petLabel||m.spawn.npc.name,hp:m.hp,maxHp:m.spawn.npc.hp,label:fast?'加速中':m.petStats?.type||'召喚',online:true,selected,
    ...(m.petState?{petMp:m.petState.mp,petMaxMp:m.petStats.maxMp,petSkills:PetSkills.activeNames(m)}:{})};
   actors.set(member,m);return member;
  });
  return {party,summons};
 }
 function position(){
  const g=game.getBoundingClientRect(),hud=game.querySelector(':scope>.hud')?.getBoundingClientRect();
  const chat=['.oh-msg','.qh-chat','.reference-messages'].map(s=>game.querySelector(s)?.getBoundingClientRect()).find(r=>r?.height>0);
  let top=Math.max(8,(hud?.bottom??g.top+110)-g.top+14),bottom=g.height-100;const left=Math.max(6,(hud?.left??g.left+8)-g.left);
  if(chat){if(chat.top>=g.top+top+80)bottom=chat.top-g.top-10;else if(chat.bottom>g.top+top&&chat.bottom<g.top+g.height-100)top=chat.bottom-g.top+10;}
  root.style.left=left+'px';root.style.top=top+'px';root.style.maxHeight=Math.max(70,bottom-top)+'px';root.style.width=panels.hidden?'max-content':Math.min(210,Math.max(145,g.width*.38))+'px';
 }
 function row(member){
  const box=el('div','party-hud-member'+(member.online===false?' offline':'')),line=el('div','party-hud-name');
  const name=el('span','',member.name||member.id),type=el('small','',member.online===false?'離線':member.label);name.title=(member.name||'')+'｜ID：'+member.id;line.append(name,type);box.append(line);
  const known=Number.isFinite(member.hp)&&Number.isFinite(member.maxHp)&&member.maxHp>0,hp=known?Math.max(0,Math.min(member.maxHp,Math.ceil(member.hp))):0,max=known?Math.ceil(member.maxHp):0;
  const bar=el('div','party-hud-bar'),fill=el('i',''),text=el('span','',known?hp+' / '+max:'HP 資料待同步');fill.style.width=(known?hp/max*100:0)+'%';bar.append(fill,text);bar.setAttribute('role','meter');bar.setAttribute('aria-label',(member.name||member.id)+' 血量');if(known){bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax',String(max));bar.setAttribute('aria-valuenow',String(hp));}box.append(bar);
  if(member.petMaxMp){
   const mana=el('div','party-hud-bar party-hud-mana'),level=el('i','');
   level.style.width=member.petMp/member.petMaxMp*100+'%';
   mana.append(level,el('span','','MP '+member.petMp+' / '+member.petMaxMp));
   mana.setAttribute('role','meter');mana.setAttribute('aria-label',member.name+' 魔力');
   mana.setAttribute('aria-valuemin','0');mana.setAttribute('aria-valuemax',String(member.petMaxMp));mana.setAttribute('aria-valuenow',String(member.petMp));
   box.append(mana);
   if(member.petSkills.length)box.append(el('small','party-hud-skills','施放中：'+member.petSkills.join('、')));
  }
  const b=actors.get(member);
  if(b&&member.selected!==undefined&&window.IslandMonsters?.setSupport){
   const pick=el('button','party-hud-toggle',member.selected?'已選取 · 切回自己':'設為輔助目標');
   pick.type='button';pick.setAttribute('aria-pressed',String(member.selected));
   pick.onclick=e=>{
    e.stopPropagation();
    if(!Summons.mobs.includes(b)||!b.hp)return;
    IslandMonsters.setSupport(IslandMonsters.support===b?null:b);tick();
   };
   box.append(pick);
  }
  if(b&&member.mode){
   const control=el('button','party-hud-toggle',member.mode+' ↻');
   control.type='button';control.title='點擊切換戰鬥模式：'+PartySupport.modes.join('、');
   control.setAttribute('aria-label',member.name+' 戰鬥模式 '+member.mode+'，點擊切換');
   control.onclick=e=>{
    e.stopPropagation();
    const modes=PartySupport.modes;
    PartySupport.select(b,modes[(modes.indexOf(member.mode)+1)%modes.length]);tick();
   };
   box.append(control,el('small','',b.spawn.npc.mp?' MP '+member.mp+'/'+b.spawn.npc.mp:''));
  }
  return box;
 }
 function tick(){
  const character=window.gameFlowState==='playing'?window.activeCharacterId:null;
  if(owner!==character){owner=character;for(const group of groups)setExpanded(group,false);}
  const data=snapshot();
  root.hidden=!data.party.length&&!data.summons.length;
  for(const group of groups){
   const members=data[group.key],{button,panel}=group;
   button.hidden=!members.length;
   if(button.hidden)setExpanded(group,false);
   else button.textContent=group.label+'（'+members.length+'）';
   const signature=JSON.stringify(members);
   if(signature===group.signature)continue;
   group.signature=signature;panel.replaceChildren(...members.map(row));
  }
  if(!root.hidden)position();
 }
 const observer=new ResizeObserver(position);observer.observe(game);for(const node of [game.querySelector(':scope>.hud'),game.querySelector('.oh-msg'),game.querySelector('.qh-chat'),game.querySelector('.reference-messages')])if(node)observer.observe(node);
 setInterval(tick,250);tick();return {snapshot,refresh:tick};
})();window.PartyHud=PartyHud;
