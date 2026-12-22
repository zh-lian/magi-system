# MAGI 三賢人系統

受《新世紀福音戰士》MAGI 系統啟發的決策工具，運行於 Muse Space。把一個問題交給三個隔離的人格推理流程——MELCHIOR-1（科學家）、BALTHASAR-2（母親）、CASPER-3（女人）——各自獨立分析，再互相辯論交鋒，最後多數決裁決。

## 運作方式

1. **第一頁・思考回路**：三位人格在彼此隔離的情況下獨立分析命題，各自給出立場（贊成／附條件贊成／附條件反對／反對）、信心百分比、關鍵論點與自認盲點。
2. **第二頁・辯論交鋒**：三方交換第一輪分析，互相反駁最弱論點、回應批評，並可修正立場與信心。
3. **第三頁・最終裁決**：依辯論後的最終立場多數決，彙總裁決標題、綜合說明、合併條件、少數方異議與具體下一步。

審議紀錄保存在資料庫中，可回顧或刪除。介面採 NERV 作戰終端風格：磷光綠終端、警戒條紋、AT 力場八角形與 EVA 標題卡字體。

## 技術架構

- **前端**：React + TypeScript + Tailwind CSS（`client/`）
- **後端**：Muse Space server actions（`server/src/actions.ts`），三個人格各有獨立 system prompt，透過 `ctx.inference.complete` 以 Zod schema 取得結構化輸出；三個階段（分析／辯論／裁決）是分開的 action，前端逐步揭示。
- **資料庫**：SQLite + Drizzle ORM，schema 在 `server/src/schema.ts`，migration 在 `drizzle/`。

## 目錄結構

```
client/          前端（App.tsx 為主介面，theme.css 為終端主題）
server/src/      後端 actions 與資料庫 schema
drizzle/         資料庫 migration
space.json       Muse Space 設定
```

## 注意事項

- 本 repo 是 Muse Space 的原始碼備份；執行環境（`@hatch/space-sdk`、模型推論、資料庫）由 Muse 平台提供，無法直接以一般方式在本地啟動。
- 不包含任何審議紀錄資料、資料庫檔案或密鑰。
- 個人使用專案；介面風格致敬原作。
