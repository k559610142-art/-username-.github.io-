from PIL import Image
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
