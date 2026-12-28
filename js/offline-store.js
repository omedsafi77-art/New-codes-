(() => {
  "use strict";

  const DB_NAME = "noor-offline";
  const DB_VERSION = 1;
  let connection;

  function open() {
    if (connection) return connection;
    if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB د دې براوزر له خوا نه ملاتړ کېږي."));
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("surahs")) db.createObjectStore("surahs", { keyPath: "number" });
        if (!db.objectStoreNames.contains("tafsir")) {
          const tafsir = db.createObjectStore("tafsir", { keyPath: "key" });
          tafsir.createIndex("surah", "surah", { unique: false });
        } else {
          const tafsir = request.transaction.objectStore("tafsir");
          if (!tafsir.indexNames.contains("surah")) tafsir.createIndex("surah", "surah", { unique: false });
        }
        if (!db.objectStoreNames.contains("library")) db.createObjectStore("library", { keyPath: "key" });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => reject(request.error || new Error("د آفلاین زېرمتون پرانیستل ناکام شول."));
      request.onblocked = () => reject(new Error("د آفلاین زېرمتون تازه کول بند شوي؛ نورې پرانیستې پاڼې وتړئ."));
    });
    connection.catch(() => { connection = null; });
    return connection;
  }

  async function request(storeName, mode, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const objectStore = transaction.objectStore(storeName);
      let result;
      let settled = false;
      const req = action(objectStore);
      if (req) {
        req.onsuccess = () => { result = req.result; };
        req.onerror = () => {
          if (!settled) {
            settled = true;
            reject(req.error || new Error("د آفلاین زېرمتون غوښتنه ناکامه شوه."));
          }
        };
      }
      transaction.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      };
      transaction.onerror = () => {
        if (!settled) {
          settled = true;
          reject(transaction.error || new Error("د آفلاین زېرمتون لیکل ناکام شول."));
        }
      };
      transaction.onabort = () => {
        if (!settled) {
          settled = true;
          reject(transaction.error || new Error("د آفلاین زېرمتون معامله لغوه شوه."));
        }
      };
    });
  }

  async function all(storeName) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, "readonly");
      const request = transaction.objectStore(storeName).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error("د آفلاین معلومات لوستل ناکام شول."));
      transaction.onerror = () => reject(transaction.error || new Error("د آفلاین زېرمتون لوستل ناکام شول."));
    });
  }

  window.OfflineStore = {
    open,
    getSurah(number) { return request("surahs", "readonly", store => store.get(Number(number))); },
    putSurah(surah) { return request("surahs", "readwrite", store => store.put(surah)); },
    getAllSurahs() { return all("surahs"); },
    getTafsir(surah, ayah) { return request("tafsir", "readonly", store => store.get(`${surah}:${ayah}`)); },
    putTafsir(surah, ayah, entries) {
      return request("tafsir", "readwrite", store => store.put({ key: `${surah}:${ayah}`, surah, ayah, entries }));
    },
    async putTafsirForSurah(surah, byAyah) {
      const entries = Object.entries(byAyah).map(([ayah, content]) => ({
        key: `${surah}:${ayah}`,
        surah: Number(surah),
        ayah: Number(ayah),
        entries: content
      }));
      const db = await open();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("tafsir", "readwrite");
        const store = transaction.objectStore("tafsir");
        entries.forEach(entry => store.put(entry));
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error || new Error("د تفسیر زېرمه ناکامه شوه."));
        transaction.onabort = () => reject(transaction.error || new Error("د تفسیر زېرمه لغوه شوه."));
      });
    },
    getTafsirForSurah(surah) {
      return request("tafsir", "readonly", store => store.indexNames.contains("surah")
        ? store.index("surah").getAll(Number(surah))
        : store.getAll()).then(records => records.filter(record => record.surah === Number(surah)));
    },
    putLibrary(key, value) { return request("library", "readwrite", store => store.put({ key, value })); },
    getLibrary(key) {
      return request("library", "readonly", store => store.get(key)).then(record => record?.value ?? null);
    },
    async getSummary() {
      const [surahs, tafsir, library] = await Promise.all([
        all("surahs"),
        all("tafsir"),
        all("library")
      ]);
      return {
        surahs: surahs.length,
        wordSurahs: surahs.filter(surah => surah.ayahs?.every(ayah => Array.isArray(ayah.words) && ayah.words.length)).length,
        tajweedSurahs: surahs.filter(surah => surah.ayahs?.every(ayah => Boolean(ayah.tajweedText))).length,
        tafsirAyahs: tafsir.filter(record => Array.isArray(record.entries) && record.entries.length).length,
        hadiths: library.find(record => record.key === "hadiths")?.value?.length || 0,
        duas: library.find(record => record.key === "duas")?.value?.length || 0
      };
    }
  };
})();
