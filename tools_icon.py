from PIL import Image, ImageDraw
def icon(size, pad_frac, path, bg=True):
    S=size*4; im=Image.new('RGBA',(S,S),(14,15,17,255) if bg else (0,0,0,0)); d=ImageDraw.Draw(im)
    if not bg: pass
    p=int(S*pad_frac); w=S-2*p
    # Candles
    cs=[(0.18,0.55,0.75,0.45,0.62,False),(0.38,0.40,0.68,0.47,0.58,True),(0.58,0.28,0.58,0.33,0.50,True),(0.78,0.15,0.42,0.20,0.36,True)]
    for x,hi,lo,o,c,up in cs:
        cx=p+x*w; col=(52,211,153,255) if up else (248,113,113,255)
        d.line([(cx,p+hi*w),(cx,p+lo*w)],fill=col,width=int(w*0.025))
        top,bot=min(o,c),max(o,c); bw=w*0.075
        d.rounded_rectangle([cx-bw,p+top*w,cx+bw,p+bot*w],radius=int(w*0.02),fill=col)
    # Equity line
    pts=[(p+0.08*w,p+0.86*w),(p+0.35*w,p+0.78*w),(p+0.55*w,p+0.82*w),(p+0.92*w,p+0.66*w)]
    d.line(pts,fill=(91,156,255,255),width=int(w*0.035),joint='curve')
    im=im.resize((size,size),Image.LANCZOS); im.save(path)
import sys
o=sys.argv[1]
icon(192,0.14,o+'/icon-192.png'); icon(512,0.14,o+'/icon-512.png'); icon(512,0.24,o+'/icon-maskable-512.png')
