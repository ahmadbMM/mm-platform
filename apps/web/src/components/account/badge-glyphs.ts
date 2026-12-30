// The badge glyphs (the booking app's BDG_GLYPH, 24 units): solid shapes, .o the lighter tone, .s a stroke.
export const GLYPH: Record<string, string> = {
  "flag": "<path class=\"o\" d=\"M5 4h14v9H5z\"/><path d=\"M5 4h4.7v4.5H5zm9.3 0H19v4.5h-4.7zM9.7 8.5h4.6V13H9.7z\"/><path class=\"s\" d=\"M5 21.5V3\"/>",
  "wheel": "<path class=\"s o\" d=\"M12 3.4v17.2M3.4 12h17.2M5.9 5.9l12.2 12.2M18.1 5.9 5.9 18.1\"/><circle class=\"s\" cx=\"12\" cy=\"12\" r=\"8.6\"/><circle cx=\"12\" cy=\"12\" r=\"2.6\"/>",
  "podium": "<path d=\"M8.6 10h6.8v11H8.6z\"/><path class=\"o\" d=\"M2 14h6.6v7H2zm13.4 2.5H22V21h-6.6z\"/><path d=\"M12 2.1 12.79 4.11 14.95 4.24 13.28 5.62 13.82 7.71 12 6.55 10.18 7.71 10.72 5.62 9.05 4.24 11.21 4.11Z\"/>",
  "one": "<rect class=\"o\" x=\"3.5\" y=\"2.5\" width=\"17\" height=\"19\" rx=\"3\"/><path d=\"M13.6 5.6h-2.1L8.4 7.8v2.4l2.8-1.9v7.6H9.4v2.3h6v-2.3h-1.8z\"/>",
  "bike": "<circle class=\"s o\" cx=\"5.5\" cy=\"16\" r=\"4\"/><circle class=\"s o\" cx=\"18.5\" cy=\"16\" r=\"4\"/><path class=\"s\" d=\"M5.5 16 9.6 8.2h6.6L12 16zM9.6 8.2 12 16M16.2 8.2 18.5 16M9.6 8.2l-.3-2M7.9 6.2h3M16.2 8.2l.4-2.2h2\"/>",
  "flame": "<path class=\"o\" d=\"M12 2c.9 3.8 6.2 6.2 6.2 11.9a6.2 6.2 0 0 1-12.4 0c0-3 1.6-4.9 2.9-6.2.3 1.9 1.1 3.1 2.2 3.6C10.4 7.6 10.8 4.8 12 2Z\"/><path d=\"M12 11.6c.8 1.5 3 2.6 3 5a3 3 0 0 1-6 0c0-1.3.6-2.1 1.3-2.8.2.8.6 1.4 1.1 1.6-.2-1.5 0-2.7.6-3.8Z\"/>",
  "people": "<circle class=\"o\" cx=\"17\" cy=\"8.6\" r=\"2.8\"/><path class=\"o\" d=\"M15.4 14.3c.5-.2 1-.3 1.6-.3 2.9 0 4.9 2.3 4.9 5.4v1.1h-5.1c0-2.5-.5-4.6-1.4-6.2Z\"/><circle cx=\"9\" cy=\"7.8\" r=\"3.4\"/><path d=\"M2.6 20.5c0-3.8 2.9-6.6 6.4-6.6s6.4 2.8 6.4 6.6z\"/>",
  "bottle": "<path d=\"M10 2h4v2.2h-4z\"/><path class=\"o\" d=\"M9.6 5.2h4.8l1.8 2.6v12.4a1.8 1.8 0 0 1-1.8 1.8H9.6a1.8 1.8 0 0 1-1.8-1.8V7.8z\"/><path d=\"M7.8 11h8.4v5.2H7.8z\"/>",
  "wave": "<path class=\"s\" d=\"M2 8.5c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 13.5c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2\"/><path class=\"s o\" d=\"M2 18.5c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2\"/>",
  "shield": "<path class=\"o\" d=\"M12 2 20 5.2v6.1c0 5-3.4 8.9-8 10.7-4.6-1.8-8-5.7-8-10.7V5.2z\"/><path d=\"M12 6.8 13.12 9.66 16.18 9.84 13.81 11.79 14.59 14.76 12 13.1 9.41 14.76 10.19 11.79 7.82 9.84 10.88 9.66Z\"/>",
  "wrench": "<path d=\"M17.27 4.33 14.93 6.67l2.4 2.4 2.34-2.34A5.2 5.2 0 0 1 12.63 13.63L6.58 19.68a1.6 1.6 0 0 1-2.26-2.26l6.05-6.05A5.2 5.2 0 0 1 17.27 4.33Z\"/>",
  "wflag": "<path class=\"s\" d=\"M5 21.5V3\"/><path d=\"M5 4.2c2.4-1.5 4.7-1.5 7 0s4.6 1.5 7 0v8.6c-2.4 1.5-4.7 1.5-7 0s-4.6-1.5-7 0z\"/>",
  "card": "<rect class=\"o\" x=\"2\" y=\"4.5\" width=\"20\" height=\"15\" rx=\"2.5\"/><circle cx=\"8\" cy=\"10.3\" r=\"2.4\"/><path d=\"M4.6 16.6c.5-2 1.8-3.1 3.4-3.1s2.9 1.1 3.4 3.1zM13.5 9h6v1.8h-6zm0 3.6h4.5v1.8h-4.5z\"/>",
  "search": "<circle class=\"o\" cx=\"10.5\" cy=\"10.5\" r=\"6.8\"/><circle class=\"s\" cx=\"10.5\" cy=\"10.5\" r=\"6.8\"/><path class=\"s\" d=\"M15.6 15.6 21 21\"/>",
  "trophy": "<path d=\"M7 3h10v5.5a5 5 0 0 1-10 0z\"/><path class=\"s o\" d=\"M7 5H4v1.2A3.8 3.8 0 0 0 7.6 10M17 5h3v1.2a3.8 3.8 0 0 1-3.6 3.8\"/><path d=\"M10.8 13.2h2.4v4h-2.4zM7.5 19.2c0-1.1.9-2 2-2h5c1.1 0 2 .9 2 2V21h-9z\"/>",
  "heart": "<path d=\"M12 20.8C6.6 17.4 3 13.9 3 9.6A4.8 4.8 0 0 1 12 7.3a4.8 4.8 0 0 1 9 2.3c0 4.3-3.6 7.8-9 11.2Z\"/>",
  "star": "<path d=\"M12 2.6 14.47 9.2 21.51 9.51 15.99 13.9 17.88 20.69 12 16.8 6.12 20.69 8.01 13.9 2.49 9.51 9.53 9.2Z\"/>",
  "crown": "<path d=\"M3 7.5l4.6 4.2L12 4.5l4.4 7.2L21 7.5l-1.8 10.5H4.8z\"/><path class=\"o\" d=\"M4.8 19.5h14.4V21H4.8z\"/>",
  "bolt": "<path d=\"M13.5 2 4.8 13.4h6.4L10.2 22l9-11.6h-6.4z\"/>",
  "sun": "<path class=\"s o\" d=\"M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8\"/><circle cx=\"12\" cy=\"12\" r=\"4.6\"/>",
  "moon": "<path d=\"M20.5 14.6A8.8 8.8 0 1 1 9.4 3.5a7 7 0 0 0 11.1 11.1Z\"/>",
  "palm": "<path class=\"s\" d=\"M12.5 21.5c.2-4.4-.2-8.4-1.3-11.6\"/><path d=\"M11.2 9.9C9.6 7.3 6.5 6.3 3.6 7.6c2.7.2 5 1.2 7.6 2.3Zc.4-3.1 3-5.6 6.5-5.8-2.4 1.3-4.4 3.3-6.5 5.8Zc2.8-1.3 6.2-.8 8.4 1.6-2.8-.6-5.6-.9-8.4-1.6Zc-2.1.7-4 2.9-4.3 5.8 1.2-2.2 2.6-4 4.3-5.8Z\"/><path class=\"o\" d=\"M6 20.5h13v1.5H6z\"/>",
  "camera": "<path class=\"o\" d=\"M3 8.2A2.2 2.2 0 0 1 5.2 6h2.4l1.6-2.4h5.6L16.4 6h2.4A2.2 2.2 0 0 1 21 8.2v10.6a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 18.8z\"/><circle cx=\"12\" cy=\"13.2\" r=\"4.2\"/>",
  "pin": "<path class=\"o\" d=\"M12 22s-7.5-6.5-7.5-12.2a7.5 7.5 0 0 1 15 0C19.5 15.5 12 22 12 22Z\"/><circle cx=\"12\" cy=\"9.8\" r=\"3\"/>",
  "mountain": "<path class=\"o\" d=\"M1.5 20.5 9 7.5l6.8 13z\"/><path d=\"M8.5 20.5l7.7-10 6.3 10z\"/>",
  "calendar": "<rect class=\"o\" x=\"3\" y=\"4.5\" width=\"18\" height=\"16.5\" rx=\"2.2\"/><path d=\"M3 8.5h18v2H3zM7 13h3v3H7zm7 0h3v3h-3z\"/><path class=\"s\" d=\"M8 2.5v4M16 2.5v4\"/>",
  "clock": "<circle class=\"o\" cx=\"12\" cy=\"13.5\" r=\"8\"/><circle class=\"s\" cx=\"12\" cy=\"13.5\" r=\"8\"/><path class=\"s\" d=\"M12 13.5V9.2M10 2.5h4M12 2.5v3\"/>",
  "gift": "<path class=\"o\" d=\"M4 11h16v10H4z\"/><path d=\"M3 7.5h18V11H3zM10.8 7.5h2.4V21h-2.4z\"/><path class=\"s\" d=\"M12 7.5C10.5 4 7 3.5 7 5.6 7 7.1 9.5 7.5 12 7.5c2.5 0 5-.4 5-1.9C17 3.5 13.5 4 12 7.5Z\"/>",
  "target": "<circle class=\"s o\" cx=\"12\" cy=\"12\" r=\"9\"/><circle class=\"s\" cx=\"12\" cy=\"12\" r=\"5.5\"/><circle cx=\"12\" cy=\"12\" r=\"2.2\"/>",
  "leaf": "<path class=\"o\" d=\"M4.5 19.5C4.5 10.5 9.5 4.5 20 4c-.5 10.5-6.5 15.5-15.5 15.5Z\"/><path class=\"s\" d=\"M4.5 19.5 14 10\"/>",
  "medal": "<path class=\"o\" d=\"M7 2h4l2 5.5-3.2 1.8zM17 2h-4l-2 5.5 3.2 1.8z\"/><circle cx=\"12\" cy=\"15\" r=\"6.5\"/>",
  "sparkle": "<path d=\"M12 2.5c.7 4.6 2.9 6.8 7.5 7.5-4.6.7-6.8 2.9-7.5 7.5-.7-4.6-2.9-6.8-7.5-7.5 4.6-.7 6.8-2.9 7.5-7.5Z\"/><path class=\"o\" d=\"M18.5 14.5c.3 2 1.2 2.9 3.2 3.2-2 .3-2.9 1.2-3.2 3.2-.3-2-1.2-2.9-3.2-3.2 2-.3 2.9-1.2 3.2-3.2Z\"/>",
  "safety": "<path class=\"o\" d=\"M12 2 20 5.2v6.1c0 5-3.4 8.9-8 10.7-4.6-1.8-8-5.7-8-10.7V5.2z\"/><path class=\"s\" d=\"M8.3 11.8l2.6 2.6 5-5.2\"/>",
  "road": "<path class=\"o\" d=\"M9 2h6l6 20H3z\"/><path d=\"M11.2 4.5h1.6l.3 3h-2.2zm-.5 5.5h2.6l.4 4h-3.4zm-.7 6.5h4l.5 5h-5z\"/>",
  "n96": "<path class=\"s\" d=\"M10.6 9.2a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 0 1 7.2 0Zm0 0v4.6c0 3.3-2 5.5-5.1 5.7\"/><path class=\"s\" d=\"M13.4 14.8a3.6 3.6 0 1 0 7.2 0 3.6 3.6 0 0 0-7.2 0Zm0 0v-4.6c0-3.3 2-5.5 5.1-5.7\"/>",
  "profile": "<circle cx=\"10\" cy=\"7.6\" r=\"4\"/><path d=\"M2.8 20.5c0-4.1 3.2-7 7.2-7 1.5 0 2.9.4 4 1.1-.9 1-1.5 2.4-1.5 3.9 0 .7.1 1.4.4 2z\"/><circle class=\"o\" cx=\"17.6\" cy=\"17.4\" r=\"4.9\"/><path class=\"s\" d=\"M15.4 17.5l1.6 1.6 3-3.2\"/>",
  "return": "<path class=\"s\" d=\"M19.4 12.8A7.5 7.5 0 1 1 16.9 6.3\"/><path d=\"M20.6 3.2v6.6H14z\"/><path class=\"o\" d=\"M12 8.2a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6Z\"/>",
  "beacon": "<path class=\"s o\" d=\"M12 1.8v3M4 5l2.2 2.2M20 5l-2.2 2.2M1.5 12.4h3M19.5 12.4h3\"/><path d=\"M6.8 19.2v-5.4a5.2 5.2 0 0 1 10.4 0v5.4z\"/><path class=\"o\" d=\"M3.5 19.2h17v2.6h-17z\"/>",
  // the Friday Ride ladder (2026-12-30): the sun coming up over the road
  "sunrise": "<path class=\"s o\" d=\"M12 3v2.8M4.6 6.4l2 2M19.4 6.4l-2 2M1.8 13.6h2.8M19.4 13.6h2.8\"/><path d=\"M6.4 16.2a5.6 5.6 0 0 1 11.2 0z\"/><path class=\"s\" d=\"M2.2 19.6h19.6\"/>",
  "wind": "<path class=\"s\" d=\"M2.5 8.5h11a3 3 0 1 0-3-3M2.5 13h15.5a3 3 0 1 1-3 3\"/><path class=\"s o\" d=\"M2.5 17.5h7\"/>",
  "calcheck": "<rect class=\"o\" x=\"3\" y=\"4.5\" width=\"18\" height=\"16.5\" rx=\"2.2\"/><path d=\"M3 8.5h18v2H3z\"/><path class=\"s\" d=\"M8 2.5v4M16 2.5v4M8.3 15.4l2.5 2.5 5.2-5.2\"/>",
  "briefcase": "<rect class=\"o\" x=\"2.5\" y=\"7\" width=\"19\" height=\"13.5\" rx=\"1.8\"/><path class=\"s\" d=\"M9 7V5.3A1.3 1.3 0 0 1 10.3 4h3.4A1.3 1.3 0 0 1 15 5.3V7\"/><path d=\"M2.5 12h19v2h-19zM10.4 10.6h3.2v4.8h-3.2z\"/>",
  "snow": "<path class=\"s\" d=\"M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5M9.6 3.9 12 6.3l2.4-2.4M9.6 20.1l2.4-2.4 2.4 2.4M3.5 10.4l3.3.9-.9 3.3M20.5 13.6l-3.3-.9.9-3.3M5.9 9.7l.9-3.3-3.3-.9M18.1 14.3l-.9 3.3 3.3.9\"/>",
  "lantern": "<path class=\"s\" d=\"M12 1.6v2.2\"/><path d=\"M8.4 4.6h7.2l-1.1 2.2H9.5z\"/><path class=\"o\" d=\"M8 7.4h8l1.6 4-1.6 7.2H8l-1.6-7.2z\"/><path d=\"M10.6 9.2h2.8v7.6h-2.8z\"/><path d=\"M7.4 19h9.2l-1.2 2.8H8.6z\"/>",
  // Ramadan 2027 (the booking app's crescent, 2026-11-18, the Ramadan season: "a season badge"): a crescent, thinner than the
  // moon, with its star in the hollow (.o). The Eid badge wears the lantern above; /club's Ramadan card draws the same crescent.
  "crescent": "<path d=\"M15.6 3.2A9.3 9.3 0 1 0 15.6 20.8 8.83 8.83 0 1 1 15.6 3.2Z\"/><path class=\"o\" d=\"M18.6 7.4l.68 1.87 1.98.06-1.57 1.23.56 1.91-1.65-1.12-1.65 1.12.56-1.91-1.57-1.23 1.98-.06z\"/>",
  "fort": "<path class=\"o\" d=\"M9.5 3h5v5h-5z\"/><path d=\"M3.5 21.5V9.5h2.3v2h2.3v-2h2.3v2h3.2v-2h2.3v2h2.3v-2h2.3v12h-6.5v-4.3a2 2 0 0 0-4 0v4.3z\"/>",
  "calstar": "<rect class=\"o\" x=\"3\" y=\"4.5\" width=\"18\" height=\"16.5\" rx=\"2.2\"/><path d=\"M3 8.5h18v2H3z\"/><path class=\"s\" d=\"M8 2.5v4M16 2.5v4\"/><path d=\"M12 11.5 13.03 14.18 15.9 14.33 13.66 16.14 14.41 18.92 12 17.35 9.59 18.92 10.34 16.14 8.1 14.33 10.97 14.18Z\"/>",
  "calcrown": "<rect class=\"o\" x=\"3\" y=\"4.5\" width=\"18\" height=\"16.5\" rx=\"2.2\"/><path d=\"M3 8.5h18v2H3z\"/><path class=\"s\" d=\"M8 2.5v4M16 2.5v4\"/><path transform=\"translate(5.64 9.94) scale(.53)\" d=\"M3 7.5l4.6 4.2L12 4.5l4.4 7.2L21 7.5l-1.8 10.5H4.8z\"/>",
  // Run for Her's pink awareness ribbon (2026-10-05): two bands, .rb a thick stroke (account.css), the far one lighter
  "ribbon": "<path class=\"rb o\" d=\"M12 3.1A3.9 3.9 0 0 0 8.1 7c0 1.8 1.3 3.6 3.9 6.7L17.4 21\"/><path class=\"rb\" d=\"M6.6 21 12 13.7c2.6-3.1 3.9-4.9 3.9-6.7A3.9 3.9 0 0 0 12 3.1\"/>",
  // Victory Lap's lap ring (2026-10-17, the owner picked B3): a ring with the start line across it, round a checkered flag
  "lapring2": "<circle class=\"s\" cx=\"12\" cy=\"12.6\" r=\"8.4\"/><path class=\"s\" d=\"M12 2.2v3.2\"/><path class=\"s\" d=\"M9.7 11.6a2.4 2.4 0 1 1 4.2 1.6L9.7 17.5h4.8\"/>",
  "lapring": "<circle class=\"s\" cx=\"12\" cy=\"12.6\" r=\"8.4\"/><path class=\"s\" d=\"M12 2.2v4.4\"/><path class=\"o\" d=\"M8.2 10.1h7.6v5.4H8.2z\"/><path d=\"M8.2 10.1h2.53v2.7H8.2zm5.07 0h2.53v2.7h-2.53zM10.73 12.8h2.54v2.7h-2.54z\"/>",
  // The DEFE 5KM Run (2026-10-18): Defe's ribbon (Run for Her's, scaled) inside the finisher's ring
  // The Blood Donor badge (2026-11-05): a drop with a heart in it
  "drop": "<path d=\"M12 .7S3.7 9.2 3.7 15a8.3 8.3 0 0 0 16.6 0C20.3 9.2 12 .7 12 .7z\"/><path fill=\"#fff\" transform=\"translate(12 16.35) scale(.754)\" d=\"M0 3.6C-2.4 1.1-6-.4-6-3.5-6-5.4-4.5-6.8-2.8-6.8-1.6-6.8-.6-6.2 0-5.1.6-6.2 1.6-6.8 2.8-6.8 4.5-6.8 6-5.4 6-3.5 6-.4 2.4 1.1 0 3.6z\"/>",
  // The Blood Donation Visitor badge (2026-11-06): the drop drawn as an outline, the heart inside, so it reads apart from the donor's
  "dropo": "<path fill-rule=\"evenodd\" d=\"M12 .7S3.7 9.2 3.7 15a8.3 8.3 0 0 0 16.6 0C20.3 9.2 12 .7 12 .7zm0 3.2S6 10.3 6 15a6 6 0 0 0 12 0c0-4.7-6-11.1-6-11.1z\"/><path transform=\"translate(12 15.6) scale(.5)\" d=\"M0 3.6C-2.4 1.1-6-.4-6-3.5-6-5.4-4.5-6.8-2.8-6.8-1.6-6.8-.6-6.2 0-5.1.6-6.2 1.6-6.8 2.8-6.8 4.5-6.8 6-5.4 6-3.5 6-.4 2.4 1.1 0 3.6z\"/>",
  // AlUla Trail Race Trip (2026-12-28): Elephant Rock, its trunk reaching the ground, under the sun
  "alula": "<path d=\"M3 20.5V11c0-3.6 2.7-6 6.3-6h6.2c3.4 0 5.5 2.4 5.5 5.6v9.9h-3.6v-5.2c0-1.7-.9-2.8-2.3-2.8s-2.3 1.1-2.3 2.8v5.2h-3v-4.6c0-2-.9-3.2-2.4-3.2S5 13.9 5 15.9v4.6z\"/><circle cx=\"19\" cy=\"4\" r=\"1.7\"/>",
  // Tee Painting Workshop (2026-11-24): a T-shirt with two brush strokes across it, two paint drops beside it
  "tee": "<path class=\"o\" d=\"M6.4 3.6 1.8 6.1l1.8 3.9 2-.9v11.5h9.6V9.1l2 .9 1.8-3.9-4.6-2.5c-.5 1.5-1.9 2.4-3.6 2.4S6.9 5.1 6.4 3.6z\"/><path class=\"s\" d=\"M6.6 12.4c1.6-1.1 3 .9 4.6-.2 1.1-.7 2-.6 2.4-.4M6.6 16.6c1.6-1 3 .8 4.6-.2\"/><path d=\"M20.4 3.2c1.4 1.8 2.1 3 2.1 4a2.1 2.1 0 0 1-4.2 0c0-1 .7-2.2 2.1-4zM20.9 12.2c.9 1.2 1.4 2 1.4 2.7a1.4 1.4 0 0 1-2.8 0c0-.7.5-1.5 1.4-2.7z\"/>",
  // Farmhouse Night (2026-11-14): a barn with a gambrel roof, its loft window and braced door, under a crescent moon
  "barn": "<path fill-rule=\"evenodd\" d=\"M2.2 22.4V12.2L5.4 7.8 11 4.9l5.6 2.9 3.2 4.4v10.2zM7.4 22.4v-6.6h7.2v6.6zM9.6 9.4h2.8v2.8H9.6z\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\" stroke-linecap=\"square\" d=\"M7.9 16.3l6.2 5.6M14.1 16.3l-6.2 5.6\"/><path transform=\"translate(15.2 -.2) scale(.42)\" d=\"M20.5 14.6A8.8 8.8 0 1 1 9.4 3.5a7 7 0 0 0 11.1 11.1Z\"/>",
  // Swimming Instructor (2026-11-12): a swimmer's front crawl, the arm coming over, above the water
  "swim": "<circle cx=\"17.2\" cy=\"9.6\" r=\"2.4\"/><path class=\"s\" d=\"M2.8 13.9h3.4l3.6-3.9 4 3.9M9.8 10l3.4-4.4 3.4 1.2\"/><path class=\"s\" d=\"M2 17.2c1.65 0 1.65-1.3 3.3-1.3s1.65 1.3 3.3 1.3 1.65-1.3 3.3-1.3 1.65 1.3 3.3 1.3 1.65-1.3 3.3-1.3 1.65 1.3 3.3 1.3\"/><path class=\"s o\" d=\"M2 21.4c1.65 0 1.65-1.3 3.3-1.3s1.65 1.3 3.3 1.3 1.65-1.3 3.3-1.3 1.65 1.3 3.3 1.3 1.65-1.3 3.3-1.3 1.65 1.3 3.3 1.3\"/>",
  // Talent Scout (2026-11-12): a team pass on its lanyard, a person on the card - a job a fellow Micromobilian got
  "pass": "<path class=\"s o\" d=\"M8.2 1.8 12 6.6l3.8-4.8\"/><rect class=\"o\" x=\"5\" y=\"7.6\" width=\"14\" height=\"14\" rx=\"2.2\"/><path d=\"M10.4 5.8h3.2v3.6h-3.2z\"/><circle cx=\"12\" cy=\"13.1\" r=\"2.5\"/><path d=\"M7.9 19.9c0-2.4 1.8-4.1 4.1-4.1s4.1 1.7 4.1 4.1z\"/>",
  // The Volunteer badge (2026-11-05): a hand put up, a heart cut out of its palm so it does not read as Stop
  "hand": "<path fill-rule=\"evenodd\" transform=\"translate(-11.89 -11.32) scale(1.1325)\" d=\"M15.1 13.6a1.5 1.5 0 0 1 3 0v6.3h.8v-8.3a1.5 1.5 0 0 1 3 0v8.3h.8v-7a1.5 1.5 0 0 1 3 0v8.6l.1.1 1.1-2.2a1.55 1.55 0 0 1 2.8 1.3l-2.6 6.2a7.1 7.1 0 0 1-6.6 4.4h-.9a6.5 6.5 0 0 1-6.5-6.5v-7.8a1.5 1.5 0 0 1 3 0v3.3h.8zM20 28.73C18.51 27.18 16.28 26.25 16.28 24.33C16.28 23.15 17.21 22.28 18.26 22.28C19.01 22.28 19.63 22.66 20 23.34C20.37 22.66 20.99 22.28 21.74 22.28C22.79 22.28 23.72 23.15 23.72 24.33C23.72 26.25 21.49 27.18 20 28.73z\"/>",
  "defe": "<circle class=\"s\" cx=\"12\" cy=\"12\" r=\"9.6\"/><g transform=\"translate(3.6 3.7) scale(.7)\"><path class=\"rb o\" d=\"M12 3.1A3.9 3.9 0 0 0 8.1 7c0 1.8 1.3 3.6 3.9 6.7L17.4 21\"/><path class=\"rb\" d=\"M6.6 21 12 13.7c2.6-3.1 3.9-4.9 3.9-6.7A3.9 3.9 0 0 0 12 3.1\"/></g>",
  // Rode with Defe (2026-10-18): the awareness ribbon woven over a bike wheel, a berry band under the white one
  "defewheel": "<circle cx=\"12\" cy=\"12\" r=\"9.6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\" opacity=\".6\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1\" opacity=\".4\" d=\"M12 2.4v19.2M2.4 12h19.2M5.2 5.2l13.6 13.6M18.8 5.2 5.2 18.8\"/><path fill=\"none\" stroke=\"#a22b63\" stroke-width=\"4.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M12 3.1A3.9 3.9 0 0 0 8.1 7c0 1.8 1.3 3.6 3.9 6.7L17.4 21M6.6 21 12 13.7c2.6-3.1 3.9-4.9 3.9-6.7A3.9 3.9 0 0 0 12 3.1\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M12 3.1A3.9 3.9 0 0 0 8.1 7c0 1.8 1.3 3.6 3.9 6.7L17.4 21M6.6 21 12 13.7c2.6-3.1 3.9-4.9 3.9-6.7A3.9 3.9 0 0 0 12 3.1\"/>",
  // The T100 races in Jeddah (2026-10-08): the distance drawn in figures over a swim wave
};
