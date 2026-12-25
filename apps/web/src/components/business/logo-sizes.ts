// The width and height of the site's own client and partner logos (public/site/business), for their <img> on
// /business: the browser then keeps each logo's place before the picture arrives. With no size a logo is nothing wide
// until it loads, so on a phone each row grew by a line as they came in and the enquiry form under them moved down (132 px
// on a 390 px screen). A logo added or replaced there changes this list too (lib/__tests__/business-logos.test.ts reads the
// files).
// A logo staff upload has a size only its file knows: business.css keeps it a usual logo's place until it loads.
export const LOGO_SIZES: Record<string, readonly [width: number, height: number]> = {
  "/site/business/donen.png": [323, 89],
  "/site/business/easydo.png": [173, 50],
  "/site/business/garmin.svg": [137, 47],
  "/site/business/hijrah-ride.png": [162, 162],
  "/site/business/kau.png": [138, 158],
  "/site/business/land-rover.png": [233, 122],
  "/site/business/sela.png": [480, 136],
  "/site/business/skoda.png": [179, 121],
  "/site/business/tamer.png": [480, 155],
  "/site/business/twina.jpg": [447, 447],
};
