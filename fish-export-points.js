/**
 * FISH EXPORT & PRICING MANAGER - PHUCVN MOD SKIN 3D STUDIO
 * Quản lý kiểm tra số dư, xác nhận thanh toán & trừ tiền theo cấu hình Admin
 */
(() => {
  // Bảng giá mặc định an toàn (luôn bật và có giá gốc để không bị lọt khi mạng chậm)
  window.modskinPricing = {
    enabled: true,
    mod_single_price: 20000,
    mod_four_price: 80000,
    custom_voice_price: 10000,
    dinhvi_price: 25000,
    currency_unit: 'đ',
    require_login: true,
    notice: 'Tạo mod skin Free Fire 3D và Định vị / Shader theo yêu cầu',
    role_pricing: {
      ADMIN: { mod_single_price: 20000, mod_four_price: 80000, custom_voice_price: 10000, dinhvi_price: 0 },
      USER:  { mod_single_price: 20000, mod_four_price: 80000, custom_voice_price: 10000, dinhvi_price: 25000 }
    }
  };

  const heading = () => document.getElementById('fish-mod-turns');

  // Lấy dữ liệu người dùng từ Shop (Session hoặc LocalStorage cả iframe và parent)
  window.getShopUser = async () => {
    let localUser = null;

    // 1. Đọc từ iframe localStorage
    try {
      const raw = localStorage.getItem('txh_user');
      if (raw) localUser = JSON.parse(raw);
    } catch(e) {}

    // 2. Nếu chưa có, đọc từ parent window (khi modskin nhúng trong iframe shop)
    if (!localUser && window.parent && window.parent !== window) {
      try {
        const rawP = window.parent.localStorage.getItem('txh_user');
        if (rawP) localUser = JSON.parse(rawP);
      } catch(e) {}
      if (!localUser && window.parent.currentUser) {
        localUser = window.parent.currentUser;
      }
    }

    // 3. Luôn gọi API để đồng bộ số dư và vai trò thực tế nhất từ CSDL / Session PHP
    try {
      const userApiUrl = (location.pathname.includes('/modskin') ? './api/user.json' : './api/user.json');
      const res = await fetch(userApiUrl + '?action=refresh&_t=' + Date.now(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'refresh', id: localUser?.id || 0 }),
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.success && data.user) {
          localUser = data.user;
          try { localStorage.setItem('txh_user', JSON.stringify(localUser)); } catch(e){}
          if (window.parent && window.parent !== window && window.parent.localStorage) {
            try { window.parent.localStorage.setItem('txh_user', JSON.stringify(localUser)); } catch(e){}
          }
          return localUser;
        }
      }
    } catch(e) {}

    return localUser;
  };

  // Khởi tạo Modal UI Thanh Toán
  function ensureModalUI() {
    if (document.getElementById('modskin-pay-modal-overlay')) return;

    const style = document.createElement('style');
    style.id = 'modskin-pay-modal-style';
    style.textContent = `
      #modskin-pay-modal-overlay {
        position: fixed; inset: 0; z-index: 999999;
        background: rgba(3, 7, 18, 0.88); backdrop-filter: blur(14px);
        display: none; align-items: center; justify-content: center; padding: 16px;
      }
      #modskin-pay-modal-overlay.active { display: flex; animation: msFadeIn 0.22s ease-out; }
      .ms-modal-card {
        width: min(440px, 100%); background: linear-gradient(165deg, #111827 0%, #0b0f19 100%);
        border: 1.5px solid rgba(0, 240, 255, 0.4); border-radius: 20px; padding: 26px;
        box-shadow: 0 0 50px rgba(0, 240, 255, 0.25), 0 25px 60px rgba(0,0,0,0.9);
        color: #fff; text-align: center; position: relative;
        animation: msScaleIn 0.22s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .ms-modal-icon {
        width: 60px; height: 60px; border-radius: 50%; margin: 0 auto 16px;
        display: flex; align-items: center; justify-content: center; font-size: 26px;
      }
      .ms-modal-title { font-size: 19px; font-weight: 800; margin-bottom: 8px; color: #fff; }
      .ms-modal-desc { font-size: 13.5px; color: #94a3b8; line-height: 1.5; margin-bottom: 20px; }
      .ms-price-box {
        background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 14px; padding: 14px; margin-bottom: 22px; text-align: left;
      }
      .ms-price-row {
        display: flex; justify-content: space-between; align-items: center;
        font-size: 13px; color: #cbd5e1; margin-bottom: 8px;
      }
      .ms-price-row:last-child { margin-bottom: 0; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06); }
      .ms-price-highlight { font-size: 15px; font-weight: 800; color: #00ff88; }
      .ms-modal-actions { display: flex; gap: 10px; }
      .ms-btn {
        flex: 1; padding: 12px 16px; border-radius: 10px; font-weight: 750; font-size: 13.5px;
        border: none; cursor: pointer; transition: all 0.2s; display: inline-flex;
        align-items: center; justify-content: center; gap: 8px; text-decoration: none;
      }
      .ms-btn-cancel { background: rgba(255, 255, 255, 0.08); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.12); }
      .ms-btn-cancel:hover { background: rgba(255, 255, 255, 0.15); color: #fff; }
      .ms-btn-primary {
        background: linear-gradient(135deg, #00f0ff 0%, #3b82f6 100%); color: #041021;
        box-shadow: 0 0 20px rgba(0, 240, 255, 0.4);
      }
      .ms-btn-primary:hover {
        background: linear-gradient(135deg, #38bdf8 0%, #2563eb 100%);
        box-shadow: 0 0 28px rgba(0, 240, 255, 0.6); transform: translateY(-1px);
      }
      .ms-btn-warning {
        background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color: #fff;
        box-shadow: 0 0 20px rgba(245, 158, 11, 0.4);
      }
      .ms-btn-warning:hover {
        background: linear-gradient(135deg, #fbbf24 0%, #b45309 100%);
        box-shadow: 0 0 28px rgba(245, 158, 11, 0.6); transform: translateY(-1px);
      }
      @keyframes msFadeIn { from { opacity: 0; } to { opacity: 1; } }
      @keyframes msScaleIn { from { transform: scale(0.92); opacity: 0; } to { transform: scale(1); opacity: 1; } }
    `;
    document.head.appendChild(style);

    const overlay = document.createElement('div');
    overlay.id = 'modskin-pay-modal-overlay';
    overlay.innerHTML = `
      <div class="ms-modal-card">
        <div class="ms-modal-icon" id="ms-modal-icon"></div>
        <div class="ms-modal-title" id="ms-modal-title"></div>
        <div class="ms-modal-desc" id="ms-modal-desc"></div>
        <div class="ms-price-box" id="ms-modal-box"></div>
        <div class="ms-modal-actions" id="ms-modal-actions"></div>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  // Điều hướng người dùng tới tab Nạp tiền hoặc Đăng nhập trên Shop
  function navigateShopTab(tabName) {
    try {
      if (window.parent && window.parent !== window && typeof window.parent.switchTab === 'function') {
        window.parent.switchTab(tabName);
        return;
      }
    } catch(e) {}
    window.open('../#' + tabName, '_blank');
  }

  // Hiển thị Popup Đăng Nhập
  function showLoginModal(price, serviceName) {
    return new Promise(resolve => {
      ensureModalUI();
      const overlay = document.getElementById('modskin-pay-modal-overlay');
      const icon = document.getElementById('ms-modal-icon');
      const title = document.getElementById('ms-modal-title');
      const desc = document.getElementById('ms-modal-desc');
      const box = document.getElementById('ms-modal-box');
      const actions = document.getElementById('ms-modal-actions');

      icon.style.background = 'rgba(0, 240, 255, 0.15)';
      icon.style.color = '#00f0ff';
      icon.innerHTML = '🔑';

      title.textContent = 'Yêu Cầu Đăng Nhập Tài Khoản';
      desc.textContent = `Dịch vụ "${serviceName}" yêu cầu tài khoản shop để đối soát và thanh toán (${price.toLocaleString('vi-VN')}đ).`;

      box.innerHTML = `
        <div class="ms-price-row">
          <span>Dịch vụ:</span>
          <span style="font-weight:700; color:#fff;">${serviceName}</span>
        </div>
        <div class="ms-price-row">
          <span>Tài khoản:</span>
          <span style="color:#94a3b8; font-style:italic;">Chưa đăng nhập</span>
        </div>
        <div class="ms-price-row">
          <span>Chi phí:</span>
          <span class="ms-price-highlight">${price.toLocaleString('vi-VN')}đ</span>
        </div>
      `;

      actions.innerHTML = `
        <button type="button" class="ms-btn ms-btn-cancel" id="ms-btn-close">Để sau</button>
        <button type="button" class="ms-btn ms-btn-primary" id="ms-btn-gologin">🔑 Đăng Nhập Ngay</button>
      `;

      overlay.classList.add('active');

      const close = () => {
        overlay.classList.remove('active');
        resolve(false);
      };

      document.getElementById('ms-btn-close').onclick = close;
      document.getElementById('ms-btn-gologin').onclick = () => {
        overlay.classList.remove('active');
        navigateShopTab('login');
        resolve(false);
      };
    });
  }

  // Hiển thị Popup Nạp Tiền (khi thiếu số dư)
  function showDepositModal(price, balance, serviceName) {
    return new Promise(resolve => {
      ensureModalUI();
      const overlay = document.getElementById('modskin-pay-modal-overlay');
      const icon = document.getElementById('ms-modal-icon');
      const title = document.getElementById('ms-modal-title');
      const desc = document.getElementById('ms-modal-desc');
      const box = document.getElementById('ms-modal-box');
      const actions = document.getElementById('ms-modal-actions');

      const missing = Math.max(0, price - balance);

      icon.style.background = 'rgba(239, 68, 68, 0.15)';
      icon.style.color = '#ef4444';
      icon.innerHTML = '⚠️';

      title.textContent = 'Số Dư Tài Khoản Không Đủ';
      desc.textContent = `Bạn cần nạp thêm tiền vào tài khoản để thanh toán dịch vụ "${serviceName}".`;

      box.innerHTML = `
        <div class="ms-price-row">
          <span>Số dư hiện có:</span>
          <span style="font-weight:700; color:#fff;">${Number(balance).toLocaleString('vi-VN')}đ</span>
        </div>
        <div class="ms-price-row">
          <span>Giá dịch vụ:</span>
          <span style="font-weight:700; color:#cbd5e1;">${price.toLocaleString('vi-VN')}đ</span>
        </div>
        <div class="ms-price-row">
          <span>Cần nạp thêm:</span>
          <span style="color:#ef4444; font-weight:800; font-size:15px;">${missing.toLocaleString('vi-VN')}đ</span>
        </div>
      `;

      actions.innerHTML = `
        <button type="button" class="ms-btn ms-btn-cancel" id="ms-btn-dep-close">Hủy</button>
        <button type="button" class="ms-btn ms-btn-warning" id="ms-btn-dep-action">💳 Nạp Tiền Ngay</button>
      `;

      overlay.classList.add('active');

      const close = () => {
        overlay.classList.remove('active');
        resolve(false);
      };

      document.getElementById('ms-btn-dep-close').onclick = close;
      document.getElementById('ms-btn-dep-action').onclick = () => {
        overlay.classList.remove('active');
        navigateShopTab('deposit');
        resolve(false);
      };
    });
  }

  // Hiển thị Popup Xác Nhận Trừ Tiền
  // Hiển thị Popup Xác Nhận Trừ Tiền (có chi tiết Mod + Voice)
  function showConfirmModal(serviceName, price, balance, user, extra = {}) {
    return new Promise(resolve => {
      ensureModalUI();
      const overlay = document.getElementById('modskin-pay-modal-overlay');
      const icon = document.getElementById('ms-modal-icon');
      const title = document.getElementById('ms-modal-title');
      const desc = document.getElementById('ms-modal-desc');
      const box = document.getElementById('ms-modal-box');
      const actions = document.getElementById('ms-modal-actions');

      const remain = balance - price;

      icon.style.background = 'rgba(0, 255, 136, 0.15)';
      icon.style.color = '#00ff88';
      icon.innerHTML = '💎';

      title.textContent = 'Xác Nhận Thanh Toán Dịch Vụ';
      desc.textContent = `Chi phí sẽ được trừ trực tiếp vào số dư tài khoản Shop "${user.username}".`;

      let detailHtml = `
        <div class="ms-price-row">
          <span>Dịch vụ:</span>
          <span style="font-weight:700; color:#fff;">${serviceName}</span>
        </div>
        <div class="ms-price-row">
          <span>Chức vụ:</span>
          <span style="background:rgba(0, 240, 255, 0.15); color:#00f0ff; border:1px solid rgba(0, 240, 255, 0.35); border-radius:6px; padding:2px 8px; font-weight:800; font-size:12px;">${(user?.role || 'USER').toUpperCase()}</span>
        </div>
      `;

      if (extra && extra.customVoiceText && extra.voicePrice > 0) {
        detailHtml += `
          <div class="ms-price-row">
            <span>Tiền Mod (${extra.isCombo ? '4 bản' : '1 bản'}):</span>
            <span style="color:#cbd5e1; font-weight:700;">${Number(extra.modPrice).toLocaleString('vi-VN')}đ</span>
          </div>
          <div class="ms-price-row">
            <span>Tiền Voice theo yêu cầu:</span>
            <span style="color:#38bdf8; font-weight:700;">+${Number(extra.voicePrice).toLocaleString('vi-VN')}đ</span>
          </div>
          <div class="ms-price-row" style="font-size:12px; color:#94a3b8; border:none; margin-top:-4px;">
            <span>Câu Voice gắn:</span>
            <span style="color:#00ff88; font-style:italic; max-width:210px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">"${extra.customVoiceText}"</span>
          </div>
        `;
      }

      detailHtml += `
        <div class="ms-price-row">
          <span>Số dư hiện tại:</span>
          <span style="font-weight:700; color:#fff;">${Number(balance).toLocaleString('vi-VN')}đ</span>
        </div>
        <div class="ms-price-row">
          <span>Tổng chi phí trừ:</span>
          <span class="ms-price-highlight">${Number(price).toLocaleString('vi-VN')}đ</span>
        </div>
        <div class="ms-price-row">
          <span>Số dư sau khi trừ:</span>
          <span style="color:#38bdf8; font-weight:800;">${Number(remain).toLocaleString('vi-VN')}đ</span>
        </div>
      `;

      box.innerHTML = detailHtml;

      actions.innerHTML = `
        <button type="button" class="ms-btn ms-btn-cancel" id="ms-btn-cfm-cancel">Hủy bỏ</button>
        <button type="button" class="ms-btn ms-btn-primary" id="ms-btn-cfm-ok">⚡ Xác Nhận & Thanh Toán</button>
      `;

      overlay.classList.add('active');

      document.getElementById('ms-btn-cfm-cancel').onclick = () => {
        overlay.classList.remove('active');
        resolve(false);
      };
      document.getElementById('ms-btn-cfm-ok').onclick = () => {
        overlay.classList.remove('active');
        resolve(true);
      };
    });
  }

  // Gọi API trừ tiền thực tế trên Server (Deduction)
  function updateShopBalanceDisplay(newBalance) {
    if (newBalance === undefined || newBalance === null) return;
    const formatted = new Intl.NumberFormat('vi-VN').format(newBalance) + 'đ';
    try {
      const docs = [document];
      if (window.parent && window.parent !== window && window.parent.document) {
        docs.push(window.parent.document);
      }
      docs.forEach(doc => {
        doc.querySelectorAll('.balance-badge').forEach(el => {
          el.innerHTML = '<i class="fa-solid fa-wallet"></i> ' + formatted;
        });
        const hsBal = doc.getElementById('home-stat-balance');
        if (hsBal) hsBal.textContent = formatted;
        const balH4 = doc.querySelector('#profile-tab-account .balance-card h4');
        if (balH4) balH4.textContent = formatted;
        const admBal = doc.getElementById('adm-user-balance');
        if (admBal) admBal.textContent = formatted;
      });
      if (window.parent && typeof window.parent.renderUser === 'function') {
        const u = JSON.parse(localStorage.getItem('txh_user') || '{}');
        window.parent.renderUser(u);
      }
    } catch(e) {}
  }

  async function callChargeApi(service, meta = {}) {
    const chargeUrl = (location.pathname.includes('/modskin') ? './api/charge.json' : './api/charge.json');
    const res = await fetch(chargeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service: service,
        voice_text: meta.voice_text || '',
        character: meta.character || 'alok',
        version: meta.version || (window.currentAlokVersion || ''),
        user_id: meta.user_id || 0,
        preset_id: meta.preset_id || '',
        preset_name: meta.preset_name || ''
      }),
      credentials: 'include'
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Giao dịch trừ tiền không thành công.');
    }
    if (data.order_id) {
      window.lastChargedOrderId = data.order_id;
      try { localStorage.setItem('ms_last_order_id', String(data.order_id)); } catch(e){}
      if (window.parent && window.parent !== window) {
        window.parent.lastModSkinOrderId = data.order_id;
      }
    }
    return data;
  }

  // Lấy giá hiệu dụng theo chức vụ của người dùng hiện tại
  window.getModskinPriceForUser = (serviceKey, presetId = '') => {
    if (!window.modskinPricing || !window.modskinPricing.enabled) return 0;
    let localUser = null;
    try {
      const raw = localStorage.getItem('txh_user');
      if (raw) localUser = JSON.parse(raw);
    } catch(e) {}
    if (!localUser && window.parent && window.parent !== window) {
      try {
        const rawP = window.parent.localStorage.getItem('txh_user');
        if (rawP) localUser = JSON.parse(rawP);
      } catch(e) {}
      if (!localUser && window.parent.currentUser) {
        localUser = window.parent.currentUser;
      }
    }
    const role = (localUser?.role || 'USER').toUpperCase();
    // Nếu là dinhvi_price và có presetId
    if (serviceKey === 'dinhvi_price' && presetId) {
      const rolePresetPrices = window.modskinPricing?.role_pricing?.[role]?.preset_prices;
      if (rolePresetPrices && rolePresetPrices[presetId] !== undefined && rolePresetPrices[presetId] !== null && rolePresetPrices[presetId] !== '') {
        const p = parseInt(rolePresetPrices[presetId], 10);
        if (!isNaN(p) && p >= 0) return p;
      }
      const directPresetPrices = window.modskinPricing?.preset_prices;
      if (directPresetPrices && directPresetPrices[presetId] !== undefined && directPresetPrices[presetId] !== null && directPresetPrices[presetId] !== '') {
        const p = parseInt(directPresetPrices[presetId], 10);
        if (!isNaN(p) && p >= 0) return p;
      }
    }
    
    // Tìm giá gốc mặc định (cấu hình chung)
    const baseP = parseInt(
      window.modskinPricing?.pricing?.[serviceKey] !== undefined 
        ? window.modskinPricing.pricing[serviceKey] 
        : (window.modskinPricing?.[serviceKey] || 0), 
      10
    );

    // Kiểm tra cài đặt riêng cho role (kể cả ADMIN, SELLER, CTV, VIP, USER)
    const rolePrices = window.modskinPricing?.role_pricing?.[role];
    if (rolePrices && rolePrices[serviceKey] !== undefined && rolePrices[serviceKey] !== null && rolePrices[serviceKey] !== '') {
      const p = parseInt(rolePrices[serviceKey], 10);
      if (!isNaN(p) && p >= 0) {
        return p;
      }
    }

    return isNaN(baseP) || baseP < 0 ? (serviceKey === 'dinhvi_price' ? 25000 : 0) : baseP;
  };

  // Load bảng giá từ Server / File
  window.loadModskinPricing = async () => {
    const apiPath = (location.pathname.includes('/modskin') ? './pricing.json' : './pricing.json');
    try {
      const res = await fetch(apiPath + '?_t=' + Date.now());
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object') {
          window.modskinPricing = { ...window.modskinPricing, ...data };
        }
      }
    } catch(e) {
      try {
        const res2 = await fetch('./pricing.json?_t=' + Date.now());
        if (res2.ok) {
          const data2 = await res2.json();
          if (data2 && typeof data2 === 'object') {
            window.modskinPricing = { ...window.modskinPricing, ...data2 };
          }
        }
      } catch(e2) {}
    }

    // Cập nhật tiêu đề trang
    if (heading()) {
      heading().textContent = 'IZC Mod Skin 3D Studio';
    }

    // Đồng bộ user hiện tại để hiển thị đúng giá theo chức vụ
    try { await window.getShopUser(); } catch(e){}

    // Báo sự kiện cho index.html và wardrobe-app.js
    window.dispatchEvent(new CustomEvent('modskin-pricing-updated', { detail: window.modskinPricing }));
    if (window.updateSelectionSummary) window.updateSelectionSummary();
    if (window.updateModskinButtonPrices) window.updateModskinButtonPrices();
    return window.modskinPricing;
  };

  // Khởi động nạp giá
  window._loadPricingPromise = window.loadModskinPricing();

  // Kiểm tra & TRỪ TIỀN TRƯỚC KHI TẠO FILE MOD (Nút "Tạo file mod" hoặc "Tạo 4 phiên bản")
  window.fishCheckExport = async count => {
    // 1. Luôn đợi nạp bảng giá hoàn tất
    if (window._loadPricingPromise) {
      try { await window._loadPricingPromise; } catch(e) {}
    }

    const isCombo = Number(count) === 4;
    const service = isCombo ? 'export_all' : 'export_single';

    const isEnabled = window.modskinPricing?.enabled;
    if (!isEnabled) {
      return { id: 'free-' + Date.now(), free: true, local: true, count };
    }

    // Lấy thông tin user để áp dụng bảng giá chức vụ
    const user = await window.getShopUser();
    const serviceKey = isCombo ? 'mod_four_price' : 'mod_single_price';
    const modPrice = window.getModskinPriceForUser ? window.getModskinPriceForUser(serviceKey) : (isCombo ? (window.modskinPricing.mod_four_price || 0) : (window.modskinPricing.mod_single_price || 0));

    // KIỂM TRA VOICE ĐI KÈM TRONG BỘ PHỐI HIỆN TẠI
    const customVoiceText = (window.getCustomVoiceText && window.getCustomVoiceText()) || '';
    const voicePrice = customVoiceText ? (window.getModskinPriceForUser ? window.getModskinPriceForUser('custom_voice_price') : (window.modskinPricing.custom_voice_price || 0)) : 0;

    const totalPrice = modPrice + voicePrice;
    const serviceName = isCombo
      ? ('Tạo combo 4 phiên bản mod' + (customVoiceText ? ' + Voice theo yêu cầu' : ''))
      : ('Tạo file mod (1 bản)' + (customVoiceText ? ' + Voice theo yêu cầu' : ''));

    // Nếu tổng giá = 0đ -> Cho phép tiếp tục ngay nhưng vẫn ghi nhận đơn hàng nếu đã đăng nhập
    if (totalPrice <= 0) {
      let freeOrderId = 0;
      if (user && user.id) {
        try {
          const cRes = await callChargeApi(service, {
            version: window.currentAlokVersion || '',
            voice_text: customVoiceText,
            character: (window.alokWardrobe?.assets?.characterId || 'alok'),
            user_id: user.id
          });
          freeOrderId = cRes?.order_id || 0;
        } catch(e) {}
      }
      return { id: 'free-' + Date.now(), order_id: freeOrderId, free: true, price: 0, local: true, count };
    }

    // Bắt buộc đăng nhập
    if (!user || !user.id) {
      await showLoginModal(totalPrice, serviceName);
      const err = new Error('Cần đăng nhập tài khoản Shop để xuất file mod (' + totalPrice.toLocaleString('vi-VN') + 'đ).');
      err.name = 'AbortError';
      throw err;
    }

    // KIỂM TRA SỐ DƯ: NẾU THIẾU TIỀN HOẶC 0Đ -> CHẶN LẬP TỨC
    const currentBalance = parseFloat(user.balance || 0);
    if (currentBalance < totalPrice) {
      await showDepositModal(totalPrice, currentBalance, serviceName);
      const err = new Error('Số dư tài khoản không đủ (' + currentBalance.toLocaleString('vi-VN') + 'đ). Cần có ít nhất ' + totalPrice.toLocaleString('vi-VN') + 'đ để thực hiện dịch vụ.');
      err.name = 'AbortError';
      throw err;
    }

    // HIỂN THỊ XÁC NHẬN THANH TOÁN (KÈM BẢNG GIÁ CHI TIẾT MOD + VOICE)
    const confirmed = await showConfirmModal(serviceName, totalPrice, currentBalance, user, {
      modPrice,
      voicePrice,
      customVoiceText,
      isCombo
    });
    if (!confirmed) {
      const err = new Error('Đã hủy thanh toán xuất file mod.');
      err.name = 'AbortError';
      throw err;
    }

    // THỰC HIỆN TRỪ TIỀN TRƯỚC TRÊN MÁY CHỦ
    const chargeRes = await callChargeApi(service, {
      version: window.currentAlokVersion || '',
      voice_text: customVoiceText,
      character: (window.alokWardrobe?.assets?.characterId || 'alok'),
      user_id: user.id
    });

    // Cập nhật số dư trong local sau khi trừ thành công
    if (chargeRes && chargeRes.new_balance !== undefined) {
      user.balance = chargeRes.new_balance;
      try { localStorage.setItem('txh_user', JSON.stringify(user)); } catch(e){}
      if (window.parent && window.parent !== window && window.parent.localStorage) {
        try { window.parent.localStorage.setItem('txh_user', JSON.stringify(user)); } catch(e){}
      }
      updateShopBalanceDisplay(chargeRes.new_balance);
    }

    return {
      id: chargeRes.tx_id || ('paid-' + Date.now()),
      order_id: chargeRes.order_id || 0,
      paid: true,
      price: totalPrice,
      count: count,
      local: true
    };
  };

  // Hoàn tất xuất file
  window.fishChargeExport = async ticket => {
    if (!ticket || !ticket.local) throw new Error('Phiên xuất mod skin không hợp lệ.');
    if (heading()) {
      heading().textContent = 'Đã xuất mod skin thành công' + (!ticket.free && ticket.price ? (' · ' + ticket.price.toLocaleString('vi-VN') + 'đ') : '');
    }
    return true;
  };

  // Kiểm tra & TRỪ TIỀN TRƯỚC cho nút "⚡ Tạo & Gắn vào Mod" (Voice theo yêu cầu)
  window.chargeCustomVoiceService = async (voiceText, character = 'alok') => {
    // 1. Luôn đợi nạp bảng giá hoàn tất
    if (window._loadPricingPromise) {
      try { await window._loadPricingPromise; } catch(e) {}
    }

    const isEnabled = window.modskinPricing?.enabled;
    if (!isEnabled) {
      return true;
    }

    // Lấy thông tin user để áp dụng bảng giá chức vụ
    const user = await window.getShopUser();
    const price = window.getModskinPriceForUser ? window.getModskinPriceForUser('custom_voice_price') : (window.modskinPricing.custom_voice_price || 0);
    const serviceName = 'Tạo & Gắn Voice vào Mod' + (voiceText ? ` ("${voiceText}")` : '');

    // Nếu chức vụ này được giá 0đ -> Cho qua ngay
    if (price <= 0) {
      return true;
    }

    // Bắt buộc đăng nhập
    if (!user || !user.id) {
      await showLoginModal(price, serviceName);
      return false;
    }

    // KIỂM TRA SỐ DƯ: NẾU THIẾU TIỀN HOẶC 0Đ -> CHẶN LẬP TỨC
    const currentBalance = parseFloat(user.balance || 0);
    if (currentBalance < price) {
      await showDepositModal(price, currentBalance, serviceName);
      return false;
    }

    // HIỂN THỊ XÁC NHẬN THANH TOÁN
    const confirmed = await showConfirmModal(serviceName, price, currentBalance, user);
    if (!confirmed) {
      return false;
    }

    // THỰC HIỆN TRỪ TIỀN TRƯỚC TRÊN MÁY CHỦ
    try {
      const chargeRes = await callChargeApi('apply_voice', {
        voice_text: voiceText,
        character: character,
        user_id: user.id
      });
      if (chargeRes && chargeRes.new_balance !== undefined) {
        user.balance = chargeRes.new_balance;
        try { localStorage.setItem('txh_user', JSON.stringify(user)); } catch(e){}
        if (window.parent && window.parent !== window && window.parent.localStorage) {
          try { window.parent.localStorage.setItem('txh_user', JSON.stringify(user)); } catch(e){}
        }
        updateShopBalanceDisplay(chargeRes.new_balance);
      }
      return true;
    } catch(err) {
      alert('Lỗi thanh toán voice: ' + err.message);
      return false;
    }
  };

  // Kiểm tra & TRỪ TIỀN TRƯỚC cho nút "⚡ Tạo file" (Định Vị / Shader FF)
  window.chargeDinhviService = async (presetName = '', presetId = '') => {
    // 1. Luôn đợi nạp bảng giá hoàn tất
    if (window._loadPricingPromise) {
      try { await window._loadPricingPromise; } catch(e) {}
    }

    const isEnabled = window.modskinPricing?.enabled;
    if (isEnabled === false) {
      return true;
    }

    if (!presetId) {
      presetId = document.querySelector('input[name=p]:checked')?.value || '3';
    }

    // Lấy thông tin user để áp dụng bảng giá chức vụ
    const user = await window.getShopUser();
    const price = window.getModskinPriceForUser ? window.getModskinPriceForUser('dinhvi_price', presetId) : (window.modskinPricing?.dinhvi_price || 25000);
    const serviceName = 'Tạo file Định Vị / Shader FF' + (presetName ? ` (${presetName})` : '');

    // 1. BẮT BUỘC ĐĂNG NHẬP: Người dùng chưa đăng nhập thì chặn ngay lập tức, không cho phép tạo file miễn phí
    if (!user || !user.id) {
      await showLoginModal(price > 0 ? price : 25000, serviceName);
      return false;
    }

    // 2. NẾU ĐÃ ĐĂNG NHẬP và chức vụ này được giá 0đ (ví dụ ADMIN) -> Cho qua và ghi nhận log
    if (price <= 0) {
      try {
        await callChargeApi('export_dinhvi', {
          preset_name: presetName,
          preset_id: presetId,
          user_id: user.id
        });
      } catch(e) {}
      return true;
    }

    // 3. KIỂM TRA SỐ DƯ: NẾU THIẾU TIỀN HOẶC 0Đ -> CHẶN LẬP TỨC
    const currentBalance = parseFloat(user.balance || 0);
    if (currentBalance < price) {
      await showDepositModal(price, currentBalance, serviceName);
      return false;
    }

    // 4. HIỂN THỊ XÁC NHẬN THANH TOÁN
    const confirmed = await showConfirmModal(serviceName, price, currentBalance, user);
    if (!confirmed) {
      return false;
    }

    // 5. THỰC HIỆN TRỪ TIỀN TRƯỚC TRÊN MÁY CHỦ
    try {
      const chargeRes = await callChargeApi('export_dinhvi', {
        preset_name: presetName,
        preset_id: presetId,
        user_id: user.id
      });
      if (chargeRes && chargeRes.new_balance !== undefined) {
        user.balance = chargeRes.new_balance;
        try { localStorage.setItem('txh_user', JSON.stringify(user)); } catch(e){}
        if (window.parent && window.parent !== window && window.parent.localStorage) {
          try { window.parent.localStorage.setItem('txh_user', JSON.stringify(user)); } catch(e){}
        }
        updateShopBalanceDisplay(chargeRes.new_balance);
      }
      return true;
    } catch(err) {
      alert('Lỗi thanh toán tạo file định vị: ' + (err.message || err));
      return false;
    }
  };
})();

