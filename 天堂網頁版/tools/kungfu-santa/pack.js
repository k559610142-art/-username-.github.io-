window.packUp=async(name,items,ax,ay,ow,ohy,q)=>{ // items:[clip,ms,canvas]
 const cr=items.map(([clip,ms,c])=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let a=c.width,b=c.height,e=-1,f=-1;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>6){if(x<a)a=x;if(x>e)e=x;if(y<b)b=y;if(y>f)f=y;}if(e<0){a=b=e=f=0;}return {clip,ms,c,x:a,y:b,w:e-a+1,h:f-b+1,edge:a===0||b===0||e===c.width-1||f===c.height-1};});
 const order=[...cr].sort((p,q)=>q.h-p.h),MW=2048;let X=0,Y=0,R=0;for(const r of order){if(X+r.w>MW){X=0;Y+=R+1;R=0;}r.sx=X;r.sy=Y;X+=r.w+1;R=Math.max(R,r.h);}
 const s=document.createElement('canvas');s.width=MW;s.height=Y+R;const g=s.getContext('2d');for(const r of cr)g.drawImage(r.c,r.x,r.y,r.w,r.h,r.sx,r.sy,r.w,r.h);
 const blob=await new Promise(r=>s.toBlob(r,'image/webp',q));await fetch('/'+name,{method:'POST',body:blob});const clips={};for(const r of cr)(clips[r.clip]??=[]).push([name,r.x-ow+ax,r.y-ohy+ay,r.w,r.h,r.ms,r.sx,r.sy]);
 await fetch('/'+name+'.json',{method:'POST',body:JSON.stringify(clips)});return [name,s.width,s.height,blob.size,'edge '+cr.filter(r=>r.edge).length];};
