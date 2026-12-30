"use client";

import dynamic from "next/dynamic";
import "./signup.css";
import "./emergency.css";
import "./password-box.css";
import "./signin.css";
import type Form from "./SignIn";

// The sign-in on My Account, My Bookings and the live map (SignIn.tsx), fetched only by a visitor who is signed out: with
// the sign-up's words in every language, it rode in those pages for the riders who are not. Drawn on the server as before;
// its stylesheets stay the page's own (components/experiences/flow-styles.ts says why).
const SignIn = dynamic<Parameters<typeof Form>[0]>(() => import("./SignIn").catch(() => import("./SignIn")));
export default SignIn;
