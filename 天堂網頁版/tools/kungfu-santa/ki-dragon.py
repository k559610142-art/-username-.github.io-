# 龍拳金龍素材：python ki-dragon.py 影格圖.png 輸出.webp
# 影格圖＝使用者影片 combo-final 的 7.67、8.16、8.40 秒三格並排（720×1280×3）。取第 1 格的龍頭、第 3 格的龍身（拉直成可重複的長條）
import sys
from PIL import Image,ImageDraw,ImageFilter,ImageChops
im=Image.open(sys.argv[1]).convert('RGB')
def gold(im,lo=.5): # 金色留下，紫藍背景透明
    px=im.tobytes();o=bytearray();c={}
    for i in range(0,len(px),3):
        p=px[i:i+3];v=c.get(p)
        if v is None:
            r,g,b=p;s=(r-b)/max(r,1);a=max(0,min(1,(s-.30)/.25));a=max(a,max(0,min(1,(r+g-400)/70)) if g>.8*r else 0);v=c[p]=int(a*255)
        o.append(v)
    return Image.frombytes('L',im.size,bytes(o))
f=im.crop((0,0,720,1280));mask=Image.new('L',f.size,0);d=ImageDraw.Draw(mask)
d.polygon([(0,235),(55,255),(66,120),(90,95),(112,110),(118,280),(170,330),(182,215),(205,215),(215,330),(300,350),(330,390),(425,340),(420,270),(430,185),(452,180),(468,200),(482,330),(492,455),(538,520),(532,600),(572,655),(592,700),(570,780),(530,850),(495,850),(440,800),(442,930),(460,950),(432,1045),(370,1085),(305,1125),(255,1085),(185,1010),(240,960),(232,860),(180,790),(60,810),(0,790)],fill=255)
solid=Image.new('L',f.size,0);ImageDraw.Draw(solid).polygon([(250,700),(300,690),(390,770),(400,960),(420,1010),(300,1010),(270,900),(245,780)],fill=255) # 嘴巴內部照原樣
a=ImageChops.multiply(ImageChops.lighter(gold(f),solid),mask.filter(ImageFilter.GaussianBlur(7)))
fade=Image.new('L',f.size,255);fd=ImageDraw.Draw(fade)
for x in range(110):fd.line([(x,0),(x,1280)],fill=int(255*x/110))
a=ImageChops.multiply(a,fade);head=f.convert('RGBA');head.putalpha(a);head=head.crop((0,80,600,1130)).resize((343,600),Image.LANCZOS)
b=im.crop((1440,0,2160,1280));m=gold(b).filter(ImageFilter.GaussianBlur(2));rgba=b.convert('RGBA');rgba.putalpha(m)
H=200;strip=Image.new('RGBA',(720,H))
for x in range(720):
    t=545-.44*x;bt=815-max(0,x-120)*.262;top=t-(bt-t)*.42;col=rgba.crop((x,int(top),x+1,int(bt+14))).resize((1,H),Image.BILINEAR);strip.paste(col,(x,0))
e=Image.new('L',strip.size,255);ed=ImageDraw.Draw(e)
for y in range(22):ed.line([(0,y),(720,y)],fill=int(255*y/22))
for y in range(8):ed.line([(0,H-1-y),(720,H-1-y)],fill=int(255*y/8))
strip.putalpha(ImageChops.multiply(strip.getchannel('A'),e));strip=strip.resize((420,100),Image.LANCZOS)
out=Image.new('RGBA',(1200,600));out.paste(head,(0,0));out.paste(strip,(350,0));out.paste(strip.transpose(Image.FLIP_LEFT_RIGHT),(770,0))
out.save(sys.argv[2],quality=90,method=5);print(out.size)
