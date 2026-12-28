# Desert Raider

> **Ascentek.info**｜Curiosity & Discovery.　源於好奇，樂於探索。
> 獨立遊戲開發與創意實驗品牌。

騎著巨型沙蟲在沙漠裡對戰的瀏覽器遊戲（開發中）。撞向對手的側腹，咬下一截，自己就長一截；先長到 14 截的就是沙王。

**[▶ 直接玩](https://ascentek.info/game/desert-raider/)**　電腦、手機都能開，不用下載。遊戲文字目前只有繁體中文。

## 宣傳影片

https://github.com/user-attachments/assets/5efca642-3cd0-4349-8b30-c9d1d52eff1a

配樂：ACE AI Music（AI 生成）

## 遊戲畫面

![主選單](docs/images/title.jpg)

| 躍起 | 側面視角 |
|---|---|
| ![沙蟲躍出沙面](docs/images/jump.jpg) | ![沙蟲側面](docs/images/side.jpg) |

| 第一人稱 | 選一條沙蟲 |
|---|---|
| ![第一人稱視角](docs/images/first-person.jpg) | ![四款沙蟲](docs/images/pick.jpg) |

## 玩法

- 每場三位騎士，你和兩個電腦對手。開局 7 截，長到 14 截獲勝；剩 3 截時再被咬一口就倒下。
- 吃沙漠裡的動物也會長一截：沙跳鼠在地面，風鰩要躍起才咬得到，甲殼蟲要潛進沙裡找。
- 潛沙可以躲避攻擊，但只能閉氣 10 秒，潛著的時候也咬不到沙面上的對手。
- 外圍的暴風雪每分鐘收攏一圈，碰到會被彈回來。
- 四款沙蟲只有外觀不同，能力一樣。第一次玩會先進新手教學。

## 操作

| 按鍵 | 動作 |
|---|---|
| A D | 轉向 |
| W | 躍起；潛沙時浮出 |
| S | 潛沙 |
| C | 換視角（含第一人稱） |
| V | 換一條沙蟲 |
| R | 再來一局 |
| M | 回到主頁 |
| N | 聲音開關 |
| H | 隱藏文字 |
| T／X | 重看教學／跳過教學 |

手機、平板：左半邊滑動轉向，右邊按鈕躍起、潛沙，右上角換視角和選單。直拿時畫面會自動轉橫。

## 在自己的電腦上執行

按本頁上方綠色的 **Code → Download ZIP**，解壓縮後點兩下 `index.html`。不需要安裝或建置，也不用連網。

## 目前限制

- 只有第一關和電腦對手，沒有多人連線。
- 只在 Windows 的 Edge 上測試過；手機操作是用模擬器檢查的，還沒有在各種實機上測過。
- 需要支援 WebGL 2 的瀏覽器。畫面吃顯示卡，手機會自動改用輕量畫質。

## 製作方式

程式、貼圖與音效由 Anthropic 的 Claude 撰寫，全部在瀏覽器裡即時產生；方向、審美判斷與驗收由作者負責。玩法先用 Claude Sonnet 5.6 做原型試出來，這一版再由 Claude Opus 5.6 從頭重寫。

## 開發與測試

- `src/logic.js` 規則　`src/sand.js` 沙丘與沙面模擬　`src/worm.js` 沙蟲　`src/rider.js` 騎士與披風　`src/fauna.js` 動物
- `src/fx.js` 天空、暴風雪、沙塵、後製　`src/hud.js` 介面、選蟲、教學　`src/sound.js` 聲音　`src/main.js` 主迴圈　`src/touch.js` 觸控　`src/gl.js` 材質烘焙與曲面工具

規則測試只需要 Node.js：

    node test.js

畫面檢查另外需要 Windows 版 Edge：

    node tools/check.js bench 工作.json
    node tools/shot.js 工作.json
    node tools/touch-check.js 截圖資料夾

`bench` 量效能，換成 `play` 是自動對打和教學走查，換成 `jam` 是三隻擠在一起的壓力測試。電腦上可以用 `game.html?low` 看手機的畫質。

## 授權

原始碼公開供瀏覽與個人學習研究，可下載做個人、非商業試玩；**非開源授權**，保留所有權利。詳見 [LICENSE](LICENSE)。

使用的第三方元件：[Three.js](https://threejs.org)（MIT 授權，見 [lib/three.LICENSE.txt](lib/three.LICENSE.txt)）。

## 意見與貢獻

歡迎開 [Issue](../../issues) 分享想法與回報問題，目前不接受 Pull Request。提供的意見視為同意本專案自由使用，詳見 [LICENSE](LICENSE)。

本專案按「現狀」提供，不負擔保責任。
