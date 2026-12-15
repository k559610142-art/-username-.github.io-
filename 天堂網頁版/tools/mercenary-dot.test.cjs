const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=name=>fs.readFileSync(__dirname+'/../data/'+name+'.js','utf8');
test('傭兵團紅點只顯示本角色到期且未領取的任務',async()=>{
 let now=1000,active={character_id:'a',ends_at:new Date(2000).toISOString()};
 const events=new EventTarget(),dot={hidden:true},button={querySelector:()=>dot,setAttribute(k,v){this[k]=v}};
 const c={activeCharacterId:'a',gameFlowState:'playing',Event,Date:class extends Date{static now(){return now}},
  addEventListener:events.addEventListener.bind(events),dispatchEvent:events.dispatchEvent.bind(events),
  document:{createElement:()=>({}),head:{append(){}},addEventListener(){},hidden:true},setInterval(){},
  gameDialogContent:{querySelector:()=>button},TmCloud:{mercenaryEnabled:true,getMercMission:async()=>({active})}};
 c.window=c;vm.createContext(c);
 vm.runInContext(read('mercenary'),c);
 const menu=read('reference-menu');
 vm.runInContext(menu.slice(menu.indexOf('function updateMercMissionDot'),menu.indexOf('function updateMailDot')),c);
 await c.Mercenary.checkMission();c.updateMercMissionDot();assert.equal(dot.hidden,true);
 now=2000;c.Mercenary.tick();assert.equal(dot.hidden,false);assert.match(button['aria-label'],/可領取/);
 c.activeCharacterId='b';c.Mercenary.tick();assert.equal(dot.hidden,true);
 await c.Mercenary.checkMission();assert.equal(dot.hidden,true);
 c.activeCharacterId='a';await c.Mercenary.checkMission();assert.equal(dot.hidden,false);
 active=null;now+=31000;await c.Mercenary.checkMission();assert.equal(dot.hidden,true);
 c.TmCloud.mercenaryEnabled=false;c.LocalServerClient={online:true};
 const k={mode:'follow',until:1000};c.GameEntry={characters:[{id:'a',mercContract:k}]};
 c.Mercenary.tick();assert.equal(dot.hidden,true);
 k.mode='mission';c.Mercenary.tick();assert.equal(dot.hidden,false);
 k.claimed=true;c.Mercenary.tick();assert.equal(dot.hidden,true);
});
