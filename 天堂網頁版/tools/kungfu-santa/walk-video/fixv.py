from PIL import Image,ImageDraw,ImageFilter,ImageChops
import json,sys
S={1:0,2:4,3:2,4:2};P=json.load(open('per.json'))
def idx(k):return [S[k]+round(i*P[str(k)]/8) for i in range(8)]
if __name__=='__main__':
  for k in map(int,sys.argv[1:]):
    W=Image.new('RGB',(4*400,2*711))
    for j,n in enumerate(idx(k)):
        i=Image.open(f'uf/{k}-{n:02d}.png').convert('RGB');m=Image.frombytes('L',(360,640),open(f'raw/{k}-{n:02d}.mask','rb').read()).resize((720,1280),Image.BILINEAR)
        try:
            import cuts;m=cuts.fix(k,j,m)
        except ImportError:pass
        g=Image.blend(i,Image.new('RGB',i.size,(0,255,0)),.6);g.paste(i,(0,0),m.point(lambda v:255 if v>127 else 0));d=ImageDraw.Draw(g)
        for x in range(0,720,100):d.line([(x,0),(x,1280)],fill=(0,0,255));d.text((x+2,1262),str(x),fill=(255,255,255),font_size=20)
        for y in range(0,1280,100):d.line([(0,y),(720,y)],fill=(0,0,255));d.text((2,y+2),str(y),fill=(255,255,255),font_size=20)
        W.paste(g.resize((400,711),Image.LANCZOS),((j%4)*400,(j//4)*711))
    W.save(f'fx{k}.jpg',quality=90)
