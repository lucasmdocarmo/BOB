// The look of the page for its first paint: the settings are read from the library, which is later than that. The page keeps the look
// it had last under this name (src/settings/theme.ts). A file of its own, and not a script in the page: BOB's rules for the page
// allow only files. It waits for nothing, and what comes after it in the page waits for it.
try {
  if (localStorage.getItem("bob.theme") === "light") {
    document.documentElement.classList.add("light");
    document.documentElement.style.background = "#f4f3ef";
    document.querySelector('meta[name="color-scheme"]').content = "light";
  }
} catch {
  // Dark, as the page is without it.
}
