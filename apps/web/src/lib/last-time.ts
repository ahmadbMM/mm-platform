// The times of a session, read the same by the server and by the browser's dialogs: nothing is imported here.

/** A session with a start time alone (slotTimes gave the one time twice): "7 PM", never "7 PM – 7 PM". */
export const oneTime = (t: readonly [string, string] | null | undefined): boolean => !!t && t[0] === t[1];

/** A session's last time on its day: its second one, or the one it has. A Victory Lap with one time alone has only its
 *  doors, the first heat still to be said, so it is over with its day (the booking app's _endOr; _session_window, rentals
 *  20261230210000). */
export const lastTime = (kind: string | null | undefined, t: readonly [string, string]): string => (kind === "vlap" && oneTime(t) ? "23:59" : t[1]);
