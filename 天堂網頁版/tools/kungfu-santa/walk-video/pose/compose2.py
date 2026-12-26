# 變身影片姿勢 → tools/kungfu-santa/pose-artN.webp（每格 640x760，8 欄；中線 x=320、腳底 y=745）
from PIL import Image,ImageFilter
import sys
# 組：(縮放, 中線, 腳底, 靴子起點, 補腳用的格, 補腳起點)
G={'1':(.73,360,1190,1092,'1-04',1040),'2':(.63,362,1262,1140,None,0),'3a':(.70,360,1150,1045,None,0),'3b':(.70,360,1178,1075,'3-04',1050),'3c':(.73,365,1190,1095,'3-10',1060),'3d':(.68,358,1240,1140,None,0),'4':(.85,365,1245,1175,'4-24',1130)}
def grp(n):
    a,b=n.split('-');b=int(b)
    if a!='3':return a
    return '3a' if b<3 else '3b' if b<6 else '3c' if b<20 else '3d'
r=lambda a,b,s=1:list(range(a,b,s))
L={'1':[f'1-{i:02d}' for i in r(3,9)],
'2':[f'2-{i:02d}' for i in r(6,13)]+[f'3-{i:02d}' for i in r(7,18,2)],
'3':[f'3-{i:02d}' for i in r(0,6)+r(7,18,2)+[32,33]],
'4':[f'3-{i:02d}' for i in r(0,6)+[10,13]]+[f'4-{i:02d}' for i in r(20,29)]}
sys.argv=sys.argv
from compose_big import biggest
def mask(n):
    m=biggest(bytes(255 if v>127 else 0 for v in open(f'raw2/{n}.mask','rb').read()))
    return m.resize((720,1280),Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.6)).point(lambda v:max(0,min(255,int((v-118)*3.2))))
for k in sys.argv[1:]:
    W=Image.new('RGBA',(5120,760*(-(-len(L[k])//8))))
    for i,n in enumerate(L[k]):
        s,cx,gy,by,key,ky=G[grp(n)];im=Image.open(f'tf/{n}.png').convert('RGB');m=mask(n)
        if key and key!=n:
            box=(0,ky,720,1280);im.paste(Image.open(f'tf/{key}.png').convert('RGB').crop(box),box);m.paste(mask(key).crop(box),box)
        px=im.load();mp=m.load()
        for y in range(by,1280):
            f=min(1,(y-by)/16)
            for x in range(720):
                if mp[x,y]:
                    R,g,b=px[x,y];l=(R+g+b)/3
                    if l>60 and not (R>g*1.9 and R>90):v=36+(l-60)*.2;px[x,y]=(int(R+(v*1.05-R)*f),int(g+(v-g)*f),int(b+(v-b)*f))
        im.putalpha(m);c=im.transform((640,760),Image.AFFINE,(1/s,0,cx-320/s,0,1/s,gy-745/s),Image.BICUBIC);W.paste(c,(i%8*640,i//8*760))
    W.save(f'../../pose-art{k}.webp',quality=88)
