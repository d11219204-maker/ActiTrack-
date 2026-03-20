// =============================================
// ActiTrack_Exercise_Record.js
// 功能：從 API 取得運動記錄，整理後以卡片形式渲染至畫面
// =============================================

/* 【全域變數】
   globalExerciseData     → 整理完成的記錄資料（排序時重複使用，避免重新呼叫 API）
   globalDynamicExNameMap → 從 API 動態取得的「class_name → 顯示名稱」翻譯字典
   globalDefaultExNameMap → 預設翻譯字典（目前為空，可手動補充） */
let globalExerciseData = null;
let globalDynamicExNameMap = {};
let globalDefaultExNameMap = {};

/* 【字串正規化函式】
   將運動名稱轉為統一格式以利比對，例如："PushUpDetector" → "pushup"
   步驟：全部轉小寫 → 移除 "detector" → 移除非英數字元 */
function cleanStringForMatch(str) {
    if (!str) return "";
    return str.toLowerCase().replace(/detector/g, "").replace(/[^a-z0-9]/g, "");
}

/* 【DOMContentLoaded】HTML 載入完成後自動執行
   依序初始化 UI、綁定排序事件、取得並渲染記錄 */
document.addEventListener('DOMContentLoaded', () => {
    ActiTrackUI.init();
    setupSortListener();
    fetchAndRenderRecords();
});

/* 【排序事件監聽】
   選單值改變時，直接用已有資料重新渲染（不重新呼叫 API） */
function setupSortListener() {
    const sortSelect = document.getElementById('sort-order');
    if (sortSelect) {
        sortSelect.addEventListener('change', (e) => {
            if (globalExerciseData) {
                renderRecords(globalExerciseData, e.target.value);
            }
        });
    }
}

/* =============================================
   【主流程：取得並渲染記錄】（非同步函式）
   步驟：
     1. 建立運動名稱翻譯字典
     2. 呼叫 API 取得原始資料
     3. 將巢狀資料攤平整理成一維陣列
     4. 呼叫 renderRecords() 渲染至畫面
============================================= */
async function fetchAndRenderRecords() {
    const container = document.getElementById('records-container');
    try {
        // --- 步驟 1：建立翻譯字典 ---
        try {
            if (menuRes.ok) {
                const menuData = await menuRes.json();
                menuData.forEach(item => {
                    // 同時登錄原始名稱與正規化名稱，提升比對容錯率
                    globalDynamicExNameMap[item.class_name] = item.display_name;
                    if (item.class_name) {
                        const cleanKey = cleanStringForMatch(item.class_name);
                        globalDynamicExNameMap[cleanKey] = item.display_name;
                    }
                });
            }
        } catch (e) {
            // 字典取得失敗時僅警告，不中斷主流程
            console.warn("無法取得動態語言對應表，將使用預設名稱", e);
        }

        // --- 步驟 2：取得原始記錄 ---
        const response = await fetch('/api/get_history_records');
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        const rawData = await response.json();
        
        if (!rawData || rawData.length === 0) {
            container.innerHTML = '<div class="loading-text">目前尚無歷史運動紀錄。</div>';
            return;
        }

        // --- 步驟 3：攤平整理資料 ---
        // 原始資料為「檔案 → session → exercise_records」的巢狀結構，展開為一維陣列
        let processedData = [];
        
        rawData.forEach(fileData => {
            // 統一視為陣列處理（相容最外層為物件或陣列的格式）
            let sessionList = Array.isArray(fileData) ? fileData : [fileData];
            
            sessionList.forEach(session => {
                if (session.exercise_records && Array.isArray(session.exercise_records)) {
                    session.exercise_records.forEach(rec => {
                        // 將時間字串拆分為日期與時刻，並轉換為毫秒供排序使用
                        // 例：「2026/02/13 15:06:07」→ datePart / timePart / parsedTimeMs
                        const timeStr = rec.timestamp || "";
                        const parts = timeStr.split(" ");
                        const datePart = parts[0] || "未知日期";
                        const timePart = parts[1] || "未知時間";
                        const parsedTimeMs = new Date(timeStr).getTime() || 0;

                        processedData.push({
                            date: datePart,
                            time: timePart,
                            parsedTimeMs: parsedTimeMs,
                            exerciseName: rec.exercise_name || "未知運動",
                            totalCount: rec.total_count || 0,
                            correctCount: rec.correct_count || 0,
                            wrongCount: rec.wrong_count || 0,
                            accuracy: rec.accuracy !== undefined ? rec.accuracy : null,
                            distanceM: rec.distance_m !== undefined ? rec.distance_m : null,
                            durationSec: rec.duration_sec !== undefined ? rec.duration_sec : null
                        });
                    });
                }
            });
        });

        globalExerciseData = processedData; // 儲存備用（排序時不需重新取得）

        if (globalExerciseData.length === 0) {
            container.innerHTML = '<div class="loading-text">目前尚無有效的歷史運動紀錄。</div>';
            return;
        }

        // --- 步驟 4：依目前排序設定渲染畫面 ---
        const sortSelect = document.getElementById('sort-order');
        const sortOrder = sortSelect ? sortSelect.value : 'desc';
        renderRecords(globalExerciseData, sortOrder);

    } catch (error) {
        console.error("載入紀錄失敗:", error);
        container.innerHTML = '<div class="loading-text" style="color:red;">資料解析失敗，請確認開發者工具 Console 的錯誤訊息。</div>';
    }
}

/* =============================================
   【渲染函式】將整理好的資料轉換為 HTML 並插入頁面
   引數：
     data      → 整理後的記錄陣列
     sortOrder → 'asc'（舊到新）或 'desc'（新到舊）
============================================= */
function renderRecords(data, sortOrder) {
    const container = document.getElementById('records-container');
    
    // 依日期分組：{ "2026/02/13": [記錄A, 記錄B], ... }
    const groupedRecords = {};
    data.forEach(record => {
        if (!groupedRecords[record.date]) groupedRecords[record.date] = [];
        groupedRecords[record.date].push(record);
    });

    // 對日期鍵排序（轉為毫秒後比較，確保跨月、跨年也正確）
    const sortedDates = Object.keys(groupedRecords).sort((a, b) => {
        const dateA = new Date(a).getTime() || 0;
        const dateB = new Date(b).getTime() || 0;
        return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    });

    let html = '';

    sortedDates.forEach(date => {
        html += `<div class="date-group">
                    <div class="date-title">📅 ${date}</div>
                    <div class="record-grid">`;
        
        let dailyRecords = groupedRecords[date];

        // 同日內依時刻排序（使用毫秒精確比較）
        dailyRecords.sort((a, b) => {
            return sortOrder === 'desc' ? b.parsedTimeMs - a.parsedTimeMs : a.parsedTimeMs - b.parsedTimeMs;
        });

        dailyRecords.forEach(record => {
            // 翻譯優先順序：動態字典 → 預設字典 → 原始名稱
            let exName = globalDynamicExNameMap[record.exerciseName] 
                      || globalDefaultExNameMap[record.exerciseName] 
                      || record.exerciseName;
            
            let statsHtml = '';

            // 有正確/錯誤次數時分開顯示，錯誤次數 > 0 則標紅
            if (record.correctCount !== undefined && record.wrongCount !== undefined) {
                statsHtml += `
                    <div class="stat-item"><span class="stat-label">正確次數</span><span class="stat-val" style="color:#27ae60;">${record.correctCount}</span></div>
                    <div class="stat-item"><span class="stat-label">錯誤次數</span><span class="stat-val" style="${(record.wrongCount > 0) ? 'color:#e74c3c;' : ''}">${record.wrongCount}</span></div>
                `;
            } else {
                // 無細分資料時只顯示總次數
                statsHtml += `<div class="stat-item"><span class="stat-label">總次數</span><span class="stat-val">${record.totalCount}</span></div>`;
            }

            // 準確率：null 時顯示 0%
            const accuracyDisplay = record.accuracy !== null ? `${record.accuracy}%` : '0%';
            statsHtml += `<div class="stat-item"><span class="stat-label">準確率</span><span class="stat-val">${accuracyDisplay}</span></div>`;

            // 運動時長：null 時顯示「未知」
            const durationDisplay = record.durationSec !== null ? `${record.durationSec} 秒` : "未知";
            statsHtml += `<div class="stat-item"><span class="stat-label">運動時長</span><span class="stat-val">${durationDisplay}</span></div>`;
            
            // 移動距離：僅在有資料時顯示（如跑步類運動）
            if (record.distanceM !== null) {
                statsHtml += `<div class="stat-item"><span class="stat-label">移動距離</span><span class="stat-val">${record.distanceM} 公尺</span></div>`;
            }

            // 用模板字串組合單張卡片 HTML
            html += `
                    <div class="record-card">
                        <div class="record-header">
                            <span class="time-badge">🕒 ${record.time}</span>
                            <span class="ex-name">${exName}</span>
                        </div>
                        <div class="record-body">
                            ${statsHtml}
                        </div>
                    </div>
            `;
        });
        html += `</div></div>`;
    });
    
    // 全部組裝完成後一次性寫入 DOM（效能較佳）
    container.innerHTML = html;
}