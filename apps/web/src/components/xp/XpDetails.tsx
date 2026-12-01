import type { ReactNode } from "react";

// "Your details", the sign-up step inside the booking (the owner's pick XK02-B: the same fields as /signup, no page
// change, "Have an account? Sign in" at its top): the booking steps' builder owns this file. This first draft is the
// step's frame alone.

export type XpDetailsProps = {
  /** Where the visitor returns once signed in or signed up: the booking's own address. */
  next: string;
  children?: ReactNode;
};

export default function XpDetails({ next, children }: XpDetailsProps) {
  return <section className="xp-details" data-next={next}>{children}</section>;
}
