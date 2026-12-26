from PIL import Image,ImageChops,ImageDraw
import os,json
S={1:0,2:4,3:2,4:2};out={}
def M(k,n):
    return Image.frombytes('L',(360,640),open(f'raw/{k}-{n:02d}.mask','rb').read())
def norm(k,n):
    m=M(k,n);b=m.getbbox();c=m.crop(b)
    # 只比腿部：下 45%
    h=b[3]-b[1];leg=m.crop((b[0],b[1]+int(h*.55),b[2],b[3]))
    # 以上半身中心對齊
    t=m.crop((0,b[1],360,b[1]+int(h*.3)));tb=t.getbbox();cx=(tb[0]+tb[2])/2;s=300/h
    return m.transform((240,140),Image.AFFINE,(1/s,0,cx-120/s,0,1/s,b[1]+h*.53))
for k,s in S.items():
    A=norm(k,s);N=len([f for f in os.listdir('raw') if f.startswith(f'{k}-') and f.endswith('.mask')])
    tot=52 if k==4 else 48
    d=[(sum(ImageChops.difference(A,norm(k,n)).histogram()[128:]),n) for n in range(s+34,tot)]
    out[k]=min(d)[1]-s;print(k,out[k],sorted(d)[:4])
json.dump(out,open('per.json','w'))
