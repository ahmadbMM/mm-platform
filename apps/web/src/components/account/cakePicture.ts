import { CAKE_MAX_BYTES, CAKE_STEPS, cakeFit } from "@/lib/cake";

// The birthday cake's picture, made in the browser as the booking app makes it (lib/cake.ts): a JPEG of at most 1600 px on
// its longer side, drawn on white (a transparent PNG prints as white, not black), quality 0.9 and down a step at a time
// until it is under 1,000,000 bytes; then sent to /api/account/cake/picture, which stores it and answers its address.

/** A picked image as the cake's JPEG, or null when it cannot be read or made small enough. */
export async function cakeJpeg(file: File): Promise<Blob | null> {
  try {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = "async";
      await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(new Error("read")); img.src = url; });
      if (!img.naturalWidth || !img.naturalHeight) return null;
      for (const [max, q] of CAKE_STEPS) {
        const [w, h] = cakeFit(img.naturalWidth, img.naturalHeight, max);
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const g = c.getContext("2d");
        if (!g) return null;
        g.fillStyle = "#fff";
        g.fillRect(0, 0, w, h);
        g.drawImage(img, 0, 0, w, h);
        const b = await new Promise<Blob | null>((ok) => c.toBlob((x) => ok(x), "image/jpeg", q));
        if (b && b.size < CAKE_MAX_BYTES) return b;
      }
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

/** Sends a picked picture to /api/account/cake/picture: its address, or the error code ("read" when it cannot be read). */
export async function uploadCakePicture(file: File): Promise<{ pic: string } | { error: string }> {
  const blob = await cakeJpeg(file);
  if (!blob) return { error: "read" };
  try {
    const r = await fetch("/api/account/cake/picture", { method: "POST", credentials: "same-origin", headers: { "content-type": "image/jpeg" }, body: blob });
    const b = (await r.json().catch(() => ({}))) as { ok?: boolean; pic?: string; error?: string };
    return b.ok && b.pic ? { pic: b.pic } : { error: b.error || "generic" };
  } catch {
    return { error: "generic" };
  }
}
