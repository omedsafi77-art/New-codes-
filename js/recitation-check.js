(() => {
  "use strict";
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const target = document.getElementById("practice-target");
  const wordsPanel = document.getElementById("practice-words");
  const score = document.getElementById("practice-score");
  const status = document.getElementById("practice-status");
  const start = document.getElementById("practice-start");
  const stop = document.getElementById("practice-stop");
  let recognition = null;
  let finalTranscript = "";
  let interimTranscript = "";
  let isRunning = false;

  function normalizeArabic(value) {
    return value
      .toLocaleLowerCase()
      .normalize("NFD")
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/[^\u0621-\u064A\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function alignWords(expected, heard) {
    const rows = expected.length + 1;
    const columns = heard.length + 1;
    const cost = Array.from({ length: rows }, () => Array(columns).fill(0));
    for (let i = 0; i < rows; i++) cost[i][0] = i;
    for (let j = 0; j < columns; j++) cost[0][j] = j;
    for (let i = 1; i < rows; i++) {
      for (let j = 1; j < columns; j++) {
        const substitution = cost[i - 1][j - 1] + (expected[i - 1] === heard[j - 1] ? 0 : 1);
        cost[i][j] = Math.min(substitution, cost[i - 1][j] + 1, cost[i][j - 1] + 1);
      }
    }
    const matched = new Set();
    let i = expected.length;
    let j = heard.length;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && expected[i - 1] === heard[j - 1] && cost[i][j] === cost[i - 1][j - 1]) {
        matched.add(i - 1);
        i--;
        j--;
      } else if (i > 0 && j > 0 && cost[i][j] === cost[i - 1][j - 1] + 1) {
        i--;
        j--;
      } else if (i > 0 && cost[i][j] === cost[i - 1][j] + 1) {
        i--;
      } else {
        j--;
      }
    }
    return matched;
  }

  function renderComparison(isFinal = false) {
    const expected = normalizeArabic(target.dataset.text || "").split(" ").filter(Boolean);
    if (!expected.length) {
      wordsPanel.replaceChildren();
      score.textContent = "—";
      return;
    }
    const heard = normalizeArabic(`${finalTranscript} ${interimTranscript}`).split(" ").filter(Boolean);
    const matched = alignWords(expected, heard);
    const matchedCount = matched.size;
    const total = Math.max(expected.length, heard.length);
    score.textContent = `${Math.round((matchedCount / total) * 100)}٪`;
    wordsPanel.replaceChildren();
    expected.forEach((word, index) => {
      const token = document.createElement("span");
      token.className = `practice-word ${matched.has(index) ? "correct" : isFinal ? "missed" : "pending"}`;
      token.textContent = word;
      wordsPanel.append(token);
    });
  }

  function setRunning(running) {
    isRunning = running;
    start.disabled = running;
    stop.disabled = !running;
  }

  function startPractice() {
    const source = target.dataset.text;
    if (!source) {
      window.App.showToast("لومړی د قرآن له برخې څخه یو آیت وټاکئ.");
      return;
    }
    if (!SpeechRecognition) {
      status.textContent = "دا براوزر د وینا پېژندنې ملاتړ نه کوي. په ملاتړ لرونکي براوزر کې یې وازمویئ.";
      return;
    }
    if (location.protocol !== "https:" && location.hostname !== "localhost") {
      status.textContent = "مایکروفون ته د لاسرسي لپاره د HTTPS پاڼه اړینه ده.";
      return;
    }
    if (isRunning) return;
    finalTranscript = "";
    interimTranscript = "";
    renderComparison();
    recognition = new SpeechRecognition();
    recognition.lang = "ar-SA";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onstart = () => {
      setRunning(true);
      status.textContent = "اوس آیت ولولئ؛ د براوزر د مایکروفون اجازې ته اړتیا ده.";
    };
    recognition.onresult = event => {
      interimTranscript = "";
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index];
        if (result.isFinal) {
          finalTranscript += ` ${result[0].transcript}`;
          interimTranscript = "";
        } else interimTranscript += ` ${result[0].transcript}`;
      }
      renderComparison(false);
      if (interimTranscript.trim()) status.textContent = `اورېدل کېږي: ${interimTranscript.trim()}`;
    };
    recognition.onerror = event => {
      console.error("Speech recognition failed:", event.error);
      const message = event.error === "not-allowed"
        ? "مایکروفون ته اجازه ورکړئ او بیا هڅه وکړئ."
        : event.error === "no-speech"
          ? "غږ وا نه ورېدل شو؛ مایکروفون وګورئ او بیا هڅه وکړئ."
          : `د وینا پېژندنه ناکامه شوه (${event.error}).`;
      status.textContent = message;
    };
    recognition.onend = () => {
      setRunning(false);
      interimTranscript = "";
      renderComparison(true);
      if (!status.textContent.includes("اجازه") && !status.textContent.includes("ناکامه")) {
        status.textContent = "تمرین پای ته ورسېد. پایله یوازې د وینا پېژندنې نږدې متن دی، د تجوید درجه نه ده.";
      }
      recognition = null;
    };
    try {
      recognition.start();
    } catch (error) {
      console.error("Could not start speech recognition:", error);
      setRunning(false);
      status.textContent = "مایکروفون پیل نه شو. اجازه وګورئ او پاڼه بیا تازه کړئ.";
    }
  }

  start.addEventListener("click", startPractice);
  stop.addEventListener("click", () => {
    if (recognition && isRunning) recognition.stop();
  });
  window.addEventListener("noor:ayah-selected", () => {
    finalTranscript = "";
    interimTranscript = "";
    renderComparison();
  });
})();
