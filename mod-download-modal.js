/**
 * MOD DOWNLOAD MODAL - PHUCVN STORE
 * Cung cấp hộp thoại chọn 3 định dạng tải xuống:
 * 1. File .3105 (App 3105 trên iPhone / iPad)
 * 2. File .ZIP (ZArchiver Android & Filza iOS)
 * 3. File Gốc (Raw Bundle Game không nén)
 */
(function() {
  'use strict';

  // 1. Hàm kích hoạt tải file dạng Blob an toàn trên mọi thiết bị
  window.triggerDownloadBlob = function(fileBytes, fileName, mimeType = 'application/octet-stream') {
    if (!fileBytes) return;
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.saveFile) {
      const CHUNK = 65536;
      const parts = [];
      const u8 = (fileBytes instanceof Uint8Array) ? fileBytes : new Uint8Array(fileBytes);
      for (let i = 0; i < u8.length; i += CHUNK)
        parts.push(String.fromCharCode.apply(null, u8.subarray(i, Math.min(i + CHUNK, u8.length))));
      window.webkit.messageHandlers.saveFile.postMessage({ name: fileName, b64: btoa(parts.join('')) });
    } else {
      const blob = (fileBytes instanceof Blob) ? fileBytes : new Blob([fileBytes], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  };

  // 2. Chèn CSS cho Modal nếu chưa có
  function injectModalStyles() {
    if (document.getElementById('mod-dl-modal-styles')) return;
    const style = document.createElement('style');
    style.id = 'mod-dl-modal-styles';
    style.textContent = `
      .mod-dl-overlay {
        position: fixed;
        inset: 0;
        z-index: 10005;
        background: rgba(4, 8, 20, 0.88);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        opacity: 0;
        visibility: hidden;
        transition: opacity 0.25s ease, visibility 0.25s ease;
        box-sizing: border-box;
      }
      .mod-dl-overlay.active {
        opacity: 1;
        visibility: visible;
      }
      .mod-dl-dialog {
        width: min(640px, 100%);
        max-height: 92vh;
        overflow-y: auto;
        background: linear-gradient(165deg, rgba(14, 26, 52, 0.98) 0%, rgba(6, 14, 28, 0.99) 100%);
        border: 1.5px solid #00f0ff;
        border-radius: 22px;
        padding: 24px;
        color: #fff;
        box-shadow: 0 0 50px rgba(0, 240, 255, 0.35), 0 25px 80px rgba(0, 0, 0, 0.95);
        position: relative;
        transform: scale(0.96);
        transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        box-sizing: border-box;
      }
      .mod-dl-overlay.active .mod-dl-dialog {
        transform: scale(1);
      }
      .mod-dl-close-x {
        position: absolute;
        top: 18px;
        right: 18px;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: #cbd5e1;
        font-size: 18px;
        cursor: pointer;
        display: grid;
        place-items: center;
        transition: all 0.2s ease;
      }
      .mod-dl-close-x:hover {
        background: rgba(255, 107, 129, 0.25);
        border-color: #ff6b81;
        color: #ff6b81;
        transform: rotate(90deg);
      }
      .mod-dl-header {
        margin-bottom: 18px;
        padding-right: 36px;
      }
      .mod-dl-title {
        font-size: 20px;
        font-weight: 900;
        color: #fff;
        display: flex;
        align-items: center;
        gap: 8px;
        text-shadow: 0 0 16px rgba(0, 240, 255, 0.6);
      }
      .mod-dl-subtitle {
        font-size: 13px;
        color: #94a3b8;
        margin-top: 5px;
        line-height: 1.5;
      }
      .mod-dl-cards {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .mod-dl-card {
        border-radius: 16px;
        padding: 15px 16px;
        transition: all 0.2s ease;
        box-sizing: border-box;
      }
      .mod-dl-card-3105 {
        background: linear-gradient(135deg, rgba(0, 240, 255, 0.08) 0%, rgba(2, 132, 199, 0.12) 100%);
        border: 1.5px solid rgba(0, 240, 255, 0.4);
        box-shadow: 0 0 20px rgba(0, 240, 255, 0.1);
      }
      .mod-dl-card-zip {
        background: linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(5, 150, 105, 0.12) 100%);
        border: 1.5px solid rgba(16, 185, 129, 0.4);
        box-shadow: 0 0 20px rgba(16, 185, 129, 0.1);
      }
      .mod-dl-card-raw {
        background: linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, rgba(217, 119, 6, 0.12) 100%);
        border: 1.5px solid rgba(245, 158, 11, 0.35);
        box-shadow: 0 0 20px rgba(245, 158, 11, 0.1);
      }
      .mod-dl-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 6px;
        flex-wrap: wrap;
      }
      .mod-dl-card-title {
        font-size: 14.5px;
        font-weight: 800;
        color: #f8fafc;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .mod-dl-badge {
        font-size: 10px;
        font-weight: 800;
        padding: 3px 8px;
        border-radius: 99px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .mod-dl-badge-3105 {
        background: rgba(0, 240, 255, 0.2);
        color: #00f0ff;
        border: 1px solid rgba(0, 240, 255, 0.45);
      }
      .mod-dl-badge-zip {
        background: rgba(16, 185, 129, 0.2);
        color: #34d399;
        border: 1px solid rgba(16, 185, 129, 0.45);
      }
      .mod-dl-badge-raw {
        background: rgba(245, 158, 11, 0.2);
        color: #fbbf24;
        border: 1px solid rgba(245, 158, 11, 0.45);
      }
      .mod-dl-card-desc {
        font-size: 12px;
        color: #94a3b8;
        margin: 0 0 10px;
        line-height: 1.45;
      }
      .mod-dl-btn-group {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .mod-dl-btn {
        padding: 10px 14px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 750;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        transition: all 0.2s ease;
        text-decoration: none;
        border: none;
        flex: 1 1 180px;
      }
      .mod-dl-btn-3105-th {
        background: linear-gradient(135deg, #00f0ff 0%, #0284c7 100%);
        color: #020617;
        box-shadow: 0 0 16px rgba(0, 240, 255, 0.35);
      }
      .mod-dl-btn-3105-th:hover {
        transform: translateY(-2px);
        box-shadow: 0 0 24px rgba(0, 240, 255, 0.55);
      }
      .mod-dl-btn-3105-max {
        background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
        color: #fff;
        box-shadow: 0 0 16px rgba(245, 158, 11, 0.35);
      }
      .mod-dl-btn-3105-max:hover {
        transform: translateY(-2px);
        box-shadow: 0 0 24px rgba(245, 158, 11, 0.55);
      }
      .mod-dl-btn-zip {
        background: linear-gradient(135deg, #10b981 0%, #059669 100%);
        color: #fff;
        box-shadow: 0 0 16px rgba(16, 185, 129, 0.35);
      }
      .mod-dl-btn-zip:hover {
        transform: translateY(-2px);
        box-shadow: 0 0 24px rgba(16, 185, 129, 0.55);
      }
      .mod-dl-btn-raw {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: #e2e8f0;
      }
      .mod-dl-btn-raw:hover {
        background: rgba(255, 255, 255, 0.16);
        border-color: rgba(255, 255, 255, 0.35);
        color: #fff;
      }
      .mod-dl-toast {
        margin-top: 14px;
        padding: 9px 12px;
        border-radius: 10px;
        background: rgba(16, 185, 129, 0.15);
        border: 1px solid rgba(16, 185, 129, 0.4);
        color: #34d399;
        font-size: 12px;
        display: none;
        align-items: center;
        gap: 6px;
      }
      .mod-dl-footer {
        margin-top: 16px;
        padding-top: 14px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }
      .mod-dl-footer-note {
        font-size: 11.5px;
        color: #64748b;
      }
      .mod-dl-btn-close {
        padding: 8px 18px;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.18);
        color: #94a3b8;
        border-radius: 9px;
        font-size: 12px;
        cursor: pointer;
        font-weight: 600;
      }
      .mod-dl-btn-close:hover {
        background: rgba(255, 255, 255, 0.12);
        color: #fff;
      }
    `;
    document.head.appendChild(style);
  }

  // 3. Hàm mở Modal chọn 3 định dạng tải về
  window.openModDownloadModal = function({
    title = '🎉 TẠO FILE MOD THÀNH CÔNG',
    subtitle = 'File mod đã được tạo và lưu trữ an toàn vào Đơn Hàng. Chọn 1 trong 3 định dạng bạn cần để tải về máy:',
    file3105List = [], // Array of { name, bytes, isMax, label }
    zipList = [],      // Array of { name, bytes, label, isMaster }
    rawList = []       // Array of { name, bytes, label }
  }) {
    injectModalStyles();

    let overlay = document.getElementById('mod-dl-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'mod-dl-overlay';
      overlay.className = 'mod-dl-overlay';
      document.body.appendChild(overlay);
    }

    const showToast = (fname) => {
      const toast = overlay.querySelector('#mod-dl-toast');
      if (toast) {
        toast.style.display = 'flex';
        toast.innerHTML = `✓ <b>Đang tải xuống:</b> ${fname}`;
        setTimeout(() => { if (toast) toast.style.display = 'none'; }, 5000);
      }
    };

    // Render HTML nội dung Modal
    overlay.innerHTML = `
      <div class="mod-dl-dialog" role="dialog" aria-modal="true" aria-labelledby="mod-dl-title">
        <button type="button" class="mod-dl-close-x" id="mod-dl-btn-x" title="Đóng">✕</button>
        <div class="mod-dl-header">
          <div class="mod-dl-title" id="mod-dl-title">${title}</div>
          <div class="mod-dl-subtitle">${subtitle}</div>
        </div>

        <div class="mod-dl-cards">

          <!-- 1. LỰA CHỌN 1: FILE .3105 -->
          <div class="mod-dl-card mod-dl-card-3105">
            <div class="mod-dl-card-head">
              <div class="mod-dl-card-title">
                <span>📱</span> <b>1. Tải file .3105 (App 3105 iOS)</b>
              </div>
              <span class="mod-dl-badge mod-dl-badge-3105">🍎 KHUYÊN DÙNG CHO iOS</span>
            </div>
            <p class="mod-dl-card-desc">
              Định dạng độc quyền cho <b>App 3105</b> trên iPhone / iPad. Cài đặt 1 chạm tự động, không cần giải nén hay dùng máy tính.
            </p>
            <div class="mod-dl-btn-group" id="group-3105"></div>
          </div>

          <!-- 2. LỰA CHỌN 2: FILE .ZIP -->
          <div class="mod-dl-card mod-dl-card-zip">
            <div class="mod-dl-card-head">
              <div class="mod-dl-card-title">
                <span>🗂️</span> <b>2. Tải file .ZIP (Đầy đủ thư mục)</b>
              </div>
              <span class="mod-dl-badge mod-dl-badge-zip">🤖 ANDROID &amp; 📂 FILZA</span>
            </div>
            <p class="mod-dl-card-desc">
              Gói nén chuẩn đường dẫn thư mục game, kèm file bản quyền và hướng dẫn. Dùng cho ZArchiver trên Android và Filza trên iOS.
            </p>
            <div class="mod-dl-btn-group" id="group-zip"></div>
          </div>

          <!-- 3. LỰA CHỌN 3: FILE GỐC (RAW BUNDLE) -->
          <div class="mod-dl-card mod-dl-card-raw">
            <div class="mod-dl-card-head">
              <div class="mod-dl-card-title">
                <span>📄</span> <b>3. Tải file gốc (Raw Bundle Game)</b>
              </div>
              <span class="mod-dl-badge mod-dl-badge-raw">⚡ FILE GỐC ĐÃ MOD</span>
            </div>
            <p class="mod-dl-card-desc">
              File bundle game nguyên bản đã mod (assetindexer / shaders / avatar), dùng để dán đè trực tiếp vào thư mục game bằng tay.
            </p>
            <div class="mod-dl-btn-group" id="group-raw"></div>
          </div>

        </div>

        <div id="mod-dl-toast" class="mod-dl-toast"></div>

        <div class="mod-dl-footer">
          <span class="mod-dl-footer-note">💡 Mẹo: Bạn có thể bấm tải cả 3 định dạng. File cũng được lưu tại mục Đơn Hàng.</span>
          <button type="button" class="mod-dl-btn-close" id="mod-dl-btn-close">✕ Đóng cửa sổ</button>
        </div>
      </div>
    `;

    // Nạp nút cho Nhóm 1: .3105 (LUÔN LUÔN CÓ NÚT BẤM)
    const g3105 = overlay.querySelector('#group-3105');
    const valid3105List = (file3105List || []).filter(item => !item.isMax);
    if (valid3105List.length > 0) {
      valid3105List.forEach((item, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mod-dl-btn mod-dl-btn-3105-th';
        btn.innerHTML = `<span>📱</span> ${item.label || 'Tải bản FFVN (.3105)'}`;
        btn.onclick = () => {
          showToast(item.name);
          window.triggerDownloadBlob(item.bytes, item.name, 'application/octet-stream');
        };
        g3105.appendChild(btn);
      });
    } else {
      const btnVN = document.createElement('button');
      btnVN.type = 'button';
      btnVN.className = 'mod-dl-btn mod-dl-btn-3105-th';
      btnVN.innerHTML = '<span>📱</span> Tải bản FFVN (.3105)';
      btnVN.onclick = async () => {
        btnVN.disabled = true;
        btnVN.innerHTML = '<span>⏳</span> Đang tạo file .3105…';
        try {
          if (typeof window.build3105OnDemand === 'function') {
            const pkg = await window.build3105OnDemand(false);
            showToast(pkg.name);
            window.triggerDownloadBlob(pkg.bytes, pkg.name, 'application/octet-stream');
          } else {
            showToast('ModSkin_FFVN_IZC.3105');
          }
        } catch(e) {
          alert('Không thể tạo gói .3105: ' + (e.message || e));
        } finally {
          btnVN.disabled = false;
          btnVN.innerHTML = '<span>📱</span> Tải bản FFVN (.3105)';
        }
      };
      g3105.appendChild(btnVN);
    }

    // Nạp nút cho Nhóm 2: .ZIP
    const gzip = overlay.querySelector('#group-zip');
    if (zipList.length > 0) {
      zipList.forEach((item, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mod-dl-btn mod-dl-btn-zip';
        btn.innerHTML = `<span>🗂️</span> ${item.label || ('Tải file .ZIP: ' + item.name)}`;
        btn.onclick = () => {
          showToast(item.name);
          window.triggerDownloadBlob(item.bytes, item.name, 'application/zip');
        };
        gzip.appendChild(btn);
      });
    } else {
      gzip.innerHTML = '<span style="color:#64748b; font-size:12px;">(Không khả dụng cho lựa chọn này)</span>';
    }

    // Nạp nút cho Nhóm 3: RAW BUNDLE (LUÔN LUÔN CÓ NÚT BẤM)
    const graw = overlay.querySelector('#group-raw');
    if (rawList.length > 0) {
      rawList.forEach((item, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mod-dl-btn mod-dl-btn-raw';
        btn.innerHTML = `<span>📄</span> ${item.label || ('Tải file gốc: ' + item.name)}`;
        btn.onclick = () => {
          showToast(item.name);
          window.triggerDownloadBlob(item.bytes, item.name, 'application/octet-stream');
        };
        graw.appendChild(btn);
      });
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mod-dl-btn mod-dl-btn-raw';
      btn.innerHTML = '<span>📄</span> Tải file gốc (Raw Bundle)';
      btn.onclick = () => {
        showToast('avatar.bundle');
      };
      graw.appendChild(btn);
    }

    // Xử lý sự kiện đóng Modal
    const closeModal = () => {
      overlay.classList.remove('active');
    };
    overlay.querySelector('#mod-dl-btn-x').onclick = closeModal;
    overlay.querySelector('#mod-dl-btn-close').onclick = closeModal;
    overlay.onclick = (e) => {
      if (e.target === overlay) closeModal();
    };

    const onKey = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        document.removeEventListener('keydown', onKey);
      }
    };
    document.addEventListener('keydown', onKey);

    // Mở modal lập tức
    overlay.classList.add('active');
  };
})();
