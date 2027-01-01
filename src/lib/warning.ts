/** Warning signs and first steps, taken from the sources named on each entry. It sorts by urgency; it never diagnoses. */

export type Setting = "heat" | "cold" | "mild";
type Cause = "brain" | "hot" | "breath" | "heart" | "exhaustion" | "muscle" | "airway" | "chilled" | "frostbite";

export interface Sign { id: string; label: string; urgent: boolean; cause: Cause; source: string; coldOnly?: boolean }

export const SIGNS: Sign[] = [
  { id: "confused", label: "Confused or slurring words", urgent: true, cause: "brain", source: "niosh-illness" },
  { id: "passed-out", label: "Passed out, or having a seizure", urgent: true, cause: "brain", source: "niosh-illness" },
  { id: "hot-skin", label: "Very hot skin or very high temperature", urgent: true, cause: "hot", source: "niosh-illness" },
  { id: "breathless", label: "Too breathless to walk or talk", urgent: true, cause: "breath", source: "medline-asthma" },
  { id: "blue", label: "Blue or grey lips or fingernails", urgent: true, cause: "breath", source: "medline-asthma" },
  { id: "chest", label: "Chest pain or pressure", urgent: true, cause: "heart", source: "aha-heart" },
  { id: "headache", label: "Headache or feeling sick", urgent: false, cause: "exhaustion", source: "niosh-illness" },
  { id: "dizzy", label: "Dizzy or weak", urgent: false, cause: "exhaustion", source: "niosh-illness" },
  { id: "sweating", label: "Sweating heavily and very thirsty", urgent: false, cause: "exhaustion", source: "niosh-illness" },
  { id: "urine", label: "Muscle pain with dark, tea-coloured urine", urgent: false, cause: "muscle", source: "niosh-illness" },
  { id: "wheeze", label: "Coughing or wheezing", urgent: false, cause: "airway", source: "medline-asthma" },
  { id: "shivering", label: "Shivering and clumsy", urgent: false, cause: "chilled", source: "niosh-cold", coldOnly: true },
  { id: "numb", label: "Numb, pale or waxy skin", urgent: false, cause: "frostbite", source: "niosh-cold", coldOnly: true },
];

export const signsFor = (setting: Setting) => SIGNS.filter((s) => !s.coldOnly || setting === "cold");

const COOL = ["Move them to shade or cool air and take off outer clothing.", "Cool them fast with cold water, wet cloths and moving air. Put ice or cold cloths on the neck, armpits and groin."];
const WARM = ["Move them to a warm, dry place and take off wet clothing.", "Warm them with blankets. Give warm drinks only if they are fully awake, and no alcohol."];

function advice(cause: Cause, setting: Setting): { may: string; steps: string[] } {
  switch (cause) {
    case "brain":
      return setting === "cold" ? { may: "severe cold (hypothermia)", steps: WARM }
        : setting === "heat" ? { may: "heat stroke", steps: COOL }
        : { may: "a medical emergency", steps: ["Move them out of sun, smoke or danger if that is safe."] };
    case "hot": return { may: "heat stroke", steps: COOL };
    case "breath": return { may: "a severe asthma attack or another breathing emergency", steps: ["Help them sit up straight. If they have a reliever inhaler, help them use it as their own plan says."] };
    case "heart": return { may: "a heart attack", steps: ["Stop all activity. Do not wait to see if it passes."] };
    case "exhaustion": return { may: "heat exhaustion", steps: ["Stop work, get out of the heat and take off extra clothing.", "Take frequent sips of cool water. Cool the head, face and neck.", "Go to a clinic or emergency room, and do not go alone. If there is none nearby, call the emergency number."] };
    case "muscle": return { may: "muscle breakdown (rhabdo)", steps: ["Stop, drink water and get medical care straight away. Ask to be checked for rhabdo."] };
    case "airway": return { may: "the start of an asthma attack", steps: ["Stop, move to cleaner air and sit up straight. Use a reliever inhaler as your own plan says.", "Call the emergency number if it gets worse, the inhaler does not help, or you have asthma and no inhaler."] };
    case "chilled": return { may: "the body getting too cold (hypothermia)", steps: ["Tell the supervisor and ask for medical help.", ...WARM] };
    case "frostbite": return { may: "frostbite", steps: ["Get into a warm room. Warm the skin in warm water, not hot, or with body heat.", "Do not rub it, and do not use a heater: numb skin burns easily."] };
  }
}

export interface Check { urgent: boolean; may: string[]; steps: string[]; sources: string[] }

/** One urgent sign makes the whole answer urgent, whatever else is ticked. */
export function checkSigns(ids: string[], setting: Setting): Check | null {
  const picked = signsFor(setting).filter((s) => ids.includes(s.id));
  if (!picked.length) return null;
  const urgent = picked.some((s) => s.urgent);
  const shown = urgent ? picked.filter((s) => s.urgent) : picked;
  const all = shown.map((s) => advice(s.cause, setting));
  const steps = all.flatMap((a) => a.steps);
  return {
    urgent,
    may: [...new Set(all.map((a) => a.may))],
    steps: [...new Set(urgent ? ["Call your local emergency number now.", ...steps, "Stay with them until help arrives."] : steps)],
    sources: [...new Set(shown.flatMap((s) => (s.cause === "breath" || s.cause === "airway" ? [s.source, "nhs-asthma"] : [s.source])))],
  };
}
