# نور — د قرآن او دعاوو ملګری

## پښتو

نور یو وړیا، ځواب ویونکی او د نصب وړ ویب اپلېکېشن (PWA) دی چې د موبایل او کمپیوټر لپاره جوړ شوی. پاڼه د پښتو او عربي لپاره له ښي څخه چپ لوري ته لیکل کېږي.

### ځانګړنې

- د قرآن کریم ۱۱۴ سورتونه، عربي متن او د عبد الولي خان پښتو ژباړه د [AlQuran Cloud](https://alquran.cloud/) له لارې.
- د مشاري العفاسي، عبدالباسط، عبدالرحمن السديس او محمود الحصري د تلاوت غږ؛ د آیتونو ترمنځ اتومات پرمخ تګ.
- د جلالین عربي تفسیر د ټاکل شوي آیت لپاره.
- د صحیح او حسن حدیثونو او مأثورو دعاوو لټون، کټګورۍ، د متن کاپي او شریکول.
- د براوزر د وینا پېژندنې پر بنسټ د آیت د متن نږدې پرتله. دا وسیله تجوید نه ارزوي او د استاد یا قاري بدیل نه ده؛ پایلې د براوزر او مایکروفون له دقت سره بدلېږي.
- تیاره او روښانه بڼه، د لیک اندازه، د آیتونو نښې، او د مخکې لیدل شوو برخو آف‌لاین زېرمه.

### په کمپیوټر کې چلول

د خدمت‌کار (Service Worker) او مایکروفون لپاره پاڼه باید د `localhost` یا HTTPS له لارې پرانیستل شي. د Python له نصب سره:

```sh
python3 -m http.server 8000
```

بیا په براوزر کې `http://localhost:8000` پرانیزئ. د انټرنېټ اړیکه د لومړي ځل قرآن، تفسیر او غږیز تلاوت لپاره اړینه ده.

### GitHub Pages ته خپرول

1. دا فایلونه د GitHub د خپل repository په `main` څانګه کې ولېږئ.
2. د repository په **Settings → Pages** کې د **Deploy from a branch** سرچینه وټاکئ.
3. د څانګې په توګه `main` او د فولډر په توګه `/ (root)` وټاکئ، بیا **Save** وکړئ.
4. د Pages HTTPS پته پرانیزئ. د آف‌لاین زېرمه، نصب او مایکروفون یوازې د HTTPS یا localhost په خوندي چاپېریال کې کار کوي.

د Quran او تفسیر معلومات د AlQuran Cloud API څخه راځي؛ د پښتو ژباړې او تفسیر د خپرولو شرایط او د سرچینو شتون د هماغه خدمت له شرایطو سره سم دي. د حدیث او دعاوو سرچینې د هر متن ترڅنګ لیکل شوې دي.

## English

Noor is a dependency-free, responsive Progressive Web App for Quran reading and everyday Islamic references. Its interface is right-to-left and provides Pashto and Arabic content.

### Features

- All 114 Quran surahs, Uthmani Arabic text, and Abdulwali Pashto translation from [AlQuran Cloud](https://alquran.cloud/).
- Audio recitation selections for Mishary Alafasy, Abdul Basit, Abdurrahman Sudais, and Mahmoud Khalil Al-Husary, with sequential ayah playback and auto-scroll.
- Arabic Tafsir al-Jalalayn for the selected ayah.
- Searchable, categorized hadith and daily dua collections with browser speech, copy, and share actions.
- An optional browser speech-recognition text comparison. It is an approximate transcript comparison, **not Tajweed evaluation**, and is not a substitute for a qualified teacher.
- Light/dark themes, adjustable text size, local bookmarks, installable PWA shell, and offline caching for previously loaded app and Quran API responses.

### Run locally

Serve the directory over localhost (required for service workers and microphone permissions):

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. Initial Quran, tafsir, and audio requests require an internet connection.

### Deploy with GitHub Pages

1. Push the project files to the repository's `main` branch.
2. In **Settings → Pages**, choose **Deploy from a branch**.
3. Select `main` and `/(root)`, then save.
4. Open the published HTTPS URL. Offline caching, installation, and microphone access require HTTPS (or localhost).

Quran and tafsir content is fetched from AlQuran Cloud and is subject to that service's availability and terms. References are included alongside the curated hadith and dua text.
