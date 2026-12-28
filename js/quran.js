(() => {
  "use strict";
  const API = "https://api.alquran.cloud/v1";
  const $ = selector => document.querySelector(selector);
  const select = $("#surah-select");
  const list = $("#ayah-list");
  const status = $("#quran-status");
  const surahInfo = $("#surah-info");
  const audio = $("#quran-audio");
  const qari = $("#qari-select");
  let surahs = [];
  let currentSurah = null;
  let activeAyah = null;
  let bookmarkOnly = false;
  let tafsirRequest = 0;

  async function getJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (payload.code !== 200 || !payload.data) throw new Error(payload.status || "ناسم ځواب");
    return payload.data;
  }

  function setStatus(message, loading = false, isError = false) {
    status.replaceChildren();
    if (loading) {
      const spinner = document.createElement("span");
      spinner.className = "spinner";
      spinner.setAttribute("aria-hidden", "true");
      status.append(spinner);
    }
    status.append(document.createTextNode(message));
    status.classList.toggle("error", isError);
  }

  function renderSurahInfo(surah) {
    surahInfo.hidden = false;
    surahInfo.replaceChildren();
    const name = document.createElement("h3");
    name.textContent = surah.name;
    const details = document.createElement("p");
    details.textContent = `${surah.englishName} · ${surah.numberOfAyahs} آیتونه · ${surah.revelationType === "Meccan" ? "مکي" : "مدني"}`;
    surahInfo.append(name, details);
  }

  function selectAyah(ayah) {
    activeAyah = ayah;
    currentSurah = surahs[ayah.surahNumber - 1] || currentSurah;
    if (currentSurah) select.value = String(currentSurah.number);
    document.querySelectorAll(".ayah-card.selected").forEach(card => card.classList.remove("selected"));
    document.getElementById(`ayah-${ayah.number}`)?.classList.add("selected");
    window.dispatchEvent(new CustomEvent("noor:ayah-selected", { detail: ayah }));
  }

  async function showTafsir(ayah) {
    selectAyah(ayah);
    window.App.setActiveTab("tafsir");
    const localStatus = $("#tafsir-status");
    const content = $("#tafsir-content");
    content.hidden = true;
    localStatus.textContent = "د تفسیر متن ښکته کېږي…";
    const requestId = ++tafsirRequest;
    try {
      const data = await getJson(`${API}/ayah/${ayah.number}/ar.jalalayn`);
      if (requestId !== tafsirRequest) return;
      const title = document.createElement("h3");
      title.textContent = `${currentSurah.name} — آیت ${ayah.numberInSurah}`;
      const arabic = document.createElement("p");
      arabic.className = "ayah-arabic";
      arabic.lang = "ar";
      arabic.textContent = ayah.text;
      const explanation = document.createElement("p");
      explanation.lang = "ar";
      explanation.dir = "rtl";
      explanation.textContent = data.text;
      content.replaceChildren(title, arabic, explanation);
      content.hidden = false;
      localStatus.textContent = "تفسیر جلالین (عربي).";
    } catch (error) {
      console.error("Tafsir request failed:", error);
      if (requestId === tafsirRequest) localStatus.textContent = "تفسیر اوس نه ښکاري. د انټرنېټ اړیکه وګورئ او بیا هڅه وکړئ.";
    }
  }

  async function loadSurahs() {
    setStatus("د قرآن عربي متن او پښتو ژباړه ښکته کېږي…", true);
    try {
      const [arabic, pashto] = await Promise.all([
        getJson(`${API}/quran/quran-uthmani`),
        getJson(`${API}/quran/ps.abdulwali`)
      ]);
      if (arabic.surahs?.length !== 114 || pashto.surahs?.length !== 114) {
        throw new Error("د سورتونو معلومات بشپړ نه دي");
      }
      surahs = arabic.surahs.map((surah, index) => ({
        ...surah,
        ayahs: surah.ayahs.map((ayah, ayahIndex) => ({
          ...ayah,
          translation: pashto.surahs[index]?.ayahs[ayahIndex]?.text || "",
          surahNumber: surah.number,
          surahName: surah.name
        }))
      }));
      select.replaceChildren();
      surahs.forEach(surah => {
        const option = document.createElement("option");
        option.value = String(surah.number);
        option.textContent = `${surah.number}. ${surah.name} — ${surah.englishName}`;
        select.append(option);
      });
      setStatus("قرآن کریم چمتو دی.");
      renderSurah(surahs[0]);
    } catch (error) {
      console.error("Quran data request failed:", error);
      setStatus("د قرآن معلومات ښکته نه شول. انټرنېټ وګورئ او پاڼه بیا تازه کړئ.", false, true);
      const retry = document.createElement("button");
      retry.className = "secondary-button";
      retry.type = "button";
      retry.textContent = "بیا هڅه";
      retry.addEventListener("click", loadSurahs, { once: true });
      status.append(retry);
    }
  }

  function renderSurah(surah) {
    currentSurah = surah;
    bookmarkOnly = false;
    $("#bookmark-filter").setAttribute("aria-pressed", "false");
    $("#bookmark-filter").textContent = "★ نښې لیدل";
    renderSurahInfo(surah);
    renderAyahs(surah.ayahs);
    select.value = String(surah.number);
  }

  function renderAyahs(ayahs) {
    list.replaceChildren();
    if (!ayahs.length) {
      const empty = document.createElement("p");
      empty.className = "helper-text";
      empty.textContent = "تر اوسه مو کوم آیت په نښو کې نه دی ساتلی.";
      list.append(empty);
      return;
    }
    ayahs.forEach(ayah => {
      const card = document.createElement("article");
      card.className = "ayah-card";
      card.id = `ayah-${ayah.number}`;
      card.dataset.globalNumber = String(ayah.number);

      const arabic = document.createElement("p");
      arabic.className = "ayah-arabic";
      arabic.lang = "ar";
      arabic.dir = "rtl";
      arabic.textContent = ayah.text;

      const translation = document.createElement("p");
      translation.className = "ayah-translation";
      translation.lang = "ps";
      translation.textContent = ayah.translation || "ژباړه نه ده موندل شوې.";

      const tools = document.createElement("div");
      tools.className = "ayah-tools";
      const play = document.createElement("button");
      play.className = "small-button";
      play.type = "button";
      play.dataset.action = "play";
      play.textContent = "▶ تلاوت";
      const practice = document.createElement("button");
      practice.className = "small-button";
      practice.type = "button";
      practice.dataset.action = "practice";
      practice.textContent = "تمرین";
      const tafsir = document.createElement("button");
      tafsir.className = "small-button";
      tafsir.type = "button";
      tafsir.dataset.action = "tafsir";
      tafsir.textContent = "تفسیر";
      const bookmark = document.createElement("button");
      bookmark.className = "small-button bookmark-button";
      bookmark.type = "button";
      bookmark.dataset.action = "bookmark";
      bookmark.textContent = window.App.getBookmarks().includes(ayah.number) ? "★ نښه شوې" : "☆ نښه";
      const number = document.createElement("span");
      number.className = "ayah-number";
      number.textContent = `${ayah.surahName} · آیت ${ayah.numberInSurah}`;
      tools.append(play, practice, tafsir, bookmark, number);
      card.append(arabic, translation, tools);
      list.append(card);
    });
  }

  select.addEventListener("change", () => {
    const chosen = surahs[Number(select.value) - 1];
    if (chosen) renderSurah(chosen);
  });
  $("#bookmark-filter").addEventListener("click", event => {
    bookmarkOnly = !bookmarkOnly;
    const button = event.currentTarget;
    button.setAttribute("aria-pressed", String(bookmarkOnly));
    button.textContent = bookmarkOnly ? "قرآن ته ستنېدل" : "★ نښې لیدل";
    if (bookmarkOnly) {
      surahInfo.hidden = true;
      renderAyahs(surahs.flatMap(surah => surah.ayahs).filter(ayah => window.App.getBookmarks().includes(ayah.number)));
    } else if (currentSurah) {
      renderSurah(currentSurah);
    }
  });
  list.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const card = button.closest(".ayah-card");
    const ayah = surahs.flatMap(surah => surah.ayahs).find(item => item.number === Number(card?.dataset.globalNumber));
    if (!ayah) return;
    if (button.dataset.action === "play") {
      selectAyah(ayah);
      audio.src = `https://cdn.islamic.network/quran/audio/128/${encodeURIComponent(qari.value)}/${ayah.number}.mp3`;
      audio.play().catch(error => {
        console.error("Audio playback failed:", error);
        window.App.showToast("تلاوت نه چلېږي. انټرنېټ یا د غږ اجازه وګورئ.");
      });
    } else if (button.dataset.action === "practice") {
      selectAyah(ayah);
      window.App.setActiveTab("practice");
    } else if (button.dataset.action === "tafsir") {
      showTafsir(ayah);
    } else if (button.dataset.action === "bookmark") {
      const saved = window.App.toggleBookmark(ayah.number);
      button.textContent = saved ? "★ نښه شوې" : "☆ نښه";
      if (bookmarkOnly && !saved) card.remove();
    }
  });
  audio.addEventListener("play", () => {
    document.querySelectorAll(".ayah-card.playing").forEach(card => card.classList.remove("playing"));
    const card = activeAyah && document.getElementById(`ayah-${activeAyah.number}`);
    card?.classList.add("playing");
    card?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  audio.addEventListener("ended", () => {
    if (!activeAyah || !currentSurah) return;
    const index = currentSurah.ayahs.findIndex(item => item.number === activeAyah.number);
    const next = currentSurah.ayahs[index + 1];
    if (next) {
      activeAyah = next;
      selectAyah(next);
      audio.src = `https://cdn.islamic.network/quran/audio/128/${encodeURIComponent(qari.value)}/${next.number}.mp3`;
      audio.play().catch(error => {
        console.error("Next ayah playback failed:", error);
        window.App.showToast("بل آیت په اتومات ډول نه چلېږي.");
      });
    }
  });

  window.addEventListener("noor:ayah-selected", event => {
    const ayah = event.detail;
    $("#practice-target").textContent = ayah.text;
    $("#practice-target").dataset.text = ayah.text;
    $("#practice-target").dataset.reference = `${currentSurah?.name || ""} ${ayah.numberInSurah}`;
    $("#practice-status").textContent = "آیت د تمرین لپاره وټاکل شو.";
  });
  loadSurahs();
})();
