# 有鬥氣的綠幕圖去背：python key-aura.py 原圖.png 第一階段去背圖.webp 輸出資料夾 立繪.webp
# 本體沿用第一階段的輪廓（兩張構圖相同），其餘拆成鬥氣層；綠幕特徵是 g 遠大於 r，黃色鬥氣與灰色石頭則相近
# 第 2 個參數也可以是部位範圍 json（輪廓和第一階段不同時，例如 parts-saiyan2.json）；第 5 個參數＝輸出編號
import sys,json
from PIL import Image,ImageChops,ImageDraw
src,base,out,art,no=sys.argv[1:6]
im=Image.open(src).convert('RGB');mane=None
polys=lambda v:v if isinstance(v[0][0],list) else [v]
if base.endswith('.json'):
    P=json.load(open(base));mask=Image.new('L',im.size,0);d=ImageDraw.Draw(mask)
    d.polygon([tuple(p) for p in P['hips']],fill=255)
    # 腰部碎布只有大略範圍：剔除混在裡面的鬥氣（黃色）
    for y in range(1190,1480):
        for x in range(280,1260):
            r,g,b=im.getpixel((x,y))
            if g>.72*r and b<.62*r:mask.putpixel((x,y),0)
    for k in P:
        if k not in('hips','mane'):
            for q in polys(P[k]):d.polygon([tuple(p) for p in q],fill=255)
    if 'mane' in P: # 身後的長髮：獨立一層，不當成鬥氣
        mane=Image.new('L',im.size,0);m=ImageDraw.Draw(mane)
        for q in polys(P['mane']):m.polygon([tuple(p) for p in q],fill=255)
else:mask=Image.open(base).convert('RGBA').getchannel('A')
assert im.size==mask.size,(im.size,mask.size)
c={}
def key(p,flame=True):
    r,g,b=p;a=1-max(0,min(1,(g-max(r,b)-6)/200))
    if a<.06:return (0,0,0,0)
    R=min(255,max(0,(r-(1-a)*39)/a));B=min(255,max(0,b/a));G=min(R if R>B else B,max(0,(g-(1-a)*255)/a))
    if flame and b<110 and g>95 and r>70: # 鬥氣：暗黃改用透明度表現，疊在地面上才會發亮
        k=max(R,1);a*=min(1,(k/255)**1.2);G=max(160,min(232,G*232/k));B=min(190,B*255/k);R=255
    return (int(R),int(G),int(B),int(a*255))
px=im.tobytes();d=bytearray()
for i in range(0,len(px),3):
    p=(px[i],px[i+1],px[i+2]);v=c.get(p)
    if v is None:v=c[p]=key(p)
    d+=bytes(v)
full=Image.frombytes('RGBA',im.size,bytes(d))
r,g,b=im.split();mask=ImageChops.darker(mask,full.getchannel('A').point(lambda v:min(255,v*2)));body=Image.merge('RGBA',(r,ImageChops.darker(g,ImageChops.lighter(r,b)),b,mask))
aura=full.copy();rest=ImageChops.invert(mask)
if mane:
    hair=Image.new('RGBA',im.size,(0,0,0,0));solid=full.getchannel('A').point(lambda v:255 if v>70 else 0)
    hair.paste(Image.merge('RGB',(r,ImageChops.darker(g,r),b)),mask=ImageChops.multiply(ImageChops.multiply(solid,rest),mane))
    # 被身體擋住的地方用左側髮絲的紋理（壓暗）補上，動作大時才不會露出空洞
    lock=im.crop((235,935,375,1125)).point(lambda v:int(v*.8));tile=Image.new('RGB',im.size)
    for ty in range(0,im.height,190):
        for tx in range(0,im.width,140):tile.paste(lock if (tx//140+ty//190)%2 else lock.transpose(Image.FLIP_LEFT_RIGHT),(tx,ty))
    hair.paste(tile.convert('RGBA'),mask=ImageChops.multiply(mask,mane))
    hair.save(out+f'/battle-mane{no}.webp',quality=92,method=5);ball=Image.new('L',im.size,0);ImageDraw.Draw(ball).polygon([tuple(p) for p in P['mane'][0]],fill=255);rest=ImageChops.multiply(rest,ImageChops.invert(ball))
aura.putalpha(ImageChops.multiply(full.getchannel('A'),rest))
body.save(out+f'/battle-art{no}.webp',quality=93,method=5);aura.save(out+f'/battle-aura{no}.webp',quality=90,method=5)
whole=aura.copy()
if mane:whole.alpha_composite(hair)
whole.alpha_composite(body);whole.resize((720,900),Image.LANCZOS).save(art,quality=88,method=5)
