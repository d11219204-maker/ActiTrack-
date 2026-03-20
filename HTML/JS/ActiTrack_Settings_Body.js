// ActiTrack_Settings_Body.js
// 【功能】控制身體資料輸入表單，收集欄位值後以 POST 送往後端儲存，並檢查最大最小值限制

// 全域變數：暫存即將送出的使用者資料
let User_data_profile = {};

// 點擊「儲存」按鈕時呼叫此函式
async function saveBodySettings() {
    const heightVal = document.getElementById('input-height').value;
    const weightVal = document.getElementById('input-weight').value;

    // 必填欄位未填提示
    if (!heightVal || !weightVal) {
        alert("⚠️ 身高與體重為必填欄位！");
        return;
    }

    const h = parseFloat(heightVal);
    const w = parseFloat(weightVal);

    // 最大與最小值防呆檢查
    if (h < 50 || h > 300) { alert("❌ 身高數值異常 (限制 50~300 cm)"); return; }
    if (w < 10 || w > 500) { alert("❌ 體重數值異常 (限制 10~500 kg)"); return; }

    const ageInput = document.getElementById('input-age').value;
    if (ageInput) {
        const age = parseInt(ageInput);
        if (age < 1 || age > 150) { alert("❌ 年齡數值異常 (限制 1~150 歲)"); return; }
    }

    const bfInput = document.getElementById('input-bf').value;
    if (bfInput) {
        const bf = parseFloat(bfInput);
        if (bf < 0 || bf > 100) { alert("❌ 體脂率數值異常 (限制 0~100 %)"); return; }
    }

    const muscleInput = document.getElementById('input-muscle').value;
    if (muscleInput) {
        const muscle = parseFloat(muscleInput);
        if (muscle < 0 || muscle > 200) { alert("❌ 骨骼肌重數值異常 (限制 0~200 kg)"); return; }
    }

    const bmrInput = document.getElementById('input-bmr').value;
    if (bmrInput) {
        const bmr = parseInt(bmrInput);
        if (bmr < 500 || bmr > 5000) { alert("❌ 基礎代謝率數值異常 (限制 500~5000 kcal)"); return; }
    }

    const dobVal = document.getElementById('input-dob').value;

    // 整理成後端預期的 JSON 結構
    // parseFloat/parseInt：將字串轉為數字；選填欄位若為空則存 null
    User_data_profile = {
        "basic_info": {
            "height_cm": h,
            "weight_kg": w
        },
        "optional_info": {
            "age":                ageInput    ? parseInt(ageInput)      : null,
            "dob":                dobVal      || null,
            "body_fat_percent":   bfInput     ? parseFloat(bfInput)     : null,
            "skeletal_muscle_kg": muscleInput ? parseFloat(muscleInput) : null,
            "bmr_kcal":           bmrInput    ? parseInt(bmrInput)      : null
        },
        "last_updated": new Date().toLocaleString() // 記錄儲存時間
    };

    // 同步儲存使用者名稱（由於原 inline script 被移除，在此補上維持系統邏輯）
    const newName = document.getElementById('user-name-input').value;
    if (newName) {
        try {
            await fetch('/api/save_user_config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: newName })
            });
        } catch (e) { console.error("暱稱儲存失敗", e); }
    }

    // POST 送往後端儲存生理數據
    try {
        const response = await fetch('/api/save_profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(User_data_profile) // JS 物件 → JSON 字串
        });

        if (response.ok) {
            // 儲存成功：改為暫時變更按鈕文字作為無聲提示
            const saveBtn = document.querySelector('.btn-save');
            if (saveBtn) {
                const originalText = saveBtn.innerText;
                saveBtn.innerText = "已儲存 ✔";
                saveBtn.style.backgroundColor = "#219150";
                
                // 2 秒後恢復原始文字與顏色
                setTimeout(() => {
                    saveBtn.innerText = originalText;
                    saveBtn.style.backgroundColor = "";
                }, 2000);
            }
            if (window.syncUsernameAndAvatar) window.syncUsernameAndAvatar();
        } else {
            alert("❌ 儲存失敗，請確認伺服器狀態！");
        }
    } catch (error) {
        alert("❌ 網路錯誤，無法連線至伺服器。");
    }
}