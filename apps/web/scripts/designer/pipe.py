"""Cuts the designer's layers out of a studio photo of the white bike.
usage: pipe.py <scratch> <photo-name> <angles.json> [--debug]
Layers (all the photo's size): white (frame paint alpha), logo (black logo alpha), clean (luminance with logos painted out)."""
import cv2, sys, json, numpy as np
S=sys.argv[1]; n=sys.argv[2]; cfg=json.load(open(sys.argv[3])).get(n,{})
im=cv2.imread(f'{S}/src/{n}_w.png').astype(np.float32)
H,W=im.shape[:2]
b,g,r=im[...,0],im[...,1],im[...,2]
lum=0.299*r+0.587*g+0.114*b
tint=b-r
def ss(x,a,c):
    t=np.clip((x-a)/(c-a),0,1); return t*t*(3-2*t)
def poly(pts):
    m=np.zeros((H,W),np.uint8)
    if pts: cv2.fillPoly(m,[np.array(pts,np.int32)],255)
    return m
white=(1-ss(tint,3.5,8.0))*ss(lum,cfg.get('lo',175),cfg.get('hi',228))
for p in cfg.get('shade',[]):   # a face of the frame in shadow: neutral grey, not the bluish backdrop
    m=poly(p)>0; white[m]=((1-ss(tint,3.5,8.0))*ss(lum,105,160))[m]
hard=(white>0.5).astype(np.uint8)
for p in cfg.get('cut',[]): hard[poly(p)>0]=0
# the frame is the largest white piece (fork and frame join at the head tube)
nlab,lab,st,_=cv2.connectedComponentsWithStats(hard,connectivity=8)
order=np.argsort(-st[1:,cv2.CC_STAT_AREA])+1
keep=np.zeros((H,W),np.uint8)
for i in order[:cfg.get('pieces',1)]: keep[lab==i]=1
for p in cfg.get('add',[]):  # pieces of frame cut off from the rest by a part in front of them
    keep[(poly(p)>0)&(hard>0)]=1
for f in cfg.get('force',[]):  # a piece of frame that takes the backdrop's tint or sits in shadow: every pixel brighter than `lum` inside a tight outline
    lo=f['lum']; m=(poly(f['p'])>0)&(lum>lo); keep[m]=1; white[m]=np.maximum(white[m],ss(lum,lo,lo+22)[m])
# logos: dark shapes the white frame surrounds
darkm=((lum<cfg.get('dark',150))&(keep==0)).astype(np.uint8)
nl,ll,ls,_=cv2.connectedComponentsWithStats(darkm,connectivity=8)
k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9))
logo=np.zeros((H,W),np.uint8)
kd=cv2.dilate(keep,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
boxes=cfg.get('logos',{})
grp=np.zeros((H,W),np.uint8)
gid={name:i+1 for i,name in enumerate(['downtube','fork','model'])}
for name,ps in boxes.items():
    for p in ps: grp[poly(p)>0]=gid[name]
for i in range(1,nl):
    x,y,w,h,a=ls[i]
    if a<cfg.get('minlogo',12) or a>cfg.get('maxlogo',60000): continue
    cx,cy=x+w//2,y+h//2
    if grp[min(H-1,cy),min(W-1,cx)]==0 and not grp[y:y+h,x:x+w].any(): continue
    x0,y0,x1,y1=max(0,x-8),max(0,y-8),min(W,x+w+8),min(H,y+h+8)
    comp=(ll[y0:y1,x0:x1]==i).astype(np.uint8)
    ring=cv2.dilate(comp,k)-comp
    tot=ring.sum()
    if tot==0: continue
    surr=(ring*kd[y0:y1,x0:x1]).sum()/tot
    if surr>=cfg.get('surround',0.72):
        sub=logo[y0:y1,x0:x1]; sub[comp>0]=grp[y0:y1,x0:x1][comp>0].max() or 0
logo_any=(logo>0).astype(np.uint8)
# soft alphas
frame_region=cv2.dilate(np.maximum(keep,logo_any),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))
logo_soft=np.clip((1-ss(lum,60,190))*cv2.dilate(logo_any,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5))),0,1)
white_soft=white*frame_region
paint=np.clip(np.maximum(white_soft,logo_soft*frame_region),0,1)   # paint goes under the logos too
# luminance with the logos painted out, for the paint's shading
l8=np.clip(lum,0,255).astype(np.uint8)
hole=cv2.dilate(logo_any,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(11,11)))
clean=cv2.inpaint(l8,hole,7,cv2.INPAINT_TELEA)
# edge pixels of the paint are a blend with what is behind: take the shade from just inside
inner=cv2.erode((paint>0.9).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
edge=((paint>0.02)&(inner==0)).astype(np.uint8)
clean2=cv2.inpaint(clean,edge,5,cv2.INPAINT_TELEA)
np.save(f'{S}/work_{n}_paint.npy',paint.astype(np.float32)); np.save(f'{S}/work_{n}_logo.npy',(logo_soft*(logo>0)).astype(np.float32))
np.save(f'{S}/work_{n}_logogrp.npy',logo); np.save(f'{S}/work_{n}_clean.npy',clean2)
print(n,'frame px',int(keep.sum()),'logo px',int(logo_any.sum()),{k:int((logo==v).sum()) for k,v in gid.items()})
zone=np.zeros((H,W),np.uint8)
zone[poly(cfg.get('fork'))>0]=1; zone[poly(cfg.get('rear'))>0]=2
partdark=1-ss(lum,95,175)
saddle=np.zeros((H,W),np.float32); tape=np.zeros((H,W),np.float32)
for p in cfg.get('saddle',[]): saddle=np.maximum(saddle,(poly(p)>0)*partdark)
for p in cfg.get('tape',[]): tape=np.maximum(tape,(poly(p)>0)*partdark)
np.save(f'{S}/work_{n}_zone.npy',zone); np.save(f'{S}/work_{n}_saddle.npy',saddle); np.save(f'{S}/work_{n}_tape.npy',tape)
if '--debug' in sys.argv:
    ov=im.copy()
    for z,c in ((0,(60,60,230)),(1,(230,120,40)),(2,(40,200,40))):
        m=(paint>0.5)&(zone==z); ov[m]=ov[m]*0.4+np.array(c)*0.6
    ov[saddle>0.5]=(255,0,255); ov[tape>0.5]=(0,255,255)
    for v,c in ((1,(0,220,0)),(2,(255,160,0)),(3,(0,220,255))): ov[logo==v]=c
    cv2.imwrite(f'{S}/look/{n}_ov.jpg',cv2.resize(ov.astype(np.uint8),(1200,800),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_JPEG_QUALITY,82])
    # test repaint
    s=np.clip(clean2.astype(np.float32)/246.0,0,1.06)
    for nm,c in (('red',(30,40,200)),('navy',(70,35,20)),('black',(22,22,22))):
        out=im.copy(); col=np.array(c,np.float32)
        pc=col[None,None,:]*(s[...,None]**1.25)
        hl=np.clip((s-0.985)/0.06,0,1)[...,None]*38
        pc=np.clip(pc+hl,0,255)
        a=paint[...,None]
        out=out*(1-a)+pc*a
        la=(logo_soft*(logo>0))[...,None]
        out=out*(1-la)+np.array((245,245,245),np.float32)*la
        cv2.imwrite(f'{S}/look/{n}_{nm}.jpg',cv2.resize(out.astype(np.uint8),(1200,800),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_JPEG_QUALITY,84])
