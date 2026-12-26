# 法利昂娃娃「水龍高壓水柱」特效：ring.webp（聚氣光環）→ burst.webp（冰晶爆發），輸出 6×4 圖集。
import os,math
from PIL import Image,ImageDraw,ImageFilter,ImageChops,ImageEnhance
here=os.path.dirname(os.path.abspath(__file__));out=os.path.join(here,'../../assets/skill-effects/falion-ice-burst-v1.webp')
W,H,COLS,N,FLAT=336,264,6,24,.74   # FLAT：壓扁成遊戲斜視地面
S=2;w,h=W*S,H*S;K=W/1420*S         # 爆發圖每像素縮放（2 倍取樣）
def cut(im):                        # 黑底 → 透明，疊回黑色時與原圖相同
    px=[]
    for r,g,b in im.get_flattened_data():
        m=max(r,g,b)
        if m<14:px.append((0,0,0,0));continue
        a=max(m,int(255*((m-13)/242)**.62));px.append((min(255,r*255//a),min(255,g*255//a),min(255,b*255//a),a))
    o=Image.new('RGBA',im.size);o.putdata(px);return o
def load(name,cx,cy,k,box):         # 光環中心放到畫布中央
    im=Image.open(os.path.join(here,name)).convert('RGB').crop(box);cx-=box[0];cy-=box[1]
    im=im.resize((round(im.width*k),round(im.height*k*FLAT)),Image.LANCZOS)
    c=Image.new('RGB',(w,h));c.paste(im,(round(w/2-cx*k),round(h/2-cy*k*FLAT)));return cut(c)
ring=load('ring.webp',198,547,K*1.94,(0,330,372,760));burst=load('burst.webp',802,793,K,(0,0,1600,1600))
def zoom(im,z):
    n=im.resize((max(2,round(w*z)),max(2,round(h*z))),Image.LANCZOS);c=Image.new('RGBA',(w,h))
    c.paste(n,((w-n.width)//2,(h-n.height)//2));return c
def fade(im,a,mask=None):
    m=im.getchannel('A').point(lambda v:int(v*a))
    if mask:m=ImageChops.multiply(m,mask)
    im=im.copy();im.putalpha(m);return im
def disc(r,soft):
    m=Image.new('L',(w,h));ImageDraw.Draw(m).ellipse((w/2-r,h/2-r*FLAT,w/2+r,h/2+r*FLAT),fill=255);return m.filter(ImageFilter.GaussianBlur(soft))
def bright(im,b):
    a=im.getchannel('A');o=ImageEnhance.Brightness(im.convert('RGB')).enhance(b).convert('RGBA');o.putalpha(a);return o
def hole(r,soft):return ImageChops.invert(disc(r,soft))
sheet=Image.new('RGBA',(W*COLS,H*math.ceil(N/COLS)));full=w*.5
for i in range(N):
    f=Image.new('RGBA',(w,h))
    if i<8:                                    # 聚氣：碎片由外往內收，光環亮起
        t=(i+1)/8;f=bright(fade(zoom(ring,1.45-.45*t),t**.7),1+.7*t)
    if 6<=i<8:f.alpha_composite(fade(bright(burst,1.5),.8,disc(full*(.3+.12*(i-6)),14)))
    if 8<=i<17:                                # 爆發：冰晶由中心往外長出
        t=min(1,(i-7)/4);e=1-(1-t)**2;f=fade(bright(zoom(burst,.8+.2*e),1.6-.5*e),1,disc(full*(.42+.85*e),16))
    if i>=17:                                  # 碎散：由內往外消失
        t=(i-16)/7;f=fade(zoom(burst,1+.05*t),1-t**1.3,hole(full*(.25+.75*t),30))
    sheet.paste(f.resize((W,H),Image.LANCZOS),(i%COLS*W,i//COLS*H))
sheet.save(out,quality=88,method=6);print(sheet.size,os.path.getsize(out))
bg=Image.new('RGBA',sheet.size,(96,104,70,255));bg.alpha_composite(sheet);bg.convert('RGB').save(os.environ.get('PREVIEW',os.devnull),'JPEG') if os.environ.get('PREVIEW') else None
