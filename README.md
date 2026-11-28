# 字裏行間 · 澳門小學中文學習站

線上版（GitHub Pages）：**https://mclogo.github.io/zili-hangjian/**

GitHub 原始碼：**https://github.com/McLOGO/zili-hangjian**

本機網址：**http://127.0.0.1:8090**

## 部署

網站已發佈到 GitHub Pages，push 到 `main` 分支後會自動重新建立。

## 本機啟動

在專案根目錄執行：

```bash
cd site
python3 -m http.server 8090 --bind 127.0.0.1
```

或者雙擊 `start.command`（macOS）。

## 功能

- **生字描紅**：P1–P6 共 120 個生字（每級 20 個），每個字有筆順示範、描紅畫布、字義、例詞及文中例句。
- **粵語讀音**：點生字、詞語或「聽粵音」按鈕，播放預先生成的微軟粵語神經語音；文章可全文朗讀並逐句高亮。音檔載入失敗時會自動退回瀏覽器粵語 TTS。
- **字義解釋**：每個生字都有簡潔的兒童向解釋，閱讀文章下方亦有「本文生字」小詞典。
- **閱讀理解**：每級 4 篇文章、共 24 篇，按年級、學期及未讀狀態自動配對；每篇 3 條選擇題，即時對答案、看解釋、計分。
- **詞語與語文任務**：每篇 5 個詞語（附粵拼和解釋）、1 個語文小任務、1 個說寫引導，並可儲存寫作草稿。
- **澳門課程頁**：按 P1–P6 展示 24 個學習單元、年級重點、學習里程碑及六個學習範疇。
- **學習記錄**：以 localStorage 記錄已練生字、文章最佳分數及閱讀平均分，可隨時清除。
- **響應式設計**：桌面、平板及手機均可使用。

## 內容

- 120 個生字（每級 20 個）
- 24 篇文章（每級 4 篇，約 79–262 字）
- 24 個學習單元（每級 2 個上學期、2 個下學期單元）
- 每篇文章 5 個目標生字、5 個詞語及 3 條閱讀理解題
- 參照澳門《小學教育階段中文基本學力要求》六個範疇編排

## 修改內容

網站資料集中在 `data.js`（`window.SITE_DATA`），可直接修改文章、生字、詞語、題目和課程資料。新增生字時，把對應的筆順 JSON 放到 `assets/strokes/`（Hanzi Writer 格式）。

本站的結構化內容與生成腳本保存在開發工作區（`work/site_data.py`、`work/content/`、`work/build_site_data_v2.py`），生成後輸出 `data.js`；這些開發檔案未隨公開網站發佈。

## 語音

網站使用預先生成的 **Microsoft 粵語神經語音（zh-HK-HiuMaanNeural）** 音檔，令讀音和朗讀更自然：

- 生字：播放「例詞＋生字」，例如「學校，校。」
- 詞語：播放詞語本身。
- 文章：逐句播放，配合句子高亮。

如果音檔未能載入，會自動退回瀏覽器內置的 `SpeechSynthesis`（優先 `yue-HK` / `zh-HK`）。音檔由 `work/generate_audio.py` 預先產生，網站運行時不需要連接語音服務。已內置 120 個生字示範、385 個例詞、196 句文章句子及 1 段開場示範。

## 課程依據與聲明

本網站參照澳門教育及青年發展局《小學教育階段中文基本學力要求》及《小學中文科課程指引（2016）》的六個學習範疇和第一／第二學習階段精神設計，並非官方教材；實際教學以學校課程為準。

## 版權及來源

- 粵拼資料：[Rime Cantonese](https://github.com/rime/rime-cantonese)（CC BY 4.0）
- 筆順動畫：[Hanzi Writer](https://hanziwriter.org/)（MIT）及 [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) 字形資料（Arphic Public License）
- 粵語音檔：以 Microsoft Edge 的 zh-HK-HiuMaanNeural 語音預先生成，供本教育網站使用
- 文章、字義、題目及網站設計：本站原創
