import type { EmError } from "@/lib/emergency";
import type { EmergencyWords } from "./Emergency.words";

/** A problem as the rider reads it. */
export function emMessage(w: EmergencyWords, e: EmError): string {
  return e === "em_name" ? w.errName : e === "name_chars" ? w.errNameChars : e === "name_short" ? w.errNameShort
    : e === "em_phone" ? w.errPhone : e === "em_self" ? w.errSelf : e === "em_same" ? w.errSame : w.errRelation;
}
