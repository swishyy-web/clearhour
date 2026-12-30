"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LoaderCircle, MapPin, Search } from "lucide-react";
import { searchPlaces, type Place } from "@/lib/openmeteo";

export const placeLabel = (p: Place) =>
  [p.name, p.region !== p.name ? p.region : "", p.country]
    .filter(Boolean)
    .join(", ");

export function CitySearch({
  place,
  onSelect,
}: {
  place: Place;
  onSelect: (place: Place) => void;
}) {
  const listId = useId();
  const [query, setQuery] = useState<string | null>(null);
  const [results, setResults] = useState<Place[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "empty" | "error">("idle");
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const request = useRef<AbortController | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      request.current?.abort();
    },
    [],
  );

  function change(value: string) {
    setQuery(value);
    clearTimeout(timer.current);
    request.current?.abort();
    if (value.trim().length < 2) {
      setResults([]);
      setStatus("idle");
      return;
    }
    setStatus("loading");
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      request.current = controller;
      try {
        const found = await searchPlaces(value.trim(), controller.signal);
        setResults(found);
        setActive(0);
        setStatus(found.length ? "idle" : "empty");
      } catch {
        if (controller.signal.aborted) return;
        setResults([]);
        setStatus("error");
      }
    }, 300);
  }

  function close() {
    clearTimeout(timer.current);
    request.current?.abort();
    setQuery(null);
    setResults([]);
    setStatus("idle");
  }

  function choose(p: Place) {
    onSelect(p);
    close();
  }

  const open = query !== null && (results.length > 0 || status === "empty" || status === "error");

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <label htmlFor={`${listId}-input`} className="mb-1 block text-sm font-semibold">
        City
      </label>
      <Search className="pointer-events-none absolute bottom-3 left-3 size-5 text-soft" aria-hidden />
      <input
        id={`${listId}-input`}
        className="field pl-10 pr-10"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && results.length ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Search any city"
        value={query ?? placeLabel(place)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
          if (!results.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % results.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a - 1 + results.length) % results.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            choose(results[active]);
          }
        }}
      />
      {status === "loading" && (
        <LoaderCircle className="absolute bottom-3 right-3 size-5 animate-spin text-brand" aria-label="Searching" />
      )}
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matching cities"
          className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-line bg-white shadow-lg"
        >
          {results.map((p, i) => (
            <li
              key={`${p.latitude},${p.longitude}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(p)}
              className={`flex cursor-pointer items-center gap-2 px-3 py-2.5 ${i === active ? "bg-page" : ""}`}
            >
              <MapPin className="size-4 shrink-0 text-brand" aria-hidden />
              {placeLabel(p)}
            </li>
          ))}
          {status === "empty" && <li className="px-3 py-2.5 text-soft">No city found. Check the spelling.</li>}
          {status === "error" && <li className="px-3 py-2.5 text-soft">City search failed. Check your connection and type again.</li>}
        </ul>
      )}
    </div>
  );
}
