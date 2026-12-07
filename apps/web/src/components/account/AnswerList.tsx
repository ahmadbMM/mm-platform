"use client";

import { useEffect, useState } from "react";
import { answerSuggestions, type AnswerField } from "@/lib/answer-suggestions";

/** The agreed names for a profession or company box, as a native <datalist> the box names with list={id}.
 *  Empty until (and unless) the database answers: the box then works as it always did. */
export default function AnswerList({ id, field }: { id: string; field: AnswerField }) {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    answerSuggestions(field).then((l) => { if (live) setList(l); });
    return () => { live = false; };
  }, [field]);
  return (
    <datalist id={id}>
      {list.map((s) => <option key={s} value={s} />)}
    </datalist>
  );
}
