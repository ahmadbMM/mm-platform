// The stylesheets of the ticket's pieces: Victory Lap's, the news and the add-ons, always loaded together
// and in this order. The build makes one file of sheets that every page loading one loads whole, and a file each of the rest:
// Experiences asked for thirty-two (2026-12-30). So a component imports this module, never one of its sheets by itself.
import "@/components/booking/vl-ticket.css";
import "@/components/booking/ticket-plus.css";
