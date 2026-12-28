(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  let data;
  const state = { hadithCategory: "all", duaCategory: "all" };

  function isValidData(value) {
    return Array.isArray(value?.hadiths)
      && Array.isArray(value?.duas)
      && Array.isArray(value?.hadithCategories)
      && Array.isArray(value?.duaCategories);
  }

  function renderAll() {
    renderCategories("hadith");
    renderCategories("dua");
    renderEntries("hadith");
    renderEntries("dua");
  }

  async function loadData() {
    try {
      const [hadiths, duas, hadithCategories, duaCategories] = await Promise.all([
        window.OfflineStore.getLibrary("hadiths"),
        window.OfflineStore.getLibrary("duas"),
        window.OfflineStore.getLibrary("hadith-categories"),
        window.OfflineStore.getLibrary("dua-categories")
      ]);
      const cached = { hadiths, duas, hadithCategories, duaCategories };
      if (isValidData(cached)) {
        data = cached;
        renderAll();
      }
    } catch (error) {
      console.warn("Local hadith and dua cache unavailable:", error);
    }

    if (!navigator.onLine && data) return;
    try {
      const response = await fetch("./data/islamic-data.json");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const fresh = await response.json();
      if (!isValidData(fresh)) {
        throw new Error("Dataset schema is invalid");
      }
      data = fresh;
      await Promise.all([
        window.OfflineStore.putLibrary("hadiths", data.hadiths),
        window.OfflineStore.putLibrary("duas", data.duas),
        window.OfflineStore.putLibrary("hadith-categories", data.hadithCategories),
        window.OfflineStore.putLibrary("dua-categories", data.duaCategories)
      ]);
      renderAll();
    } catch (error) {
      console.error("Islamic dataset could not be loaded:", error);
      if (!data) {
        $("#hadith-list").textContent = "د حدیثونو معلومات نه ښکاري. انټرنېټ وګورئ یا لومړی آفلاین ډاونلوډ وکړئ.";
        $("#dua-list").textContent = "د دعاوو معلومات نه ښکاري. انټرنېټ وګورئ یا لومړی آفلاین ډاونلوډ وکړئ.";
      }
    }
  }

  function renderCategories(type) {
    const isHadith = type === "hadith";
    const container = $(isHadith ? "#hadith-categories" : "#dua-categories");
    const categories = data[isHadith ? "hadithCategories" : "duaCategories"];
    const selected = isHadith ? state.hadithCategory : state.duaCategory;
    container.replaceChildren();
    const items = [{ id: "all", label: "ټول" }, ...categories];
    items.forEach(category => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `chip${selected === category.id ? " active" : ""}`;
      button.textContent = category.label;
      button.setAttribute("aria-pressed", String(selected === category.id));
      button.addEventListener("click", () => {
        if (isHadith) state.hadithCategory = category.id;
        else state.duaCategory = category.id;
        renderCategories(type);
        renderEntries(type);
      });
      container.append(button);
    });
  }

  function renderEntries(type) {
    const isHadith = type === "hadith";
    const container = $(isHadith ? "#hadith-list" : "#dua-list");
    const query = $(isHadith ? "#hadith-search" : "#dua-search").value.trim().toLocaleLowerCase();
    const category = isHadith ? state.hadithCategory : state.duaCategory;
    const entries = data[isHadith ? "hadiths" : "duas"].filter(item => {
      const text = `${item.title} ${item.arabic} ${item.pashto} ${item.reference} ${item.grade || ""} ${item.narrator || ""}`.toLocaleLowerCase();
      return (category === "all" || item.category === category) && (!query || text.includes(query));
    });
    container.replaceChildren();
    if (!entries.length) {
      const message = document.createElement("p");
      message.className = "helper-text";
      message.textContent = "د لټون له مخې څه ونه موندل شول.";
      container.append(message);
      return;
    }
    entries.forEach(entry => {
      const card = document.createElement("article");
      card.className = "entry-card";
      const title = document.createElement("h3");
      title.textContent = entry.title;
      const type = document.createElement("span");
      type.className = `content-badge${entry.type === "athar" ? " athar-badge" : ""}`;
      type.textContent = entry.type === "athar" ? "أثر د سلفو" : "حديث نبوي";
      const arabic = document.createElement("p");
      arabic.className = "arabic-text";
      arabic.lang = "ar";
      arabic.textContent = entry.arabic;
      const translation = document.createElement("p");
      translation.className = "translation";
      translation.lang = "ps";
      translation.textContent = entry.pashto;
      const reference = document.createElement("span");
      reference.className = "reference";
      reference.textContent = isHadith ? `${entry.reference} · ${entry.grade}` : entry.reference;
      const narrator = document.createElement("p");
      narrator.className = "narrator";
      narrator.textContent = entry.narrator ? `راوي: ${entry.narrator}` : "";
      const actions = document.createElement("div");
      actions.className = "entry-actions";
      actions.append(
        createAction("▶ اورېدل", () => speakArabic(entry.arabic)),
        createAction("کاپي", () => copyText(`${entry.arabic}\n${entry.pashto}\n${reference.textContent}`)),
        createAction("شریکول", () => shareEntry(entry))
      );
      card.append(type, title, arabic, translation);
      if (entry.narrator) card.append(narrator);
      card.append(reference, actions);
      container.append(card);
    });
  }

  function createAction(label, action) {
    const button = document.createElement("button");
    button.className = "small-button";
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", action);
    return button;
  }

  function speakArabic(text) {
    if (!("speechSynthesis" in window)) {
      window.App.showToast("دا براوزر د متن په غږ لوستلو ملاتړ نه کوي.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ar-SA";
    utterance.onerror = event => {
      console.error("Speech synthesis failed:", event.error);
      window.App.showToast("غږیز لوستل ونه شول.");
    };
    window.speechSynthesis.speak(utterance);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      window.App.showToast("متن کاپي شو.");
    } catch (error) {
      console.error("Clipboard write failed:", error);
      window.App.showToast("کاپي کول ممکن نه شول؛ د پاڼې د کاپي اجازه وګورئ.");
    }
  }

  async function shareEntry(entry) {
    const text = `${entry.arabic}\n${entry.pashto}\n${entry.reference}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: entry.title, text });
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Share failed:", error);
          window.App.showToast("شریکول ممکن نه شول.");
        }
      }
    } else {
      await copyText(text);
    }
  }

  $("#hadith-search").addEventListener("input", () => data && renderEntries("hadith"));
  $("#dua-search").addEventListener("input", () => data && renderEntries("dua"));
  loadData();
})();
