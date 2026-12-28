(() => {
  "use strict";
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const practiceTarget = document.getElementById("practice-target");
  const practiceWords = document.getElementById("practice-words");
  const practiceScore = document.getElementById("practice-score");
  const practiceStatus = document.getElementById("practice-status");
  const practiceFeedback = document.getElementById("practice-feedback");
  const startButton = document.getElementById("practice-start");
  const stopButton = document.getElementById("practice-stop");
  const nextButton = document.getElementById("practice-next");
  const DIACRITICS = /[\u064B-\u065F\u0670]/g;
  const CONFUSABLES = [
    { pair: ["ص", "س"], note: "ص مفخم/دروند توری دی، س نری/مرقق ادا کېږي." },
    { pair: ["ط", "ت"], note: "ط مفخم/دروند توری دی، ت نری/مرقق ادا کېږي." },
    { pair: ["ق", "ك"], note: "ق د ژبې له شا ادا کېږي، ك (کاف) له هغې وړاندې ادا کېږي." },
    { pair: ["ض", "د"], note: "ض د ژبې له اړخ ادا کېږي، د جلا مخرج لري؛ دواړه مه بدلوئ." },
    { pair: ["ظ", "ذ"], note: "ظ مفخم دی، ذ نری دی؛ د ژبې د څوکې ځای ته پام وکړئ." },
    { pair: ["ح", "ه"], note: "ح له منځني ستوني ادا کېږي، ه له ښکته ستوني؛ دواړه جلا وساتئ." },
    { pair: ["ع", "ء"], note: "ع د ستوني منځنی توری دی، ء همزه ده؛ د عین غږ مه پرېږدئ." }
  ];
  let recognition = null;
  let selectedAyah = null;
  let activeAyah = null;
  let expectedWords = [];
  let activeIndex = 0;
  let errorAt = -1;
  let lastError = null;
  let activeSurface = "practice";
  let activeNodes = null;
  let isRunning = false;
  let sessionId = 0;

  function normalizeArabic(value, keepDiacritics = false) {
    let normalized = value.toLocaleLowerCase().normalize("NFD");
    if (!keepDiacritics) normalized = normalized.replace(DIACRITICS, "");
    return normalized
      .replace(/[\u06D6-\u06ED\u0640\u06DD]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/ک/g, "ك")
      .replace(/[^\u0621-\u064A\s\u064B-\u065F\u0670]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function hasHarakat(word) {
    DIACRITICS.lastIndex = 0;
    const found = DIACRITICS.test(word);
    DIACRITICS.lastIndex = 0;
    return found;
  }

  function cleanAyahText(ayah) {
    const source = ayah.tajweedText || ayah.text || practiceTarget.dataset.text || "";
    const parsed = new DOMParser().parseFromString(`<div>${source}</div>`, "text/html");
    return parsed.body.firstElementChild?.textContent || source.replace(/<\/?tajweed[^>]*>/gi, "");
  }

  function ayahWords(ayah) {
    const quranComWords = ayah.words
      ?.filter(word => word.text && word.charType !== "end")
      .map(word => ({ text: word.text, audioUrl: word.audioUrl || "" }))
      .filter(word => normalizeArabic(word.text));
    if (quranComWords?.length) return quranComWords;
    return cleanAyahText(ayah)
      .split(/\s+/)
      .filter(word => normalizeArabic(word))
      .map(text => ({ text, audioUrl: "" }));
  }

  function pronunciationTip(expected, heard) {
    const target = Array.from(normalizeArabic(expected));
    const actual = Array.from(normalizeArabic(heard));
    for (let offset = -1; offset <= 1; offset++) {
      for (let index = 0; index < target.length; index++) {
        const other = index + offset;
        if (other < 0 || other >= actual.length || target[index] === actual[other]) continue;
        const pair = CONFUSABLES.find(item =>
          (item.pair[0] === target[index] && item.pair[1] === actual[other])
          || (item.pair[1] === target[index] && item.pair[0] === actual[other]));
        if (pair) return pair.note;
      }
    }
    return "د کلمې توري په ترتیب او له خپل مخرج څخه په دقت ادا کړئ.";
  }

  function buildNodes(surface, ayah) {
    if (surface === "reader") {
      document.querySelectorAll(".ayah-tools [data-action='coach']").forEach(button => {
        button.textContent = "🎙 اصلاح";
        button.setAttribute("aria-pressed", "false");
        button.classList.remove("active");
      });
      document.querySelectorAll(".recitation-coach-slot").forEach(slot => {
        slot.hidden = true;
        slot.replaceChildren();
      });
      const card = document.getElementById(`ayah-${ayah.number}`);
      const slot = card?.querySelector(".recitation-coach-slot");
      if (!slot) return null;
      const trigger = card.querySelector(".ayah-tools [data-action='coach']");
      slot.hidden = false;
      const status = document.createElement("p");
      status.className = "coach-status";
      const words = document.createElement("div");
      words.className = "coach-words";
      const feedback = document.createElement("div");
      feedback.className = "coach-feedback";
      const controls = document.createElement("div");
      controls.className = "coach-controls";
      const stop = document.createElement("button");
      stop.type = "button";
      stop.className = "secondary-button";
      stop.textContent = "درول";
      stop.addEventListener("click", stopCoach);
      const next = document.createElement("button");
      next.type = "button";
      next.className = "primary-button";
      next.textContent = "بل آیت";
      next.hidden = true;
      next.addEventListener("click", () => {
        window.dispatchEvent(new CustomEvent("noor:coach-next-ayah", {
          detail: { ayah: activeAyah, surface: activeSurface }
        }));
      });
      controls.append(stop, next);
      slot.append(status, words, feedback, controls);
      return { status, words, feedback, stop, next, trigger };
    }
    return {
      status: practiceStatus,
      words: practiceWords,
      feedback: practiceFeedback,
      stop: stopButton,
      next: nextButton
    };
  }

  function alertUser() {
    if ("vibrate" in navigator) navigator.vibrate(55);
    const AudioContextType = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextType) return;
    try {
      const context = new AudioContextType();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 520;
      gain.gain.setValueAtTime(0.07, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.1);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.1);
      oscillator.onended = () => context.close();
    } catch (error) {
      console.warn("Gentle recitation alert could not play:", error);
    }
  }

  function renderCoach() {
    if (!activeNodes) return;
    const { words, feedback, status, next, stop, trigger } = activeNodes;
    words.replaceChildren();
    expectedWords.forEach((word, index) => {
      const token = document.createElement("span");
      let state = "pending";
      if (index < activeIndex) state = "correct";
      else if (index === activeIndex) state = errorAt === index ? "missed" : "active";
      token.className = `practice-word coach-word ${state}`;
      token.textContent = word.text;
      words.append(token);
    });

    feedback.replaceChildren();
    if (lastError) {
      const message = document.createElement("p");
      message.className = "correction-message";
      message.textContent = `سمه کلمه: «${lastError.expected}» · پېژندل شوې کلمه: «${lastError.heard || "نه ده پېژندل شوې"}» — ${lastError.detail}`;
      const listen = document.createElement("button");
      listen.type = "button";
      listen.className = "small-button listen-correction";
      listen.textContent = "غږ واورئ (Listen to Correct Pronunciation)";
      listen.addEventListener("click", () => {
        window.dispatchEvent(new CustomEvent("noor:play-coach-audio", {
          detail: { ayah: activeAyah, audioUrl: lastError.word?.audioUrl || "" }
        }));
      });
      feedback.append(message, listen);
    } else if (activeIndex >= expectedWords.length) {
      const done = document.createElement("p");
      done.className = "coach-complete";
      done.textContent = "دا آیت د پېژندل شوو کلمو له مخې بشپړ شو. د بل آیت لپاره تڼۍ کېکاږئ.";
      feedback.append(done);
    } else if (activeIndex > 0) {
      const note = document.createElement("p");
      note.className = "coach-note";
      note.textContent = "ښه ده؛ بلې کلمې ته ځئ. دا د وینا پېژندنې پایله ده، نه د تجوید قطعي حکم.";
      feedback.append(note);
    } else {
      feedback.textContent = "پر روښانه کلمه تمرکز وکړئ او یوه کلمه په وار ووایئ.";
    }

    const percentage = expectedWords.length
      ? Math.round((activeIndex / expectedWords.length) * 100)
      : 0;
    if (activeSurface === "practice") practiceScore.textContent = `${percentage}٪`;
    if (next) {
      if (activeSurface === "practice") next.disabled = activeIndex < expectedWords.length;
      else next.hidden = activeIndex < expectedWords.length;
    }
    if (stop) stop.disabled = !isRunning;
    if (trigger) {
      trigger.textContent = isRunning ? "🎙 فعال" : "🎙 اصلاح";
      trigger.setAttribute("aria-pressed", String(isRunning));
      trigger.classList.toggle("active", isRunning);
    }
  }

  function stopCoach() {
    isRunning = false;
    sessionId++;
    const activeRecognition = recognition;
    recognition = null;
    if (activeRecognition) {
      activeRecognition.onend = null;
      try {
        activeRecognition.stop();
      } catch (error) {
        if (error.name !== "InvalidStateError") console.warn("Speech recognition stop failed:", error);
      }
    }
    if (activeNodes?.status) activeNodes.status.textContent = "تمرین ودرول شو؛ د اوسني کلمې له سره دوام ورکولی شئ.";
    renderCoach();
  }

  function finishCoach() {
    isRunning = false;
    const activeRecognition = recognition;
    recognition = null;
    if (activeRecognition) {
      activeRecognition.onend = null;
      try {
        activeRecognition.stop();
      } catch (error) {
        if (error.name !== "InvalidStateError") console.warn("Completed recognition stop failed:", error);
      }
    }
    if (activeNodes?.status) activeNodes.status.textContent = "آیت بشپړ شو. یوازې د پېژندل شوو کلمو لړۍ تایید شوه.";
    renderCoach();
  }

  function checkWord(expected, spoken) {
    if (normalizeArabic(expected) !== normalizeArabic(spoken)) return false;
    if (hasHarakat(expected) && hasHarakat(spoken)) {
      return normalizeArabic(expected, true) === normalizeArabic(spoken, true);
    }
    return true;
  }

  function acceptSpokenText(text) {
    const tokens = text.split(/\s+/).filter(token => normalizeArabic(token));
    for (const token of tokens) {
      if (activeIndex >= expectedWords.length) break;
      const expected = expectedWords[activeIndex];
      if (!checkWord(expected.text, token)) {
        lastError = {
          expected: expected.text,
          heard: token,
          detail: pronunciationTip(expected.text, token),
          word: expected
        };
        errorAt = activeIndex;
        alertUser();
        renderCoach();
        return;
      }
      const hasExpectedHarakat = hasHarakat(expected.text);
      const hasSpokenHarakat = hasHarakat(token);
      if (hasExpectedHarakat && !hasSpokenHarakat && activeSurface === "practice") {
        practiceFeedback.textContent = "دا کلمه پېژندل شوه؛ خو وینا پېژندنې حرکتونه نه دي ثبت کړي، نو حرکات نه شي ارزول کېدای.";
      }
      activeIndex++;
      errorAt = -1;
      lastError = null;
      renderCoach();
    }
    if (activeIndex === expectedWords.length) finishCoach();
  }

  function beginCoach(ayah, surface = "practice") {
    if (!ayah?.text && !practiceTarget.dataset.text) {
      window.App.showToast("لومړی د قرآن له برخې څخه یو آیت وټاکئ.");
      return;
    }
    if (isRunning && activeAyah?.number === ayah?.number && activeSurface === surface) {
      stopCoach();
      return;
    }
    if (!SpeechRecognition) {
      const message = "دا براوزر د وینا پېژندنې ملاتړ نه کوي؛ بل ملاتړ لرونکی براوزر وکاروئ.";
      if (surface === "practice") practiceStatus.textContent = message;
      else window.App.showToast(message);
      return;
    }
    if (!window.isSecureContext) {
      const message = "مایکروفون ته د لاسرسي لپاره HTTPS یا localhost اړین دی.";
      if (surface === "practice") practiceStatus.textContent = message;
      else window.App.showToast(message);
      return;
    }

    const sameAyah = activeAyah?.number === ayah?.number;
    if (recognition) stopCoach();
    sessionId++;
    const thisSession = sessionId;
    activeAyah = ayah || {
      number: 0,
      numberInSurah: 0,
      surahNumber: 1,
      text: practiceTarget.dataset.text
    };
    activeSurface = surface;
    if (!sameAyah || activeIndex >= expectedWords.length) {
      activeIndex = 0;
      lastError = null;
      errorAt = -1;
    } else {
      lastError = null;
      errorAt = -1;
    }
    expectedWords = ayahWords(activeAyah);
    if (!expectedWords.length) {
      window.App.showToast("د دې آیت کلمې د تمرین لپاره ونه لوستل شوې.");
      return;
    }
    if (surface === "practice") {
      practiceTarget.textContent = cleanAyahText(activeAyah);
      practiceTarget.dataset.text = activeAyah.text || practiceTarget.dataset.text;
      practiceTarget.dataset.reference = `${activeAyah.surahName || ""} ${activeAyah.numberInSurah}`;
    }
    activeNodes = buildNodes(surface, activeAyah);
    if (!activeNodes) {
      window.App.showToast("د آیت د اصلاح برخه ونه موندل شوه.");
      return;
    }

    const currentRecognition = new SpeechRecognition();
    recognition = currentRecognition;
    currentRecognition.lang = "ar-SA";
    currentRecognition.continuous = true;
    currentRecognition.interimResults = true;
    currentRecognition.onstart = () => {
      if (thisSession !== sessionId) return;
      isRunning = true;
      activeNodes.status.textContent = "روښانه کلمه په وار ووایئ؛ د تېروتنې پر مهال هماغه کلمه بېرته ووایئ.";
      renderCoach();
    };
    currentRecognition.onresult = event => {
      if (thisSession !== sessionId) return;
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index];
        if (result.isFinal) acceptSpokenText(result[0].transcript);
        else interim += ` ${result[0].transcript}`;
      }
      if (interim.trim() && activeIndex < expectedWords.length) {
        const heard = interim.trim().split(/\s+/)[0];
        if (normalizeArabic(heard) && !normalizeArabic(expectedWords[activeIndex].text).startsWith(normalizeArabic(heard))) {
          activeNodes.status.textContent = `اوس «${expectedWords[activeIndex].text}» ته غوږ ونیسئ؛ لنډمهاله متن: «${heard}».`;
        } else {
          activeNodes.status.textContent = `اوسنۍ کلمه: «${expectedWords[activeIndex].text}» — اورېدل کېږي…`;
        }
      }
    };
    currentRecognition.onerror = event => {
      if (thisSession !== sessionId) return;
      console.error("Speech recognition failed:", event.error);
      activeNodes.status.textContent = event.error === "not-allowed"
        ? "مایکروفون ته اجازه ورکړئ او بیا هڅه وکړئ."
        : event.error === "no-speech"
          ? "غږ وا نه ورېدل شو؛ کلمه ورو ووایئ او مایکروفون وګورئ."
          : `د وینا پېژندنه ناکامه شوه (${event.error}).`;
    };
    currentRecognition.onend = () => {
      if (thisSession !== sessionId) return;
      isRunning = false;
      if (activeIndex < expectedWords.length && !lastError) {
        activeNodes.status.textContent = "اورېدل ودرېدل؛ د همدې اوسنۍ کلمې له سره د دوام لپاره مایکروفون بیا پیل کړئ.";
      }
      renderCoach();
    };
    try {
      currentRecognition.start();
      renderCoach();
    } catch (error) {
      console.error("Could not start speech recognition:", error);
      isRunning = false;
      activeNodes.status.textContent = "مایکروفون پیل نه شو. اجازه وګورئ او پاڼه بیا تازه کړئ.";
      renderCoach();
    }
  }

  startButton.addEventListener("click", () => beginCoach(selectedAyah, "practice"));
  stopButton.addEventListener("click", stopCoach);
  nextButton.addEventListener("click", () => {
    if (activeIndex >= expectedWords.length) {
      window.dispatchEvent(new CustomEvent("noor:coach-next-ayah", {
        detail: { ayah: activeAyah, surface: "practice" }
      }));
    }
  });

  window.addEventListener("noor:ayah-selected", event => {
    selectedAyah = event.detail;
    practiceTarget.textContent = selectedAyah.text;
    practiceTarget.dataset.text = selectedAyah.text;
    practiceTarget.dataset.reference = `${selectedAyah.surahName || ""} ${selectedAyah.numberInSurah}`;
    if (!isRunning && activeSurface === "practice") {
      activeAyah = selectedAyah;
      expectedWords = ayahWords(selectedAyah);
      activeIndex = 0;
      lastError = null;
      errorAt = -1;
      practiceScore.textContent = expectedWords.length ? "۰٪" : "—";
      practiceWords.replaceChildren();
      practiceFeedback.textContent = "";
      practiceStatus.textContent = "د تمرین لپاره آیت وټاکل شو؛ د قدم په قدم اصلاح لپاره پیل وکړئ.";
    }
  });

  window.addEventListener("noor:start-coach", event => {
    selectedAyah = event.detail.ayah;
    beginCoach(event.detail.ayah, event.detail.surface);
  });
})();
