"""Writes the designer's layer files for one angle from pipe.py's work arrays."""
import cv2, sys, json, os, numpy as np
S=sys.argv[1]; n=sys.argv[2]; cfg=json.load(open(sys.argv[3]))[n]; out=sys.argv[4]
d=f'{out}/{cfg["id"]}'; os.makedirs(d,exist_ok=True)
W,H=1600,1067
im=cv2.imread(f'{S}/src/{n}_w.png')
L=lambda k: np.load(f'{S}/work_{n}_{k}.npy')
def rs(a,interp=cv2.INTER_AREA): return cv2.resize(a,(W,H),interpolation=interp)
base=rs(im)
cv2.imwrite(f'{d}/base.webp',base,[cv2.IMWRITE_WEBP_QUALITY,86])
paint=rs(L('paint')); zone=rs(L('zone'),cv2.INTER_NEAREST); clean=rs(L('clean').astype(np.float32))
a=np.zeros((H,W,3),np.uint8)   # BGR for cv2: B=clean, G=zone, R=paint
a[...,2]=np.clip(paint*255,0,255); a[...,1]=zone*100; a[...,0]=np.where(paint>0.004,np.clip(clean,0,255),0)
cv2.imwrite(f'{d}/a.webp',a,[cv2.IMWRITE_WEBP_QUALITY,101])
lg=rs(L('logo')); grp=L('logogrp')
b=np.zeros((H,W,3),np.uint8)
for i,ch in ((1,2),(2,1),(3,0)):
    g=rs((cv2.dilate((grp==i).astype(np.uint8),np.ones((5,5),np.uint8))).astype(np.float32))
    b[...,ch]=np.clip(lg*(g>0.01)*255,0,255)
cv2.imwrite(f'{d}/b.webp',b,[cv2.IMWRITE_WEBP_QUALITY,101])
lum=cv2.cvtColor(base,cv2.COLOR_BGR2GRAY).astype(np.float32)
sad=rs(L('saddle')); tape=rs(L('tape'))
part=np.maximum(sad,tape)
c=np.zeros((H,W,3),np.uint8)
c[...,2]=np.clip(sad*255,0,255); c[...,1]=np.clip(tape*255,0,255); c[...,0]=np.where(part>0.004,np.clip(lum,0,255),0)
cv2.imwrite(f'{d}/c.webp',c,[cv2.IMWRITE_WEBP_QUALITY,101])
print(cfg['id'],{f:os.path.getsize(f'{d}/{f}') for f in sorted(os.listdir(d))})
