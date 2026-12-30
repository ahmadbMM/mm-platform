// The stylesheets of the account's pop-ups: the rating, the waiver, the race question, the shirt sizes, always loaded together
// and in this order. The build makes one file of sheets that every page loading one loads whole, and a file each of the rest:
// Experiences asked for thirty-two (2026-12-30). So a component imports this module, never one of its sheets by itself.
import "@/components/account/rating.css";
import "@/components/account/waiver.css";
import "@/components/account/race-gate.css";
import "@/components/account/shirt.css";
