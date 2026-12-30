import { bg } from "@/lib/img";

// "How a bike comes to life": the four steps side by side, each with its photo, its title and its line, inside one screen of a
// computer (the owner, 2026-12-30; it was four screens that changed photo as the page scrolled). A phone leaves the section
// out (home.css), and never asks for its photos (components/site/LazyBackgrounds.tsx).
export type Step = { title: string; text: string; image: string };

export default function BuildStory({ eyebrow, title, steps }: { eyebrow: string; title: string; steps: Step[] }) {
  if (!steps.length) return null;
  return (
    <section className="hm-story" aria-label={title}>
      <span className="hm-eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
      <ol>
        {steps.map((s, i) => (
          <li key={i}>
            <span aria-hidden="true" className="hm-story-pic" data-bg={`url('${bg(s.image)}')`} />
            <h3>{`${String(i + 1).padStart(2, "0")}. ${s.title}`}</h3>
            {s.text && <p>{s.text}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
