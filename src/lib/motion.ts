import { useSyncExternalStore } from "react";

/**
 * Motion follows the device's "reduce motion" setting until the visitor uses the play and pause button.
 * Their choice is remembered in this browser and also drives the CSS through data-motion.
 */
const KEY = "clearhour-motion";
const listeners = new Set<() => void>();
let choice: boolean | null | undefined;

const query = () => matchMedia("(prefers-reduced-motion: reduce)");

function saved(): boolean | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === null ? null : v === "on";
  } catch {
    return null;
  }
}

export function motionOn() {
  if (choice === undefined) choice = saved();
  return choice ?? !query().matches;
}

export function setMotion(on: boolean) {
  choice = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch { /* Private mode: the choice lasts for this visit. */ }
  listeners.forEach((f) => f());
}

function subscribe(f: () => void) {
  const q = query();
  listeners.add(f);
  q.addEventListener("change", f);
  return () => {
    listeners.delete(f);
    q.removeEventListener("change", f);
  };
}

export const useMotion = () => useSyncExternalStore(subscribe, motionOn, () => true);
