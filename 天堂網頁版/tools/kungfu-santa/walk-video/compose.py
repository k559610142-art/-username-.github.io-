# 影片走路格 → tools/kungfu-santa/walk-artN.webp（16 格、8x2，每格 640x760，腰帶扣在 x=320、腳底 y=745）
from PIL import Image,ImageFilter,ImageDraw,ImageChops
import json,sys
J=json.load(open('mid.json'));P=json.load(open('per.json'))
B={'1':[(219,357),(615,353),(1013,354),(1420,364),(226,1067),(630,1065),(1025,1070),(1427,1076)],
'2':[(228,349),(618,342),(1012,337),(1411,342),(224,1068),(632,1060),(1038,1056),(1435,1068)],
'3':[(190,340),(587,342),(986,351),(1389,350),(193,1053),(601,1053),(1001,1072),(1390,1080)],
'4':[(173,302),(580,300),(985,303),(1391,313),(187,1033),(580,1024),(974,1022),(1373,1032)]}
def biggest(m,W=360,H=640):
    d=bytearray(v and 1 for v in m);
    def comps(val):
        seen=bytearray(W*H)
        for s in range(W*H):
            if seen[s] or d[s]!=val:continue
            q=[s];seen[s]=1
            for i in q:
                x=i%W
                for j in ([i-1] if x else [])+([i+1] if x<W-1 else [])+([i-W] if i>=W else [])+([i+W] if i<W*(H-1) else []):
                    if not seen[j] and d[j]==val:seen[j]=1;q.append(j)
            yield q
    c=sorted(comps(1),key=len)
    for q in c[:-1]:
        for i in q:d[i]=0
    for q in list(comps(0)):
        if len(q)<45:
            for i in q:d[i]=1
    return Image.frombytes('L',(W,H),bytes(v*255 for v in d))
for k in sys.argv[1:]:
    fr=sum(J[k],[]);keys=[a for a,_ in J[k]];b8=[((x-(j%4)*400)*1.8,(y-(j//4)*711)*1.8) for j,(x,y) in enumerate(B[k])]
    M=[]
    for n in fr:
        m=biggest(bytes(255 if v>127 else 0 for v in open(f'raw/{k}-{n:02d}.key','rb').read()))
        M.append(m.resize((720,1280),Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.6)).point(lambda v:max(0,min(255,int((v-118)*3.2)))))
    bb=[m.point(lambda v:255 if v>127 else 0).getbbox() for m in M]
    pos=[]
    for i,n in enumerate(fr):
        j=i//2
        if i%2==0:pos.append(b8[j]);continue
        a=b8[j];c=b8[j+1] if j<7 else (2*b8[7][0]-b8[6][0],2*b8[7][1]-b8[6][1]);t=.5;pos.append((a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t))
    N=16;mx=7.5
    def trend(v):
        my=sum(v)/N;sl=sum((i-mx)*(q-my) for i,q in enumerate(v))/sum((i-mx)**2 for i in range(N));return [my+sl*(i-mx) for i in range(N)]
    hgt=trend([q[3]-q[1] for q in bb]);foot=[(q[3]-p[1])/h for p,q,h in zip(pos,bb,hgt)];ft=trend(foot);bob=[(f-t)*.45 for f,t in zip(foot,ft)]
    W=Image.new('RGBA',(640*8,760*2))
    for i,n in enumerate(fr):
        im=Image.open(f'uf/{k}-{n:02d}.png').convert('RGB')
        # 去背後邊緣取內側顏色，避免綠黃背景滲邊
        im.putalpha(M[i]);s=715/hgt[i];by=745-715*(ft[i]+bob[i])
        c=im.transform((640,760),Image.AFFINE,(1/s,0,pos[i][0]-320/s,0,1/s,pos[i][1]-by/s),Image.BICUBIC)
        if k!='4': # 靴尖沾雪、背景反光壓暗成黑靴
            px=c.load()
            for y in range(672,760):
                for x in range(640):
                    r,g,b,a=px[x,y]
                    if a:
                        l=(r+g+b)/3;f=min(1,(y-672)/14)
                        if l>70 and not (r>g*1.9 and r>90):
                            v=38+(l-70)*.18;px[x,y]=(int(r+(v*1.05-r)*f),int(g+(v-g)*f),int(b+(v-b)*f),a)
        W.paste(c,((i%8)*640,(i//8)*760))
    W.save(f'D:/凡人修仙傳/-username-.github.io-/天堂網頁版/tools/kungfu-santa/walk-art{k}.webp',quality=88)
