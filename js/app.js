(() => {
  "use strict";

  const root = document.body;
  const toast = document.getElementById("toast");
  let toastTimer;
  const storage = {
    read(key, fallback) {
      try {
        const value = localStorage.getItem(key);
        return value === null ? fallback : value;
      } catch {
        return fallback;
      }
    },
    write(key, value) {
      try {
        localStorage.setItem(key, value);
        return true;
      } catch {
        showToast("ستاسو براوزر د معلوماتو خوندي کولو اجازه نه ورکوي.");
        return false;
      }
    }
  };

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function getBookmarks() {
    try {
      const parsed = JSON.parse(storage.read("noor-bookmarks", "[]"));
      return Array.isArray(parsed) ? parsed.filter(item => Number.isInteger(item)) : [];
    } catch {
      return [];
    }
  }

  function toggleBookmark(ayahNumber) {
    const bookmarks = getBookmarks();
    const exists = bookmarks.includes(ayahNumber);
    const next = exists ? bookmarks.filter(item => item !== ayahNumber) : [...bookmarks, ayahNumber];
    if (storage.write("noor-bookmarks", JSON.stringify(next))) {
      showToast(exists ? "له نښو څخه لرې شو." : "آیت په نښو کې وساتل شو.");
    }
    return !exists;
  }

  function setActiveTab(tab, updateHash = true) {
    const panel = document.querySelector(`[data-view="${CSS.escape(tab)}"]`);
    const button = document.querySelector(`[data-tab="${CSS.escape(tab)}"]`);
    if (!panel || !button) return;
    document.querySelectorAll(".view-panel").forEach(item => {
      const active = item === panel;
      item.hidden = !active;
      item.classList.toggle("active", active);
    });
    document.querySelectorAll(".nav-item").forEach(item => {
      const active = item === button;
      item.classList.toggle("active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    if (updateHash) history.replaceState(null, "", `#${tab}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => setActiveTab(button.dataset.tab));
  });
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const dark = !root.classList.contains("dark");
    root.classList.toggle("dark", dark);
    document.getElementById("theme-toggle").textContent = dark ? "☀" : "☾";
    document.getElementById("theme-toggle").setAttribute("aria-label", dark ? "روښانه بڼه" : "تیاره بڼه");
    storage.write("noor-theme", dark ? "dark" : "light");
  });
  const initialTheme = storage.read("noor-theme", "light") === "dark";
  root.classList.toggle("dark", initialTheme);
  document.getElementById("theme-toggle").textContent = initialTheme ? "☀" : "☾";
  document.getElementById("theme-toggle").setAttribute("aria-label", initialTheme ? "روښانه بڼه" : "تیاره بڼه");

  let fontScale = Number(storage.read("noor-font-scale", "1"));
  if (!Number.isFinite(fontScale)) fontScale = 1;
  fontScale = Math.min(1.3, Math.max(.85, fontScale));
  const setFontScale = value => {
    fontScale = Math.min(1.3, Math.max(.85, value));
    document.documentElement.style.setProperty("--font-scale", fontScale.toFixed(2));
    storage.write("noor-font-scale", String(fontScale));
  };
  setFontScale(fontScale);
  document.getElementById("font-smaller").addEventListener("click", () => setFontScale(fontScale - .1));
  document.getElementById("font-larger").addEventListener("click", () => setFontScale(fontScale + .1));

  const initialTab = location.hash.slice(1);
  setActiveTab(initialTab, false);
  window.addEventListener("hashchange", () => setActiveTab(location.hash.slice(1), false));

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(error => {
        console.error("Service worker registration failed:", error);
      });
    });
  }

  window.App = { showToast, setActiveTab, getBookmarks, toggleBookmark, storage };
})();
