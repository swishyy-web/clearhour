"use client";

import { useState } from "react";
import { Check, Link2, MessageSquare } from "lucide-react";
import { planToHash, type SavedPlan } from "@/lib/planlink";

const STEPS = [
  ["One person plans", "A supervisor, parent or teacher opens their saved link. Their city, person and hours load with the latest forecast."],
  ["Everyone gets one message", "They paste it into the group chat the crew already uses. Nobody else needs an app, an account or a sensor."],
  ["The shift moves", "The crew starts at a better hour. If the time cannot change, the simulator shows what slowing down, rest or a mask is worth."],
] as const;
const FEEDBACK = `https://github.com/swishyy-web/clearhour/issues/new?${new URLSearchParams({
  title: "Feedback: ",
  body: "Who was the plan for, and in which city?\n\nDid you change the time, the effort or the protection?\n\nWhat was confusing or missing?\n\n(This page is public. Please leave out names and health details.)",
})}`;

/** How a plan reaches people who will never open the site, and what keeps the project going. */
export function Reach({ saved }: { saved: SavedPlan | null }) {
  const [link, setLink] = useState<{ url: string; copied: boolean } | null>(null);
  const url = () => `${location.origin}${location.pathname}#${planToHash(saved!)}`;
  async function copy() {
    const next = url();
    try {
      await navigator.clipboard.writeText(next);
      setLink({ url: next, copied: true });
    } catch {
      setLink({ url: next, copied: false });
    }
  }
  const pill = "inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-semibold";
  return (
    <section className="wrap pb-28 pt-10 max-sm:px-2" aria-labelledby="reach-title">
      <div className="glass rounded-[2rem] p-4 sm:p-10">
      <h2 id="reach-title" className="display max-w-4xl text-[clamp(2.2rem,5vw,4.6rem)]">One link, a whole crew</h2>
      <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="rise border-t-2 border-sun pt-5">
            <h3 className="display text-2xl"><span className="text-sun">{i + 1}</span> {title}</h3>
            <p className="mt-3 max-w-md text-lg">{text}</p>
          </li>
        ))}
      </ol>
      <div className="mt-10 flex flex-wrap gap-2">
        {saved && (
          <button type="button" onClick={copy} className={`${pill} cursor-pointer bg-sun text-deep hover:bg-white`}>
            {link?.copied ? <Check className="size-5" aria-hidden /> : <Link2 className="size-5" aria-hidden />}
            <span aria-live="polite">{link?.copied ? "Plan link copied" : "Copy my plan link"}</span>
          </button>
        )}
        <a href={FEEDBACK} target="_blank" rel="noreferrer" className={`${pill} border border-white/50 hover:bg-white/10`}>
          <MessageSquare className="size-5" aria-hidden /> Tell us how it went
        </a>
      </div>
      {link && !link.copied && <p className="mt-4 max-w-2xl select-all break-all rounded-xl bg-white p-4 text-deep">{link.url}</p>}
      <p className="mt-4 max-w-2xl text-sm text-white/85">
        {saved ? "Save the link to your home screen or pin it in the chat. It holds the city, the person from the menu and the hours." : "To get a saved link, choose one of the people in the menu at the top. Custom health details are never put in a link."}
      </p>
      <div className="mt-14 grid gap-8 border-t border-line pt-8 md:grid-cols-2 md:gap-10">
        <div>
          <h3 className="display text-2xl">Cheap to keep running</h3>
          <p className="mt-3 max-w-xl">
            There is no server to pay for. The data is open, and <a className="underline" href="https://open-meteo.com/en/terms" target="_blank" rel="noreferrer">free for non-commercial use</a> up to 10,000 requests a day. The code is open too, so a school, a charity or a city can run its own copy.
          </p>
        </div>
        <div>
          <h3 className="display text-2xl">What comes next</h3>
          <p className="mt-3 max-w-xl">
            First, a small trial with real riders and site supervisors, which has not happened yet. Then a full check of the Arabic, messages in Urdu, Hindi and Bengali, and data from street sensors nearby.
          </p>
        </div>
      </div>
      </div>
    </section>
  );
}
