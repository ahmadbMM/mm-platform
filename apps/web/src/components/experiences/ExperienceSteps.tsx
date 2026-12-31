"use client";

import type { JccNumber } from "@/lib/jcc-numbers";
import type { LvlView } from "@/lib/level";
import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { isRtl } from "@/i18n/locales";
import { clockSpan } from "@/lib/clock";
import { fill } from "@/lib/fill";
import { fill as fillAt } from "@/i18n/tx";
import { bookingAt, featuredFirst, infoShown, memberOn, membersOnlyDate, membersOnlyEvent, nextOpen } from "@/lib/event-info";
import { isNonBike, typeOffered } from "@/lib/bike-kinds";
import { ArrowIcon, BackIcon, CalendarIcon, ClockIcon, InfoIcon, TickIcon } from "@/components/site/Icons";
import EmptyState from "@/components/site/EmptyState";
import { opensLine, type OpensWords } from "@/lib/opens-in";
import { radioKey, tabStop } from "@/lib/radio-keys";
import { YOGA_MARK, YOGA_MARK_SIZE } from "@/lib/yoga";
import { FARM_MARK, FARM_MARK_SIZE } from "@/lib/farm";
import { KTRI_MARK, KTRI_MARK_SIZE } from "@/lib/ktri";
import { PAINT_MARK, PAINT_MARK_SIZE } from "@/lib/paint";
import { hasKindArt, kindsInOrder, rowsOfKind } from "@/lib/kind-theme";
import type { Held } from "@/lib/held";
import { calDayLabel, calDayOf, calKey, calMonth, calMonths, calMove, calOffered, calPlan, calTitle, calToday, calViewRead, calViewSave, calWeekdays, type CalPlan, type CalView } from "@/lib/reserve-calendar";
import { KindIcon, SatRoute, type RouteWords } from "./KindArt";
import RemindBell from "@/components/site/RemindBell";
import type { RemindWords } from "@/components/site/Remind.words";
import { remindIcsHref } from "@/lib/open-remind";
import { SOCIAL_ICONS } from "@/components/site/social-icons";
import Ltr from "@/components/site/Ltr";
import { glide } from "@/lib/motion";

// Booking in steps, one at a time (owner, 2026-09-25): the event, as the booking app's own event
// cards; then one of its dates, as the booking app's own session cards; then the ride - its prices
// and rules - and the button that opens the booking app on exactly that event and date
// (?ev=<event>&session=<id>).
// Under each event card "About this event", and under each date "Details" (the owner, 2026-10-05,
// as the booking app's picker has them): a link of its own beside the card, never inside it, that
// opens one dialog saying what the event or the date is, with the date's facts. A members-only card
// or date shows its link to community members alone (lib/event-info.ts).
// A Saturday ride's date names its breakfast stop once staff set one (the owner, 2026-10-05): a line
// on its card, the last of its Details, and its summary say "Breakfast at {name}".
// A session for men only or women only, and a pool session open to both (the owner, 2026-10-27), wears its
// chip on its card, in its Details and in the summary; every visitor sees it (the owner, 2026-10-28), and a
// signed-in account the session is not for reads why in place of the button (the page decides,
// lib/session-gender.ts genderBlock).
// Arena Heros (the owner, 2026-10-28) has a card of its own: since 2026-10-29 the organisers' poster ("add the image
// to the card dont keep it plain"): their logo over the red-lit hall, its name in the poster's heavy italic capitals,
// its soonest date, hours and venue, its line; its dates never say how many places are left.
// The Blood Donation event (2026-11-03) has a card of its own while it has a date, its words in its StepEvent alone, from
// the server, so none of them sits in this code: the hosts' plate, its name, when and where, its tagline and four short
// rules, in crimson on white, never a price. Its About and its dates' Details open the poster in Arabic or English.
// Yoga (2026-11-12; lib/yoga.ts) is a date inside the community card, on a card of its own in the booking app's "Sunset
// Hatha" look: cream, the low sun rising from its far corner, the mark, its name in Marcellus clay, when, how long and
// where, and who leads it along the foot; its summary wears the mark, its button clay.
// The Farm House Night (2026-11-13; lib/farm.ts) is a date inside the community card too, on its own card in the booking
// app's "Harvest Supper" look: the venue's rust tile, a fan of rounded feathers rising from its far corner, the mark, its
// name in Rubik 800 peach, its day, its arrival and dinner (never Gathering and Start) and where, and "Members and their
// families" along the foot with its state, never how many places are left (staff approve each one, as on the Saturday
// ride); its summary is the booking app's rust plate, its button rust, and it hands over to the booking app, which takes
// the member's family by name ("add the participants").
// The KAUST Triathlon (2026-11-22; lib/ktri.ts) is a date inside the community card too, featured and shown to every
// visitor, on its own card in the booking app's "Red Sea Dawn" look: the sky going pale to white, two sea swells along its
// foot, the sun-over-the-water mark, KAUST in heavy blue and Triathlon in navy, SWIM · BIKE · RUN between two thin rules,
// when to report and where, and along the foot what a tap does: "Book your place in our group" for a community member, who
// is handed to the booking app (which asks which race), "Register on the race website" for anyone else, whose last step
// says so and links the race's registration website (in a new tab) in place of the hand-over. Never the Members tag nor
// the members' note; its Details are everyone's.
// Featured (2026-11-13, as the booking app's _featLandHtml and renderRegister): a date inside MicroMobility Experiences that
// staff feature, or a special event as it is made (lib/rides.ts featuredOf). Above the event cards, "Featured" (a star on a
// neon disc) heads one card for each, four at most, soonest first: its day as a calendar leaf (the weekday on a band of
// its kind's colour), its name, its time (yoga says how long too), where, and its price word or who leads yoga, with the
// waitlist, the places left or when it opens as its date's card says them; yoga's keeps its own colours. A card opens
// what its event's card and then its date would. On a phone two or more are one row that scrolls sideways, the next
// showing at the edge. In its event's dates the featured ones come first under "Featured" and the rest follow under
// "Upcoming", each date once; with nothing featured the list has no headings, and with every date featured no second one.
// The Experiences card, its list and the Saturday ride (the owner's picks on the booking app's theming page, 2026-11-13;
// lib/kind-theme.ts): the card leads with the brand pattern and a mark for each kind it has dates for, no lockup, and its
// link says About and its dialog See dates; its list's heading sits in that pattern under the card's name, a switch picks
// one of its kinds (the rows alone narrow), and a list mixing rides with sessions without a bike says Choose a date; a
// named date wears its kind's mark on its tint, the Saturday ride, the pool and a Petromin night their motif along the
// foot and their drawing across the top of their Details, and the Saturday ride's Details draw its two routes and say
// when the sun rises.
// The owner's picks 4 and 7 from the Featured follow-ups (2026-11-13), as the booking app has them. A date the signed-in
// visitor already holds (lib/held.ts, the booking app's _heldSt) says so where its places would be said, on its card in
// its event's list and on its Featured card: Booked in the good state's green with a drawn tick, On the waitlist or
// Reserved in the amber of the few places left, in place of the waitlist, the places left, when it opens or Available.
// The card is otherwise as it was and opens what it opened. A date card's day comes without its year while that is this
// year's (the page writes it, lib/tickets.ts fmtDayNoYear).
// Full, no waitlist (the user, 2026-11-13: "add an option to show that a session is fully booked see you on the next
// session/saturday without hiding the session so people don't think it has cancelled"; the booking app's _sessFb): a date
// staff closed as fully booked stays in its event's list, never greyed, and is no choice: a card that is no button, its
// name, day and time, Fully booked in the full red where its places would be said, and under its time where to go next
// (See you next Saturday, or See you at the next session), as the booking app's card says them. A visitor holding a place
// on it reads that place instead, and no line under it. Its Featured card says Fully booked too and opens its event's
// dates, never the date; its Details say Fully booked for its places and offer no Choose this date.
// The calendar (the user, 2026-11-16: "add a calendar view in reserve section for customers"; the booking app's Reserve
// calendar, lib/reserve-calendar.ts): an event whose dates fall on two days or more (counted before the kind switch
// narrows them) offers List and Calendar at the end of the kind switch's row, the choice kept on the device. Calendar
// draws one month, weeks from Sunday: a day with dates is a button with a dot per kind in the kind's colour, today is
// ringed, the days before it muted, the picked date's day ringed green and a day the visitor holds a place on ticked.
// Under the month only the day shown's dates, as the list draws them, with no Featured or Upcoming heading: a day only
// shows, a date is still picked on its card. The arrows go to the month before or after that has dates; the keys move
// along the days with dates (Left and Right turned round in Arabic and Urdu, Up and Down a week, Home and End, Page Up
// and Page Down a month).
// Remind me when booking opens (the booking app's customer features round, 2026-11-19, item 2; lib/open-remind.ts): a date
// in its event's list that this visitor could book but not yet, only because booking has not opened for them (the booking
// window, or members book first for a visitor who is not one), carries a bell at its card's foot, beside the card and never
// inside it (components/site/RemindBell.tsx): "Remind me", or "Reminder set" once the ask stands. Never on a Featured card
// (the card is itself a button), a date full or closed as fully booked, one the visitor holds a place on, a members' date
// to someone who is not one, or a Saturday ride taken by code alone; it goes when the date opens.
export type StepSession = {
  id: string; kind: string; name: string;
  /** Its day as stored, YYYY-MM-DD: the calendar's day for it (absent: the first ten characters of its id). */
  date?: string;
  /** Its day as its card says it, "Saturday · 14 Nov": the year only when it is not this year (lib/tickets.ts fmtDayNoYear). */
  day: string;
  /** "Today" or "Tomorrow" in the page's language when the date is that close, else null. */
  near: string | null;
  /** Under the time: when bikes go out and the price from (the booking app's sess-card-meta). */
  meta?: string[];
  /** The route's distance for the summary ("6.17 km a lap"), or null. */
  routeKm?: string | null;
  /** Places left when counted (lib/rides.ts); said on the card at 3 or fewer. */
  left?: number | null; when: { gather: boolean; a: string; b: string } | null;
  members: boolean; free: boolean; full: boolean; paid: boolean;
  /** A Saturday ride while it is booked at micromobility.sa/saturday with a ride code (rentals 20261108120000): where its button goes. */
  satLink?: string | null;
  /** Booked on this site (the user, 2026-11-19): the booking steps on this date (/experiences?ev=&session=, BookingFlow),
   *  where the last step's button goes in place of the booking app. Absent on a kind still booked there. */
  here?: string | null;
  noCarbon: boolean; // the ride offers no Road Carbon bike, so its price is not shown
  closedTypes?: string[]; // nor the price of a type staff closed on this session (typeOffered)
  /** A ticketed event: seats instead of bikes, so no bike prices - its own blurb, the seat price
   *  as the page writes it (null when free) and its seats as a number the page has formatted. */
  event: boolean; description: string | null; seatPrice: string | null; seats: string | null;
  /** The route the ride follows, named after the Routes page's list; null when none. */
  route: string | null;
  /** The Saturday ride's (or Run for Her's) breakfast stop by name, in the page's language (lib/event-info.ts
   *  infoBreakfast); null on any other ride or one with no stop yet. */
  breakfast: string | null;
  /** The Saturday ride's (or Run for Her's) breakfast spot told later (lib/tickets.ts spotHeld): the line
   *  that says when, ready in the page's language; null when nothing is held back. Optional, so a copy
   *  kept from before reads as none. */
  reveal?: string | null;
  /** Not open to book yet (the booking window): the words for when it opens; null when it may be booked. */
  opens: string | null;
  /** When it opens (epoch ms; lib/booking-window.ts opensAt) while it is not open yet: within a day of it the card counts
   *  down ("Booking opens in 2 h 10 min"), each minute, and opens itself when the window does. Optional: none, no countdown. */
  opensAt?: number | null;
  /** What its Details say, every word ready in the page's language. */
  info: StepInfo;
  /** Who it suits (lib/level.ts lvlView, the booking app's _lvl*, 2026-12-21): the card's line and its Details rows. */
  level?: LvlView;
  /** The DEFE 5KM Run's own date card (the booking app's _defeSessCard, 2026-10-18): when, how far and
   *  where ("7 PM · 5 km · Jeddah Corniche Circuit") and the cause along its foot; absent on any other date. */
  defe?: { meta: string[]; cause: string };
  /** Yoga's own date card (the booking app's _ygSessCard, 2026-11-12): its start and end, how long and where ("4:00 PM –
   *  5:30 PM · 90 min · SILKDEER"), and who leads it along its foot ("with Jassim Alsaady"); absent on any other date. */
  yoga?: { meta: string[]; with: string };
  /** The Farm House Night's own date card (the booking app's _fhSessCard, 2026-11-13): its arrival and dinner and where
   *  ("Arrival 4:30 PM · Dinner 8:30 PM · Little Farmhouse, Dhahban"), who it is for along its foot ("Members and their
   *  families"), and the words its two times are said with wherever its time shows ("Arrival", "Dinner"); absent on any
   *  other date. */
  farm?: { meta: string[]; line: string; arrive: string; dinner: string };
  /** The KAUST Triathlon's own date card (the booking app's _ktSessCard, 2026-11-22): its name as the poster sets it ("KAUST"
   *  heavy, the rest after it; `k` null for a title staff changed), the SWIM · BIKE · RUN line, when to report and where
   *  ("Report 6:00 AM · KAUST Urban Beach"), where and when the bikes are collected (its summary says it), its foot (what a tap does), the line under a member's hand-over, and for a
   *  visitor who is not a community member where they register instead (`out`, null for a member); absent on any other date. */
  ktri?: { title: { k: string | null; rest: string }; sbr: string; meta: string[]; bike: { k: string; v: string }; foot: string; step: string; out: { url: string; msg: string; btn: string } | null };
  /** The Tee Painting Workshop's own date card (2026-11-23, "Paint Splash"): its start and end and where ("3:00 PM – 6:00 PM ·
   *  Red Mug Caffe"), and its price along its foot ("SAR 130 · per person"; null when the session has none); absent on any
   *  other date. */
  paint?: { meta: string[]; price: string | null };
  /** What the signed-in visitor already holds on the date (lib/held.ts, 2026-11-13): "ok" Booked, "wl" On the waitlist,
   *  "rsv" Reserved; absent when they hold nothing there, and for a visitor who is not signed in. */
  held?: Held;
  /** Full, no waitlist (lib/rides.ts fbkOf, 2026-11-13): staff closed it as fully booked, so it cannot be chosen; the line
   *  its card says under its time, ready in the page's language ("See you next Saturday" on the Saturday ride, else "See
   *  you at the next session"). Absent on a date that may be booked. */
  fbk?: string;
  /** Few spots left (lib/rides.ts fewOf, 2026-11-15): staff said so, and its cards say it where no count of three or
   *  fewer is said; absent otherwise. */
  few?: boolean;
  /** Members book first (lib/members-first.ts, 2026-11-18): while members alone may book it, when everyone may (epoch ms),
   *  whether this visitor is held from it (not a member) and the line that says when ("Everyone from Sat 21 Nov · 9 AM").
   *  A member reads a "Members first" mark and books; anyone else reads "Members book first" and cannot choose it. Absent
   *  once everyone may book, and on every other date. */
  mf?: { at: number; held: boolean; everyone: string };
  /** Remind me when booking opens (lib/open-remind.ts, 2026-11-19): when booking opens for this visitor (epoch ms) and the
   *  pop-up's words for it ("Sat 21 Nov · 9 AM"), on a date they may be reminded of while it is not open to them; absent
   *  otherwise. */
  orm?: { at: number; when: string };
  /** A featured date (lib/rides.ts featuredOf, 2026-11-13): its day as its Featured card's tile, short weekday, day
   *  number and short month ("Sat", "21", "Nov"), and how long yoga runs ("90 min", null on any other date or when it
   *  cannot be told); absent on a date that is not featured. */
  feat?: { wd: string; dn: string; mo: string; len: string | null };
  /** Victory Lap, to those who may book it: how the ticket is paid once booked (the booking app's vlPayLater,
   *  or staff's own words, sessions.vl.pay), under the price; Arena Heros, to a community member: that how to
   *  pay will be announced (or staff's words); absent on any other date. */
  payNote?: string;
  /** Men only, women only or mixed (lib/session-gender.ts genderChip): the chip's class and words; null on a
   *  session that wears none. Optional, so a copy kept from before reads as none. */
  sg?: { cls: string; label: string } | null;
  /** "This session is for women only.": the signed-in account may not book it (genderOk), so the summary says
   *  this in place of its button; null when it may, and for a visitor who is not signed in (genderBlock). */
  refusal?: string | null;
};
/** A date's Details (lib/event-info.ts): its text, staff's own line, and its facts. */
export type StepInfo = {
  /** The date's kind's text with its times filled in, or a ticketed event's own description. */
  text: string;
  /** Staff's own line for the date (sessions.description), under the text; null on an event, whose description is the text. */
  extra: string | null;
  /** Who may book it, and what it costs (null when there is nothing to say). */
  who: string; price: string | null;
  /** "Collect bikes from 8:15 PM", under the time; null on a ride without one. */
  collect: string | null;
  /** Where it is, and that place's map (null when there is none). */
  place: string; map: string | null;
  /** The circuit's Lost and Found and Ambulance, on a session held there (lib/jcc-numbers.ts); absent elsewhere. */
  jcc?: JccNumber[];
  /** A run's distances ("3 km · 5 km") and the places it has (said when counted); null when not said. */
  distance: string | null; places: string | null;
  /** More about a ride (bike_slots._more, lib/more.ts moreView, 2026-12-21): the meeting point's note, a second line under
   *  where it is; the elevation gain (on a ride with groups) and the ride time, before the level's rows; what to bring and
   *  what is important (strong), after them. Absent when the session carries none. */
  meetNote?: string;
  trip?: { k: string; v: string }[];
  after?: { k: string; v: string; strong?: boolean }[];
  /** Victory Lap's and Arena Heros' races and divisions open to book, in the page's words; absent on any other kind. */
  races?: string; divs?: string;
  /** Arena Heros: each division's level and what it asks; the race's format (teams, stations, medals); and the line
   *  under its window (the prayer break). Absent on any other kind. */
  guide?: { name: string; level: string; text: string }[]; format?: string; whenNote?: string;
  /** Arena Heros: the organisers' race details, a link of its own (its label, its text, its address). */
  link?: { label: string; text: string; url: string };
  /** The DEFE 5KM Run: when the race kits are handed out, and where the race itself is entered (Race
   *  Arabia, a link of its own); absent on any other kind. */
  kit?: { label: string; text: string };
  race?: { label: string; link: string; url: string };
  /** Facts of the date's own kind, after where it is: yoga's who leads it, how long, the level and what to bring
   *  (2026-11-12). Absent on any other kind. */
  more?: { k: string; v: string }[];
  /** The venue's Instagram (bike_slots._ig, 2026-11-13; lib/instagram.ts): the row's label, the handle and its profile's
   *  address, a row of its own after where it is (the booking app's _infoFacts); absent when the session carries none. */
  ig?: { label: string; handle: string; url: string };
  /** Members book first: the row's name ("Members book first") and when everyone may book (StepSession.mf), a row of its own
   *  after the places, while members alone may book it. */
  mf?: { label: string; text: string };
  /** The Saturday ride: when the sun rises that day, in the page's clock (a fact right after when it is), and its two
   *  routes' words for the drawing above the facts (KindArt.tsx SatRoute). Absent on any other kind. */
  sunrise?: string;
  route?: RouteWords;
};
/** `about`: what the event is, in its About (Experiences > Event cards, *About). */
export type StepEvent = {
  key: string; title: string; meta: string; logo: string; note: string; about: string; sessions: StepSession[];
  /** Victory Lap's card (the booking app's _vlCardHtml): its soonest date, when the doors open and where, under its
   *  line; Arena Heros' its soonest date, its hours and its venue. */
  line?: string[];
  /** Arena Heros: you must have a partner, said loud on its card (2026-11-02). */
  must?: string;
  /** Arena Heros' name under its logo (Experiences > Dates: arName), as the booking app's card says it. */
  name?: string;
  /** The Blood Donation event's card; absent on any other. */
  blood?: StepBlood;
  /** The Experiences card: a mark for each kind it has a date for, in their order (lib/kind-theme.ts kindMarks), and
   *  their names joined for a screen reader; absent on any other card, and when it has no such date. */
  marks?: { kinds: string[]; label: string };
};
/** What the Blood Donation event's card, its summary and its poster say, every word ready in the page's language: the
 *  hosts' plate, the tagline, the four short rules, and the poster retyped from the hospital's PDF (blood-info.json). */
export type StepBlood = {
  plate: { src: string; alt: string; width: number; height: number };
  picture: { src: string; width: number; height: number };
  types: string[]; line: string;
  cause: string; rules: string[];
  info: {
    title: string; language: string; pdf: { label: string; url: string };
    poster: Record<"ar" | "en", { sections: { h: string; p?: string; i?: string[] }[]; source: string }>;
  };
};
export type StepText = {
  steps: [string, string, string]; eventTitle: string; dateTitle: string; bookTitle: string; cont: string; waitlist: string; back: string;
  noDates: string; handoff: string; members: string; free: string; full: string; gather: string; start: string; membersNote: string; clubLink: string;
  /** A date without a bike (the pool, the workshop, an event, a run, Victory Lap; the owner, 2026-10-18: nothing
   *  about cycling there): the last step's title, the line under its button and the members' note, in words
   *  that say booking, participants and sessions, never ride or riders. */
  bookTitleNb: string; handoffNb: string; membersNoteNb: string;
  /** The booking app's session card says Available or Waitlist on the right. */
  available: string; waitlisted: string;
  /** "{0} spot left" / "{0} spots left": a ride with three places or fewer (spotsLeftLabel). */
  left1: string; leftN: string;
  /** "Featured" over the featured dates and their cards, "Upcoming" over the rest of an event's dates (the booking
   *  app's featTitle and featRest). */
  featured: string; upcoming: string;
  /** A date the visitor already holds (StepSession.held): "Booked", "On the waitlist", "Reserved" (the booking app's
   *  tkStBooked, wlOnList and statusReserved). */
  held: Record<Held, string>;
  /** A date closed as Full, no waitlist (StepSession.fbk): "Fully booked", where its places would be said (the booking
   *  app's sessFbk). */
  fbk: string;
  /** "Few spots left" on a date staff marked (StepSession.few; the booking app's fewSpots). */
  few: string;
  /** Members book first (StepSession.mf; the booking app's mfMark and mfStatus): a member's mark, and what anyone else reads
   *  where the date's places are said. */
  mf: { mark: string; status: string };
  pricesTitle: string; pricesText: string; codeNote: string;
  /** An event's facts: "Open to everyone", "{price} per seat", "{n} seats" (the page fills them). */
  everyone: string; perSeat: string; seats: string;
  /** The word before a ride's route: "Route: Obhur coast". */
  route: string;
  /** "Breakfast at {0}", {0} the stop's name (StepSession.breakfast). */
  breakfastAt: string;
  /** The countdown to a date's booking window (lib/booking-window.ts opensInWords): "Booking opens in {0}" and its units. */
  opensIn: OpensWords;
  /** The About and Details links, and their dialog's words; `after` heads the breakfast stop, the last fact. */
  info: {
    about: string; details: string; bookEvent: string; chooseDate: string; who: string; price: string; when: string; next: string;
    where: string; map: string; distance: string; places: string; after: string; whoMembers: string; close: string;
    races: string; divs: string; format: string;
    /** The Experiences card's link and its dialog's kicker ("About"), and its dialog's button ("See dates"); the
     *  Saturday ride's sunrise fact. */
    aboutShort: string; seeDates: string; sunrise: string;
  };
  /** The kind switch over a list of two kinds or more: its name for a screen reader, All, and each kind's name (the
   *  short one where it has one: Saturday, Pool, Petromin). */
  kinds: { show: string; all: string; names: Record<string, string> };
  /** The date step's title on a list mixing rides with sessions without a bike. */
  chooseDate: string;
  /** The date step's List / Calendar switch: its name for a screen reader, its two buttons' names, and the calendar's
   *  arrows to the month before and after (the booking app's shGrpView, calViewList, calViewCal, calPrev, calNext). */
  cal: { view: string; list: string; cal: string; prev: string; next: string };
  /** Remind me when booking opens (StepSession.orm): the bell's and its pop-up's words (components/site/Remind.words.ts).
   *  Absent: no bell. */
  remind?: RemindWords;
};
// clubHref: the Club page, "" while staff have it switched off (its address then leads Home), so no link is offered.
// member: the visitor is a signed-in community member (the page asks community_member), so the
// members-only cards and dates show their links too. petromin: the visitor holds the Petromin tag
// (petromin_member), for whom Petromin Days and its dates show theirs (the owner, 2026-10-12).
// featured: the Featured cards in order, each naming one of `events` and one of its dates (lib/event-info.ts featuredDates).
// signedIn: the page was drawn for a signed-in account, so a date's Remind me offers "Tell me in Updates" too.
type Props = { locale: string; events: StepEvent[]; featured?: { ev: string; id: string }[]; prices: { type: string; label: string; price: string }[]; bookHref: string; clubHref: string; member: boolean; petromin: boolean; signedIn?: boolean; text: StepText };
type Fact = { k: string; v: ReactNode };

/** The DEFE 5KM Run's logo: the ribbon woven into دفء, in Defe's rose (assets/defe-logo.svg in the booking app). */
const DEFE_LOGO = "/site/defe-logo.svg";
/** The awareness ribbon (the booking app's _PTN_RIBBON), drawn in the text's colour. */
const Ribbon = () => (
  <svg className="xs-rb" aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 21L14.7 9.2c.9-1.5 1-2.7.6-3.8a3.5 3.5 0 0 0-6.6 0c-.4 1.1-.3 2.3.6 3.8l1.4 2.2" /><path d="M13.1 13.6L17 21" />
  </svg>
);
/** The low sun rising from yoga's card's far corner, three breaths around it (the booking app's _ygScene): drawn, never a
 *  picture, so it takes the card's colours. */
const YogaScene = () => (
  <svg className="sc-yg-scene" aria-hidden="true" focusable="false" viewBox="0 0 160 80">
    <circle className="sc-yg-ring" cx="80" cy="80" r="76" /><circle className="sc-yg-ring" cx="80" cy="80" r="58" /><circle className="sc-yg-ring" cx="80" cy="80" r="41" /><circle className="sc-yg-sun" cx="80" cy="80" r="25" />
  </svg>
);
/** The sea along the KAUST Triathlon's card's foot, two swells (the booking app's _ktScene): drawn, never a picture, so it
 *  takes the card's colours and turns with the page. */
const KtScene = () => (
  <svg className="sc-kt-scene" aria-hidden="true" focusable="false" viewBox="0 0 320 40" preserveAspectRatio="none">
    <path className="sc-kt-sea1" d="M0 18c26 0 26-8 53-8s27 8 53 8 27-8 54-8 26 8 53 8 27-8 53-8 27 8 54 8V40H0z" />
    <path className="sc-kt-sea2" d="M0 28c26 0 26-7 53-7s27 7 53 7 27-7 54-7 26 7 53 7 27-7 53-7 27 7 54 7V40H0z" />
  </svg>
);
/** Its name as the poster sets it (the booking app's _ktTitleHtml): KAUST heavy and blue, the rest after it. */
const KtTitle = ({ t, className }: { t: { k: string | null; rest: string }; className: string }) => (
  <span className={className}>{t.k ? <><b className="sc-kt-k">{t.k}</b> <span>{t.rest}</span></> : t.rest}</span>
);
/** SWIM · BIKE · RUN between two thin rules (the booking app's _ktSbr). */
const KtSbr = ({ text }: { text: string }) => <span className="sc-kt-sbr"><i aria-hidden="true" /><span>{text}</span><i aria-hidden="true" /></span>;
/** Paint splashed from the Tee Painting Workshop's card's far corner (2026-11-23, "Paint Splash"): a broad brush stroke and
 *  drops in the palette's colours, drawn, never a picture, so it turns with the page. */
const PaintScene = () => (
  <svg className="sc-tp-scene" aria-hidden="true" focusable="false" viewBox="0 0 160 80">
    <path className="sc-tp-s1" d="M58 80c4-14 18-22 34-24 14-2 22-12 36-14 12-2 24 4 32 14V80z" />
    <path className="sc-tp-s2" d="M96 80c6-10 16-14 28-14 10 0 18-6 26-14 4-4 8-4 10-2V80z" />
    <circle className="sc-tp-d1" cx="70" cy="44" r="7" /><circle className="sc-tp-d2" cx="104" cy="30" r="5" />
    <circle className="sc-tp-d3" cx="134" cy="20" r="8" /><circle className="sc-tp-d4" cx="86" cy="20" r="3.5" /><circle className="sc-tp-d1" cx="150" cy="38" r="3" />
  </svg>
);
/** The Farm House Night's fan of rounded feathers (its turkey's tail) rising from its card's far corner around a ring and
 *  a maroon core (the booking app's _fhScene): drawn, never a picture, so it takes the card's colours. */
const FH_FEATHERS: [number, number, number][] = [
  [20, 80, -90], [22.94, 61.46, -72], [31.46, 44.73, -54], [44.73, 31.46, -36], [61.46, 22.94, -18], [80, 20, 0],
  [98.54, 22.94, 18], [115.27, 31.46, 36], [128.54, 44.73, 54], [137.06, 61.46, 72], [140, 80, 90],
];
const FarmScene = () => (
  <svg className="sc-fh-scene" aria-hidden="true" focusable="false" viewBox="0 0 160 80">
    {FH_FEATHERS.map(([x, y, r]) => <rect key={r} className="sc-fh-fth" x="-6" y="-12" width="12" height="24" rx="6" transform={`translate(${x} ${y}) rotate(${r})`} />)}
    <circle className="sc-fh-ring" cx="80" cy="80" r="40" /><circle className="sc-fh-core" cx="80" cy="80" r="26" />
  </svg>
);
/** Instagram's mark (the site's footer's, components/site/social-icons.ts), filled with the text's colour: never a character. */
const IgMark = () => (
  <svg className="xs-ig-ic" aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d={SOCIAL_ICONS.instagram} /></svg>
);
/** Featured's star (the booking app's _cuIc star), drawn in the text's colour on its neon disc. */
const FeatStar = () => (
  <span className="xs-star" aria-hidden="true">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      <path d="M12 3.6l2.55 5.2 5.75.84-4.16 4.05.98 5.72L12 16.7l-5.12 2.7.98-5.72L3.7 9.64l5.75-.84z" />
    </svg>
  </span>
);
/** A short rule's tick (the booking app's _cuIc tick); smaller before "Booked" on a date the visitor holds. */
const Tick = ({ size = 14 }: { size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
/** Members book first (2026-11-18; the booking app's _cuIc lock and people): a padlock beside "Members book first", two
 *  people beside a member's "Members first". */
const LockIcon = () => (
  <svg className="mm-ic" aria-hidden="true" focusable="false" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 10.5h12v9.5H6zM8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7" />
  </svg>
);
const PeopleIcon = () => (
  <svg className="mm-ic" aria-hidden="true" focusable="false" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 11.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4ZM3.2 19.5c.5-3.3 2.8-5.2 5.8-5.2s5.3 1.9 5.8 5.2M15.6 5a3 3 0 0 1 0 5.8M17.6 14.4c1.8.6 2.9 2.3 3.2 5.1" />
  </svg>
);
/** The calendar switch's List (the booking app's _cuIc rows): three lines, each with its dot. */
const RowsIcon = () => (
  <svg className="mm-ic" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.4 6.4h10.4M9.4 12h10.4M9.4 17.6h10.4M4.6 6.4h.2M4.6 12h.2M4.6 17.6h.2" />
  </svg>
);
/** The calendar's arrows (the booking app's _cuIc back and go), turned round right to left (.mm-ic-dir). */
const Chevron = ({ back }: { back?: boolean }) => (
  <svg className="mm-ic mm-ic-dir" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d={back ? "M14.6 5.4L8 12l6.6 6.6" : "M9.4 5.4L16 12l-6.4 6.6"} />
  </svg>
);
/** The hosts' marks on their white plate: a span, as it also stands inside the card's button. */
const Plate = ({ b }: { b: StepBlood }) => (
  <span className="bld-plate"><img src={b.plate.src} alt={b.plate.alt} width={b.plate.width} height={b.plate.height} decoding="async" /></span>
);

export default function ExperienceSteps({ locale, events, featured, prices, bookHref, clubHref, member, petromin, signedIn = false, text: t }: Props) {
  const [step, setStep] = useState(1);
  const [ev, setEv] = useState<StepEvent | null>(null);
  const [sess, setSess] = useState<StepSession | null>(null);
  // The kind picked on the date step's switch (null: All). It narrows the rows alone: a date already chosen stays chosen.
  const [kind, setKind] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  // The dialog: an event's About (s null), or one of its dates' Details. It opens once its words are
  // drawn and its title takes the focus; Escape, Close or a tap outside closes it, and the focus goes
  // back to the link that opened it.
  const [info, setInfo] = useState<{ ev: StepEvent; s: StepSession | null } | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [posterLang, setPosterLang] = useState<"ar" | "en">(locale === "ar" ? "ar" : "en"); // the poster is in these two; every other language (Urdu too, RTL as it is) reads the English
  const rtl = isRtl(locale);
  // The browser's clock, read once the page is up and then at each minute, while the dates are shown and one of them is
  // not open yet: its countdown follows the real booking window (StepSession.opensAt), never a timer of its own. Before
  // that the card says what the server said, so the first drawing matches the server's.
  const [nowMs, setNowMs] = useState<number | null>(null);
  // The date step's view (the booking app's S.regView): the list, or the calendar, kept on the device; the day the
  // calendar shows (the one tapped; null: the picked date's, else the first); and today in Riyadh. The view and today are
  // read as an event's dates open, never while the page is drawn on the server.
  const [view, setView] = useState<CalView>("list");
  const [calDay, setCalDay] = useState<string | null>(null);
  const [today, setToday] = useState("");
  // the day the arrow keys moved the grid's one tab stop to ("" = the day shown): held in state, never set on the DOM, so a
  // tap elsewhere cannot leave a second tab stop behind
  const [calFoc, setCalFoc] = useState("");
  const calBox = useRef<HTMLElement>(null);
  // The Featured cards: each a date of one of the cards below, found there, so none stands for a date its event does
  // not list.
  const feats = (featured ?? []).flatMap((f) => {
    const e = events.find((x) => x.key === f.ev), s = e?.sessions.find((x) => x.id === f.id);
    return e && s?.feat ? [{ e, s, feat: s.feat }] : [];
  });
  // The chosen event's kinds (two or more offer the switch) and the dates the kind picked leaves (lib/kind-theme.ts): the
  // switch narrows the dates first, as the booking app's renderRegister does.
  const kinds = ev ? kindsInOrder(ev.sessions) : [];
  const picked = kinds.length > 1 && kind && kinds.includes(kind) ? kind : null;
  const rows = ev ? rowsOfKind(ev.sessions, picked) : [];
  // Those dates as the list shows them: the featured ones first, then the rest; as given when none is.
  const dates = featuredFirst(rows, (s) => !!s.feat);
  const listed = [...dates.featured, ...dates.rest];
  // The calendar, offered for two days or more counted before the kind narrows the dates (the booking app's _rcMany);
  // in it, the day shown's dates alone, in their order, without the headings.
  const calMany = !!ev && calOffered(ev.sessions);
  const plan = calMany && view === "cal" ? calPlan(rows, calDay, sess?.id ?? null) : null;
  const shown = plan ? plan.list : listed;
  // When every plain date card would say the same "Collect bikes from X · from <price>" line, it is said once above the
  // cards instead (the booking app, 2026-11-30); the branded cards (yoga, paint, KAUST Triathlon, Farm House, Defe) and a
  // date closed as fully booked draw their own lines and are left out of the count.
  const plainRows = shown.filter((s) => !s.fbk && !s.yoga && !s.paint && !s.ktri && !s.farm && !s.defe);
  const metaKey = (s: StepSession) => (s.meta ?? []).join(" · ");
  const commonMeta = plainRows.length > 1 && metaKey(plainRows[0]) && plainRows.every((s) => metaKey(s) === metaKey(plainRows[0])) ? plainRows[0].meta! : null;
  const ticking = (step === 2 && !!ev?.sessions.some((s) => s.opensAt != null || s.mf)) || (step === 1 && feats.some((f) => f.s.opensAt != null || f.s.mf));
  useEffect(() => {
    if (!ticking) return;
    let h = 0;
    const tick = () => { setNowMs(Date.now()); h = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50); };
    h = window.setTimeout(tick, 0);
    const back = () => { if (document.visibilityState === "visible") { window.clearTimeout(h); tick(); } };
    document.addEventListener("visibilitychange", back);
    return () => { window.clearTimeout(h); document.removeEventListener("visibilitychange", back); };
  }, [ticking]);
  /** When a date's booking window opens, as its card says it now: the countdown within a day, null once it has opened. */
  const winOf = (s: StepSession): string | null => (s.opens ? opensLine(s.opens, s.opensAt, nowMs, t.opensIn) : null);
  /** Members book first while it lasts (the server's word until the page has its own clock), else null. */
  const mfOn = (s: StepSession) => (s.mf && (nowMs == null || s.mf.at > nowMs) ? s.mf : null);
  /** Why a date cannot be chosen yet, as its card says it now: its booking window first, then members booking first for a
   *  visitor who is not one (the booking app's _bwOpensOn); null when it may be chosen. */
  const opensOf = (s: StepSession): string | null => winOf(s) ?? (mfOn(s)?.held ? (mfOn(s)?.everyone ?? null) : null);
  /** Remind me (the booking app's _ormBtn): while the date is still not open to this visitor, its bell beside the card. */
  const ormOf = (s: StepSession) => (t.remind && s.orm && opensOf(s) && (nowMs == null || s.orm.at > nowMs) ? s.orm : null);
  useEffect(() => {
    const d = dlg.current;
    if (!info || !d) return;
    if (!d.open) d.showModal();
    head.current?.focus({ preventScroll: true });
  }, [info]);
  const showInfo = (e: StepEvent, s: StepSession | null, el: HTMLElement) => {
    opener.current = el;
    setInfo({ ev: e, s });
  };
  // The button pressed is gone with its step, so the new step's heading takes the focus (a keyboard
  // or screen reader carries on from there instead of from the top of the page).
  const go = (n: number) => {
    setStep(n);
    requestAnimationFrame(() => {
      top.current?.scrollIntoView({ behavior: glide(), block: "start" });
      // the step's first heading: Featured, where the first step starts with it
      top.current?.querySelector<HTMLElement>(".xs-feat-h, .xs-title")?.focus({ preventScroll: true });
    });
  };
  // An event's dates open on the view kept on this device, at the picked date's day or the first.
  const openDates = () => { setView(calViewRead()); setToday(calToday()); setCalDay(null); };
  // What a card does, and what its dialog's button does too.
  const pickEvent = (e: StepEvent) => { setEv(e); setSess(null); setKind(null); openDates(); go(2); };
  // a date closed as fully booked is never chosen: nothing books it (the database refuses a closed session)
  const pickDate = (s: StepSession) => { if (s.fbk) return; setSess(s); go(3); };
  // A Featured card goes through its event and on to its date, as choosing the event's card and then the date would, so
  // the last step says and asks what it does that way (the Members note, a session for the other gender, where its
  // button hands over). A date not open to book yet cannot be chosen there either, nor one closed as fully booked (the
  // booking app's _featOpen): its event's dates open instead.
  const pickFeat = (e: StepEvent, s: StepSession) => {
    setEv(e); setKind(null);
    openDates(); setCalDay(calDayOf(s));
    if (opensOf(s) || s.fbk) { setSess(null); go(2); } else { setSess(s); go(3); }
  };
  const arrow = <ArrowIcon size={15} />;
  const arrow18 = <ArrowIcon size={18} />;
  const back = <BackIcon size={15} />;
  // The times in their own direction (a <bdi> with none forced): an Arabic clock ("9 م") read right
  // to left, a Latin one ("9:00 PM") left to right. Forcing ltr turned an Arabic range into
  // "م - 11 م 9" (2026-10-05).
  // A date with a start time alone (the DEFE 5KM Run) says that time once. The Farm House Night's two times are its
  // arrival and dinner (the booking app's sessionTime), never Gathering and Start.
  const gatherWord = (s: StepSession) => s.farm?.arrive ?? t.gather;
  const startWord = (s: StepSession) => s.farm?.dinner ?? t.start;
  const when = (s: StepSession) => (s.when ? (s.when.gather
    ? <>{gatherWord(s)} <Ltr>{s.when.a}</Ltr> · {startWord(s)} <Ltr>{s.when.b}</Ltr></>
    : <Ltr>{s.when.b ? clockSpan(s.when.a, s.when.b) : s.when.a}</Ltr>) : null);
  // Petromin Days is Petromin's team's, who are not Club members (an account holds the Community tag or
  // the Petromin tag, never both): its dates carry no Members tag and no word about joining the Club.
  // Nor do Victory Lap's, which its tag holders book too (its rules say who, vlNote).
  // Nor the KAUST Triathlon's, shown to everyone: a member books, anyone else registers on the race's website (2026-11-22).
  const clubOnly = (s: StepSession) => s.members && ev?.key !== "petromin" && s.kind !== "vlap" && s.kind !== "ktri" && s.kind !== "t100r" && s.kind !== "fri";
  const noBike = (s: StepSession) => isNonBike(s.kind, s.id);
  // men only, women only or mixed: the booking app's .sg-chip
  const chip = (s: StepSession) => (s.sg ? <span className={`sg-chip sg-${s.sg.cls}`}>{s.sg.label}</span> : null);
  // What a card says of a date's places: the visitor's own place first, when they hold one (the owner's pick 4,
  // 2026-11-13: Booked with a tick before it in reading order, On the waitlist or Reserved with the dot); else Fully
  // booked, in the full red, on a date closed as Full, no waitlist; else when it
  // opens, a clock beside it so the grey is never the only sign (WCAG 1.4.1); the waitlist once it is full; how many
  // are left at three or fewer; Few spots left where staff say so (2026-11-15); null with nothing to say.
  const stateOf = (s: StepSession) => {
    if (s.held) return <span className={`sc-spots held${s.held === "ok" ? "" : " low"}`} data-held={s.held}>{s.held === "ok" && <Tick size={13} />}<span>{t.held[s.held]}</span></span>;
    if (s.fbk) return <span className="sc-spots full fbk">{t.fbk}</span>;
    const win = winOf(s), mf = mfOn(s);
    // members book first (2026-11-18): said as such to anyone else, behind a lock, when everyone may under the time
    return win ? <span className="sc-spots closed"><ClockIcon size={13} /><span>{win}</span></span>
      : mf?.held ? <span className="sc-spots closed mf"><LockIcon /><span>{t.mf.status}</span></span>
      : s.full ? <span className="sc-spots full">{t.waitlisted}</span>
      : s.kind !== "vlap" && s.kind !== "arena" && s.left != null && s.left > 0 && s.left <= 3 ? <span className="sc-spots low">{fillAt(s.left === 1 ? t.left1 : t.leftN, s.left)}</span>
      : s.few ? <span className="sc-spots low">{t.few}</span>
      : mf ? <span className="sc-spots mf"><PeopleIcon /><span>{t.mf.mark}</span></span>
      : null;
  };
  // The bell, named for the date as its Details are (the booking app's aria-label: what it does, the date's name, its day).
  const bell = (e: StepEvent, s: StepSession) => {
    const o = ormOf(s);
    return o && t.remind ? <RemindBell id={s.id} at={o.at} when={o.when} label={`${named(e) ? s.name : e.title} · ${s.day}`} href={remindIcsHref(s.id, locale)} signedIn={signedIn} words={t.remind} /> : null;
  };
  const tags = (s: StepSession) => (
    <span className="xs-tags">
      {chip(s)}
      {clubOnly(s) && <em>{t.members}</em>}
      {s.event && !s.members && <em>{t.everyone}</em>}
      {s.free && s.kind !== "fri" && <em>{t.free}</em>}
      {s.full && <em className="warn">{t.full}</em>}
    </span>
  );
  // "Breakfast at {name}", the name where the language puts it and in its own direction (a <bdi>): a
  // stop named in English reads right on an Arabic page, and an Arabic name on any other.
  const breakfastAt = (name: string) => {
    const [a, b = ""] = t.breakfastAt.split("{0}");
    return <>{a}<bdi>{name}</bdi>{b}</>;
  };
  // An event's seat price and seats, on its card and in the summary.
  const facts = (s: StepSession) => (s.event && (s.seatPrice || s.seats) ? (
    <span className="sc-facts">
      {s.seatPrice && <span>{fill(t.perSeat, { price: s.seatPrice })}</span>}
      {s.seats && <span>{fill(t.seats, { n: s.seats })}</span>}
    </span>
  ) : null);
  // The community rides and the events are named by their own title, the fixed events by the card's.
  const named = (e: StepEvent) => e.key === "community" || e.key === "event";
  // The date step's title: Choose a date where the dates the kind switch leaves mix rides with sessions without a bike
  // (the booking app's _mixList), else the page's own.
  const dateTitle = rows.some(noBike) && !rows.every(noBike) ? t.chooseDate : t.dateTitle;
  // The Experiences card's link and its dialog say About and See dates: it stands for several kinds of session.
  const aboutWord = (e: StepEvent) => (e.key === "community" ? t.info.aboutShort : t.info.about);
  // A date's facts in the dialog (the booking app's _infoFacts); `next` says it as its event's next date.
  const infoFacts = (s: StepSession, next: boolean): Fact[] => {
    const i = s.info;
    const out: Fact[] = [{ k: t.info.who, v: <>{i.who}{s.sg && <>{i.who && " "}{chip(s)}</>}</> }];
    if (i.price) out.push({ k: t.info.price, v: <bdi>{i.price}</bdi> });
    out.push({ k: next ? t.info.next : t.info.when, v: <>{s.day}{s.when && <><br />{when(s)}</>}{i.collect && <><br />{i.collect}</>}{i.whenNote && <><br />{i.whenNote}</>}</> });
    if (i.sunrise && !next) out.push({ k: t.info.sunrise, v: <bdi>{i.sunrise}</bdi> }); // the Saturday ride's sunrise
    out.push({ k: t.info.where, v: <>{i.place}{i.map && <> · <a href={i.map} target="_blank" rel="noopener">{t.info.map}</a></>}{i.meetNote && <><br /><bdi>{i.meetNote}</bdi></>}</> });
    for (const n of i.jcc ?? []) out.push({ k: n.label, v: <a href={n.tel}><bdi dir="ltr">{n.text}</bdi></a> }); // the circuit's own numbers (2026-12-31)
    // the venue's Instagram (the booking app's ev-info-ig, 2026-11-13): its mark and the handle, in a new tab
    if (i.ig) out.push({ k: i.ig.label, v: <a className="xs-info-ig" href={i.ig.url} target="_blank" rel="noopener noreferrer" aria-label={`${i.ig.label} @${i.ig.handle}`}><IgMark /><bdi dir="ltr">@{i.ig.handle}</bdi></a> });
    if (i.distance) out.push({ k: t.info.distance, v: <bdi>{i.distance}</bdi> });
    for (const m of i.trip ?? []) out.push({ k: m.k, v: <bdi>{m.v}</bdi> });
    for (const f of s.level?.facts ?? []) out.push({ k: f.k, v: <>{f.d > 0 && <LvlMeter d={f.d} />}<bdi>{f.v}</bdi>{f.note && <><br /><bdi>{f.note}</bdi></>}</> });
    for (const m of i.after ?? []) out.push({ k: m.k, v: m.strong ? <strong><bdi>{m.v}</bdi></strong> : <bdi>{m.v}</bdi> });
    for (const m of i.more ?? []) out.push({ k: m.k, v: m.v });
    if (i.format) out.push({ k: t.info.format, v: i.format });
    if (i.races) out.push({ k: t.info.races, v: i.races });
    if (i.divs) out.push({ k: t.info.divs, v: <><bdi>{i.divs}</bdi>{i.guide?.map((g, n) => <span key={n} className="xs-ah-div"><strong><bdi>{g.name}</bdi> · {g.level}</strong>{g.text}</span>)}</> });
    if (i.kit) out.push({ k: i.kit.label, v: <bdi>{i.kit.text}</bdi> });
    if (i.race) out.push({ k: i.race.label, v: <a href={i.race.url} target="_blank" rel="noopener">{i.race.link}</a> });
    if (i.link) out.push({ k: i.link.label, v: <a href={i.link.url} target="_blank" rel="noopener">{i.link.text}</a> });
    if (i.places) out.push({ k: t.info.places, v: i.places });
    if (i.mf && mfOn(s)) out.push({ k: i.mf.label, v: <bdi>{i.mf.text}</bdi> }); // members book first, and when everyone may
    if (s.breakfast) out.push({ k: t.info.after, v: breakfastAt(s.breakfast) });
    else if (s.reveal) out.push({ k: t.info.after, v: s.reveal }); // the breakfast spot is told later: when
    return out;
  };
  // An event's About lists its next date's facts; the community rides' card, which stands for several
  // kinds of ride, says only who may book them and which ride is next - never one ride's price. The next date is one that
  // may be booked, never one closed as fully booked (the booking app's _infoNextOf).
  const eventFacts = (e: StepEvent): Fact[] => {
    if (!e.sessions.length) return [];
    const s = nextOpen(e.sessions);
    if (e.key === "community") return [{ k: t.info.who, v: t.info.whoMembers }, ...(s ? [{ k: t.info.next, v: <>{s.name}{s.sg && <> {chip(s)}</>} · {s.day}{s.when && <><br />{when(s)}</>}</> }] : [])];
    return s ? infoFacts(s, true) : [];
  };
  // What the dialog says, and its button's words: the card's own step, which a date not open to book
  // yet does not offer (""), nor one closed as fully booked.
  const poster = info?.ev.blood ?? null;
  const sheet = info && (poster
    // the Blood Donation event's About and Details are its poster (the booking app's _bldInfoView), its facts on the card
    ? { kind: "blood", kick: info.s ? info.s.day : t.info.about, title: poster.info.title, text: "", extra: null, facts: [], act: info.s ? (opensOf(info.s) || info.s.fbk ? "" : t.info.chooseDate) : t.info.bookEvent, art: false, route: null }
    : info.s
    // a date's Details: its kind's drawing across the top, and the Saturday ride's routes above the facts
    ? { kind: info.s.kind, kick: info.s.name, title: info.s.day, text: info.s.info.text, extra: info.s.info.extra, facts: infoFacts(info.s, false), act: opensOf(info.s) || info.s.fbk ? "" : t.info.chooseDate, art: hasKindArt(info.s.kind), route: info.s.info.route ?? null }
    : { kind: info.ev.sessions[0]?.kind ?? info.ev.key, kick: aboutWord(info.ev), title: info.ev.title, text: info.ev.about, extra: null, facts: eventFacts(info.ev), act: info.ev.key === "community" ? t.info.seeDates : t.info.bookEvent, art: false, route: null });
  // The dialog's button does what the card does. The link that opened the dialog goes with its step,
  // so the focus goes on to the next step's heading (go) rather than back to it.
  const take = () => {
    if (!info) return;
    opener.current = null;
    dlg.current?.close();
    if (info.s) pickDate(info.s);
    else pickEvent(info.ev);
  };
  // Petromin Days hands over ev=petromin, which the booking app opens under its own Petromin Days. A Saturday ride
  // booked with a ride code goes to its own page (micromobility.sa/saturday) instead.
  // A kind booked on this site opens its booking steps here (sess.here, the user, 2026-11-19).
  const link = ev && sess ? sess.satLink || sess.here || bookingAt(bookHref, ev.key, sess.id) : bookHref;

  // The List / Calendar switch: the view picked is kept on this device.
  const pickView = (v: CalView) => { setView(v); calViewSave(v); };
  // An arrow, or Page Up and Page Down: the month before or after that has dates, at its first day with dates. The arrow
  // keeps the focus unless it is now off (the last month that way); from a key the focus goes to the day shown.
  const moveMonth = (f: number, fromKey: boolean) => {
    const to = plan ? calMove(plan.days, plan.day, f) : null;
    if (!to) return;
    setCalFoc(""); setCalDay(to);
    requestAnimationFrame(() => {
      const box = calBox.current;
      const b = box?.querySelector<HTMLButtonElement>(f < 0 ? ".xs-cal-prev" : ".xs-cal-next");
      if (fromKey || !b || b.disabled) box?.querySelector<HTMLElement>(".xs-cal-day.on")?.focus();
    });
  };
  // The keys on a day (the booking app's _rcKey): along the days with dates, one tab stop among them; Enter or Space shows
  // the day the focus is on.
  const calKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".xs-cal-day.has");
    if (!b) return;
    if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); moveMonth(e.key === "PageUp" ? -1 : 1, true); return; }
    const all = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>(".xs-cal-day.has"));
    const to = calKey(all.map((x) => x.dataset.day ?? ""), b.dataset.day ?? "", e.key, rtl);
    if (to === undefined) return;
    e.preventDefault();
    const n = to ? all.find((x) => x.dataset.day === to) : undefined;
    if (!n) return;
    setCalFoc(to ?? "");
    n.focus();
  };
  // The month (the booking app's _rcMonthHtml): its arrows and title, the week's days from Sunday, and its days.
  const monthCard = (p: CalPlan<StepSession>) => {
    const ym = p.day.slice(0, 7), months = calMonths(p.days), mi = months.indexOf(ym), m = calMonth(ym);
    const tabDay = calFoc && calFoc.startsWith(ym) && p.by.has(calFoc) ? calFoc : p.day;
    return (
      <section className="xs-cal" ref={calBox} aria-labelledby="xs-cal-t">
        <div className="xs-cal-head">
          <button type="button" className="xs-cal-nav xs-cal-prev" aria-label={t.cal.prev} disabled={mi <= 0} onClick={() => moveMonth(-1, false)}><Chevron back /></button>
          <h3 id="xs-cal-t" className="xs-cal-t" aria-live="polite">{calTitle(ym, locale)}</h3>
          <button type="button" className="xs-cal-nav xs-cal-next" aria-label={t.cal.next} disabled={mi >= months.length - 1} onClick={() => moveMonth(1, false)}><Chevron /></button>
        </div>
        <div className="xs-cal-grid" onKeyDown={calKeyDown}>
          <div className="xs-cal-dows" aria-hidden="true">{calWeekdays(locale).map((w, i) => <span key={i} className="xs-cal-dow">{w}</span>)}</div>
          {Array.from({ length: m.lead }, (_, i) => <span key={`p${i}`} className="xs-cal-pad" />)}
          {m.days.map((iso) => {
            const l = p.by.get(iso), n = Number(iso.slice(8));
            const cl = `${iso === today ? " today" : ""}${today && iso < today ? " past" : ""}`;
            if (!l) return <span key={iso} className={`xs-cal-day${cl}`}>{n}</span>;
            // the day shown in ink, the picked date's day ringed green, a day the visitor holds a place on ticked, a day
            // whose every date is closed as fully booked quieter; a dot for each kind it has, three at most
            const on = iso === p.day, held = l.some((s) => s.held), fb = l.every((s) => !!s.fbk);
            return (
              <button key={iso} type="button" className={`xs-cal-day has${cl}${on ? " on" : ""}${iso === p.picked ? " sel" : ""}${held ? " mine" : ""}${fb ? " fb" : ""}`}
                data-day={iso} aria-pressed={on} aria-label={calDayLabel(iso, locale, l, { held: t.held, fbk: t.fbk })} tabIndex={iso === tabDay ? 0 : -1} onClick={() => { setCalFoc(""); setCalDay(iso); }}>
                {n}
                {held && <span className="xs-cal-mine" aria-hidden="true"><TickIcon size={9} /></span>}
                <span className="xs-cal-marks" aria-hidden="true">{[...new Set(l.map((s) => s.kind))].slice(0, 3).map((k) => <i key={k} className={`xs-cal-mk ev-${k}`} />)}</span>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="xs" ref={top}>
      <ol className="xs-bar" aria-label={t.steps.join(" · ")}>
        {t.steps.map((label, i) => {
          const n = i + 1, done = step > n, cur = step === n;
          return (
            <li key={n} className={done ? "done" : cur ? "cur" : ""} aria-current={cur ? "step" : undefined}>
              <span className="xs-dot">{done ? <TickIcon size={14} /> : n}</span><span className="xs-lbl">{label}</span>
            </li>
          );
        })}
      </ol>

      {step === 1 && feats.length > 0 && (
        <section className="xs-feat" aria-labelledby="xs-feat-h">
          <h2 id="xs-feat-h" className="xs-feat-h" tabIndex={-1}><FeatStar /><span>{t.featured}</span></h2>
          <div className={`xs-feat-grid${feats.length > 1 ? " xs-feat-rail" : ""}`}>
            {feats.map(({ e, s, feat }) => {
              // who leads yoga, and who the Farm House Night is for, where any other date says its price word
              // (and what a tap on the KAUST Triathlon does: book for a member, register on the race's website for anyone else)
              const foot = s.yoga ? s.yoga.with : s.farm ? s.farm.line : s.ktri ? s.ktri.foot : s.paint ? s.paint.price : s.info.price;
              return (
                <button key={s.id} type="button" className={`xs-feat-card ev-${s.kind}${s.yoga ? " xs-feat-yg" : s.farm ? " xs-feat-fh" : s.ktri ? " xs-feat-kt" : s.paint ? " xs-feat-tp" : ""}`} onClick={() => pickFeat(e, s)}>
                  {s.yoga && <YogaScene />}{s.farm && <FarmScene />}{s.ktri && <KtScene />}{s.paint && <PaintScene />}
                  <span className="xs-feat-day"><span className="xs-feat-wd">{feat.wd}</span><b>{feat.dn}</b><span>{feat.mo}</span></span>
                  <span className="xs-feat-copy">
                    {s.ktri ? <KtTitle t={s.ktri.title} className="xs-feat-name sc-kt-title" />
                      : <span className={`xs-feat-name${s.yoga ? " sc-yg-title" : s.farm ? " sc-fh-title" : s.paint ? " sc-tp-title" : ""}`}>{s.name}</span>}
                    {/* a rule before each part, cut where a line starts (.xs-feat-meta), so none starts or ends a line; a
                        ride that gathers says its gathering and its start as two parts */}
                    <span className="xs-feat-meta">
                      <span className="xs-feat-mi">
                        {s.near && <span><strong className="sc-dw">{s.near}</strong></span>}
                        {/* the KAUST Triathlon says when to report, never its window (the booking app's _ktReportTxt) */}
                        {s.ktri && <span><bdi>{s.ktri.meta[0]}</bdi></span>}
                        {!s.ktri && s.when && (s.when.gather
                          ? <><span>{gatherWord(s)} <Ltr>{s.when.a}</Ltr></span><span>{startWord(s)} <Ltr>{s.when.b}</Ltr></span></>
                          : <span><Ltr>{s.when.b ? clockSpan(s.when.a, s.when.b) : s.when.a}</Ltr></span>)}
                        {feat.len && <span><bdi>{feat.len}</bdi></span>}
                      </span>
                    </span>
                    <span className="xs-feat-foot">
                      <span className="xs-feat-meta">
                        <span className="xs-feat-mi">
                          {s.info.place && <span><bdi>{s.info.place}</bdi></span>}
                          {foot && <span className={s.yoga || s.farm || s.ktri || s.paint ? "xs-feat-with" : undefined}><bdi>{foot}</bdi></span>}
                        </span>
                      </span>
                      {!s.ktri?.out && stateOf(s)}
                    </span>
                  </span>
                  <span className="xs-feat-go" aria-hidden="true">{arrow18}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {step === 1 && (
        <section aria-labelledby="xs-h1">
          <h2 id="xs-h1" className="xs-title" tabIndex={-1}>{t.eventTitle}</h2>
          <div className="xs-events">
            {events.map((e) => {
              const about = infoShown(membersOnlyEvent(e.key), memberOn(e.key, { member, petromin }));
              return (
                <div key={e.key} className={`xs-ev-wrap${about ? " has-about" : ""}`}>
                  {e.key === "vlap" ? (
                    // Victory Lap (the owner picked D for the booking app, 2026-10-17): white, the race's logo
                    // (named by its title), its line, its date, doors and place, a checkered flag down the end
                    // edge - never the price
                    <button type="button" className="xs-event ev-vlap" onClick={() => pickEvent(e)}>
                      <span className="xs-vl-main">
                        {e.logo ? <span className="xs-logo xs-vl-logo"><img src={e.logo} alt={e.title} /></span> : <span className="xs-ev-title">{e.title}</span>}
                        <span className="xs-copy">
                          {e.meta && <span className="xs-vl-title">{e.meta}</span>}
                          {e.line && e.line.length > 0 && <span className="xs-vl-meta">{e.line.map((x, i) => <span key={i}>{i > 0 && <i aria-hidden="true" />}<bdi>{x}</bdi></span>)}</span>}
                        </span>
                      </span>
                      <span className="xs-vl-flag" aria-hidden="true" />
                    </button>
                  ) : e.key === "arena" ? (
                    // Arena Heros (2026-10-29, the booking app's card): the organisers' logo over the red-lit hall (their
                    // wordmark "ARENA HEROS Competition" if staff empty the logo), its name in the poster's capitals, its
                    // date, hours and venue (a rule between two, none starting a line when the venue wraps), its line in
                    // red - never the price
                    <button type="button" className="xs-event ev-arena" onClick={() => pickEvent(e)}>
                      <span className="xs-ah-main">
                        {e.logo ? <span className="xs-logo xs-ah-logo"><img src={e.logo} alt={e.title} /></span> : <span className="xs-ah-mark" role="img" aria-label={e.title}><b>Arena Heros</b><i>Competition</i></span>}
                        <span className="xs-copy">
                          {e.name && <span className="xs-ah-name">{e.name}</span>}
                          {e.line && e.line.length > 0 && <span className="xs-ah-meta"><span className="xs-ah-mi">{e.line.map((x, i) => <span key={i}><bdi>{x}</bdi></span>)}</span></span>}
                          {e.meta && <span className="xs-ah-title">{e.meta}</span>}
                          {e.must && <span className="xs-ah-must">{e.must}</span>}
                        </span>
                      </span>
                    </button>
                  ) : e.blood ? (
                    // The Blood Donation event (2026-11-03, the booking app's _bldCardWrap): an ordinary card's padding, so its
                    // height and About link line up with its neighbours; a button holds phrasing content alone, hence the spans
                    <button type="button" className="xs-event ev-blood" onClick={() => pickEvent(e)}>
                      <img className="xs-bld-pic" src={e.blood.picture.src} alt="" width={e.blood.picture.width} height={e.blood.picture.height} loading="lazy" decoding="async" />
                      <Plate b={e.blood} />
                      <span className="xs-copy">
                        <span className="xs-ev-title">{e.title}</span>
                        {e.line && e.line.length > 0 && <span className="xs-ev-meta">{e.line.map((x, i) => <span key={i}>{i > 0 && " · "}<bdi>{x}</bdi></span>)}</span>}
                      </span>
                      <span className="xs-bld-tiles" aria-hidden="true">{e.blood.types.map((x, i) => <span key={x} className={`xs-bld-ti${(i + (i > 3 ? 1 : 0)) % 2 === 0 ? " on" : ""}`}>{x}</span>)}</span>
                      <span className="xs-bld-cause">{e.blood.line} {e.blood.cause}</span>
                    </button>
                  ) : e.key === "community" ? (
                    // MicroMobility Experiences (the owner's picks Q1 c, Q2 c, 2026-11-13): the brand pattern, no lockup, its
                    // name and line, and a mark for each kind it has dates for, on its tint, named for a screen reader
                    <button type="button" className="xs-event ev-community" onClick={() => pickEvent(e)}>
                      <span className="xs-copy">
                        <span className="xs-ev-title">{e.title}</span>{e.meta && <span className="xs-ev-meta">{e.meta}</span>}
                        {e.marks && <span className="xs-marks" role="img" aria-label={e.marks.label}>{e.marks.kinds.map((k) => <span key={k} className={`xs-mk ev-${k}`}><KindIcon kind={k} size={18} /></span>)}</span>}
                      </span>
                    </button>
                  ) : (
                    <button type="button" className={`xs-event ev-${e.key}`} onClick={() => pickEvent(e)}>
                      {e.logo && <span className="xs-logo"><img src={e.logo} alt="" /></span>}
                      <span className="xs-copy"><span className="xs-ev-title">{e.title}</span>{e.meta && <span className="xs-ev-meta">{e.meta}</span>}</span>
                    </button>
                  )}
                  {about && <button type="button" className={`xs-about ab-${e.key}`} aria-label={`${aboutWord(e)} · ${e.title}`} onClick={(x) => showInfo(e, null, x.currentTarget)}>{aboutWord(e)}</button>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {step === 2 && ev && (
        <section aria-labelledby="xs-h2">
          <button type="button" className="xs-back" onClick={() => go(1)}><span aria-hidden="true">{back}</span> {t.back}</button>
          {ev.key === "community" ? (
            // the Experiences list's heading in its card's pattern, under the card's name (the owner's pick B1)
            <div className="xs-band"><p className="xs-band-k">{ev.title}</p><h2 id="xs-h2" className="xs-title" tabIndex={-1}>{dateTitle}</h2></div>
          ) : (
            <>
              <p className="xs-picked">{ev.title}</p>
              <h2 id="xs-h2" className="xs-title" tabIndex={-1}>{dateTitle}</h2>
            </>
          )}
          {/* All, then each kind (the owner's pick B5): the one picked in ink; List and Calendar at the row's end (the
              booking app's reg-tools), the one picked in ink */}
          {ev.sessions.length > 0 && (kinds.length > 1 || calMany) && (
            <div className="xs-tools">
              {kinds.length > 1 && (
                <div className="xs-kinds" role="group" aria-label={t.kinds.show}>
                  {[null, ...kinds].map((k) => (
                    <button key={k ?? ""} type="button" className={`xs-kind${k ? ` ev-${k}` : ""}`} aria-pressed={picked === k} onClick={() => setKind(k)}>
                      {k && <KindIcon kind={k} size={15} />}<span>{k ? t.kinds.names[k] ?? k : t.kinds.all}</span>
                    </button>
                  ))}
                </div>
              )}
              {calMany && (
                <div className="xs-views" role="group" aria-label={t.cal.view}>
                  {(["list", "cal"] as const).map((v) => (
                    <button key={v} type="button" className="xs-view" aria-pressed={view === v} aria-label={v === "cal" ? t.cal.cal : t.cal.list} title={v === "cal" ? t.cal.cal : t.cal.list} onClick={() => pickView(v)}>
                      {v === "cal" ? <CalendarIcon size={18} /> : <RowsIcon />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {/* the calendar's month, over the day shown's dates */}
          {plan && monthCard(plan)}
          {ev.sessions.length === 0 ? (
            <EmptyState>{t.noDates}</EmptyState>
          ) : (
            // One date is chosen among them (the research's row 11): a radio group with one tab stop and the arrow keys,
            // which move the choice with the focus (nothing else happens until a date is tapped or Enter or Space pressed)
            <>
            {commonMeta && <p className="sc-common">{commonMeta.map((x, i) => <span key={i}>{i > 0 && " · "}<bdi>{x}</bdi></span>)}</p>}
            <div className="sc-list" role="radiogroup" aria-labelledby="xs-h2"
              onKeyDown={(e) => { const id = radioKey(e, rtl)?.dataset.id; const s = id ? shown.find((x) => x.id === id) : undefined; if (s) setSess(s); }}>
              {shown.map((s, n) => {
                const details = infoShown(membersOnlyDate(s), memberOn(ev.key, { member, petromin }));
                const opens = opensOf(s);
                const spots = stateOf(s) ?? <span className="sc-spots">{t.available}</span>;
                // members book first: when everyone may, under the time or the card's own facts, to a visitor it holds (every
                // card says it, a kind's own card too)
                const mfLine = mfOn(s)?.held && !winOf(s) ? <span className="sc-meta sc-mf-l"><ClockIcon size={13} /><bdi>{mfOn(s)?.everyone}</bdi></span> : null;
                // "Featured" over the featured dates, which come first, and "Upcoming" over the rest; none when nothing is
                // featured, and no second one when every date is; none under the calendar's day
                const head = plan || dates.featured.length === 0 ? null
                  : n === 0 ? <h3 className="xs-sec-h"><FeatStar /><span>{t.featured}</span></h3>
                  : n === dates.featured.length ? <h3 className="xs-sec-h xs-sec-rest">{t.upcoming}</h3> : null;
                // the radio's own attributes: checked when it is the date chosen, the group's one tab stop (the first date
                // on the page that may be chosen: never one closed as fully booked, which is no radio)
                const stop = tabStop(shown, (x) => sess?.id === x.id, (x) => !opensOf(x) && !x.fbk);
                const radio = { role: "radio", "aria-checked": sess?.id === s.id, tabIndex: n === stop ? 0 : -1, "data-id": s.id, disabled: !!opens, "aria-disabled": !!opens } as const;
                // its Details: the booking app's "i", 44px, beside the card and never inside it, named for the event and the date
                const about = details && (
                  <button type="button" className="sc-about" aria-haspopup="dialog" aria-label={`${t.info.details} · ${named(ev) ? s.name : ev.title} · ${s.day}`} onClick={(x) => showInfo(ev, s, x.currentTarget)}>
                    <InfoIcon size={20} />
                  </button>
                );
                // Remind me when booking opens, at the card's foot, while the date is not open to this visitor
                const ring = bell(ev, s);
                // Full, no waitlist (the booking app's sess-card-fbk, 2026-11-13), whatever its kind, as the booking app
                // draws it before its own cards: no button and no radio, so nothing chooses it; its name and its chip, its
                // day and Fully booked (or the visitor's own place), its time, and where to go next under it. Never greyed.
                if (s.fbk) return (
                  <Fragment key={s.id}>{head}<div className={`sc-wrap ev-${s.kind}${details ? " has-about" : ""}${ring ? " has-orm" : ""}`}>
                    <div className={`sc-card fbk ev-${s.kind}${hasKindArt(s.kind) ? " has-motif" : ""}`}>
                      {(named(ev) || s.sg) && (
                        <span className="sc-kicker">
                          {named(ev) && <span className="sc-chip has-ic"><span className="k-tile"><KindIcon kind={s.kind} size={16} /></span>{s.name}</span>}
                          {chip(s)}
                        </span>
                      )}
                      <span className="sc-head">
                        <span className="sc-dot" aria-hidden="true" />
                        <span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span>
                        {spots}
                      </span>
                      {s.when && <span className="sc-time">{when(s)}</span>}
                      {!s.held && <span className="sc-meta sc-fbk-l"><CalendarIcon size={13} /><bdi>{s.fbk}</bdi></span>}
                      {hasKindArt(s.kind) && <span className="k-art sc-motif" aria-hidden="true" />}
                    </div>
                    {about}{ring}
                  </div></Fragment>
                );
                // Yoga's own card (the booking app's _ygSessCard, 2026-11-12): cream, the low sun rising from the far corner,
                // the mark, its name, when, how long and where, and who leads it along the foot with its state
                if (s.yoga) return (
                  <Fragment key={s.id}>{head}<div className={`sc-wrap ev-${s.kind}${details ? " has-about" : ""}${ring ? " has-orm" : ""}`}>
                    <button type="button" className={`sc-card sc-yoga ev-${s.kind}${s.full ? " full" : ""}${opens ? " closed" : ""}`} {...radio} onClick={() => pickDate(s)}><span className="k-art sc-band" aria-hidden="true" />
                      <YogaScene />
                      <span className="sc-yg-top"><span className="sc-dot" aria-hidden="true" /><img className="sc-yg-mark" src={YOGA_MARK} alt="" width={YOGA_MARK_SIZE.width} height={YOGA_MARK_SIZE.height} decoding="async" /></span>
                      <span className="sc-yg-title">{s.name}</span>
                      {s.sg && <span className="sc-kicker">{chip(s)}</span>}
                      <span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span>
                      <span className="sc-yg-meta">{s.yoga.meta.map((x, i) => <span key={i}>{i > 0 && <i aria-hidden="true" />}<bdi>{x}</bdi></span>)}</span>
                      {mfLine}
                      <span className="sc-yg-foot"><span className="sc-yg-with">{s.yoga.with}</span>{spots}</span>
                    </button>
                    {about}{ring}
                  </div></Fragment>
                );
                // The Tee Painting Workshop's own card (2026-11-23, "Paint Splash"): a white canvas with paint splashed from the
                // far corner, the mark, its name in the palette's ink, its day, its start and end and where, and its price along
                // the foot with its state
                if (s.paint) return (
                  <Fragment key={s.id}>{head}<div className={`sc-wrap ev-${s.kind}${details ? " has-about" : ""}${ring ? " has-orm" : ""}`}>
                    <button type="button" className={`sc-card sc-paint ev-${s.kind}${s.full ? " full" : ""}${opens ? " closed" : ""}`} {...radio} onClick={() => pickDate(s)}><span className="k-art sc-band" aria-hidden="true" />
                      <PaintScene />
                      <span className="sc-tp-top"><span className="sc-dot" aria-hidden="true" /><img className="sc-tp-mark" src={PAINT_MARK} alt="" width={PAINT_MARK_SIZE.width} height={PAINT_MARK_SIZE.height} decoding="async" /></span>
                      <span className="sc-tp-title">{s.name}</span>
                      {s.sg && <span className="sc-kicker">{chip(s)}</span>}
                      <span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span>
                      <span className="sc-tp-meta">{s.paint.meta.map((x, i) => <span key={i}>{i > 0 && <i aria-hidden="true" />}<bdi>{x}</bdi></span>)}</span>
                      {mfLine}
                      <span className="sc-tp-foot"><span className="sc-tp-price">{s.paint.price && <bdi>{s.paint.price}</bdi>}</span>{spots}</span>
                    </button>
                    {about}{ring}
                  </div></Fragment>
                );
                // The KAUST Triathlon's own card (the booking app's _ktSessCard, 2026-11-22): the sky, the sea along the foot, the
                // mark, its name as the poster sets it, SWIM · BIKE · RUN, when to report and where, and what a tap does along
                // the foot; its state (full, few left) to a member alone, who may book it
                if (s.ktri) return (
                  <Fragment key={s.id}>{head}<div className={`sc-wrap ev-${s.kind}${details ? " has-about" : ""}${ring ? " has-orm" : ""}`}>
                    <button type="button" className={`sc-card sc-ktri ev-${s.kind}${s.full ? " full" : ""}${opens ? " closed" : ""}`} {...radio} onClick={() => pickDate(s)}><span className="k-art sc-band" aria-hidden="true" />
                      <KtScene />
                      <span className="sc-kt-top"><span className="sc-dot" aria-hidden="true" /><img className="sc-kt-mark" src={KTRI_MARK} alt="" width={KTRI_MARK_SIZE.width} height={KTRI_MARK_SIZE.height} decoding="async" /></span>
                      <KtTitle t={s.ktri.title} className="sc-kt-title" />
                      <KtSbr text={s.ktri.sbr} />
                      {s.sg && <span className="sc-kicker">{chip(s)}</span>}
                      <span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span>
                      <span className="sc-kt-meta">{s.ktri.meta.map((x, i) => <span key={i}>{i > 0 && <i aria-hidden="true" />}<bdi>{x}</bdi></span>)}</span>
                      {mfLine}
                      <span className="sc-kt-foot"><span className="sc-kt-with">{s.ktri.out && <ArrowIcon size={14} />}{s.ktri.foot}</span>{!s.ktri.out && spots}</span>
                    </button>
                    {about}{ring}
                  </div></Fragment>
                );
                // The Farm House Night's own card (the booking app's _fhSessCard, 2026-11-13): the venue's rust tile, the fan of
                // feathers rising from the far corner, the mark, its name in peach, its day, its arrival and dinner and where,
                // and who it is for along the foot with its state alone: never Available nor how many places are left, as on
                // every card of a ride staff approve in the booking app
                if (s.farm) return (
                  <Fragment key={s.id}>{head}<div className={`sc-wrap ev-${s.kind}${details ? " has-about" : ""}${ring ? " has-orm" : ""}`}>
                    <button type="button" className={`sc-card sc-farm ev-${s.kind}${s.full ? " full" : ""}${opens ? " closed" : ""}`} {...radio} onClick={() => pickDate(s)}><span className="k-art sc-band" aria-hidden="true" />
                      <FarmScene />
                      <span className="sc-fh-top"><span className="sc-dot" aria-hidden="true" /><img className="sc-fh-mark" src={FARM_MARK} alt="" width={FARM_MARK_SIZE.width} height={FARM_MARK_SIZE.height} decoding="async" /></span>
                      <span className="sc-fh-title">{s.name}</span>
                      {s.sg && <span className="sc-kicker">{chip(s)}</span>}
                      <span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span>
                      {/* a rule before each part, cut where a line starts (.sc-fh-meta), so none starts a line when where it
                          is wraps under arrival and dinner on a phone */}
                      <span className="sc-fh-meta"><span className="sc-fh-mi">{s.farm.meta.map((x, i) => <span key={i}><i aria-hidden="true" /><bdi>{x}</bdi></span>)}</span></span>
                      {mfLine}
                      <span className="sc-fh-foot"><span className="sc-fh-line">{s.farm.line}</span>{stateOf(s)}</span>
                    </button>
                    {about}{ring}
                  </div></Fragment>
                );
                // The DEFE 5KM Run's own card (the booking app's _defeSessCard, 2026-10-18): white with Defe's
                // pink washed in from the far corner, the logo, the race's name, when, how far and where, the
                // cause along the foot with its state
                if (s.defe) return (
                  <Fragment key={s.id}>{head}<div className={`sc-wrap ev-${s.kind}${details ? " has-about" : ""}${ring ? " has-orm" : ""}`}>
                    <button type="button" className={`sc-card sc-defe ev-${s.kind}${s.full ? " full" : ""}${opens ? " closed" : ""}`} {...radio} onClick={() => pickDate(s)}><span className="k-art sc-band" aria-hidden="true" />
                      <span className="sc-defe-top"><span className="sc-dot" aria-hidden="true" /><img className="sc-defe-logo" src={DEFE_LOGO} alt="" width={977} height={660} decoding="async" /></span>
                      <span className="sc-defe-title">{s.name}</span>
                      {s.sg && <span className="sc-kicker">{chip(s)}</span>}
                      <span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span>
                      <span className="sc-defe-meta">{s.defe.meta.map((x, i) => <span key={i}>{i > 0 && <i aria-hidden="true" />}<bdi>{x}</bdi></span>)}</span>
                      {mfLine}
                      <span className="sc-defe-foot"><span className="sc-defe-cause"><Ribbon /><span>{s.defe.cause}</span></span>{spots}</span>
                    </button>
                    {about}{ring}
                  </div></Fragment>
                );
                return (
                  <Fragment key={s.id}>{head}<div className={`sc-wrap ev-${s.kind}${details ? " has-about" : ""}${ring ? " has-orm" : ""}`}>
                    <button type="button" className={`sc-card ev-${s.kind}${s.full ? " full" : ""}${opens ? " closed" : ""}${hasKindArt(s.kind) ? " has-motif" : ""}`} {...radio} onClick={() => pickDate(s)}>
                      {(named(ev) || clubOnly(s) || s.free || s.sg) && (
                        <span className="sc-kicker">
                          {/* the kind's mark on its tint, then the name (the owner's pick B2) */}
                          {named(ev) && <span className="sc-chip has-ic"><span className="k-tile"><KindIcon kind={s.kind} size={16} /></span>{s.name}</span>}
                          {chip(s)}
                          {clubOnly(s) && <span className="sc-tag">{t.members}</span>}
                          {s.event && !s.members && <span className="sc-tag">{t.everyone}</span>}
                          {s.free && s.kind !== "fri" && <span className="sc-tag">{t.free}</span>}
                        </span>
                      )}
                      <span className="sc-head">
                        <span className="sc-dot" aria-hidden="true" />
                        <span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span>
                        {spots}
                      </span>
                      {s.when && <span className="sc-time">{when(s)}</span>}
                      {/* members book first (2026-11-18): when everyone may, under the time, to a visitor it holds */}
                      {mfLine}
                      {!commonMeta && s.meta && s.meta.length > 0 && <span className="sc-meta">{s.meta.map((x, i) => <span key={i}>{i > 0 && " · "}<bdi>{x}</bdi></span>)}</span>}
                      {s.route && <span className="sc-time">{t.route}: {s.route}</span>}
                      {s.breakfast && <span className="sc-meta">{breakfastAt(s.breakfast)}</span>}
                      {s.reveal && <span className="sc-meta">{s.reveal}</span>}
                      {s.level?.card && <span className="sc-meta lvl-line"><LvlMeter d={s.level.max} /><bdi>{s.level.card}</bdi></span>}
                      {s.event && s.description && <span className="sc-desc">{s.description}</span>}
                      {facts(s)}
                      {/* the kind's motif along the foot: the Saturday ride's dawn band, the pool's water, Petromin's stripes */}
                      {hasKindArt(s.kind) && <span className="k-art sc-motif" aria-hidden="true" />}
                    </button>
                    {about}{ring}
                  </div></Fragment>
                );
              })}
            </div>
            </>
          )}
          {ev.sessions.some(clubOnly) && <p className="xs-note">{ev.sessions.some((s) => clubOnly(s) && noBike(s)) ? t.membersNoteNb : t.membersNote}{clubHref && <> <a href={clubHref}>{t.clubLink} {arrow}</a></>}</p>}
        </section>
      )}

      {step === 3 && ev && sess && (
        <section aria-labelledby="xs-h3">
          <button type="button" className="xs-back" onClick={() => go(2)}><span aria-hidden="true">{back}</span> {t.back}</button>
          <h2 id="xs-h3" className="xs-title" tabIndex={-1}>{noBike(sess) ? t.bookTitleNb : t.bookTitle}</h2>
          <div className="xs-summary">
            {ev.blood && <Plate b={ev.blood} />}
            {/* the Farm House Night's head is the booking app's rust plate (_fhHeadHtml): the mark, its name in peach, when, and
                who it is for */}
            {/* the KAUST Triathlon's head is the booking app's sky plate (_ktHeadHtml): the sea, the mark, its name as the poster
                sets it and SWIM · BIKE · RUN */}
            {sess.ktri && (
              <div className="xs-kt-head">
                <KtScene />
                <img className="xs-kt-mark" src={KTRI_MARK} alt="" width={KTRI_MARK_SIZE.width} height={KTRI_MARK_SIZE.height} />
                <span className="xs-kt-copy"><KtTitle t={sess.ktri.title} className="xs-kt-name" /><KtSbr text={sess.ktri.sbr} /></span>
              </div>
            )}
            <div className={`xs-sum-head${sess.farm ? " xs-fh-head" : ""}`}>
              {sess.defe ? <span className="xs-logo small xs-defe-logo"><img src={DEFE_LOGO} alt="" /></span>
                : sess.yoga ? <span className="xs-logo small xs-yoga-logo"><img src={YOGA_MARK} alt="" width={YOGA_MARK_SIZE.width} height={YOGA_MARK_SIZE.height} /></span>
                : sess.farm ? <span className="xs-logo small xs-farm-logo"><img src={FARM_MARK} alt="" width={FARM_MARK_SIZE.width} height={FARM_MARK_SIZE.height} /></span>
                : sess.paint ? <span className="xs-logo small xs-paint-logo"><img src={PAINT_MARK} alt="" width={PAINT_MARK_SIZE.width} height={PAINT_MARK_SIZE.height} /></span>
                : sess.ktri ? null // its mark is on the sky plate above
                : ev.logo && <span className="xs-logo small"><img src={ev.logo} alt="" /></span>}
              <div><strong className={sess.yoga ? "xs-yg-name" : sess.farm ? "xs-fh-name" : sess.paint ? "xs-tp-name" : undefined}>{named(ev) ? sess.name : ev.title}</strong><span>{sess.day}{sess.when ? <> · {when(sess)}</> : null}{sess.route ? <> · {t.route}: {sess.route}</> : null}{sess.routeKm ? <> · {sess.route ? "" : <>{t.route}: </>}{sess.routeKm}</> : null}{sess.breakfast ? <> · {breakfastAt(sess.breakfast)}</> : null}</span>{sess.farm && <span className="xs-fh-sub">{sess.farm.line}</span>}{/* the venue's Instagram on the rust plate before the hand-over (the booking app's .fh-flow-ig; the user, 2026-11-14:
                  "add the insta of the farmhouse in the registration process so people can see before registering") */}
              {sess.farm && sess.info.ig && <a className="xs-fh-ig" href={sess.info.ig.url} target="_blank" rel="noopener noreferrer" aria-label={`${sess.info.ig.label} @${sess.info.ig.handle}`}><IgMark /><bdi dir="ltr">@{sess.info.ig.handle}</bdi></a>}</div>
            </div>
            {!sess.ktri?.out && tags(sess)}
            {sess.ktri && <p className="xs-kt-meta">{sess.ktri.meta.map((x, i) => <span key={i}>{i > 0 && " · "}<bdi>{x}</bdi></span>)}</p>}
            {sess.ktri && <p className="xs-kt-meta">{sess.ktri.bike.k}: <bdi>{sess.ktri.bike.v}</bdi></p>}
            {sess.defe && <p className="xs-defe-cause"><Ribbon /><span>{sess.defe.cause}</span></p>}
            {sess.yoga && <p className="xs-yg-with">{sess.yoga.with}</p>}
            {ev.blood && <p className="xs-bld-cause">{ev.blood.cause}</p>}
            {ev.blood && <ul className="bld-sum">{ev.blood.rules.map((x, i) => <li key={i}><Tick /><span>{x}</span></li>)}</ul>}
            {sess.event && sess.description && <p className="xs-rules">{sess.description}</p>}
            {facts(sess)}
            {/* Victory Lap's and Arena Heros' price per athlete, to a visitor who may book it alone (its Details' price); the Tee
                Painting Workshop's per person, the price alone (2026-11-23) */}
            {(sess.kind === "vlap" || sess.kind === "arena" || sess.kind === "paint" || sess.kind === "alula" || sess.kind === "ktbus") && sess.info.price && <p className="xs-rules xs-vl-price"><bdi>{sess.info.price}</bdi></p>}
            {sess.payNote && <p className="xs-rules">{sess.payNote}</p>}
            {/* the community card's rules speak of riders and the ride: not on its pool session or the DEFE run */}
            {ev.note && !(ev.key === "community" && noBike(sess)) && <p className="xs-rules">{ev.note}</p>}
            {sess.paid && !sess.event && prices.some((p) => typeOffered(sess, p.type)) && (
              <div className="xs-prices">
                <p className="xs-prices-h">{t.pricesTitle}</p>
                {t.pricesText && <p className="xs-prices-t">{t.pricesText}</p>}
                <div>{prices.filter((p) => typeOffered(sess, p.type)).map((p) => <span key={p.label}><span>{p.label}</span><strong>{p.price}</strong></span>)}</div>
                {t.codeNote && <p className="xs-prices-t">{t.codeNote}</p>}
              </div>
            )}
            {clubOnly(sess) && <p className="xs-note">{noBike(sess) ? t.membersNoteNb : t.membersNote}{clubHref && <> <a href={clubHref}>{t.clubLink} {arrow}</a></>}</p>}
          </div>
          {sess.ktri?.out ? (
            // the KAUST Triathlon to anyone but a community member: the race's own registration website, in a new tab, in
            // place of the hand-over (the booking app's _ktOut and its pop-up's ktOutMsg, ktOutBtn)
            <>
              <p className="xs-kt-out">{sess.ktri.out.msg}</p>
              <a className="xs-go ev-ktri" href={sess.ktri.out.url} target="_blank" rel="noopener">{sess.ktri.out.btn} <span aria-hidden="true">{arrow}</span></a>
            </>
          ) : sess.refusal ? (
            // a session for the other gender (the owner, 2026-10-27): no hand-over, as the booking app refuses it too
            <p className="xs-refuse" role="alert">{sess.refusal}</p>
          ) : (
            <>
              <a className={`xs-go${ev.blood ? " ev-blood" : sess.yoga ? " ev-yoga" : sess.farm ? " ev-farm" : sess.ktri ? " ev-ktri" : sess.paint ? " ev-paint" : ""}`} href={link}>{sess.full ? t.waitlist : t.cont} <span aria-hidden="true">{arrow}</span></a>
              {/* a member on the KAUST Triathlon picks their race in the booking app, then enters it on its website */}
              {sess.ktri && <p className="xs-handoff">{sess.ktri.step}</p>}
              {/* one place per account, so never "add the participants" on the Blood Donation event, nor on yoga (the booking
                  app's _noGroupAdd); the Farm House Night says it, as the member adds their family there */}
              {!ev.blood && !sess.yoga && !sess.ktri && !sess.paint && !sess.here && (noBike(sess) ? t.handoffNb : t.handoff) && <p className="xs-handoff">{noBike(sess) ? t.handoffNb : t.handoff}</p>}
            </>
          )}
        </section>
      )}

      <dialog ref={dlg} className={`xs-info${sheet ? ` ev-${sheet.kind}` : ""}${sheet?.art ? " has-art" : ""}`} aria-labelledby="xs-info-h"
        onClose={() => { setInfo(null); opener.current?.focus({ preventScroll: true }); opener.current = null; }}
        onClick={(x) => { if (x.target === x.currentTarget) dlg.current?.close(); }}>
        {sheet?.art && <span className="k-art xs-info-art" aria-hidden="true" />}
        {sheet && (
          <div className="xs-info-in">
            <p className="xs-info-kick">{sheet.kick}</p>
            <h2 id="xs-info-h" className="xs-info-title" tabIndex={-1} ref={head}>{sheet.title}</h2>
            {sheet.text && <p className="xs-info-text">{sheet.text}</p>}
            {sheet.extra && <p className="xs-info-extra" dir="auto">{sheet.extra}</p>}
            {sheet.route && <SatRoute w={sheet.route} rtl={rtl} />}
            {sheet.facts.length > 0 && <dl className="xs-info-facts">{sheet.facts.map((f) => <div key={f.k}><dt>{f.k}</dt><dd>{f.v}</dd></div>)}</dl>}
            {poster && (
              <>
                <Plate b={poster} />
                <div className="xs-bld-lang" role="group" aria-label={poster.info.language}>
                  {(["ar", "en"] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={posterLang === l} onClick={() => setPosterLang(l)}>{l === "ar" ? "العربية" : "English"}</button>)}
                </div>
                <div className="xs-bld-poster" dir={posterLang === "ar" ? "rtl" : "ltr"} lang={posterLang}>
                  {poster.info.poster[posterLang].sections.map((x, i) => (
                    <details key={`${posterLang}-${i}`} className="xs-bld-sec" open={i < 3}>
                      <summary>{x.h}</summary>
                      {x.p && <p>{x.p}</p>}
                      {x.i && <ol>{x.i.map((y, j) => <li key={j}>{y}</li>)}</ol>}
                    </details>
                  ))}
                  <p className="xs-bld-src">{poster.info.poster[posterLang].source}</p>
                </div>
                <a className="xs-bld-pdf" href={poster.info.pdf.url} target="_blank" rel="noopener">{poster.info.pdf.label}</a>
              </>
            )}
            <div className="xs-info-btns">
              <button type="button" className="xs-info-close" onClick={() => dlg.current?.close()}>{t.info.close}</button>
              {sheet.act && <button type="button" className="xs-info-go" onClick={take}>{sheet.act}</button>}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

/** Five bars filled to a difficulty (1-5), as the booking app's _lvlMeter; the words beside it say it to a screen reader. */
export function LvlMeter({ d }: { d: number }) {
  if (!d) return null;
  return <span className="lvl-meter" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= d ? "on" : undefined} />)}</span>;
}
