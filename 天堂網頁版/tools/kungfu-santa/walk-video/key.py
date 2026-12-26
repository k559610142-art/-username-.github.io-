# 修正後的 8 格存成基準遮罩，列出中間格
import cuts,json,fixv
from PIL import Image
J={}
for k in (1,2,3,4):
    a=fixv.idx(k);P=json.load(open('per.json'))[str(k)];J[k]=[]
    for j,n in enumerate(a):
        m=cuts.fix(k,j,Image.frombytes('L',(360,640),open(f'raw/{k}-{n:02d}.mask','rb').read()).resize((720,1280),Image.BILINEAR))
        open(f'raw/{k}-{n:02d}.key','wb').write(m.resize((360,640),Image.BOX).tobytes())
        J[k].append([n,min(51 if k==4 else 47,round(fixv.S[k]+(j+.5)*P/8))])
json.dump(J,open('mid.json','w'));print(J)
