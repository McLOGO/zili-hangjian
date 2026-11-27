# 字裏行間 · 小學中文學習站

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

- **生字描紅**：P1–P6 共 60 個生字，每個字有筆順示範、描紅畫布、字義、例詞及文中例句。
- **粵語讀音**：點生字、詞語或「聽粵音」按鈕，使用瀏覽器的粵語語音朗讀；文章亦可全文朗讀並逐句高亮。
- **字義解釋**：每個生字都有簡潔的兒童向解釋，閱讀文章下方亦有「本文生字」小詞典。
- **閱讀理解**：每級 2 篇文章，按年級及未讀狀態自動配對；每篇 3 條選擇題，即時對答案、看解釋、計分。
- **學習記錄**：以 localStorage 記錄已練生字、文章最佳分數及閱讀平均分，可隨時清除。
- **響應式設計**：桌面、平板及手機均可使用。

## 內容

- 60 個生字（每級 10 個）
- 12 篇文章（每級 2 篇，約 79–177 字）
- 每篇文章 5 個目標生字及 3 條閱讀理解題

## 修改內容

網站資料由 `data.js` 載入；資料來源及生成腳本在專案根目錄的 `work/site_data.py` 和 `work/build_site_data.py`。

修改 `site_data.py` 後，在專案根目錄執行：

```bash
python3 work/build_site_data.py
```

新增生字時，記得把對應的筆順 JSON 放到 `site/assets/strokes/`（Hanzi Writer 格式）。

## 語音

語音使用瀏覽器內置的 `SpeechSynthesis`，優先選用 `yue-HK` / `zh-HK` 聲音。macOS 的「善怡（中文（香港））」可以直接使用；如果沒有聲音，請在系統設定安裝粵語語音，或使用 Chrome / Safari。

## 版權及來源

- 粵拼資料：[Rime Cantonese](https://github.com/rime/rime-cantonese)（CC BY 4.0）
- 筆順動畫：[Hanzi Writer](https://hanziwriter.org/)（MIT）及 [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) 字形資料（Arphic Public License）
- 文章、字義、題目及網站設計：本站原創
