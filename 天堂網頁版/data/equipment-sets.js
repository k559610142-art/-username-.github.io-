// 正式啟用的 22 組收藏及穿戴配對。
const EquipmentSets = (() => {
  const definitions = [{"name":"惡魔套裝","keys":["armor:20009","armor:20099","armor:20165","armor:20197"],"bonus":{"ac":-2,"hpr":5}},{"name":"死亡騎士套裝","keys":["armor:20010","armor:20100","armor:20166","armor:20198"],"bonus":{"ac":-10,"str":2,"modifier_dmg":2}},{"name":"反王套裝","keys":["armor:20024","armor:20118","armor:20170","armor:20203"],"bonus":{"ac":-3,"hpr":12}},{"name":"賽尼斯套裝","keys":["armor:20042","armor:20151","armor:20185","armor:20215"],"bonus":{"ac":-2,"mp":100,"mpr":12}},{"name":"變形怪首領之戒(左)","keys":["armor:20278"],"collectionOnly":true,"bonus":{"cha":1}},{"name":"變形怪首領之戒(右)","keys":["armor:20277"],"collectionOnly":true,"bonus":{"wis":1}},{"name":"變形怪首領項鏈","keys":["armor:20250"],"collectionOnly":true,"bonus":{"con":1}},{"name":"軍馬頭盔","keys":["armor:20383"],"collectionOnly":true,"bonus":{"con":1}},{"name":"歐西斯套裝","keys":["armor:20034","armor:20072","armor:20135","armor:20237"],"bonus":{"ac":-3}},{"name":"侏儒套裝","keys":["armor:20007","armor:20052","armor:20223"],"bonus":{"ac":-1,"hp":5}},{"name":"法師套裝","keys":["armor:20012","armor:20111"],"bonus":{"mp":50}},{"name":"鋼鐵套裝","keys":["armor:20003","armor:20091","armor:20163","armor:20194","armor:20220"],"bonus":{"ac":-3}},{"name":"藍海賊套裝","keys":["armor:20044","armor:20155","armor:20188","armor:20217"],"bonus":{"ac":-1,"hp":10,"wis":3,"cha":3}},{"name":"四大軍王套裝","keys":["armor:20057","armor:20109","armor:20178","armor:20200"],"bonus":{"hp":30,"mp":30,"hpr":10,"mpr":10,"cha":3}},{"name":"真．冥皇套裝","keys":["armor:20390","armor:20395","armor:20402","armor:20410","armor:20408"],"bonus":{"ac":-20,"hp":100,"mp":20,"hpr":10}},{"name":"紅色詛咒飾品","keys":["armor:20423","armor:21019"],"bonus":{"str":2}},{"name":"藍色詛咒飾品","keys":["armor:20424","armor:21019"],"bonus":{"int":2}},{"name":"綠色詛咒飾品","keys":["armor:20425","armor:21019"],"bonus":{"dex":2}},{"name":"歐林西瑪飾品套裝","keys":["armor:401036","armor:401035"],"bonus":{"ac":-5,"hp":50,"str":1,"dex":1,"con":1,"wis":1,"cha":1,"int":1}},{"name":"霸王全套","keys":["armor:401038","armor:401039","armor:401040","armor:401041"],"bonus":{"ac":-15,"hp":200,"hpr":30,"str":3,"con":3,"modifier_dmg":5,"bow_modifier_dmg":5,"hit_modifier":5}},{"name":"暴走的變異系列套裝","keys":["armor:600302","armor:600301","armor:600303","armor:600304","armor:600305"],"bonus":{"ac":-12,"hp":50,"mp":30,"str":2,"dex":2,"int":2}},{"name":"屍魂系列套裝","keys":["armor:600307","armor:600306","armor:600308","armor:600309","armor:600310"],"bonus":{"ac":-20,"hp":150,"mp":70,"mr":25,"str":1,"dex":1,"con":1,"wis":1,"cha":1,"int":1,"reduction_dmg":15}}];
  function progress(set, items) {
    const owned = new Map(items.map(entry=>[entry.key,{owned:false,equipped:false}]));
    for (const entry of items) {
      const state=owned.get(entry.key);
      state.owned=true;
      state.equipped ||= !!entry.slot;
    }
    return set.keys.map(key=>({...owned.get(key),owned:owned.get(key)?.owned||false,equipped:owned.get(key)?.equipped||false,collected:!!window.OwnedInventory?.hasCollection?.(key)}));
  }
  function read(items) {
    const result={ac:0,hpr:0,mpr:0,active:[]};
    const equipped=new Map();for(const e of items.filter(e=>e.slot))equipped.set(e.key,(equipped.get(e.key)||0)+1);
    for (const set of definitions) if(set.keys.every(key=>window.OwnedInventory?.hasCollection?.(key)) ||
      !set.collectionOnly&&set.name!=='冒險者配對'&&set.keys.every((key,index)=>set.keys.slice(0,index+1).filter(k=>k===key).length<=(equipped.get(key)||0))){
      for(const [key,value] of Object.entries(set.bonus))result[key]=(result[key]||0)+value;
      result.active.push(set.name);
    }
    for(const [key,value] of Object.entries(window.MonsterCards?.stats()||{}))result[key]=(result[key]||0)+value;
    return result;
  }
  function label(bonus) {
    return [['ac','AC'],['hp','最大生命'],['mp','最大魔力'],['hpr','回血'],['mpr','回魔'],['str','力量'],['dex','敏捷'],['con','體質'],['int','智力'],['wis','精神'],['cha','魅力'],['mr','魔防'],['modifier_dmg','近戰傷害'],['bow_modifier_dmg','遠程傷害']].filter(([key])=>bonus[key])
      .map(([key,name])=>name+' '+(bonus[key]>0?'+':'')+bonus[key]).join('、');
  }
  return {definitions,progress,read,label};
})();
