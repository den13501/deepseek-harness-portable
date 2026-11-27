# v0.2.2-rc.5 同步、隱私強化與免安裝更新

同步目標固定為官方 tag `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`，預發行，2026-11-18 發布），從 `portable/sync-0.2.2-rc.2`（`7c4d8f39ad`）建立 `portable/sync-0.2.2-rc.5`，以兩階段完成：

- **階段一（上游合併與繁中補齊）**：`6889385a9a` 合併上游 `dsh-v0.2.2-rc.5`（上游 rc.2 到 rc.5 共 19 個提交、580 個檔案變更），`321b5baa86` 補齊繁中翻譯覆蓋。
- **階段二（隱私強化與成品驗收）**：`1ff5cef3a6` 擴充固定封鎖模組清單、於推論來源端移除追蹤標頭與匿名 ID 建立、加入輕量 `fetch` 兜底守衛，並擴充打包政策檢查與完成沙盒抓包驗收。

## 範圍與限制

- 本文件記錄開發主機上的來源合併、隱私強化、來源驗證、本機未簽章成品檢查、沙盒抓包與開發主機測試目錄更新結果（見「開發主機測試目錄的更新（2026-11-27）」）。
- 家裡電腦與公司辦公電腦**尚未更新**到 `0.2.2-rc.5`。
- 僅產出本機未簽章成品；手動雲端建置工作流程已於 rc.2 階段移除。

## 隱私強化與維運決定（`1ff5cef3a6`）

- **封鎖清單擴充至 12 個模組**（`packages/boot/app-boot/src/company-privacy-policy.ts`）：
  - 沿用原有 5 個：`@deepseek-ai/dsh-client-product-analytics`、`@deepseek-ai/dsh-host-product-telemetry-otel`、`@deepseek-ai/dsh-session-telemetry-otel`、`@deepseek-ai/dsh-session-log-deepseek`、`@deepseek-ai/dsh-plugin-package-inventory-deepseek`。
  - 新增 7 個：`@deepseek-ai/dsh-otel`、`@deepseek-ai/dsh-deepseek-llm-api-extensions`、`@deepseek-ai/dsh-session-telemetry`、`@deepseek-ai/dsh-client-ui-settings-session-log`、`@deepseek-ai/dsh-client-ui-account-notifications`、`@deepseek-ai/dsh-web-search-deepseek`、`@deepseek-ai/dsh-web-deepseek-api`。
- **rc.5 網頁搜尋預設路由處理策略（使用者決定）**：上游 rc.5 移除基礎組合的固定 `searchProvider`，改讓 DeepSeek 模型路由預設走 Messages 搜尋（且不跟隨自訂基礎網址）。考量家裡環境使用自架 SearXNG MCP 或 Browser Use，而公司環境無 SearXNG 且資安設備會阻擋 DeepSeek 相關 FQDN，本次直接將 `@deepseek-ai/dsh-web-search-deepseek` 與 `@deepseek-ai/dsh-web-deepseek-api` 一併納入固定封鎖清單，避免靜默嘗試外連 `api.deepseek.com`；本機 `web-fetch-http`（不限制目標位址，維持既有決定）、MCP 與 Browser Use 維持可用。
- **推論來源端移除追蹤標頭與 `.anonymous-user-id`**（`packages/llm/llm-deepseek` 的 `adapter.ts`、`host.ts`、`types.ts`）：不再送出 `x-deepseek-harness-user-id` 與 `x-deepseek-harness-session-id`，亦不再呼叫或寫入 `.anonymous-user-id`（`types.ts` 的 `resolveUserId?` 改為選填以相容既有測試）；保留壓縮請求功能所需的 `x-deepseek-harness-compact: '1'`。
- **輕量 `fetch` 兜底守衛**（`packages/boot/app-boot/src/company-privacy-policy.ts` 的 `installCompanyFetchGuard`／`createCompanyFetchGuard`）：由 `installCompanyPrivacyPolicy(ctx)` 掛載並支援計數卸載；阻擋連往 `deepseeksvc.com`／`*.deepseeksvc.com`、`harness.deepseek.com`／`*.harness.deepseek.com` 與 `dsh-otel-collector.*` 的外連 `fetch`（不阻擋一般 LLM 推論端點），並於送出前剝除 `x-deepseek-harness-user-id`／`x-deepseek-harness-session-id` 標頭與頂層 JSON 欄位 `dsh_session_log`／`dsh_plugin_packages`。
- **打包靜態政策檢查擴充至 8 項**（`scripts/portable/package.mjs`）：除既有 6 項外，新增 `fetchGuardHook` 與 `noTrackingHeadersInAdapter`（檢查範圍限定於 `app.asar` 內的 `dsh-llm-deepseek/lib/*.js`，避免與 `company-privacy-policy` 守衛本身用來比對剝除的標頭常數混淆）。

## 繁中字典補齊（`321b5baa86`）

- `packages/client/ui-settings-web-search/src/client/locales.ts`：補齊上游 rc.5 在網頁搜尋提供方設定新增的「自動選擇」對應繁中字串。
- `packages/experimental/deepseek-chat-import/src/client/locales.ts` 與 `mount.ts`：新增並註冊 `zh-TW` 字典（共 3 檔，+39 / -4 行）。

## 來源驗證結果

Node 使用 `v24.21.0`，驗證日誌留存於 `deepseek-harness-tools\logs\rc5-0.2.2-20261126`。

| 項目 | 結果 |
|---|---|
| 隱私與 LLM 單元測試（6 檔：`company-privacy-policy`、`company-privacy`、`adapter`、`dynamic-config`、`loader-composition`、`runtime`） | 通過，235 項 |
| `scripts/verify-client-ui-i18n.ts` | 通過，1,315 檔 |
| `packages/boot/plugin-manager/tests/manager.spec.ts` | 通過，173 項 |
| Portable 來源驗證其餘 Vitest（13 檔） | 通過 |
| `scripts/portable/package.test.mjs`／`portable-update.test.mjs` | 通過，1 項／23 項 |
| `scripts/run-oxlint.ts`（異動套件與腳本 109 檔） | 通過，0 警告、0 錯誤 |
| `scripts/build.ts --scope typecheck` | 通過，5 個 gate 全過 |
| `pnpm run build` | 通過，10 個 gate 全過（381 個 client artifacts） |

## 建置與成品

成品建置來源為提交 `1ff5cef3a6dd5a77465103083f985245d06fc86a`（`dirty: false`、`unsigned: true`、`node: v24.21.0`）。

- 成品（本機，未簽章）：`.artifacts\portable\DSH-portable-0.2.2-rc.5-p1-win-x64-1ff5cef3a6dd.zip`，`631,425,185` bytes，SHA-256 為 `5BA05833594393BE629D3999ED0B55E5E958DEC720CBC8FD16EE3B0583D18806`，與 `.zip.sha256` 一致。
- 7-Zip 建立與完整性測試皆 `Everything is Ok`（980 個資料夾、8,448 個檔案、解壓前原始大小 `1,605,635,967` bytes）。
- `POLICY-CHECK.json` 靜態政策檢查 **8 項全部 `true`**：`offline`、`noMandatoryPolicy`、`noUpdaterYaml`、`policyModules`、`loaderHook`、`bootHook`、`fetchGuardHook`、`noTrackingHeadersInAdapter`。
- 成品目錄核對 `SHA256SUMS.csv`：清單 8,447 筆、磁碟 8,447 筆，未列出／缺漏／大小不符／雜湊不符皆 0，225 個路徑達 260 字元，`forbidden: []`。
- 瀏覽器：執行環境沿用 `sealed-rc2-win-x64`（`playwright-core` `1.63.0-alpha-2026-08-31`），擴充以 rc.5 來源重新準備為 `extension-rc5-0.2.2-20261127`（三個 DSH 瀏覽器套件與 `hostPackages` 皆為 `0.2.2-rc.5`）。

## 成品沙盒抓包驗收（2026-11-27）

測試腳本與報告位於 `deepseek-harness-tools\logs\rc5-0.2.2-20261126\sandbox-capture-rc5.mjs` 與 `sandbox-capture-report.json`，在隔離的本機 Mock 推論伺服器與抓取 Proxy 環境下針對成品 `DSH-portable-0.2.2-rc.5-p1-win-x64-1ff5cef3a6dd` 實測：

- **Phase 1（由 `app.asar` 以 Electron `ELECTRON_RUN_AS_NODE=1` 啟動 Packaged Host Runtime，並套用強制啟用 12 個封鎖模組的測試補丁）**：
  - 12 個封鎖模組全部維持停用，`webSearchProviders` 為 `[]`，`webFetchProviders` 為 `["http"]`。
  - 一般推論與 compaction Mock 請求皆無追蹤標頭與 `dsh_session_log`／`dsh_plugin_packages` 欄位，compaction 請求保留 `x-deepseek-harness-compact: 1`，未建立 `.anonymous-user-id`（`anonymousUserIdCreated: false`）。
  - `fetch` 兜底守衛成功攔截 `dsh-otel-collector.deepseeksvc.com` 與 `harness.deepseek.com`（Host 階段代理命中數 0），並剝除探針帶入的追蹤標頭與擴充欄位。
- **Phase 2（啟動成品 `DeepSeek Harness.exe` 18 秒冷啟動煙霧測試，使用隔離 `--user-data-dir`、`DSH_HOME` 與本機抓取 Proxy）**：
  - 18 秒後行程維持存活（`aliveAfter18s: true`）、Desktop Host 就緒（`desktopHostReady: true`）、未建立 `.anonymous-user-id`（`anonymousUserIdCreated: false`）、禁止域名命中 0 次（`forbiddenDomainHits: 0`）。
  - 總代理命中 1 次，僅為 Chromium 自身對 `redirector.gvt1.com:443` 的 `CONNECT` 請求（由測試 Proxy 回傳 502 擋下）。

## 開發主機測試目錄的更新（2026-11-27）

- **使用者回報：開發主機測試目錄已順利更新完成。**
- 唯讀查核更新後的本機 Portable 目錄（不記錄交易備份 ID 與本機絕對路徑）：
  - `BUILD-INFO.json` 為 `0.2.2-rc.5`、revision 1、commit `1ff5cef3a6dd5a77465103083f985245d06fc86a`。
  - `portable-backups` 最新交易紀錄狀態為 `state: "applied"`，轉換為 `0.2.2-rc.2+portable.1` → `0.2.2-rc.5+portable.1`；無殘留更新鎖。
  - `data\browser\enable.json` 已重新啟用並更新：`desktopVersion`、三個 DSH 瀏覽器套件與 `hostPackages` 皆為 `0.2.2-rc.5`，`playwright`／`playwright-core` 為 `1.63.0-alpha-2026-08-31`，`providerConfig` 為 `headless` `launch` 模式並指向 `app\browser\assets\chromium-1243\chrome-win64\chrome.exe`。
- 證據等級：以上檔案與設定狀態為唯讀實查所得；更新後實際介面多輪對話、SearXNG MCP 與瀏覽器實際開頁操作尚未回報實測。

## 仍未驗證

- 家裡電腦與公司辦公電腦更新至 `0.2.2-rc.5` 與實際回報結果。
- 開發主機更新至 `0.2.2-rc.5` 後的實際 GUI 多輪對話、compaction、SearXNG MCP、Browser Use 開頁與 Office／PDF 操作。
- 公司環境實地驗收（Windows LTSC、端點防護、Proxy／資安設備、網路稽核）。

## 舊版建置殘留清理（2026-11-27）

為釋放磁碟空間並保持建置樹整潔，已清理 `0.2.2-rc.5` 之前的舊版封存建置殘留（`apps/desktop/.desktop-build/targets/win-x64/unsigned-artifacts-pre-*`、舊版 `packaging-runs`、`.artifacts/portable` 的 rc.1／rc.2 ZIP 與 `.sha256`、`deepseek-harness-tools/browser-assets` 的舊版 `extension-*` 暫存目錄），並保留現行 `0.2.2-rc.5-p1` 成品、`sealed-rc2-win-x64` 瀏覽器執行環境與開發主機使用目錄內的 `data/`、`workspace/`、`portable-backups/`。
