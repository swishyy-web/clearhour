/** The dose as countable dots. Dots an action removes fall away and leave a ring. */
export function DoseDots({ before, after }: { before: number; after: number }) {
  const most = Math.max(before, after);
  const unit = [0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 50, 100].find((u) => most / u <= 200) ?? 250;
  const had = Math.round(before / unit), left = Math.round(after / unit), total = Math.max(had, left);
  return (
    <figure>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(1.35rem,1fr))] gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(1.7rem,1fr))]" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className="grid aspect-square place-items-center rounded-full ring-1 ring-inset ring-white/35">
            <span
              className={`dot size-full rounded-full ${i >= had ? "bg-avoid-lit" : "bg-sun"} ${i >= left ? "dot-gone" : ""}`}
              style={{ transitionDelay: `${(i >= left ? total - i : i - left + total) % 60 * 9}ms` }}
            />
          </span>
        ))}
      </div>
      <figcaption className="mt-3 text-sm text-soft">Each dot is {unit} µg of PM2.5. {after > before ? "Red dots are added by the change." : "Empty rings are particles never breathed in."}</figcaption>
    </figure>
  );
}
