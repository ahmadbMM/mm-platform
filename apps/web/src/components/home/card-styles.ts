// The stylesheets of the cards Home and Experiences both wear: Learn to ride, the Build Up Race, the T100, always loaded together
// and in this order. The build makes one file of sheets that every page loading one loads whole, and a file each of the rest:
// Experiences asked for thirty-two (2026-12-30). So a component imports this module, never one of its sheets by itself.
import "@/components/learn/teaser.css";
import "@/components/rm10k/buildup-home.css";
import "@/components/t100/t100-home.css";
