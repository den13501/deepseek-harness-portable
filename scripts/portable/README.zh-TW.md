# DSH Portable 繁體中文測試版

這是未簽章衍生測試包，不是官方發行版。版本與來源提交見 BUILD-INFO.json；若 dirty 為 true，提交無法完整定位此成品來源。當次靜態政策檢查見 POLICY-CHECK.json，不等於公司環境驗收或零外傳證明。

完整解壓縮到本機可寫入短路徑後，執行 Start-DSH.cmd，不要直接開 app 內的 EXE。不需要系統管理員權限；遇到端點防護阻擋時交由 IT 處理，不要繞過。

首次啟動建立獨立 data 與 workspace。設定繁體中文，選擇工作區並建立對話；模型只使用核准端點與測試資料。請分別驗證多輪／取消、重啟保存、工具讀寫、Office／PDF、作業系統相容性與核准的網路監控。

固定政策停用十二個已知 Harness 內建收集、遙測、請求擴充、通知與 DeepSeek 雲端搜尋／擷取模組，從推論來源端移除 `x-deepseek-harness-user-id`／`x-deepseek-harness-session-id` 標頭且不主動建立 `.anonymous-user-id`（保留壓縮標記 `x-deepseek-harness-compact`），並於啟動時掛載輕量 `fetch` 兜底守衛（阻擋遙測／Harness 服務域名並剝除追蹤標頭與擴充欄位），但不控制第三方外掛與正常推論服務的資料處理。Portable 不保證完全無痕，系統與工具可能留下暫存。

ZIP.sha256 驗證整包；SHA256SUMS.csv 記錄包內其他檔案的相對路徑與雜湊。此包不帶既有個人資料；啟動後 data 可能含憑證與聊天，workspace 可能含工作文件，不可把已使用目錄整包重新分享。保留 app 內授權與第三方聲明。

## 更新既有免安裝包

1. 保留可信來源的新 ZIP 與校驗檔，驗證 SHA-256，再將新包完整解壓到另一個空目錄。不要先啟動新包，不要把舊 data 複製進新包。
2. 關閉所有 DSH 視窗及 Desktop Host，不要在更新期間重新開啟；也不要直接執行內部 EXE。備份作業需要舊程式、完整 data 與新版程式暫存所需的可用空間。
3. 從乾淨新包執行 Check-Update.cmd，輸入舊包的完整目錄。預檢不修改新舊包；來源必須比目標版本新，且檔案清單、雜湊、離線政策與 runtime 版本必須一致。
4. 從同一乾淨新包執行 Update-DSH.cmd，輸入舊包目錄，確認資訊後輸入 UPDATE。工具先在舊包 portable-backups 建立並驗證程式與完整 data 快照，再整批替換程式；顯示完成後記下 backupId。
5. 繼續使用原來舊包位置的 Start-DSH.cmd。data 與 workspace 路徑未變。browser 不會因更新而自動啟用；需要時關閉 DSH，從使用目錄執行 Enable-Browser.cmd。停用則執行 Disable-Browser.cmd。重啟後仍須確認模型、外掛相容性與實際工具呼叫。
6. 舊包若已啟用 browser，預檢與更新結果會提示重新啟用。此時先在使用目錄執行一次 Enable-Browser.cmd，再執行 Start-DSH.cmd。Enable 會先驗證並移除舊版 browser 套件、profile 依賴與設定區塊，再部署新版套件；若舊套件、依賴或 payload 曾被手動修改，會在任何變更前停止。

這是本機、離線、需確認的更新，不是背景下載或官方自動更新。只支援本衍生包的 app、data、workspace 結構與預期啟動器；不支援直接更新一般安裝版或猜測其他資料根目錄。根目錄的自訂檔案不刪除；新版管理的啟動器、說明、版本與雜湊檔會更新。來源若已含 data、workspace 或其他額外檔案會拒絕。資料內的符號連結／junction 會拒絕，不能靜默略過。

更新工具不綁定建置機、磁碟代號或根目錄名稱；在其他符合執行條件的 Windows x64 電腦上，指定當地既有包的完整路徑即可。啟動器及更新入口使用自身位置與包內 Node，不要求系統安裝 Node。來源與目標可使用不同名稱，但不能互相包含；內部 app／data／workspace 結構須維持不變。目標磁碟需支援備份存取權限設定；任意網路磁碟或檔案系統未經驗證。

使用者 Skills 可能在 data/home/skills、workspace 的 .dsh/skills 或 .agents/skills，以及包外 agentsHome 或自訂目錄。MCP 執行檔、外掛本地來源、工作區可能使用絕對路徑；工具不搬移、不重寫、不下載這些外部資源，也不保證跨電腦可用。外部目錄與工作文件請另外備份。第三方外掛的版本相容性可能改變，保留設定不代表外掛一定可執行。

## 回復與中斷處理

保留乾淨新包，從其中執行 Restore-DSH.cmd，輸入原使用目錄與 backupId，確認後輸入 RESTORE。回復會還原舊程式及升級前完整 data；升級後新增的聊天或設定不會自動合併，而是保留在該次回復證據目錄的 displaced/data。workspace 與包外檔案不回復。不要只換回舊 EXE：新版資料格式不保證可降版讀取。

程式替換失敗時會嘗試自動回復程式並保留證據；若自動回復失敗或斷電，請保持 DSH 關閉，使用乾淨新包的回復入口。不要刪除 .portable-update.lock 或 profile lock 來強行啟動，也不要移動原使用目錄。回復會驗證快照；發現損毀、其他作業的鎖或仍存活的更新程序即停止。不要在回復前手動刪除備份。

每份備份綁定建立時的目標完整路徑。更新後若改名或搬移使用目錄，原備份不能直接回復；應先關閉 DSH 並恢復原路徑，不可改寫交易紀錄。跨電腦搬移還可能受備份 ACL、外部絕對路徑及使用者權限限制，不等同在另一台電腦原地更新。

portable-backups 含 API Key、授權資料、聊天及可能的私人文件；新建快照限制為目前 Windows 使用者與 SYSTEM 存取，仍需依組織政策保護磁碟。使用過的目錄與備份不可重新打包或上傳。雜湊只驗證完整性，不證明來源可信；本包仍未簽章。

## 外接搜尋與網頁擷取（MCP）

內建的 DeepSeek 雲端搜尋與擷取模組（`web-search-deepseek` 與 `web-deepseek-api`）已由固定政策停用，不會往 DeepSeek 雲端送出搜尋詞或原始提問；本機網頁擷取（`web-fetch-http`）與 Browser Use 仍可使用，本機擷取為直接連線，不限制目標位址，可連到本機與內網。若需要網頁搜尋，可用 Browser Use 或在有架設的環境以 MCP 外接自己的 SearXNG 服務，不需要修改程式。

做法：在 DSH 的 MCP 伺服器設定中新增一個伺服器，或在使用者 profile 的 `cordis.patch.yml` 的 `@deepseek-ai/dsh-mcp-manager` 列（id 為 `mcp`）的 `servers` 加入一項。`servers` 以伺服器名稱為鍵，名稱限 `[A-Za-z0-9_-]{1,32}` 且不可重複，工具會以 `mcp__<名稱>__<工具>` 出現。

```yaml
- id: mcp
  config:
    servers:
      searxng:
        transport: streamable-http
        url: http://127.0.0.1:8081/mcp
```

注意事項：

- 用 patch 檔寫 `servers` 會取代該列整份 `servers`，不是合併；要保留既有伺服器，需一併寫入，或改用設定頁逐項編輯。
- 離線包不可用 `npx -y` 這類執行時下載的啟動方式。stdio 請指向已預先放好的本機執行檔或指令碼；HTTP 請連到已在執行的服務。
- stdio 子行程會移除名稱看起來像憑證的環境變數與所有 `DSH_*` 變數；需要的值請明確寫在該伺服器的 `env`，或使用憑證提供者的 `${credential:名稱}`，不要把金鑰直接寫進 YAML。
- 模型會同時看到內建 `web_search`／`web_fetch` 與外接工具。公司端沒有雲端金鑰時，內建搜尋會在呼叫時失敗；若希望模型只用外接工具，請在模型指示中說明，或關閉 `tool-web`。
- 外接服務回傳的網頁內容會進入模型上下文與對話紀錄。公司網路稽核若有要求，需由 IT 另行核准外接服務的位址。
- 既有的 `dsh-mcp-client` 列（例如 profile 裡自行加入的 stdio 伺服器）與 MCP 管理共存時，`serverName` 不可相同。
- 目前只由原始碼與上游文件確認以上行為，尚未在本包實測外接 SearXNG 或擷取服務；實測結果須另行記錄。
