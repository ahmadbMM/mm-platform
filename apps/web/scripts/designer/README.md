# The custom bike designer's layer files

`public/designer/da54/<angle>/` holds four files per studio photo of the white ALVAS DA54 (drive side, front, rear,
other side): `base.webp` (the photo), `a.webp` (where the paint is, which part of the frame, and the paint's shading
with the logos painted out), `b.webp` (the black logos, by place) and `c.webp` (saddle and bar tape). The page repaints
the photo from them (`src/lib/designer/paint.ts`).

They were cut on 2026-12-01 from the distributor's photos (`ALVAS ROAD/DA54/DA54 WHITE`, 1P9A8850, 8851, 8854 and
8855), which are not in this repository. To cut them again (another photo, a corrected outline):

```bash
python3 -m venv venv && ./venv/bin/pip install numpy opencv-python-headless
mkdir -p work/src work/look && cp <the four photos, named 1P9A8850.jpg ...> work/src/
./venv/bin/python prep.py work                        # 2400 px working copies and gridded previews in work/look
for n in 1P9A8850 1P9A8851 1P9A8854 1P9A8855; do
  ./venv/bin/python pipe.py work $n angles.json --debug   # masks; work/look/<n>_ov.jpg shows them over the photo
  ./venv/bin/python export.py work $n angles.json ../../public/designer/da54
done
```

`angles.json` holds what was outlined by hand for each photo, in the 2400 px working copy's pixels: the boxes the
logos are in, the fork and rear-stay outlines, the saddle and bar tape, and the pieces of frame a wheel cuts off from
the rest (`add`, `force`, `shade`). The white frame itself is found from the photo: it is the only bright, neutral
thing on a bluish backdrop. After cutting, raise `LAYERS_V` in `src/lib/designer/config.ts` so browsers fetch the new
files, and check the stripes' and the name's places there (they are in the 1600 px layer files' pixels).
