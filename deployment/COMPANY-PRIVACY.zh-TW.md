# 公司版 Harness 額外回傳停用政策

## 範圍與維護

這個來源分支在共用 `boot()` 安裝固定公司政策，不讀環境變數或使用者設定，適用透過此啟動入口的 Desktop 與 CLI。不是只改預設值，也不刪除上游模組。

政策唯一清單與守衛實作位於 `packages/boot/app-boot/src/company-privacy-policy.ts`。`COMPANY_BLOCKED_MODULES` 固定停用十二個已知模組（依模組名稱與套件子路徑匹配，不依 entry ID）：

- 原有五項（產品分析收集／傳輸、OTel Session 上傳、官方模型請求擴充）：
  - `@deepseek-ai/dsh-client-product-analytics`
  - `@deepseek-ai/dsh-host-product-telemetry-otel`
  - `@deepseek-ai/dsh-session-telemetry-otel`
  - `@deepseek-ai/dsh-session-log-deepseek`
  - `@deepseek-ai/dsh-plugin-package-inventory-deepseek`
- `0.2.2-rc.5` 新增七項（OTel 基礎、擴充註冊、遙測設定／帳號通知介面、DeepSeek 雲端搜尋／擷取提供方）：
  - `@deepseek-ai/dsh-otel`
  - `@deepseek-ai/dsh-deepseek-llm-api-extensions`
  - `@deepseek-ai/dsh-session-telemetry`
  - `@deepseek-ai/dsh-client-ui-settings-session-log`
  - `@deepseek-ai/dsh-client-ui-account-notifications`
  - `@deepseek-ai/dsh-web-search-deepseek`
  - `@deepseek-ai/dsh-web-deepseek-api`

Loader 的通用 `loader/entry-disabled` waterfall 在 entry 有效停用判斷與直接 `init()` 生效，涵蓋組態重新載入、巢狀 Include、變更 ID 與動態啟用。一般 `disabled: false` 不能覆寫公司政策。設定表單與 client 模組投影應以有效停用狀態／運作中的 fiber 為準，不另修改翻譯字典。

此外包含兩層額外防護：

- 推論來源端清除（`packages/llm/llm-deepseek` 的 `adapter.ts`、`host.ts`、`types.ts`）：對外模型請求不再帶入 `x-deepseek-harness-user-id` 與 `x-deepseek-harness-session-id` 標頭，且不再建立或寫入 `.anonymous-user-id`；僅保留壓縮流程功能所需的 `x-deepseek-harness-compact`（`'1'`）。
- 輕量 `fetch` 兜底守衛（`installCompanyFetchGuard`／`createCompanyFetchGuard`）：由 `installCompanyPrivacyPolicy(ctx)` 一併安裝並採計數卸載；阻擋連往 `deepseeksvc.com`／`*.deepseeksvc.com`、`harness.deepseek.com`／`*.harness.deepseek.com` 與 `dsh-otel-collector.*` 的 `fetch` 請求（不阻擋正常 LLM 推論端點），並對允許送出的請求剝除 `x-deepseek-harness-user-id`／`x-deepseek-harness-session-id` 標頭及頂層 JSON 欄位 `dsh_session_log`／`dsh_plugin_packages`。

保留本機對話紀錄、正常模型 messages、工具、本機 `web-fetch-http`、MCP（如自架 SearXNG）、Browser Use、手動匯出與本機外掛清單功能。停用透過政策執行，不從原始碼刪除上游模組。

## 邊界

這不是作業系統網路沙箱，也不能防止任意第三方插件、直接用程式 API 掛載模組、修改公司來源碼，或瀏覽器／Chromium 自身的背景連線（例如成品啟動時 Chromium 內建的 `redirector.gvt1.com` 連線）。絕對路徑／別名匯入不在目前套件名稱比對保證內。SDK 嵌入者若不使用共用 boot，須另行評估。

新上游機制不會自動進入禁止清單；同步時必須檢查新增的事件傳輸、HTTP 目的地、追蹤標頭與模型請求擴充欄位。不保證模型供應商如何處理正常推論資料。

## 驗證

- `packages/boot/app-boot/tests/company-privacy-policy.spec.ts`：十二個封鎖模組、子路徑、動態更新、直接 init、巢狀設定重載、`fetch` 兜底守衛（域名封鎖、標頭／JSON 欄位剝除、計數卸載）與正常插件行為。
- `packages/llm/llm-deepseek/tests/company-privacy.spec.ts`、`adapter.spec.ts`、`dynamic-config.spec.ts`、`loader-composition.spec.ts`、`runtime.spec.ts`：本機 HTTP 假模型確認正常推論與壓縮可完成，請求不含追蹤標頭與 `dsh_session_log`／`dsh_plugin_packages`，保留 `x-deepseek-harness-compact: 1`，且不建立 `.anonymous-user-id`。
- 發行前跑 `scripts/portable/validate.mjs`、相關單元與回歸測試及 Host／Client typecheck，再完整重建。
- 成品靜態檢查（`POLICY-CHECK.json`）涵蓋八項指標（含 `policyModules`、`fetchGuardHook`、`noTrackingHeadersInAdapter` 等），打包後仍需配合沙盒抓包驗收與實際 GUI／對話檢查；來源測試通過不等於成品驗收完成。

同步上游時將政策、推論端清理、`fetch` 守衛與測試作為獨立維護單元，避免與繁中翻譯／LTSC 修補混在同一 commit。不得以 reset／clean 丟棄既有工作樹變更。
