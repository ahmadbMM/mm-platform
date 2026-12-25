"use client";

import dynamic from "next/dynamic";
import "@/components/site/empty-state.css";
import "@/components/site/remind.css"; // the page's own, where it always was (flow-styles.ts says why)
import type Steps from "./ExperienceSteps";

// The three-step picker (ExperienceSteps.tsx), which /experiences draws only while the rebuilt Experiences are switched off
// (lib/xp/switch.ts): fetched only then, as the booking steps are (BookingFlowOnDemand.tsx).
const ExperienceSteps = dynamic<Parameters<typeof Steps>[0]>(() => import("./ExperienceSteps").catch(() => import("./ExperienceSteps")));
export default ExperienceSteps;
