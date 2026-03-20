// ActiTrack_Settings_Profile.js
// 【功能】控制個人資料設定頁，包含大頭貼裁切上傳、暱稱修改、字體大小設定

document.addEventListener('DOMContentLoaded', () => {
    // 取得頁面元素的參考，集中在此方便管理
    const avatarTrigger    = document.getElementById('avatar-trigger');     // 點擊頭像觸發檔案選擇
    const avatarBtnTrigger = document.getElementById('avatar-btn-trigger'); // 按鈕同樣觸發檔案選擇
    const fileInput        = document.getElementById('file-input');         // 隱藏的 <input type="file">
    const cropModal        = document.getElementById('crop-modal');         // 裁切用 Modal
    const imageToCrop      = document.getElementById('image-to-crop');      // Modal 內的 <img>
    const cropCancel       = document.getElementById('crop-cancel');
    const cropConfirm      = document.getElementById('crop-confirm');
    
    let cropper = null; // 儲存 Cropper.js 實例，方便之後銷毀

    // --- 1. Toast 通知（右下角淡入淡出的提示訊息）---
    // 用來取代 alert()，不阻斷使用者操作
    function showNotification(msg, type = 'success') {
        let toast = document.getElementById('actitrack-toast');
        if (!toast) {
            // 首次呼叫時動態建立 toast 元素並加入 body
            toast = document.createElement('div');
            toast.id = 'actitrack-toast';
            document.body.appendChild(toast);
            toast.style.cssText = `
                position:fixed; bottom:30px; right:30px;
                padding:15px 25px; border-radius:10px;
                color:#fff; font-size:16px; font-weight:bold;
                z-index:9999; box-shadow:0 4px 12px rgba(0,0,0,0.3);
                transition:opacity 0.3s, transform 0.3s;
            `;
        }
        toast.style.backgroundColor = type === 'success' ? '#2ecc71' : '#e74c3c';
        toast.style.transform = 'translateY(0)';
        toast.style.opacity   = '1';
        toast.style.display   = 'block';
        toast.innerText = msg;

        // 2.5 秒後淡出並隱藏
        setTimeout(() => {
            toast.style.opacity   = '0';
            toast.style.transform = 'translateY(20px)';
            setTimeout(() => toast.style.display = 'none', 300);
        }, 2500);
    }

    // --- 2. 大頭貼裁切與上傳 ---

    // 觸發隱藏的 <input type="file">（.click() 可程式化開啟檔案選擇對話框）
    function triggerFileInput() { if (fileInput) fileInput.click(); }
    if (avatarTrigger)    avatarTrigger.addEventListener('click', triggerFileInput);
    if (avatarBtnTrigger) avatarBtnTrigger.addEventListener('click', triggerFileInput);

    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0]; // 取得使用者選擇的檔案（單檔）
            if (file) {
                // FileReader：在瀏覽器端讀取本機檔案，轉為 Base64 後設定給 <img>
                const reader = new FileReader();
                reader.onload = (event) => {
                    if (imageToCrop) imageToCrop.src = event.target.result;
                    if (cropModal)   cropModal.style.display = 'flex'; // 顯示 Modal

                    // 若已有 Cropper 實例先銷毀再重建，避免重複
                    if (cropper) cropper.destroy();
                    cropper = new Cropper(imageToCrop, {
                        aspectRatio: 1,              // 強制 1:1 正方形裁切
                        viewMode: 1,
                        dragMode: 'move',
                        autoCropArea: 0.8,
                        restore: false, guides: false, center: false,
                        highlight: false, cropBoxMovable: false,
                        cropBoxResizable: false, toggleDragModeOnDblclick: false,
                    });
                };
                reader.readAsDataURL(file); // 開始讀取，完成後觸發 onload
            }
            fileInput.value = ''; // 清空，確保同一檔案可再次選擇
        });
    }

    function closeCropModal() {
        if (cropModal) cropModal.style.display = 'none';
        if (cropper)   { cropper.destroy(); cropper = null; }
    }
    if (cropCancel) cropCancel.addEventListener('click', closeCropModal);

    if (cropConfirm) {
        cropConfirm.addEventListener('click', () => {
            if (!cropper) return;

            // 從 Cropper 取得裁切結果的 Canvas（300x300）
            const canvas = cropper.getCroppedCanvas({
                width: 300, height: 300,
                imageSmoothingEnabled: true, imageSmoothingQuality: 'high'
            });

            // Canvas → Blob（二進位資料），再包成 FormData 上傳
            canvas.toBlob(async (blob) => {
                const formData = new FormData();
                formData.append('file', blob, 'user_avatar.jpg');

                // 上傳中禁用按鈕，防止重複送出
                const originalBtnText  = cropConfirm.innerText;
                cropConfirm.innerText  = '上傳中...';
                cropConfirm.disabled   = true;

                try {
                    const response = await fetch('/api/upload_avatar', { method: 'POST', body: formData });
                    if (response.ok) {
                        const result = await response.json();
                        if (result.status === 'success') {
                            closeCropModal();
                            showNotification('✅ 頭貼更新成功！', 'success');
                            // 更新 localStorage 的時間戳，讓其他頁面的頭像快取失效
                            localStorage.setItem('actitrack_avatar_time', new Date().getTime());
                            if (typeof window.syncUsernameAndAvatar === 'function') window.syncUsernameAndAvatar();
                        } else {
                            showNotification('❌ 圖片上傳失敗，請稍後再試。', 'error');
                        }
                    } else {
                        throw new Error('網路請求失敗');
                    }
                } catch (error) {
                    showNotification('❌ 發生錯誤，無法連接到伺服器。', 'error');
                } finally {
                    // finally：無論成功或失敗都會執行，用來恢復按鈕狀態
                    cropConfirm.innerText = originalBtnText;
                    cropConfirm.disabled  = false;
                }
            }, 'image/jpeg', 0.8); // JPEG 格式，品質 80%
        });
    }

    // --- 3. 暱稱與頭像形狀的儲存 ---
    async function updateUsername() {
        const nameInput   = document.getElementById('user-name-input');
        const shapeSelect = document.getElementById('avatar-shape-select');
        if (!nameInput) return;
        
        const newName    = nameInput.value.trim(); // 加上 trim() 清除前後空白

        // 加入暱稱防呆機制
        if (newName.length === 0 || newName.length > 20) {
            showNotification('❌ 名稱長度須介於 1~20 字元', 'error');
            return;
        }

        const newShape   = shapeSelect ? shapeSelect.value : 'circle';
        // localStorage：跨頁面持久保存的瀏覽器儲存空間
        const currentScale = localStorage.getItem('actitrack_font_scale') || 1;
        
        try {
            const response = await fetch('/api/save_user_config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: newName, avatar_shape: newShape, font_scale: parseFloat(currentScale) })
            });
            
            if (response.ok) {
                showNotification('✅ 設定與字體更新成功！', 'success');
                localStorage.setItem('actitrack_avatar_time', new Date().getTime());
                
                // 同步更新本機快取，避免下次頁面切換時被舊資料覆蓋
                const cachedData = JSON.parse(localStorage.getItem('actitrack_user_config') || '{}');
                cachedData.username     = newName;
                cachedData.avatar_shape = newShape;
                cachedData.font_scale   = parseFloat(currentScale);
                localStorage.setItem('actitrack_user_config', JSON.stringify(cachedData));
                
                if (typeof window.syncUsernameAndAvatar === 'function') window.syncUsernameAndAvatar();
            } else {
                showNotification('❌ 伺服器拒絕請求，儲存失敗。', 'error');
            }
        } catch (error) {
            showNotification('❌ 網路請求失敗。', 'error');
        }
    }

    // --- 4. 字體大小初始化（實際呼叫由 ActiTrack_User_Sync.js 負責，避免重複 fetch）---
    async function loadFontScale() {
        try {
            const response = await fetch('/api/get_user_config');
            const config   = await response.json();
            
            const savedScale = config.font_scale || localStorage.getItem('actitrack_font_scale') || 1;
            // CSS 自訂屬性（變數）：CSS 端可用 var(--font-scale) 取得此值
            document.documentElement.style.setProperty('--font-scale', savedScale);
            localStorage.setItem('actitrack_font_scale', savedScale);
            
            const select        = document.getElementById('font-scale-select');
            const customWrapper = document.getElementById('custom-scale-wrapper');
            const customInput   = document.getElementById('font-scale-custom');
            
            if (select && customWrapper && customInput) {
                const presetValues = ["0.8", "1", "1.2", "1.5"];
                if (presetValues.includes(savedScale.toString())) {
                    select.value = savedScale.toString();
                    customWrapper.style.display = 'none';
                } else {
                    // 非預設值時顯示自訂輸入欄，並轉為百分比顯示（如 1.2 → 120）
                    select.value = 'custom';
                    customWrapper.style.display = 'flex';
                    customInput.value = Math.round(savedScale * 100);
                }
            }
        } catch (e) {
            console.error("讀取字體設定失敗:", e);
        }
    }
    // loadFontScale(); // 已交由 ActiTrack_User_Sync.js 統一執行

    // --- 5. 字體選單切換邏輯（綁定至 window 供 HTML 的 onclick 呼叫）---
    window.handleFontScaleChange = function() {
        const select        = document.getElementById('font-scale-select');
        const customWrapper = document.getElementById('custom-scale-wrapper');
        const customInput   = document.getElementById('font-scale-custom');
        if (!select) return;

        if (select.value === 'custom') {
            customWrapper.style.display = 'flex'; // 顯示自訂輸入欄
            if (!customInput.value) customInput.value = 100;
            window.applyCustomFontScale();
        } else {
            customWrapper.style.display = 'none'; // 隱藏自訂輸入欄
            setFontScaleAndSave(parseFloat(select.value));
        }
    };

    // 將百分比輸入（如 120）轉為倍率（1.2）後套用
    window.applyCustomFontScale = function() {
        const customInput = document.getElementById('font-scale-custom');
        if (!customInput) return;
        
        let percentage = parseInt(customInput.value);
        if (isNaN(percentage)) percentage = 100;
        if (percentage < 50)   percentage = 50;  // 下限 50%
        if (percentage > 300)  percentage = 300; // 上限 300%
        
        customInput.value = percentage; // 超出範圍時修正顯示值
        setFontScaleAndSave(percentage / 100);
    };

    // 即時更新 CSS 變數並儲存至後端與 localStorage
    async function setFontScaleAndSave(scaleValue) {
        document.documentElement.style.setProperty('--font-scale', scaleValue);
        localStorage.setItem('actitrack_font_scale', scaleValue);

        try {
            const response = await fetch('/api/save_user_config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ font_scale: scaleValue })
            });
            if (response.ok) {
                console.log(`✅ 字體大小 ${scaleValue} 已成功存入 user_config.json`);
                const cachedData = JSON.parse(localStorage.getItem('actitrack_user_config') || '{}');
                cachedData.font_scale = scaleValue;
                localStorage.setItem('actitrack_user_config', JSON.stringify(cachedData));
            }
        } catch (error) {
            console.error("❌ 網路請求失敗:", error);
        }
    }

    window.updateUsername = updateUsername; // 暴露給 HTML 的 onclick 使用
});