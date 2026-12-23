(() => {
 const prefixes={cards:'lineage-web-transform-cards-v1:',tdj:'lineage-web-tdj-systems-v1:'};
 const read=(kind,id)=>{
  try{return JSON.parse(localStorage.getItem(prefixes[kind]+id)||'null');}catch{return null;}
 };
 const archiveKey=(account=entryAccount)=>'lineage-account-collections-archive:'+account;
 const dollId=id=>typeof DOLL_ID_ALIASES==='undefined'?id:DOLL_ID_ALIASES[id]||id;
 const write=(kind,id,value)=>localStorage.setItem(prefixes[kind]+id,JSON.stringify(value));
 const rows=()=>typeof entryCharacters==='undefined'?[]:entryCharacters.filter(Boolean);
 function maxCounts(tables){
  const result=Object.create(null);
  for(const table of tables)for(const [id,count] of Object.entries(table||{}))
   if(Number.isSafeInteger(count)&&count>0)result[id]=Math.max(result[id]||0,count);
  return result;
 }
 function withShared(kind,own,shared){
  if(kind==='cards')return {...own,owned:shared.owned};
  const {ringOwned,...wuhun}=own?.wuhun||{};
  return {...own,pets:shared.pets,dolls:{...own?.dolls,owned:shared.dolls.owned},
   wuhun:{...wuhun,owned:shared.wuhun.owned,ringV:2,ringSlots:shared.wuhun.ringSlots,rings:shared.wuhun.rings}};
 }
 function legacySouls(data){
  const souls=data?.wuhun, owned={...souls?.owned};
  if(souls?.ringV!==2)for(const [id,count] of Object.entries(souls?.ringOwned||{}))
   if(Number.isSafeInteger(count)&&count>0)owned[id]=Math.min(2147483647,(owned[id]||0)+count);
  return owned;
 }
 function sharedPets(sources){
  const pets={};
  for(const source of sources)for(const [id,pet] of Object.entries(window.MonsterPetCollars?.profiles(source?.pets)||{})){
   const old=pets[id];
   if(old?.absorbed||pet.absorbed){pets[id]={absorbed:true};continue;}
   const cooldownUntil=Math.max(old?.cooldownUntil||0,pet.cooldownUntil||0);
   const star=Math.max(old?.star||0,pet.star||0),name=old?.name||pet.name;
   pets[id]={aptitude:Math.max(old?.aptitude||0,pet.aptitude),xp:Math.max(old?.xp||0,pet.xp),
    ...(star?{star}:{}),...(name?{name}:{}),
    ...(cooldownUntil?{cooldownUntil}:{})};
  }
  return pets;
 }
 function reconcile(characters,account){
  const participants=characters.filter(Boolean);
  const archived=JSON.parse(localStorage.getItem(archiveKey(account))||'null');
  const collection=[...new Set([...participants.flatMap(row=>row.collection||[]),...(archived?.collection||[])])];
  for(const kind of ['cards','tdj']){
   const values=participants.map(row=>read(kind,row.id));
   const sources=archived?.[kind]?[...values,archived[kind]]:values;
   if(!sources.some(Boolean))continue;
   const shared=kind==='cards'?{owned:maxCounts(sources.map(value=>value?.owned))}:{
    pets:sharedPets(sources),
    dolls:{owned:maxCounts(sources.map(value=>value?.dolls?.owned))},
    wuhun:{owned:maxCounts(sources.map(legacySouls)),
     rings:maxCounts(sources.map(value=>value?.wuhun?.rings)),
     ringSlots:Array.from({length:6},(_,i)=>sources.find(value=>value?.wuhun?.ringV===2&&value.wuhun.ringSlots?.[i]!=null)?.wuhun.ringSlots[i]??null)}
   };
   const occupied={cards:new Set(),dolls:new Set(),wuhun:new Set(),pets:new Set()};
   participants.forEach((row,i)=>{
    const next=withShared(kind,values[i],shared);
    if(kind==='tdj'){
     next.petActives=(next.petActives??[next.petActive]).filter(id=>{
      if(!id||shared.pets[id]?.absorbed||occupied.pets.has(id))return false;
      occupied.pets.add(id);return true;
     });
     delete next.petActive;
    }
    for(const [slot,record] of kind==='cards'?[['cards',next]]:[['dolls',next.dolls],['wuhun',next.wuhun]]){
     if(record.active==null)continue;
     const id=String(slot==='dolls'?dollId(record.active):record.active);
     if(occupied[slot].has(id))record.active=null;
     else occupied[slot].add(id);
    }
    if(JSON.stringify(next)!==JSON.stringify(values[i]))write(kind,row.id,next);
   });
  }
  return characters.map(row=>row?{...row,collection}:row);
 }
 function save(kind,id,value){
  write(kind,id,value);
  for(const row of rows())if(row.id!==id)write(kind,row.id,withShared(kind,read(kind,row.id),value));
 }
 function commit(kind,id,value,apply){
  const keys=[...new Set([id,...rows().map(row=>row.id)])].map(owner=>prefixes[kind]+owner);
  const before=keys.map(key=>[key,localStorage.getItem(key)]);
  try{
   save(kind,id,value);
   if(apply())return true;
  }catch{
   // Restore all character copies if either part of the operation fails.
  }
  for(const [key,raw] of before.reverse()){
   if(localStorage.getItem(key)===raw)continue;
   if(raw===null)localStorage.removeItem(key);
   else localStorage.setItem(key,raw);
  }
  return false;
 }
 function reserved(kind,id){
  const isDoll=kind==='dolls';
  const canonical=value=>isDoll?dollId(value):value;
  return !!id&&rows().some(row=>{
   if(row.id===window.activeCharacterId)return false;
   const saved=read(kind==='cards'?'cards':'tdj',row.id);
   if(kind==='pets')return (saved?.petActives??[saved?.petActive]).includes(id);
   const active=kind==='cards'?saved?.active:kind==='pets'?saved?.petActive:saved?.[kind]?.active;
   return active!=null&&String(canonical(active))===String(canonical(id));
  });
 }
 function archive(row){
  localStorage.setItem(archiveKey(),JSON.stringify({collection:row.collection,cards:read('cards',row.id),tdj:read('tdj',row.id)}));
 }
 function finishRestore(account){localStorage.removeItem(archiveKey(account));}
 window.addEventListener('storage',event=>{
  const id=window.activeCharacterId;
  if(!id)return;
  if(event.key===prefixes.cards+id)window.TransformCards?.invalidateSavedState(id);
  if(event.key===prefixes.tdj+id)window.TdjSystems?.invalidateSavedState(id);
 });
 window.AccountCollections={reconcile,save,commit,reserved,archive,finishRestore,collection:characters=>[...new Set(characters.filter(Boolean).flatMap(row=>row.collection||[]))]};
})();
