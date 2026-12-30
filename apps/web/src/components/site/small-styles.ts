// The stylesheets of the site's small pieces: the waiting shapes, an empty list, always loaded together
// and in this order. The build makes one file of sheets that every page loading one loads whole, and a file each of the rest:
// Experiences asked for thirty-two (2026-12-30). So a component imports this module, never one of its sheets by itself.
import "@/components/site/skeleton.css";
import "@/components/site/empty-state.css";
