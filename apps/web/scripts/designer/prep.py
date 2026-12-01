import cv2, sys, numpy as np
S=sys.argv[1]
for n in ['1P9A8850','1P9A8851','1P9A8854','1P9A8855','1P9A8856']:
    im=cv2.imread(f'{S}/src/{n}.jpg')
    h,w=im.shape[:2]
    W=2400; im2=cv2.resize(im,(W,int(h*W/w)),interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{S}/src/{n}_w.png',im2)
    print(n,im.shape,im2.shape)
    # grid preview
    g=cv2.resize(im2,(1200,800)).copy()
    for x in range(0,1200,100):
        cv2.line(g,(x,0),(x,800),(0,0,255) if x%500==0 else (0,160,255),1)
        cv2.putText(g,str(x*2),(x+2,12),cv2.FONT_HERSHEY_SIMPLEX,0.4,(0,0,200),1)
    for y in range(0,800,100):
        cv2.line(g,(0,y),(1200,y),(0,0,255) if y%500==0 else (0,160,255),1)
        cv2.putText(g,str(y*2),(2,y+12),cv2.FONT_HERSHEY_SIMPLEX,0.4,(0,0,200),1)
    cv2.imwrite(f'{S}/look/{n}_grid.jpg',g,[cv2.IMWRITE_JPEG_QUALITY,80])
