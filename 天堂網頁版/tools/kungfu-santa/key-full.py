# 終極賽亞老人（全身綠幕圖）去背：python key-full.py 原圖.png parts-ultimate.json 輸出資料夾 立繪.webp
# 輸出 battle-art5.webp（去背全圖，部位由 parts-ultimate.json 在 puppet-ultimate.js 裡裁切）與 battle-aura5.webp（扣掉身體的火焰）
import sys,json
from PIL import Image,ImageChops,ImageDraw
src,parts,out,art=sys.argv[1:5]
im=Image.open(src).convert('RGB');P=json.load(open(parts));c={}
def key(p):
    r,g,b=p;a=1-max(0,min(1,(g-max(r,b)-6)/200))
    if a<.06:return (0,0,0,0)
    R=min(255,max(0,(r-(1-a)*28)/a));B=min(255,max(0,b/a));G=min(max(R,B),max(0,(g-(1-a)*255)/a))
    return (int(R),int(G),int(B),int(a*255))
px=im.tobytes();d=bytearray()
for i in range(0,len(px),3):
    p=px[i:i+3];v=c.get(p)
    if v is None:v=c[p]=bytes(key(p))
    d+=v
full=Image.frombytes('RGBA',im.size,bytes(d));mask=Image.new('L',im.size,0);m=ImageDraw.Draw(mask)
for v in P.values():
    for q in (v if isinstance(v[0][0],list) else [v]):m.polygon([tuple(t) for t in q],fill=255)
aura=full.copy();aura.putalpha(ImageChops.multiply(full.getchannel('A'),ImageChops.invert(mask)))
full.save(out+'/battle-art5.webp',quality=93,method=4);aura.save(out+'/battle-aura5.webp',quality=90,method=4)
full.crop((150,0,1200,1312)).resize((720,900),Image.LANCZOS).save(art,quality=88,method=5)
