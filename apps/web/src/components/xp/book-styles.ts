// The stylesheets of the booking steps: a kind's own questions, the steps, always loaded together
// and in this order. The build makes one file of sheets that every page loading one loads whole, and a file each of the rest:
// Experiences asked for thirty-two (2026-12-30). So a component imports this module, never one of its sheets by itself.
import "@/components/xp/xp-kinds.css";
import "@/components/experiences/booking-flow.css";
