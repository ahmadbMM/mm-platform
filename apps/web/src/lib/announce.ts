/** Whether a message with a first and a last day shows on a day in Jeddah ("YYYY-MM-DD"); an empty one sets no limit. */
export const shownOn = (day: string, from: unknown, until: unknown) =>
  !(typeof from === "string" && from && day < from) && !(typeof until === "string" && until && day > until);
