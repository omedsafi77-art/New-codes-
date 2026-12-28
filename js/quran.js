(() => {
  "use strict";

  const ALCLOUD = "https://api.alquran.cloud/v1";
  const QURAN_COM = "https://api.quran.com/api/v4";
  const QURANENC = "https://quranenc.com/api/v1";
  const $ = selector => document.querySelector(selector);
  const select = $("#surah-select");
  const list = $("#ayah-list");
  const status = $("#quran-status");
  const surahInfo = $("#surah-info");
  const audio = $("#quran-audio");
  const qari = $("#qari-select");
  const wordMode = $("#word-mode");
  const tajweedMode = $("#tajweed-mode");
  const manager = $("#offline-manager");
  const progress = $("#offline-progress");
  const offlineStatus = $("#offline-status");
  let surahs = [];
  let currentSurah = null;
  let activeAyah = null;
  let bookmarkOnly = false;
  let tafsirRequest = 0;
  let wordTranslationIdPromise;
  let downloadController;
  const tafsirLoaded = new Set();
  const tafsirInflight = new Map();
  const tafsirMemory = new Map();

  async function fetchJson(url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  function tajweedClass(classNames) {
    const value = classNames.toLowerCase();
    if (/idgham/.test(value)) return "tajweed-idgham";
    if (/iqlab/.test(value)) return "tajweed-iqlab";
    if (/ghunnah/.test(value)) return "tajweed-ghunnah";
    if (/qalqalah/.test(value)) return "tajweed-qalqalah";
    if (/madd|madda/.test(value)) return "tajweed-madd";
    if (/ikhfa/.test(value)) return "tajweed-ikhfa";
    if (/silent|slnt|ham_wasl|laam_shamsiyah/.test(value)) return "tajweed-silent";
    return "";
  }

  function appendTajweed(container, markup) {
    const parsed = new DOMParser().parseFromString(`<div>${markup}</div>`, "text/html");
    const source = parsed.body.firstElementChild;
    if (!source) {
      container.textContent = markup;
      return;
    }
    const copyNodes = (from, to) => {
      from.childNodes.forEach(node => {
        if (node.nodeType === Node.TEXT_NODE) {
          to.append(document.createTextNode(node.nodeValue || ""));
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          const ruleClass = node.tagName.toLowerCase() === "tajweed"
            ? tajweedClass(node.getAttribute("class") || "")
            : "";
          if (!ruleClass) copyNodes(node, to);
          else {
            const span = document.createElement("span");
            span.className = `tajweed-mark ${ruleClass}`;
            span.title = tajweedRuleName(ruleClass);
            copyNodes(node, span);
            to.append(span);
          }
        }
      });
    };
    copyNodes(source, container);
  }

  function tajweedRuleName(ruleClass) {
    const labels = {
      "tajweed-ghunnah": "غنّه",
      "tajweed-qalqalah": "قلقله",
      "tajweed-madd": "مد",
      "tajweed-ikhfa": "اخفاء، ادغام یا اقلاب",
      "tajweed-idgham": "ادغام",
      "tajweed-iqlab": "اقلاب",
      "tajweed-silent": "د وصل/سکون نښه"
    };
    return labels[ruleClass] || "د تجوید نښه";
  }

  async function getAlQuranData(url, signal) {
    const payload = await fetchJson(url, signal);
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

  function setOfflineStatus(message, error = false) {
    offlineStatus.textContent = message;
    offlineStatus.classList.toggle("error", error);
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

  function appendWordByWord(container, words) {
    const wordList = document.createElement("div");
    wordList.className = "word-by-word";
    wordList.setAttribute("aria-label", "د آیت کلمه په کلمه ژباړه");
    words.forEach(word => {
      if (!word.text) return;
      const unit = document.createElement("span");
      unit.className = "word-unit";
      const arabic = document.createElement("span");
      arabic.className = "word-arabic";
      arabic.lang = "ar";
      arabic.textContent = word.text;
      const meaning = document.createElement("span");
      meaning.className = "word-meaning";
      meaning.lang = "ps";
      meaning.textContent = word.translation || "—";
      unit.append(arabic, meaning);
      wordList.append(unit);
    });
    container.append(wordList);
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
      if (tajweedMode.checked && ayah.tajweedText) appendTajweed(arabic, ayah.tajweedText);
      else arabic.textContent = ayah.text;

      const translation = document.createElement("p");
      translation.className = "ayah-translation";
      translation.lang = "ps";
      translation.textContent = ayah.translation || "د پښتو ژباړه نه ده موندل شوې.";

      card.append(arabic);
      if (wordMode.checked) {
        if (Array.isArray(ayah.words) && ayah.words.length) appendWordByWord(card, ayah.words);
        else {
          const wordsPending = document.createElement("p");
          wordsPending.className = "word-status";
          wordsPending.textContent = "د کلمو معناوې د انټرنېټ له لارې ښکته کېږي…";
          card.append(wordsPending);
        }
      }
      card.append(translation);

      const tafsir = document.createElement("details");
      tafsir.className = "tafsir-accordion";
      const summary = document.createElement("summary");
      summary.textContent = "تفسیر (Tafsir)";
      const tafsirContent = document.createElement("div");
      tafsirContent.className = "tafsir-body";
      tafsirContent.textContent = "د تفسیر لوستلو لپاره پر دې کرښه کلیک وکړئ.";
      tafsir.append(summary, tafsirContent);
      tafsir.addEventListener("toggle", () => {
        if (tafsir.open && tafsir.dataset.loaded !== "true") {
          tafsir.dataset.loaded = "true";
          loadTafsir(ayah, tafsirContent).catch(error => {
            console.error("Tafsir could not be loaded:", error);
            tafsir.dataset.loaded = "false";
            tafsirContent.textContent = "تفسیر اوس نه ښکاري. اړیکه وګورئ او بیا هڅه وکړئ.";
          });
        }
      });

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
      const bookmark = document.createElement("button");
      bookmark.className = "small-button bookmark-button";
      bookmark.type = "button";
      bookmark.dataset.action = "bookmark";
      bookmark.textContent = window.App.getBookmarks().includes(ayah.number) ? "★ نښه شوې" : "☆ نښه";
      const number = document.createElement("span");
      number.className = "ayah-number";
      number.textContent = `${ayah.surahName} · آیت ${ayah.numberInSurah}`;
      const coach = document.createElement("button");
      coach.className = "small-button";
      coach.type = "button";
      coach.dataset.action = "coach";
      coach.textContent = "🎙 اصلاح";
      coach.setAttribute("aria-label", `د آیت ${ayah.numberInSurah} قدم په قدم تلاوت پیل کړئ`);
      tools.append(play, practice, coach, bookmark, number);
      const coachSlot = document.createElement("div");
      coachSlot.className = "recitation-coach-slot";
      coachSlot.hidden = true;
      card.append(tafsir, tools, coachSlot);
      list.append(card);
    });
  }

  function selectAyah(ayah) {
    activeAyah = ayah;
    currentSurah = surahs[ayah.surahNumber - 1] || currentSurah;
    if (currentSurah) select.value = String(currentSurah.number);
    document.querySelectorAll(".ayah-card.selected").forEach(card => card.classList.remove("selected"));
    document.getElementById(`ayah-${ayah.number}`)?.classList.add("selected");
    window.dispatchEvent(new CustomEvent("noor:ayah-selected", { detail: ayah }));
  }

  function cleanText(value) {
    if (typeof value !== "string") return "";
    const parsed = new DOMParser().parseFromString(value, "text/html");
    return (parsed.body.textContent || "").trim();
  }

  function getQuranEncRows(payload) {
    const rows = payload?.result || payload?.data?.result || payload?.tafsir || payload?.data?.tafsir || [];
    if (Array.isArray(rows)) return rows;
    if (rows && typeof rows === "object") return Object.values(rows);
    return [];
  }

  function normalizeTafsirRows(rows, source, type) {
    const entries = {};
    for (const row of rows) {
      const ayah = Number(row.aya ?? row.ayah ?? row.verse_number ?? row.number);
      if (!Number.isInteger(ayah) || ayah < 1) continue;
      const tafsirText = cleanText(row.tafsir?.text || row.tafsir || "");
      const translationText = cleanText(row.translation?.text || row.translation || "");
      const notes = cleanText(row.footnotes || row.footnote || "");
      const items = [];
      if (tafsirText) items.push({ source, kind: type === "tafsir" ? "tafsir" : "commentary", language: "ps", text: tafsirText });
      if (translationText && translationText !== tafsirText) {
        items.push({ source, kind: type === "tafsir" ? "tafsir" : "translation", language: "ps", text: translationText });
      }
      if (notes) items.push({ source, kind: "footnotes", language: "ps", text: notes });
      if (items.length) entries[ayah] = [...(entries[ayah] || []), ...items];
    }
    return entries;
  }

  async function fetchQuranEncSource(surahNumber, source, signal) {
    let lastError;
    for (const path of source.paths) {
      try {
        const payload = await fetchJson(`${QURANENC}/${path}/${source.key}/${surahNumber}`, signal);
        const rows = getQuranEncRows(payload);
        const entries = normalizeTafsirRows(rows, source.label, source.type);
        if (Object.keys(entries).length) return entries;
      } catch (error) {
        lastError = error;
        if (error.name === "AbortError") throw error;
      }
    }
    if (lastError) throw lastError;
    return {};
  }

  const PASHTO_SOURCES = [
    { key: "pashto_mokhtasar", paths: ["tafsir/sura", "translation/sura"], label: "QuranEnc — پښتو تفسیر المختصر", type: "tafsir" },
    { key: "pashto_rwwad", paths: ["translation/sura"], label: "QuranEnc — پښتو (رُوّاد)", type: "translation" },
    { key: "pashto_zakaria", paths: ["translation/sura"], label: "QuranEnc — پښتو (زکریا)", type: "translation" }
  ];

  async function fetchPashtoTafsir(surahNumber, signal) {
    if (tafsirInflight.has(surahNumber)) return tafsirInflight.get(surahNumber);
    const work = (async () => {
      const byAyah = {};
      let sourceCount = 0;
      for (const source of PASHTO_SOURCES) {
        try {
          const entries = await fetchQuranEncSource(surahNumber, source, signal);
          Object.entries(entries).forEach(([ayah, items]) => {
            byAyah[ayah] = [...(byAyah[ayah] || []), ...items];
          });
          if (Object.keys(entries).length) sourceCount++;
        } catch (error) {
          if (error.name === "AbortError") throw error;
          console.warn(`QuranEnc source unavailable (${source.key}):`, error);
        }
      }
      if (Object.keys(byAyah).length) {
        tafsirLoaded.add(surahNumber);
        tafsirMemory.set(surahNumber, byAyah);
        try {
          await window.OfflineStore.putTafsirForSurah(surahNumber, byAyah);
        } catch (error) {
          console.error("Pashto Tafsir could not be saved for offline use:", error);
          window.App.showToast("تفسیر ښکاره کېږي، خو په وسیله کې خوندي نه شو.");
        }
        return { byAyah, sourceCount };
      }
      return { byAyah: {}, sourceCount: 0 };
    })();
    tafsirInflight.set(surahNumber, work);
    try {
      return await work;
    } finally {
      tafsirInflight.delete(surahNumber);
    }
  }

  async function getAlQuranTafsir(signal) {
    try {
      const cached = await window.OfflineStore.getLibrary("arabic-tafsir");
      if (cached?.length === 114) return cached;
    } catch (error) {
      console.warn("Offline Tafsir cache could not be read:", error);
    }
    const data = await getAlQuranData(`${ALCLOUD}/quran/ar.jalalayn`, signal);
    if (data.surahs?.length !== 114) throw new Error("د جلالین معلومات بشپړ نه دي.");
    try {
      await window.OfflineStore.putLibrary("arabic-tafsir", data.surahs);
    } catch (error) {
      console.error("Arabic Tafsir could not be saved for offline use:", error);
    }
    return data.surahs;
  }

  async function getTafsirEntries(surahNumber, ayahNumber) {
    let stored;
    try {
      stored = await window.OfflineStore.getTafsir(surahNumber, ayahNumber);
    } catch (error) {
      console.warn("Offline Tafsir could not be read:", error);
    }
    const memoryEntries = tafsirMemory.get(surahNumber)?.[ayahNumber] || [];
    if (memoryEntries.some(item => item.language === "ps")) return memoryEntries;
    if (stored?.entries?.some(item => item.language === "ps")) return stored.entries;
    if (navigator.onLine && !tafsirLoaded.has(surahNumber)) {
      await fetchPashtoTafsir(surahNumber);
      let refreshed;
      try {
        refreshed = await window.OfflineStore.getTafsir(surahNumber, ayahNumber);
      } catch (error) {
        console.warn("Refreshed Tafsir could not be read from offline storage:", error);
      }
      const memoryRefreshed = tafsirMemory.get(surahNumber)?.[ayahNumber];
      if (memoryRefreshed?.length) return memoryRefreshed;
      if (refreshed?.entries?.length) return refreshed.entries;
    }
    if (memoryEntries.length) return memoryEntries;
    if (stored?.entries?.length) return stored.entries;
    try {
      const tafsir = await getAlQuranTafsir();
      const text = tafsir[surahNumber - 1]?.ayahs?.[ayahNumber - 1]?.text;
      if (text) return [{ source: "AlQuran Cloud — Tafsir al-Jalalayn", kind: "tafsir", language: "ar", text }];
    } catch (error) {
      console.warn("Arabic Tafsir fallback unavailable:", error);
    }
    return [];
  }

  async function loadTafsir(ayah, container) {
    container.replaceChildren();
    container.classList.add("loading");
    const surahNumber = ayah.surahNumber;
    try {
      const entries = await getTafsirEntries(surahNumber, ayah.numberInSurah);
      container.classList.remove("loading");
      if (!entries.length) {
        container.textContent = navigator.onLine
          ? "د دې آیت پښتو تفسیر اوس له سرچینې نه ترلاسه کېږي. وروسته بیا هڅه وکړئ."
          : "دا تفسیر مخکې نه دی ښکته شوی. د انټرنېټ له ترلاسه کېدو وروسته یې آفلاین خوندي کړئ.";
        return;
      }
      entries.forEach(entry => {
        const section = document.createElement("section");
        section.className = `tafsir-source${entry.language === "ar" ? " tafsir-arabic" : ""}`;
        const heading = document.createElement("h4");
        heading.textContent = entry.source;
        const text = document.createElement("p");
        text.lang = entry.language || "ps";
        text.dir = "rtl";
        text.textContent = entry.text;
        section.append(heading, text);
        container.append(section);
      });
    } catch (error) {
      container.classList.remove("loading");
      throw error;
    }
  }

  async function getPashtoTranslationId(signal) {
    if (!wordTranslationIdPromise) {
      wordTranslationIdPromise = fetchJson(`${QURAN_COM}/resources/translations?language=ps`, signal)
        .then(payload => {
          const translations = payload.translations || [];
          const match = translations.find(item => /abdul.?wali/i.test(`${item.name || ""} ${item.author_name || ""}`))
            || translations.find(item => /pashto/i.test(`${item.language_name || ""} ${item.language || ""}`));
          if (!match?.id) throw new Error("د قرآن.کام پښتو ژباړې پېژندپاڼه ونه موندل شوه.");
          return match.id;
        })
        .catch(error => {
          wordTranslationIdPromise = null;
          throw error;
        });
    }
    return wordTranslationIdPromise;
  }

  function parseWords(payload) {
    const result = {};
    (payload.verses || []).forEach(verse => {
      const verseNumber = Number(String(verse.verse_key || "").split(":")[1] || verse.verse_number);
      if (!Number.isInteger(verseNumber)) return;
      const words = (verse.words || [])
        .filter(word => word.char_type_name === "word" && (word.text_uthmani || word.text))
        .map(word => ({
          text: word.text_uthmani || word.text,
            translation: cleanText(word.translation?.text || word.translation || ""),
            audioUrl: word.audio_url || ""
        }));
      if (words.length) result[verseNumber] = words;
    });
    return result;
  }

  async function fetchWordByWord(surahNumber, signal, useCache = true) {
    const surah = surahs[surahNumber - 1];
    if (useCache && surah?.ayahs?.every(ayah => Array.isArray(ayah.words) && ayah.words.length)) return surah;
    const translationId = await getPashtoTranslationId(signal);
    const params = new URLSearchParams({
      words: "true",
      word_fields: "text_uthmani,translation",
      translation_fields: "text",
      translations: String(translationId),
      language: "ps",
      per_page: "300"
    });
    const payload = await fetchJson(`${QURAN_COM}/verses/by_chapter/${surahNumber}?${params}`, signal);
    const wordsByAyah = parseWords(payload);
    if (!Object.keys(wordsByAyah).length) throw new Error("د دې سورت کلمه په کلمه معلومات ونه موندل شول.");
    surah.ayahs = surah.ayahs.map(ayah => ({
      ...ayah,
      words: wordsByAyah[ayah.numberInSurah] || []
    }));
    try {
      await window.OfflineStore.putSurah(surah);
    } catch (error) {
      console.error("Word-by-word data could not be saved for offline use:", error);
      window.App.showToast("کلمه‌په‌کلمه معنا ښکاره کېږي، خو آفلاین خوندي نه شوه.");
    }
    return surah;
  }

  async function fetchTajweed(surahNumber, signal, useCache = true) {
    const surah = surahs[surahNumber - 1];
    if (useCache && surah?.ayahs?.every(ayah => Boolean(ayah.tajweedText))) return surah;
    const data = await getAlQuranData(`${ALCLOUD}/surah/${surahNumber}/quran-tajweed`, signal);
    if (!Array.isArray(data.ayahs) || data.ayahs.length !== surah.ayahs.length) {
      throw new Error("د رنګین تجوید متن بشپړ نه دی.");
    }
    surah.ayahs = surah.ayahs.map((ayah, index) => ({
      ...ayah,
      tajweedText: data.ayahs[index]?.text || ""
    }));
    try {
      await window.OfflineStore.putSurah(surah);
    } catch (error) {
      console.error("Tajweed text could not be saved for offline use:", error);
      window.App.showToast("تجوید ښکاره کېږي، خو آفلاین خوندي نه شو.");
    }
    return surah;
  }

  async function refreshQuran() {
    const previous = new Map(surahs.map(surah => [surah.number, surah]));
    const [arabic, pashto] = await Promise.all([
      getAlQuranData(`${ALCLOUD}/quran/quran-uthmani`),
      getAlQuranData(`${ALCLOUD}/quran/ps.abdulwali`)
    ]);
    if (arabic.surahs?.length !== 114 || pashto.surahs?.length !== 114) {
      throw new Error("د سورتونو معلومات بشپړ نه دي.");
    }
    const fresh = arabic.surahs.map((surah, index) => ({
      ...surah,
      ayahs: surah.ayahs.map((ayah, ayahIndex) => ({
        ...ayah,
        numberInSurah: ayah.numberInSurah || ayahIndex + 1,
        surahNumber: surah.number,
        surahName: surah.name,
        translation: pashto.surahs[index]?.ayahs[ayahIndex]?.text || "",
        words: previous.get(surah.number)?.ayahs[ayahIndex]?.words || [],
        tajweedText: previous.get(surah.number)?.ayahs[ayahIndex]?.tajweedText || ""
      }))
    }));
    surahs = fresh;
    try {
      await Promise.all(fresh.map(surah => window.OfflineStore.putSurah(surah)));
    } catch (error) {
      console.error("Quran could not be saved for offline use:", error);
      window.App.showToast("قرآن ښکاره کېږي، خو د آفلاین زېرمه ناکامه شوه.");
    }
    return fresh;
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

  async function loadSurahs() {
    setStatus("د قرآن عربي متن او پښتو ژباړه ښکته کېږي…", true);
    try {
      await window.OfflineStore.open();
      const cached = await window.OfflineStore.getAllSurahs();
      if (cached.length === 114) {
        surahs = cached.sort((a, b) => a.number - b.number);
        select.replaceChildren();
        fillSurahSelect();
        setStatus("د قرآن او پښتو ژباړې آفلاین زېرمه چمتو ده.");
        renderSurah(surahs[0]);
      }
    } catch (error) {
      console.error("IndexedDB could not be read:", error);
    }

    if (!navigator.onLine) {
      if (!surahs.length) setStatus("آفلاین یاست او د قرآن سورتونه لا نه دي ښکته شوي.", false, true);
      return;
    }
    try {
      setStatus(surahs.length ? "د قرآن معلومات تازه کېږي…" : "د قرآن عربي متن او پښتو ژباړه ښکته کېږي…", !surahs.length);
      await refreshQuran();
      fillSurahSelect();
      setStatus("قرآن کریم او د عبد الولي پښتو ژباړه چمتو ده.");
      renderSurah(surahs.find(item => item.number === Number(select.value)) || surahs[0]);
      const selectedSurah = currentSurah;
      const aids = [];
      if (wordMode.checked) aids.push(fetchWordByWord(selectedSurah.number));
      if (tajweedMode.checked) aids.push(fetchTajweed(selectedSurah.number));
      if (aids.length) {
        await Promise.all(aids);
        renderAyahs(currentSurah.ayahs);
      }
    } catch (error) {
      console.error("Quran data request failed:", error);
      if (surahs.length) setStatus("اوس د خوندي شوو معلوماتو له لارې لوستل کېږي؛ تازه کول ناکام شول.");
      else setStatus("د قرآن معلومات ښکته نه شول. انټرنېټ وګورئ او پاڼه بیا تازه کړئ.", false, true);
      const retry = document.createElement("button");
      retry.className = "secondary-button";
      retry.type = "button";
      retry.textContent = "بیا هڅه";
      retry.addEventListener("click", loadSurahs, { once: true });
      status.append(retry);
    }
  }

  function fillSurahSelect() {
    const selected = select.value;
    select.replaceChildren();
    surahs.forEach(surah => {
      const option = document.createElement("option");
      option.value = String(surah.number);
      option.textContent = `${surah.number}. ${surah.name} — ${surah.englishName}`;
      select.append(option);
    });
    if (selected && surahs[Number(selected) - 1]) select.value = selected;
  }

  async function updateOfflineSummary() {
    try {
      const summary = await window.OfflineStore.getSummary();
      $("#offline-summary").textContent = `${summary.surahs}/114 سورتونه · ${summary.wordSurahs}/114 کلمه‌په‌کلمه · ${summary.tajweedSurahs}/114 تجوید · ${summary.tafsirAyahs} آیتونه تفسیر`;
    } catch (error) {
      console.error("Offline summary failed:", error);
      $("#offline-summary").textContent = "د آفلاین زېرمتون لوستل ناکام شول.";
    }
  }

  async function downloadOfflineContent() {
    if (downloadController) return;
    downloadController = new AbortController();
    const { signal } = downloadController;
    const button = $("#offline-download");
    button.disabled = true;
    $("#offline-cancel").hidden = false;
    progress.hidden = false;
    progress.value = 0;
    const stepsPerSurah = 3;
    const total = 114 * stepsPerSurah + 1;
    let completed = 0;
    let tajweedFailures = 0;
    let wordFailures = 0;
    let tafsirFailures = 0;
    try {
      if (!surahs.length && !navigator.onLine) throw new Error("د بشپړ ډاونلوډ لپاره لومړی د انټرنېټ اړیکه اړینه ده.");
      if (surahs.length !== 114 && navigator.onLine) await refreshQuran();
      if (surahs.length !== 114) throw new Error("د قرآن ټول ۱۱۴ سورتونه چمتو نه دي.");
      const libraryResponse = await fetch("./data/islamic-data.json", { signal });
      if (!libraryResponse.ok) throw new Error(`د حدیثونو فایل ښکته نه شو (HTTP ${libraryResponse.status}).`);
      const library = await libraryResponse.json();
      await Promise.all([
        window.OfflineStore.putLibrary("hadiths", library.hadiths),
        window.OfflineStore.putLibrary("duas", library.duas),
        window.OfflineStore.putLibrary("hadith-categories", library.hadithCategories),
        window.OfflineStore.putLibrary("dua-categories", library.duaCategories)
      ]);
      completed++;
      progress.value = Math.round((completed / total) * 100);

      for (const surah of surahs) {
        if (signal.aborted) break;
        try {
          if (!surah.ayahs.every(ayah => Boolean(ayah.tajweedText))) {
            await fetchTajweed(surah.number, signal, false);
          }
        } catch (error) {
          if (error.name === "AbortError") throw error;
          tajweedFailures++;
          console.warn(`Tajweed data unavailable for surah ${surah.number}:`, error);
        }
        completed++;
        progress.value = Math.round((completed / total) * 100);
        setOfflineStatus(`د تجوید متن: سورت ${surah.number}/114 — ${progress.value}٪`);

        try {
          if (!surah.ayahs.every(ayah => ayah.words?.length)) {
            await fetchWordByWord(surah.number, signal, false);
          }
        } catch (error) {
          if (error.name === "AbortError") throw error;
          wordFailures++;
          console.warn(`Word translations unavailable for surah ${surah.number}:`, error);
        }
        completed++;
        progress.value = Math.round((completed / total) * 100);
        setOfflineStatus(`د کلمو معناوې: سورت ${surah.number}/114 — ${progress.value}٪`);

        try {
          const stored = await window.OfflineStore.getTafsirForSurah(surah.number);
          const complete = stored.length >= surah.numberOfAyahs
            && stored.every(record => record.entries?.some(item => item.language === "ps"));
          if (!complete) {
            const result = await fetchPashtoTafsir(surah.number, signal);
            if (!Object.keys(result.byAyah).length) tafsirFailures++;
          }
        } catch (error) {
          if (error.name === "AbortError") throw error;
          tafsirFailures++;
          console.warn(`Pashto Tafsir unavailable for surah ${surah.number}:`, error);
        }
        completed++;
        progress.value = Math.round((completed / total) * 100);
        setOfflineStatus(`پښتو تفسیر: سورت ${surah.number}/114 — ${progress.value}٪`);
      }

      if (!signal.aborted) {
        try {
          await getAlQuranTafsir(signal);
        } catch (error) {
          console.warn("Arabic Tafsir fallback could not be downloaded:", error);
        }
      }
      if (signal.aborted) {
        setOfflineStatus("ډاونلوډ لغوه شو؛ تر دې ځایه خوندي شوي معلومات پاتې دي.");
      } else if (tajweedFailures || wordFailures || tafsirFailures) {
        setOfflineStatus(`ډاونلوډ پای ته ورسېد؛ د تجوید ${tajweedFailures}، د کلمو ${wordFailures} او د تفسیر ${tafsirFailures} سورتونه له سرچینو ترلاسه نه شول. بیا هڅه وکړئ.`, true);
      } else {
        progress.value = 100;
        setOfflineStatus("بشپړ قرآن، رنګین تجوید، پښتو ژباړه، کلمه‌په‌کلمه معناوې، پښتو تفسیر او حدیثونه آفلاین خوندي شول.");
      }
    } catch (error) {
      if (error.name === "AbortError") setOfflineStatus("ډاونلوډ لغوه شو؛ تر دې ځایه خوندي شوي معلومات پاتې دي.");
      else {
        console.error("Offline download failed:", error);
        setOfflineStatus(error.message || "آفلاین ډاونلوډ ناکام شو.", true);
      }
    } finally {
      downloadController = null;
      button.disabled = false;
      $("#offline-cancel").hidden = true;
      await updateOfflineSummary();
    }
  }

  select.addEventListener("change", async () => {
    const chosen = surahs[Number(select.value) - 1];
    if (chosen) {
      renderSurah(chosen);
    const tasks = [];
    if (wordMode.checked) tasks.push(fetchWordByWord(chosen.number));
    if (tajweedMode.checked) tasks.push(fetchTajweed(chosen.number));
    if (tasks.length) {
        try {
        await Promise.all(tasks);
          if (currentSurah?.number === chosen.number) renderAyahs(currentSurah.ayahs);
        } catch (error) {
        console.error("Surah reading aids unavailable:", error);
        setStatus("ځینې کلمه‌په‌کلمه یا تجوید معلومات ښکته نه شول؛ عربي او پښتو آیتونه لا هم ښکاري.", false, true);
        }
      }
    }
  });

  wordMode.checked = window.App.storage.read("noor-word-mode", "false") === "true";
  wordMode.addEventListener("change", async () => {
    window.App.storage.write("noor-word-mode", String(wordMode.checked));
    if (!currentSurah) return;
    if (wordMode.checked) {
      setStatus("د آیتونو کلمه په کلمه معنا ښکته کېږي…", true);
      try {
        await fetchWordByWord(currentSurah.number);
        renderAyahs(currentSurah.ayahs);
        setStatus("کلمه په کلمه ژباړه چمتو ده.");
      } catch (error) {
        console.error("Word-by-word fetch failed:", error);
        renderAyahs(currentSurah.ayahs);
        setStatus("د کلمو ژباړه اوس نه ښکاري؛ پښتو آیتي ژباړه موجوده ده.", false, true);
      }
    } else {
      renderAyahs(currentSurah.ayahs);
    }
  });

  tajweedMode.checked = window.App.storage.read("noor-tajweed-mode", "false") === "true";
  tajweedMode.addEventListener("change", async () => {
    window.App.storage.write("noor-tajweed-mode", String(tajweedMode.checked));
    if (!currentSurah) return;
    if (!tajweedMode.checked) {
      renderAyahs(currentSurah.ayahs);
      return;
    }
    setStatus("د تجوید رنګین متن ښکته کېږي…", true);
    try {
      await fetchTajweed(currentSurah.number);
      renderAyahs(currentSurah.ayahs);
      setStatus("د تجوید نښې د قرآن متن ته ورزیاتې شوې.");
    } catch (error) {
      console.error("Tajweed edition could not be loaded:", error);
      renderAyahs(currentSurah.ayahs);
      setStatus("د رنګین تجوید معلومات اوس نه ښکاري؛ عادي متن لا هم چمتو دی.", false, true);
    }
  });

  $("#offline-manager-toggle").addEventListener("click", event => {
    const open = manager.hidden;
    manager.hidden = !open;
    event.currentTarget.setAttribute("aria-expanded", String(open));
    if (open) updateOfflineSummary();
  });
  $("#offline-download").addEventListener("click", downloadOfflineContent);
  $("#offline-cancel").addEventListener("click", () => downloadController?.abort());

  $("#bookmark-filter").addEventListener("click", event => {
    bookmarkOnly = !bookmarkOnly;
    const button = event.currentTarget;
    button.setAttribute("aria-pressed", String(bookmarkOnly));
    button.textContent = bookmarkOnly ? "قرآن ته ستنېدل" : "★ نښې لیدل";
    if (bookmarkOnly) {
      surahInfo.hidden = true;
      renderAyahs(surahs.flatMap(surah => surah.ayahs).filter(ayah => window.App.getBookmarks().includes(ayah.number)));
    } else if (currentSurah) renderSurah(currentSurah);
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
    } else if (button.dataset.action === "coach") {
      selectAyah(ayah);
      window.dispatchEvent(new CustomEvent("noor:start-coach", {
        detail: { ayah, surface: "reader" }
      }));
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
    if (!next) return;
    selectAyah(next);
    audio.src = `https://cdn.islamic.network/quran/audio/128/${encodeURIComponent(qari.value)}/${next.number}.mp3`;
    audio.play().catch(error => {
      console.error("Next ayah playback failed:", error);
      window.App.showToast("بل آیت په اتومات ډول نه چلېږي.");
    });
  });

  window.addEventListener("noor:ayah-selected", event => {
    const ayah = event.detail;
    $("#practice-target").textContent = ayah.text;
    $("#practice-target").dataset.text = ayah.text;
    $("#practice-target").dataset.reference = `${currentSurah?.name || ""} ${ayah.numberInSurah}`;
    $("#practice-status").textContent = "آیت د تمرین لپاره وټاکل شو.";
  });

  window.addEventListener("noor:play-coach-audio", event => {
    const { ayah, audioUrl } = event.detail;
    if (audioUrl) {
      audio.src = audioUrl;
    } else {
      audio.src = `https://cdn.islamic.network/quran/audio/128/${encodeURIComponent(qari.value)}/${ayah.number}.mp3`;
      window.App.showToast("د قاري د ټول آیت تلاوت غږ چلېږي؛ کلمه په خپل سیاق کې واورئ.");
    }
    audio.play().catch(error => {
      console.error("Coach pronunciation audio failed:", error);
      window.App.showToast("د تلاوت غږ نه چلېږي؛ د انټرنېټ اړیکه وګورئ.");
    });
  });

  window.addEventListener("noor:coach-next-ayah", event => {
    const ayah = event.detail.ayah;
    const next = currentSurah?.ayahs.find(item => item.numberInSurah === ayah.numberInSurah + 1);
    if (!next) {
      window.App.showToast("د دې سورت وروستی آیت بشپړ شو.");
      return;
    }
    selectAyah(next);
    if (event.detail.surface === "reader") {
      document.getElementById(`ayah-${next.number}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      window.App.setActiveTab("practice");
    }
    window.dispatchEvent(new CustomEvent("noor:start-coach", {
      detail: { ayah: next, surface: event.detail.surface }
    }));
  });

  loadSurahs();
  updateOfflineSummary();
})();
