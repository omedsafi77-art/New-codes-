(() => {
  "use strict";

  document.getElementById("tajweed-lessons").addEventListener("click", event => {
    const button = event.target.closest("button[data-speak]");
    if (!button) return;
    if (!("speechSynthesis" in window)) {
      window.App.showToast("دا براوزر د متن په غږ لوستلو ملاتړ نه کوي.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(button.dataset.speak);
    utterance.lang = "ar-SA";
    utterance.onerror = error => {
      console.error("Tajweed example speech failed:", error.error);
      window.App.showToast("د بېلګې غږ ونه چلېد.");
    };
    window.speechSynthesis.speak(utterance);
  });
})();
