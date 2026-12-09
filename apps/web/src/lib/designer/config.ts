// The custom bike designer's catalogue (micromobility.sa/custom-bike, staging, 2026-12-01): what a customer may
// choose, what each choice costs, and where each studio photo's paint goes. One file on purpose: MicroMobility and the
// factory still have to confirm colours, finishes, patterns, parts and prices (the brief's item 7), and every one of
// them is changed here.
//
// Prices are in SAR. `null` means "not priced yet": the page then says the choice is priced in the quote and leaves it
// out of the running total. The priced ones are the store's own: the DA54 with Shimano 105 and HELUX DD5 wheels (the
// bike in the photos), the SRAM Rival build, and the accessories the store sells.
//
// Words a visitor reads in their own language live in components/designer/Designer.text.ts, keyed by the ids here.
// Product names and Pantone names are proper names and stay as written.
//
// The database prices a request itself (custom_bike_request reads no total the browser sends): its copy of these prices
// is _cbk_prices() in the rentals repo. A price changed here is changed there too (lib/__tests__/designer.test.ts fails
// until its numbers are updated, as a reminder).

export type Price = number | null;

/** A paint colour: its Pantone reference for the factory, and the nearest screen colour for the preview. The screen
 *  colours are approximations (the page says so beside every preview). */
export type Color = { id: string; code: string; name: string; hex: string; group: ColorGroup };
export type ColorGroup = "neutral" | "red" | "yellow" | "green" | "blue" | "purple" | "earth";
export const COLOR_GROUPS: ColorGroup[] = ["neutral", "red", "yellow", "green", "blue", "purple", "earth"];

const c = (group: ColorGroup, id: string, code: string, name: string, hex: string): Color => ({ id, code, name, hex, group });
export const COLORS: Color[] = [
  c("neutral", "white", "PANTONE 11-0601 TCX", "Bright White", "#F4F5F0"),
  c("neutral", "cg1", "PANTONE Cool Gray 1 C", "Cool Gray 1", "#D9D9D6"),
  c("neutral", "cg5", "PANTONE Cool Gray 5 C", "Cool Gray 5", "#B1B3B3"),
  c("neutral", "877", "PANTONE 877 C", "Metallic Silver", "#8A8D8F"),
  c("neutral", "cg9", "PANTONE Cool Gray 9 C", "Cool Gray 9", "#75787B"),
  c("neutral", "cg11", "PANTONE Cool Gray 11 C", "Cool Gray 11", "#53565A"),
  c("neutral", "432", "PANTONE 432 C", "Graphite", "#333F48"),
  c("neutral", "blk", "PANTONE Black 6 C", "Black", "#101820"),
  c("red", "186", "PANTONE 186 C", "Red", "#C8102E"),
  c("red", "485", "PANTONE 485 C", "Bright Red", "#DA291C"),
  c("red", "1795", "PANTONE 1795 C", "Signal Red", "#D22630"),
  c("red", "201", "PANTONE 201 C", "Burgundy", "#9D2235"),
  c("red", "7421", "PANTONE 7421 C", "Wine", "#651D32"),
  c("red", "1895", "PANTONE 1895 C", "Pale Pink", "#F5B6CD"),
  c("red", "213", "PANTONE 213 C", "Hot Pink", "#E31C79"),
  c("red", "806", "PANTONE 806 C", "Neon Pink", "#FF3EB5"),
  c("yellow", "021", "PANTONE Orange 021 C", "Orange", "#FE5000"),
  c("yellow", "151", "PANTONE 151 C", "Bright Orange", "#FF8200"),
  c("yellow", "1235", "PANTONE 1235 C", "Amber", "#FFB81C"),
  c("yellow", "116", "PANTONE 116 C", "Yellow", "#FFCD00"),
  c("yellow", "102", "PANTONE 102 C", "Lemon", "#FCE300"),
  c("yellow", "803", "PANTONE 803 C", "Neon Yellow", "#FFE900"),
  c("green", "802", "PANTONE 802 C", "Neon Green", "#44D62C"),
  c("green", "375", "PANTONE 375 C", "Lime", "#97D700"),
  c("green", "361", "PANTONE 361 C", "Green", "#43B02A"),
  c("green", "348", "PANTONE 348 C", "Emerald", "#00843D"),
  c("green", "3435", "PANTONE 3435 C", "Racing Green", "#154734"),
  c("green", "344", "PANTONE 344 C", "Mint", "#A0DAB3"),
  c("green", "3275", "PANTONE 3275 C", "Jade", "#00B398"),
  c("green", "320", "PANTONE 320 C", "Teal", "#009CA6"),
  c("blue", "7457", "PANTONE 7457 C", "Ice Blue", "#BBDDE6"),
  c("blue", "2975", "PANTONE 2975 C", "Sky Blue", "#99D6EA"),
  c("blue", "306", "PANTONE 306 C", "Cyan", "#00B5E2"),
  c("blue", "2925", "PANTONE 2925 C", "Azure", "#009CDE"),
  c("blue", "300", "PANTONE 300 C", "Blue", "#005EB8"),
  c("blue", "286", "PANTONE 286 C", "Royal Blue", "#0033A0"),
  c("blue", "281", "PANTONE 281 C", "Navy", "#00205B"),
  c("blue", "289", "PANTONE 289 C", "Midnight", "#0C2340"),
  c("purple", "2655", "PANTONE 2655 C", "Lavender", "#9678D3"),
  c("purple", "266", "PANTONE 266 C", "Violet", "#753BBD"),
  c("purple", "2597", "PANTONE 2597 C", "Purple", "#5C068C"),
  c("purple", "2685", "PANTONE 2685 C", "Deep Purple", "#330072"),
  c("earth", "7499", "PANTONE 7499 C", "Cream", "#F1E6B2"),
  c("earth", "468", "PANTONE 468 C", "Sand", "#DDCBA4"),
  c("earth", "465", "PANTONE 465 C", "Khaki", "#B9975B"),
  c("earth", "871", "PANTONE 871 C", "Metallic Gold", "#84754E"),
  c("earth", "876", "PANTONE 876 C", "Copper", "#8B634B"),
  c("earth", "4625", "PANTONE 4625 C", "Brown", "#4F2C1D"),
  c("earth", "5753", "PANTONE 5753 C", "Olive", "#5E6738"),
  c("earth", "5743", "PANTONE 5743 C", "Army Green", "#3E4827"),
];
const BY_ID = new Map(COLORS.map((x) => [x.id, x]));
export const colorOf = (id: string): Color => BY_ID.get(id) ?? COLORS[0];
export const isColor = (id: string): boolean => BY_ID.has(id);

/** The frame sizes the store lists for the DA54. */
export const SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;

/** How many colours the frame wears: one, two (frame; fork and rear stays), or three (frame; fork; rear stays). */
export const SCHEMES = ["one", "two", "three"] as const;
export type Scheme = (typeof SCHEMES)[number];

export type Opt = { id: string; price: Price };
/** A part with a proper name (not translated). */
export type Part = Opt & { name: string };

export const PATTERNS: Opt[] = [
  { id: "none", price: 0 },
  { id: "ice", price: null },
  { id: "camo", price: null },
  { id: "marble", price: null },
  { id: "splatter", price: null },
  { id: "fade", price: null },
  { id: "carbon", price: null },
];
export const FINISHES: Opt[] = [
  { id: "gloss", price: 0 },
  { id: "satin", price: null },
  { id: "matte", price: null },
  { id: "metallic", price: null },
];
export const STRIPES: Opt[] = [
  { id: "none", price: 0 },
  { id: "one", price: null },
  { id: "two", price: null },
  { id: "three", price: null },
];
/** A name on the top tube: at most this many characters. */
export const NAME_MAX = 16;
export const NAME_PRICE: Price = null;
/** Any paint other than the stock white with black logos. */
export const CUSTOM_PAINT_PRICE: Price = null;

export const GROUPSETS: Part[] = [
  { id: "105", name: "Shimano 105 R7100, 2×12", price: 0 },
  { id: "rival", name: "SRAM Rival, 2×12", price: 6869 },
];
export const WHEELSETS: Part[] = [
  { id: "dd5", name: "HELUX DD5 Carbon", price: 0 },
  { id: "dd7", name: "HELUX DD7 Carbon", price: null },
  { id: "dd8", name: "HELUX DD8 Carbon", price: null },
];
export const TYRES: Part[] = [
  { id: "us", name: "Continental Ultra Sport, 700×28", price: 0 },
  { id: "gp", name: "Continental Grand Prix 5000, 700×28", price: null },
];
export const SADDLES: Part[] = [
  { id: "alvas", name: "ALVAS Race", price: 0 },
  { id: "alvasc", name: "ALVAS Race Carbon", price: null },
];
/** Handlebar width in millimetres (the integrated carbon bar). */
export const BARS: Opt[] = [
  { id: "380", price: 0 },
  { id: "400", price: 0 },
  { id: "420", price: 0 },
  { id: "440", price: 0 },
];
/** Colours a saddle or bar tape comes in (ids from COLORS). */
export const SADDLE_COLORS = ["blk", "white", "4625", "186"];
export const TAPE_COLORS = ["blk", "white", "186", "300", "116", "361", "021", "213", "465"];
export const PART_COLOR_PRICE: Price = null;

/** Accessories: supplied by MicroMobility in Jeddah, never part of the factory order. Named by Designer.text.ts
 *  (`acc`) unless `name` gives a proper name. */
export type Accessory = Opt & { name?: string };
export const ACCESSORIES: Accessory[] = [
  { id: "lights", price: 240 },
  { id: "edge", name: "Garmin Edge 850", price: 2208 },
  { id: "varia", name: "Garmin Varia RTL515", price: 799 },
  { id: "helmet", price: 520 },
  { id: "cage", price: null },
  { id: "bottle", price: null },
];

/** The DA54 with Shimano 105 and HELUX DD5 wheels, as the store sells it. */
export const BASE_PRICE = 8435;

/** Presets: designs MicroMobility curated. A preset's paint, logos and graphics are locked; the customer chooses only
 *  what `open` lists (which options each preset opens is MicroMobility's call: until it is made, size, parts and
 *  accessories). `set` is the locked part of the design. */
export type Preset = { id: string; price: Price; open: OpenKey[]; set: Record<string, string | boolean> };
export type OpenKey = "size" | "parts" | "accessories" | "name";
const OPEN: OpenKey[] = ["size", "parts", "accessories"];
export const PRESETS: Preset[] = [
  { id: "corniche", price: null, open: OPEN, set: { scheme: "two", c1: "320", c2: "white", c3: "white", pattern: "none", pc: "white", finish: "gloss", la: "white", ld: "white", lDown: true, lFork: true, lModel: true, stripes: "two", sc: "white", saddleColor: "white", tape: "white" } },
  { id: "redsea", price: null, open: OPEN, set: { scheme: "one", c1: "281", c2: "281", c3: "281", pattern: "fade", pc: "306", finish: "metallic", la: "white", ld: "306", lDown: true, lFork: true, lModel: true, stripes: "none", sc: "white", saddleColor: "blk", tape: "blk" } },
  { id: "desert", price: null, open: OPEN, set: { scheme: "one", c1: "468", c2: "468", c3: "468", pattern: "camo", pc: "5753", finish: "matte", la: "4625", ld: "4625", lDown: true, lFork: true, lModel: true, stripes: "none", sc: "blk", saddleColor: "4625", tape: "465" } },
  { id: "night", price: null, open: OPEN, set: { scheme: "two", c1: "blk", c2: "432", c3: "432", pattern: "none", pc: "blk", finish: "matte", la: "802", ld: "802", lDown: true, lFork: true, lModel: true, stripes: "one", sc: "802", saddleColor: "blk", tape: "blk" } },
];

/** The four studio photos (public/designer/da54/<id>/). Coordinates are in the layer files' own pixels. */
export const LAYER_W = 1600;
export const LAYER_H = 1067;
export type Band = { x: number; y: number; dx: number; dy: number };
export type AngleId = "drive" | "front" | "rear" | "side";
export type Angle = {
  id: AngleId;
  /** Where stripes cross the top tube and the seat tube: a point on the tube and the tube's direction. */
  bands: Band[];
  /** The bike's front is toward the picture's right (a fade runs from the front to the rear). */
  frontRight: boolean;
  /** Where a name sits on the top tube (side views only): its middle and its slope in degrees. */
  name?: { x: number; y: number; deg: number };
};
export const ANGLES: Angle[] = [
  { id: "drive", frontRight: true, bands: [{ x: 673, y: 407, dx: 0.998, dy: -0.068 }, { x: 587, y: 507, dx: 0.264, dy: 0.964 }], name: { x: 830, y: 400, deg: -3.9 } },
  { id: "front", frontRight: true, bands: [{ x: 667, y: 307, dx: 0.993, dy: -0.12 }, { x: 630, y: 387, dx: 0.164, dy: 0.986 }] },
  { id: "rear", frontRight: true, bands: [{ x: 847, y: 275, dx: 0.986, dy: -0.166 }, { x: 783, y: 360, dx: 0.19, dy: 0.98 }] },
  { id: "side", frontRight: false, bands: [{ x: 873, y: 400, dx: -0.996, dy: -0.086 }, { x: 963, y: 507, dx: -0.234, dy: 0.972 }], name: { x: 720, y: 386, deg: 5 } },
];
export const angleOf = (id: string): Angle => ANGLES.find((a) => a.id === id) ?? ANGLES[0];
export const layerUrl = (angle: AngleId, file: "base" | "a" | "b" | "c") => `/designer/da54/${angle}/${file}.webp?v=${LAYERS_V}`;
/** Changes whenever the layer files are cut again (scripts/designer). */
export const LAYERS_V = 1;
