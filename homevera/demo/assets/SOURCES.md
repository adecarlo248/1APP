# Font and visual sources

Montserrat variable font: downloaded October 23, 2026 from the Google Fonts official repository, https://github.com/google/fonts/tree/main/ofl/montserrat . Upstream binary: https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat/Montserrat%5Bwght%5D.ttf . License: SIL Open Font License 1.1, bundled as OFL-Montserrat.txt. Font is self-hosted; no external font request occurs at runtime.

League Spartan variable font: downloaded November 25, 2026 from the Google Fonts official repository, https://github.com/google/fonts/tree/main/ofl/leaguespartan . File: assets/LeagueSpartan.ttf. License: SIL Open Font License 1.1. It is the wordmark face. Self-hosted; no external font request occurs at runtime.

The app icon and splash use the approved raster files assets/brand/auradome-icon-master.png and assets/brand/auradome-logo-master.png. They are cropped and scaled only.

## Offline OCR

Tesseract.js 7.0.0 and its matching tesseract.js-core distribution are bundled from their official npm packages; English `eng.traineddata` comes from the official tesseract-ocr/tessdata_fast repository. Engine/model license notices are included under assets/ocr. Runtime processing uses only local assets. Recognition is imperfect and every field requires user review.
