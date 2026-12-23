// Each pet uses one small atlas and the existing monster animation frame format.
const MythicPets = (() => {
  const names = ['獨角獸','地獄三頭犬','八岐大蛇','黃金龍','黃金聖獅','金翅大鵬鳥','九尾狐','黑龍'];
  const attributes = [
    [[248,25,25],[27,6,7.5]], [[270,30,21],[29,7.5,6.25]],
    [[290,26,23],[33,6.25,6.75]], [[280,33,24],[30,8,7.25]],
    [[310,29,19],[35,7,6]], [[235,27,29],[25,6.5,8.5]],
    [[242,28,27],[26,6.75,8]], [[286,35,22],[32,9,6.5]]
  ];
  const skills = [
    ['紫晶角光','#d7a1ff','rays',3,36],
    ['三首獄焰','#ff632c','triple',2,40],
    ['八岐毒霧','#a6ee60','cloud',3,36],
    ['金龍吐息','#ffbb3d','breath',3,44],
    ['聖獅震吼','#ffe8a0','wave',2,39],
    ['金羽風刃','#f7e189','feathers',4,37],
    ['九重狐火','#af8cff','orbs',3,39],
    ['蒼焰龍息','#51c8ff','breath',3,44]
  ];
  const stride = 112;
  const frame = {left:12,top:21,width:88,height:78,foot:90};
  const atlasColumns = 16;
  const clips = {
    idle:[[0],500],
    walk:[[1,6,7,2,8,3,9,0],52.5],
    attack:[[0,4,11,5,12,10],133.333],
    cast:[[0,13,14,4,15,5,12,0],150]
  };
  // 金翅大鵬鳥持續振翅，跨格與轉向時沿用同一拍。
  const wingbeat = [[0,1,2,11,5,12,3,15],72];
  const pets = names.map((name,index) => {
    const id = 980801 + index;
    const file = 'mythic-pet-motion-' + (index + 1) + '.webp';
    // 1 星起換成高解析造型，另用一個外觀編號，附近玩家也看得到。
    const star = {gfx:id+10,file:'mythic-pet-hd-'+(index+1)+'.webp',frames:{}};
    const frames = {};
    for (let heading = 0; heading < 8; heading++) {
      const row = heading;
      for (const [clip,[poses,ms]] of Object.entries(id===980806?{...clips,fly:wingbeat}:clips)) {
        frames['d'+heading+'/'+clip] = poses.map(pose =>
          [file,frame.left-stride/2,frame.top-frame.foot,frame.width,frame.height,ms,
            pose*stride+frame.left,row*stride+frame.top,stride*atlasColumns]);
        star.frames['d'+heading+'/'+clip] = poses.map(pose =>
          [star.file,frame.left-stride/2,frame.top-frame.foot,frame.width,frame.height,ms,
            pose*frame.width,row*frame.height,frame.width*atlasColumns]);
      }
    }
    const [skillName,color,shape,range,damage] = skills[index];
    const skill = {name:skillName,color,shape,range,damage,artIndex:index};
    const npc = {name,gfx:id,kind:'L1Monster',level:30,hp:300,mp:0,ac:-15,str:16,ranged:1,attack:800,walk:420,petSkill:skill};
    const [base,growth]=attributes[index];
    return {id,name,file,npc,frames,star,base,growth,shop:true};
  });
  // 2 倍圖集沿用邏輯座標，繪圖時再乘上密度。
  const density = file => /^mythic-pet-hd-/.test(file) ? 2 : 1;
  const cardFile = 'assets/native-monsters/mythic-pet-cards.webp', cardSize = 256;
  // 新造型讀取失敗時改用原造型，影格陣列就地改寫，所有繪圖處同步生效。
  function useOriginalArt(file){
    const pet=pets.find(row=>row.star.file===file);
    if(!pet)return null;
    pet.star.file=pet.file;
    for(const [clip,poses] of Object.entries(pet.star.frames))
      poses.forEach((pose,index)=>Object.assign(pose,pet.frames[clip][index]));
    return pet.file;
  }
  const byId = new Map(pets.map(pet => [pet.id,pet]));
  // 新商城個體的末位 1～8 對應原本的八種寵物。
  const species=id=>id>=1000000?980800+id%10:id;
  const template=id=>byId.get(species(id));
  const gfxOf=(id,star)=>{const pet=template(id);return star>0?pet.star.gfx:pet.npc.gfx;};
  function portrait(id,name,star=0){
    const shop=byId.get(Number(id));
    const clips=shop?.frames||islandMonsterFrames[islandMonsterTemplates[id]?.gfx];
    const pose=clips?.['d4/idle']?.[0]||clips?.['d4/walk']?.[0]||clips?.['d0/idle']?.[0]||clips?.['d0/walk']?.[0];
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=192;
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',name);
    canvas.style.cssText='position:static;display:block;width:96px;height:96px;flex:none;margin:auto;background:radial-gradient(ellipse,#70532a66,transparent 72%)';
    const failed=()=>canvas.replaceWith(document.createTextNode('圖片無法載入'));
    if(shop&&star>0){
      const ctx=canvas.getContext('2d'),card=new Image(),index=pets.indexOf(shop);
      ctx.imageSmoothingQuality='high';
      card.onload=()=>ctx.drawImage(card,index*cardSize,0,cardSize,cardSize,0,0,192,192);
      card.onerror=()=>canvas.replaceWith(portrait(id,name));
      card.src=cardFile;
      return canvas;
    }
    if(!pose)return document.createTextNode('圖片無法載入');
    const [file,,,w,h,,x=0,y=0]=pose;
    const image=new Image();
    image.onload=()=>{
      const ctx=canvas.getContext('2d'),scale=(shop?272:184)/Math.max(w,h);
      ctx.drawImage(image,x,y,w,h,(192-w*scale)/2,(192-h*scale)/2-(shop?10:0),w*scale,h*scale);
    };
    image.onerror=failed;
    image.src=(shop||nativeMonsterFiles.has(file)?'assets/native-monsters/':'assets/island-monsters-v2/')+file;
    return canvas;
  }
  function rollProfile(rng=Math.random){
    return {aptitude:50+Math.min(50,Math.floor(rng()*51)),xp:0};
  }
  function stats(id,profile){
    return MonsterPetCollars.calculateStats(template(id),profile,id);
  }
  let spellArt;
  function register() {
    if(spellArt)return;
    for (const {id,file,npc,frames,star} of pets) {
      if (islandMonsterTemplates[id] || islandMonsterFrames[id]) throw new Error('Pet ID already in use: '+id);
      islandMonsterTemplates[id] = npc;
      islandMonsterFrames[id] = frames;
      nativeMonsterFiles.add(file);
      islandMonsterFrames[star.gfx] = star.frames;
      nativeMonsterFiles.add(star.file);
    }
    // 卡片圖與圖集同批上傳，讀不到就全部改用原造型，附近玩家的寵物也適用。
    const probe = new Image();
    probe.onerror = () => pets.forEach(pet=>useOriginalArt(pet.star.file));
    probe.src = cardFile;
    spellArt = new Image();
    spellArt.decoding = 'async';
    spellArt.src = 'assets/interface/pets/mythic-skill-effects-v3.webp';
  }
  function paintReleaseArt(pen,skill,reach,scale,progress,angle) {
    if(!spellArt?.complete||!spellArt.naturalWidth)return false;
    const cellWidth=spellArt.naturalWidth/4,cellHeight=spellArt.naturalHeight/2;
    const sx=skill.artIndex%4*cellWidth,sy=Math.floor(skill.artIndex/4)*cellHeight;
    pen.save();
    pen.globalAlpha*=Math.min(1,(progress-.5)*15);
    if(['rays','cloud','wave','orbs'].includes(skill.shape)){
      const size=(72+Math.min(1,(progress-.5)*3)*36)*scale;
      const center=skill.shape==='wave'?reach*.45:reach;
      pen.translate(center,0);
      pen.rotate(-angle+(skill.shape==='orbs'?(progress-.5)*1.45:0));
      pen.drawImage(spellArt,sx,sy,cellWidth,cellHeight,-size/2,-size/2,size,size);
    }else{
      const width=Math.max(72*scale,reach+32*scale);
      const height=(skill.shape==='breath'?69:59)*scale;
      pen.drawImage(spellArt,sx,sy,cellWidth,cellHeight,-12*scale,-height/2,width,height);
    }
    pen.restore();
    return true;
  }
  function paintCast(pen,action,now,x,y,tx,ty,scale) {
    const {skill,start,end}=action;
    const progress=Math.max(0,Math.min(1,(now-start)/(end-start)));
    const charge=progress<.5;
    pen.save();
    pen.translate(x,y);
    pen.strokeStyle=pen.fillStyle=skill.color;
    pen.lineWidth=Math.max(1,2.5*scale);
    if(charge){
      const radius=(11+progress*26)*scale;
      pen.globalAlpha=.65+progress*.5;
      const halo=pen.createRadialGradient(0,-11*scale,2*scale,0,-11*scale,radius*1.55);
      halo.addColorStop(0,skill.color+'88');halo.addColorStop(.52,skill.color+'44');halo.addColorStop(1,skill.color+'00');
      pen.fillStyle=halo;pen.fillRect(-radius*1.6,-radius*1.6-11*scale,radius*3.2,radius*3.2);
      pen.fillStyle=skill.color;
      pen.beginPath();pen.ellipse(0,0,radius,radius*.46,0,0,Math.PI*2);pen.stroke();
      pen.beginPath();pen.ellipse(0,0,radius*.72,radius*.31,0,0,Math.PI*2);pen.stroke();
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4+progress*8;
        const height=(8+progress*45+(i%3)*4)*scale;
        const px=Math.cos(angle)*radius,py=Math.sin(angle)*radius*.46-height;
        pen.beginPath();pen.moveTo(px-3*scale,py+7*scale);pen.lineTo(px,py);pen.lineTo(px+2*scale,py+5*scale);
        pen.stroke();
      }
    }else if(action.released){
      const flight=Math.min(1,(progress-.5)*6),dx=tx-x,dy=ty-y;
      const length=Math.hypot(dx,dy);
      pen.translate(0,-18*scale);
      const angle=Math.atan2(dy,dx);
      pen.rotate(angle);
      pen.globalAlpha=Math.min(1,(1-progress)*4);
      const reach=Math.max(18*scale,length)*flight;
      const artwork=paintReleaseArt(pen,skill,reach,scale,progress,angle);
      if(!artwork&&(skill.shape==='breath'||skill.shape==='triple')){
        const spread=(skill.shape==='triple'?13:22)*scale;
        if(skill.shape==='breath'){
          const flame=pen.createLinearGradient(0,0,Math.max(1,reach),0);
          flame.addColorStop(0,'#fff7df');flame.addColorStop(.35,skill.color);flame.addColorStop(1,skill.color+'22');
          pen.fillStyle=flame;
          pen.beginPath();pen.moveTo(0,-2*scale);
          pen.bezierCurveTo(reach*.32,-spread*.25,reach*.74,-spread,reach,-spread*.82);
          pen.quadraticCurveTo(reach*.84,0,reach,spread*.82);
          pen.bezierCurveTo(reach*.74,spread,reach*.32,spread*.25,0,2*scale);
          pen.closePath();pen.fill();
        }
        for(const lane of [-1,0,1]){
          pen.strokeStyle=lane===0?'#fff8dc':skill.color;
          pen.lineWidth=(lane===0?3:5)*scale;
          pen.beginPath();pen.moveTo(0,lane*3*scale);pen.quadraticCurveTo(reach*.55,lane*spread*.65,reach,lane*spread);pen.stroke();
        }
      }else if(!artwork&&(skill.shape==='cloud'||skill.shape==='wave')){
        for(let i=0;i<5;i++){
          const radius=(8+(progress-.5)*35+i*4)*scale;
          const center=reach*(skill.shape==='cloud'?.88+Math.sin(i*2)*.16:.24+i*.19);
          pen.beginPath();pen.ellipse(center,skill.shape==='cloud'?Math.cos(i*2)*10*scale:0,radius,radius*.58,0,0,Math.PI*2);
          if(skill.shape==='cloud'){
            pen.globalAlpha=Math.min(.38,(1-progress)*1.8);pen.fill();
          }else{
            pen.strokeStyle=i%2?'#fff7ce':skill.color;pen.stroke();
          }
        }
      }else if(!artwork){
        const count=skill.shape==='orbs'?9:skill.shape==='feathers'?5:3;
        for(let i=0;i<count;i++){
          const offset=(i-(count-1)/2)*4*scale;
          const px=reach*(.64+(i%3)*.16),py=offset*Math.sin(progress*Math.PI);
          pen.beginPath();
          if(skill.shape==='orbs'){
            pen.fillStyle=skill.color;pen.arc(px,py,5.8*scale,0,Math.PI*2);pen.fill();
            pen.fillStyle='#fff0c9';pen.beginPath();pen.arc(px+scale,py,2.3*scale,0,Math.PI*2);pen.fill();
          }else{
            pen.strokeStyle=i%2?skill.color:'#fff5d2';
            pen.moveTo(px-23*scale,py+6*scale);pen.quadraticCurveTo(px-9*scale,py+5*scale,px,py);
            pen.lineTo(px-10*scale,py-5*scale);pen.stroke();
          }
        }
      }
      if(flight>.68){
        const size=(7+(progress-.5)*28)*scale;
        pen.globalAlpha=Math.min(1,(1-progress)*4);
        const glow=pen.createRadialGradient(length,0,0,length,0,size*1.65);
        glow.addColorStop(0,'#fff8dce6');glow.addColorStop(.23,skill.color+'cc');glow.addColorStop(1,skill.color+'00');
        pen.fillStyle=glow;pen.fillRect(length-size*1.65,-size*1.65,size*3.3,size*3.3);
        pen.strokeStyle='#fff7df';pen.lineWidth=2*scale;
        for(let i=0;i<10;i++){
          const angle=i*Math.PI/5+(progress-.5)*2;
          const distance=size*(i%2?1.32:.78);
          const ox=Math.cos(angle)*distance,oy=Math.sin(angle)*distance;
          pen.beginPath();pen.moveTo(length+ox*.4,oy*.4);pen.lineTo(length+ox,oy);pen.stroke();
          pen.fillStyle=skill.color;
          pen.beginPath();pen.arc(length+ox*1.22,oy*1.22,1.9*scale,0,Math.PI*2);pen.fill();
        }
      }
    }
    pen.restore();
    pen.save();
    pen.font='bold 13px sans-serif';pen.textAlign='center';pen.lineWidth=3;pen.strokeStyle='#191921';pen.fillStyle=skill.color;
    pen.strokeText(skill.name,x,y-77*scale);pen.fillText(skill.name,x,y-77*scale);
    pen.restore();
  }
  return {pets,byId,species,template,gfxOf,density,useOriginalArt,portrait,rollProfile,stats,register,paintCast,get spellArtReady(){return !!spellArt?.naturalWidth;}};
})();
window.MythicPets=MythicPets;

if (['localhost','127.0.0.1'].includes(location.hostname) &&
    new URLSearchParams(location.search).get('petPreview') === '1') {
  MythicPets.register();
  addEventListener('DOMContentLoaded', () => {
    const panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;top:4px;left:50%;transform:translateX(-50%);z-index:1000;background:#252219;color:#ecd6a0;padding:5px';
    const picker = document.createElement('select');
    picker.setAttribute('aria-label','選擇測試寵物');
    for (const {id,name} of MythicPets.pets) picker.add(new Option(name,id));
    const summon = document.createElement('button');
    summon.type = 'button';
    summon.textContent = '召喚測試寵物';
    summon.onclick = () => {
      const pet = window.Summons.previewPet(Number(picker.value));
      window.toast?.(pet ? pet.spawn.npc.name+' 已召喚' : '請先進入遊戲');
    };
    panel.append(picker,summon);
    document.body.append(panel);
  }, {once:true});
}
