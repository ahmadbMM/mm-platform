/** The locker's times (the booking app's LK_TIMES), apart from lib/booking-manage.ts so the booking steps can say the one
 *  picked without loading the ticket's manage rules. */
export const LK_TIMES: Record<"early" | "late" | "both" | "pm", [string, string]> = { early: ["18:00", "20:00"], late: ["21:00", "23:00"], both: ["18:00", "23:00"], pm: ["19:00", "21:00"] };
