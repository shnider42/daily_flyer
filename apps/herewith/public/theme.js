// Read the local choice before first paint. New visitors always start in night mode.
(function () {
  try {
    if (localStorage.getItem("herewith-theme") === "light") {
      document.documentElement.dataset.theme = "light";
      document.querySelector('meta[name="theme-color"]').content = "#f7f9fa";
    }
  } catch {}
})();
