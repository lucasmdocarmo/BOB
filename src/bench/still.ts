/** With `still=1` the page sees "reduce motion", which the bench cannot set in macOS. Only a script does: the look asks macOS itself. */
export function standStill(query: URLSearchParams): void {
  if (query.get("still") !== "1") return;
  const real = window.matchMedia.bind(window);
  window.matchMedia = (asks) => (asks.includes("reduced-motion") ? (Object.assign(new EventTarget(), { matches: true }) as unknown as MediaQueryList) : real(asks));
}
