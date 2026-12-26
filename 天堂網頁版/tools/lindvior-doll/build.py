# 林德拜爾娃娃「風龍爆裂颶風」特效：ring.webp（聚風）→ burst.webp（颶風爆發），邊播邊轉，輸出 6×4 圖集。
import os,math
from PIL import Image,ImageDraw,ImageFilter,ImageChops,ImageEnhance
here=os.path.dirname(os.path.abspath(__file__));out=os.path.join(here,'../../assets/skill-effects/lindvior-wind-burst-v1.webp')
W,H,COLS,N,FLAT=336,264,6,24,.74   # FLAT：壓扁成遊戲斜視地面（先旋轉再壓扁）
D=W*2;K=D/1640                      # 正圓畫布邊長（2 倍取樣）、爆發圖縮放
def disc(r,soft):
    m=Image.new('L',(D,D));ImageDraw.Draw(m).ellipse((D/2-r,D/2-r,D/2+r,D/2+r),fill=255);return m.filter(ImageFilter.GaussianBlur(soft))
def cut(im):                        # 黑底 → 透明，疊回黑色時與原圖相同
    px=[]
    for r,g,b in im.get_flattened_data():
        m=max(r,g,b)
        if m<14:px.append((0,0,0,0));continue
        a=max(m,int(255*((m-13)/242)**.62));px.append((min(255,r*255//a),min(255,g*255//a),min(255,b*255//a),a))
    o=Image.new('RGBA',im.size);o.putdata(px);return o
def load(name,cx,cy,k,gain=1,limit=None):  # 圓心放到畫布中央
    im=Image.open(os.path.join(here,name)).convert('RGB');im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS)
    c=Image.new('RGB',(D,D));c.paste(im,(round(D/2-cx*k),round(D/2-cy*k)))
    if limit:c=Image.composite(c,Image.new('RGB',c.size),disc(limit*k,6))
    return cut(ImageEnhance.Brightness(c).enhance(gain))
ring=load('ring.webp',190,511,K*2.97,1.7,172);burst=load('burst.webp',800,801,K)   # 172：去掉聚風圖右緣的殘影
def spin(im,deg,z=1):               # 逆時針旋轉並縮放
    n=im.rotate(deg,Image.BICUBIC)
    if z==1:return n
    s=max(2,round(D*z));n=n.resize((s,s),Image.LANCZOS);c=Image.new('RGBA',(D,D));c.paste(n,((D-s)//2,(D-s)//2));return c
def fade(im,a,mask=None):
    m=im.getchannel('A').point(lambda v:int(v*a))
    if mask:m=ImageChops.multiply(m,mask)
    im=im.copy();im.putalpha(m);return im
def bright(im,b):
    a=im.getchannel('A');o=ImageEnhance.Brightness(im.convert('RGB')).enhance(b).convert('RGBA');o.putalpha(a);return o
sheet=Image.new('RGBA',(W*COLS,H*math.ceil(N/COLS)));full=D*.5
for i in range(N):
    f=Image.new('RGBA',(D,D));turn=i*11
    if i<8:                                    # 聚風：風環由外往內收、越轉越亮
        t=(i+1)/8;f=bright(fade(spin(ring,turn*1.6,1.3-.3*t),t**.6),1+.4*t)
    if 6<=i<8:f.alpha_composite(fade(bright(spin(burst,turn),1.3),.8,disc(full*(.5+.12*(i-6)),16)))
    if 8<=i<17:                                # 爆發：颶風由中心往外捲開
        t=min(1,(i-7)/4);e=1-(1-t)**2;f=fade(bright(spin(burst,turn,.8+.2*e),1.35-.3*e),1,disc(full*(.6+.6*e),16))
    if i>=17:                                  # 散去：由內往外消失
        t=(i-16)/7;f=fade(spin(burst,turn,1+.03*t),1-t**1.3,ImageChops.invert(disc(full*(.3+.7*t),34)))
    f=f.resize((W,round(W*FLAT)),Image.LANCZOS);sheet.paste(f,(i%COLS*W,i//COLS*H+(H-f.height)//2))
sheet.save(out,quality=86,method=6);print(sheet.size,os.path.getsize(out))
if os.environ.get('PREVIEW'):
    bg=Image.new('RGBA',sheet.size,(96,104,70,255));bg.alpha_composite(sheet);bg.convert('RGB').save(os.environ['PREVIEW'],'JPEG')
