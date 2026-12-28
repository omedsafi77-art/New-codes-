# نور القرآن | Noor Al-Quran

## پښتو

نور القرآن یو وړیا، ځواب ویونکی او د نصب وړ ویب اپلېکېشن (PWA) دی چې د موبایل او کمپیوټر لپاره جوړ شوی. پاڼه د پښتو او عربي لپاره له ښي څخه چپ لوري ته لیکل کېږي.

### ځانګړنې

- د قرآن کریم ۱۱۴ سورتونه، عربي متن او د عبد الولي خان پښتو ژباړه د [AlQuran Cloud](https://alquran.cloud/) له لارې.
- د قرآن.کام له API څخه اختیاري کلمه په کلمه پښتو معنا.
- د مشاري العفاسي، عبدالباسط، عبدالرحمن السديس او محمود الحصري د تلاوت غږ؛ د آیتونو ترمنځ اتومات پرمخ تګ.
- د تجوید رنګین نښې او د مخارجو، نون/میم ساکن، قلقلې، مد او تفخیم/ترقیق لنډ پښتو لارښود.
- د QuranEnc پښتو تفسیر المختصر او د پښتو (رُوّاد / زکریا) سرچینې د هر آیت د تفصیل په برخه کې؛ که پښتو تفسیر نه وي، د جلالین عربي متن د بدیل په توګه ښکاري.
- د صحیح حدیثونو او د سلفو د آثارو لټون، کټګورۍ، راوي، درجه، سرچینه، د متن کاپي او شریکول.
- په قرآن لوستلو او تمرین کې د کلمې په کلمه د تلاوت تمرین؛ د براوزر د وینا پېژندنه یوازې متن اټکلوي، تجوید/مخرج/حرکات په غږیز ډول نه ارزوي او د استاد یا قاري بدیل نه ده.
- تیاره او روښانه بڼه، د لیک اندازه، د آیتونو نښې، او د آفلاین ډاونلوډ مدیر.
- د IndexedDB زېرمه: د مخکې کتل شوو سورتونو، ژباړې، کلمه په کلمه معلوماتو، تفسیر، حدیثونو او دعاوو محلي ساتنه. د ډاونلوډ مدیر د بشپړ قرآن او موجودو ژبنیو سرچینو پرمختګ او پاتې ناکام سورتونه څرګندوي؛ د سرچینو نشتوالی په پټه د بشپړ ډاونلوډ په توګه نه ښيي.
- د خپل لوګو لپاره `assets/icon-192.png` او `assets/icon-512.png` بدل کړئ.

### په کمپیوټر کې چلول

د خدمت‌کار (Service Worker) او مایکروفون لپاره پاڼه باید د `localhost` یا HTTPS له لارې پرانیستل شي. د Python له نصب سره:

```sh
python3 -m http.server 8000
```

بیا په براوزر کې `http://localhost:8000` پرانیزئ. د لومړي ځل د محتوا ډاونلوډ لپاره انټرنېټ اړین دی؛ له ډاونلوډ وروسته خوندي شوي متنونه آفلاین لوستل کېدای شي.

### GitHub Pages ته خپرول

1. دا فایلونه د GitHub د خپل repository په `main` څانګه کې ولېږئ.
2. د repository په **Settings → Pages** کې د **Deploy from a branch** سرچینه وټاکئ.
3. د څانګې په توګه `main` او د فولډر په توګه `/ (root)` وټاکئ، بیا **Save** وکړئ.
4. د Pages HTTPS پته پرانیزئ. د آف‌لاین زېرمه، نصب او مایکروفون یوازې د HTTPS یا localhost په خوندي چاپېریال کې کار کوي.

د قرآن د عربي متن او عبد الولي ژباړه له AlQuran Cloud، کلمه په کلمه معنا له Quran.com، او پښتو تفسیر/ژباړې له QuranEnc څخه په غوښتنه ښکته کېږي. د سرچینو د شتون او د شبکې د ستونزو له امله د ډاونلوډ مدیر د هرې برخې حالت جلا ښيي. د حدیث او دعاوو سرچینې د هر متن ترڅنګ لیکل شوې دي.

## English

Noor Al-Quran is a dependency-free, responsive Progressive Web App for Quran reading and everyday Islamic references. Its interface is right-to-left and provides Pashto and Arabic content.

### Features

- All 114 Quran surahs, Uthmani Arabic text, and Abdulwali Pashto translation from [AlQuran Cloud](https://alquran.cloud/).
- Optional word-by-word Pashto meanings from Quran.com API v4.
- Audio recitation selections for Mishary Alafasy, Abdul Basit, Abdurrahman Sudais, and Mahmoud Khalil Al-Husary, with sequential ayah playback and auto-scroll.
- Color-coded Tajweed annotations and a Pashto guide to makharij, Noon/Meem rules, Qalqalah, Madd, and Tafkheem/Tarqeeq.
- Expandable ayah tafsir with QuranEnc Pashto Al-Mukhtasar, Pashto Rwwad/Zakaria resources, and Arabic Tafsir al-Jalalayn fallback.
- Searchable, categorized Sahih hadith and Salaf athar with narrator, grading, source references, and daily duas.
- Step-by-step word practice in both the Quran reader and Practice tab. Browser speech recognition only estimates a transcript; it does not acoustically evaluate Tajweed, articulation, or vowel marks and is **not a substitute for a qualified teacher**.
- Light/dark themes, adjustable text size, local bookmarks, installable PWA shell, and an IndexedDB/Cache Storage offline download manager for Quran, translations, word meanings, tafsir, hadith, and duas. Failed source downloads are reported rather than silently treated as complete.
- Replace `assets/icon-192.png` and `assets/icon-512.png` with your own logo artwork.

### Run locally

Serve the directory over localhost (required for service workers and microphone permissions):

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. Initial content download requires an internet connection; downloaded reading material remains available offline.

### Deploy with GitHub Pages

1. Push the project files to the repository's `main` branch.
2. In **Settings → Pages**, choose **Deploy from a branch**.
3. Select `main` and `/(root)`, then save.
4. Open the published HTTPS URL. Offline caching, installation, and microphone access require HTTPS (or localhost).

Quran and tafsir content is fetched from AlQuran Cloud and is subject to that service's availability and terms. References are included alongside the curated hadith and dua text.
