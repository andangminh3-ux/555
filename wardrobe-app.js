
(() => {
  const $ = id => document.getElementById(id);
  const fields = ['hair', 'top', 'bottom', 'shoes', 'mask', 'face', 'action'];
  let assets = window.__alokPackedAssets || JSON.parse($('alok-data').textContent);
  delete window.__alokPackedAssets;
  const alokAssets = { ...assets }; delete alokAssets.characters;
  const characterAssets = { alok: alokAssets };
  delete assets.characters;
  const getVersion = () => window.currentAlokVersion || 'ios-normal';
  const getVoice = () => 'phucvn';
  const selection = () => Object.fromEntries(fields.map(k => [k, Number($(k).value)]));
  const picked = (field, s = selection()) => assets.itemCatalog[field][s[field]];
  let downloading = false, exportAbort;
  function reportMod(p, step) { const n = Math.max(Number($('mod-progress-bar').value) || 0, Math.min(100, Math.floor(p))); $('mod-progress-bar').value = n; $('mod-progress-percent').textContent = n + '%'; $('mod-progress-step').textContent = step; }
  function startMod() { exportAbort = new AbortController(); $('mod-progress-bar').value = 0; $('mod-progress-percent').textContent = '0%'; $('mod-progress').hidden = false; $('mod-cancel').disabled = false; reportMod(0, 'Đang kiểm tra lượt mod…'); }
  function checkCancelled() { if (exportAbort.signal.aborted) throw new DOMException('Đã hủy tạo file', 'AbortError'); }
  $('mod-cancel').addEventListener('click', () => { exportAbort?.abort(); window.alokCancelExport(); });

  let fourDownloadUrls = [];
  window.addEventListener('beforeunload', () => fourDownloadUrls.forEach(url => URL.revokeObjectURL(url)));
  const storageKey = () => 'wardrobe-selection-' + assets.characterId + '-' + getVersion();
  function fileForSelection(s = selection()) {
    return { dynamic: true, url: 'IZC-mod-' + getVersion() + '.zip' };
  }
  function setDefaults() {
    fields.forEach(k => $(k).value = String(assets.itemCatalog[k].findIndex(i => i.default)));
  }
  const fullSetHairIds = new Set(['hair-alien-x', 'hair-nguoi-nhen-full-set', 'hair-caption-american']);
  const headOnlyHairIds = new Set(['hair-chien-binh-tho', 'hair-tho-black', 'hair-tho-pink', 'hair-tho-purple', 'hair-tho-quay', 'hair-tho-red', 'hair-tho-thien-ha', 'hair-tho-white', 'hair-tho-yellow', 'hair-quai-nhan-hu-khong']);
  function applyFullSetHair() {
    const hairId = picked('hair').id;
    const clearFields = fullSetHairIds.has(hairId) ? ['top', 'bottom', 'shoes', 'mask', 'face'] : headOnlyHairIds.has(hairId) ? ['mask', 'face'] : [];
    for (const field of clearFields) {
      const index = assets.itemCatalog[field].findIndex(item => item.id === field + '-xoa');
      if (index >= 0 && [...$(field).options].some(option => option.value === String(index))) $(field).value = String(index);
    }
  }
  const noShoesBottomIds = new Set(['bottom-quai-nhan-hu-khong-black', 'bottom-quai-nhan-hu-khong-blue', 'bottom-quai-nhan-hu-khong-white']);
  function applyBottomShoes() {
    if (!noShoesBottomIds.has(picked('bottom').id)) return;
    const index = assets.itemCatalog.shoes.findIndex(item => item.id === 'shoes-xoa');
    if (index >= 0 && [...$('shoes').options].some(option => option.value === String(index))) $('shoes').value = String(index);
  }
  const titanTopIds = new Set(['top-titan-tien-cong', 'top-titan-thiet-giap']);
  const titanMaskIds = new Set(['mask-titan-tien-cong', 'mask-titan-thiet-giap']);
  function applyTitanRules(source) {
    const clearFields = source === 'top' && titanTopIds.has(picked('top').id) ? ['bottom', 'shoes'] : source === 'mask' && titanMaskIds.has(picked('mask').id) ? ['face'] : [];
    for (const field of clearFields) {
      const index = assets.itemCatalog[field].findIndex(item => item.id === field + '-xoa');
      if (index >= 0 && [...$(field).options].some(option => option.value === String(index))) $(field).value = String(index);
    }
  }


  function applyMordecai(source) {
    if (source && (!['hair', 'mask'].includes(source) || picked(source).id !== source + '-mordecai')) return;
    if (!source && picked('hair').id !== 'hair-mordecai' && picked('mask').id !== 'mask-mordecai') return;
    for (const field of ['hair', 'top', 'bottom', 'shoes', 'mask', 'face']) {
      const id = field + '-' + (['hair', 'mask'].includes(field) ? 'mordecai' : 'xoa');
      const index = assets.itemCatalog[field].findIndex(item => item.id === id);
      if (index >= 0 && [...$(field).options].some(option => option.value === String(index))) $(field).value = String(index);
    }
  }
  function populate() {
    const inv = assets.versionInventory[getVersion()];
    fields.forEach(k => {
      $(k).replaceChildren();
      assets.itemCatalog[k].map((item, index) => ({ item, index })).sort((a, b) => a.item.name.localeCompare(b.item.name, 'vi', { sensitivity: 'base', numeric: true })).forEach(({ item, index }) => {
        if (!inv[k].includes(item.id)) return;
        const option = new Option(item.name, String(index));
        option.dataset.itemId = item.id;
        $(k).add(option);
      });
    });
    setDefaults();
    let saved; try { saved = JSON.parse(localStorage.getItem(storageKey())); } catch { }
    if (saved && typeof saved === 'object') fields.forEach(k => {
      const index = assets.itemCatalog[k].findIndex(i => i.id === saved[k]);
      if ([...$(k).options].some(o => o.value === String(index))) $(k).value = String(index);
    });
    applyFullSetHair(); applyTitanRules('top'); applyBottomShoes(); applyTitanRules('mask'); applyMordecai();
  }
  function update() {
    const s = selection(), file = fileForSelection(s);
    const captions = { hair: 'Tóc', top: 'Áo', bottom: 'Quần', shoes: 'Chân', mask: 'Nạ', face: 'Mặt', action: assets.characterId === 'ignis' ? 'Nấm đấm' : 'Hành động' };
    let summaryText = fields.map(k => captions[k] + ': ' + picked(k, s).name).join(' · ');
    const customVoice = (window.getCustomVoiceText && window.getCustomVoiceText());
    if (customVoice) {
      summaryText += ' · 🎙️ Voice: "' + customVoice + '"';
    } else if (assets.characterId === 'alok') {
      summaryText += ' · Bản quyền IZC';
    }
    $('selection-summary').textContent = summaryText;
    try { localStorage.setItem(storageKey(), JSON.stringify(Object.fromEntries(fields.map(k => [k, picked(k, s).id])))); } catch { }
    $('download').disabled = downloading || !file;
    $('download-all').disabled = downloading || !file;

    const isPriced = window.modskinPricing && window.modskinPricing.enabled;
    const singleP = window.getModskinPriceForUser ? window.getModskinPriceForUser('mod_single_price') : (isPriced ? (window.modskinPricing.mod_single_price || 0) : 0);
    const fourP = window.getModskinPriceForUser ? window.getModskinPriceForUser('mod_four_price') : (isPriced ? (window.modskinPricing.mod_four_price || 0) : 0);
    const voiceP = customVoice ? (window.getModskinPriceForUser ? window.getModskinPriceForUser('custom_voice_price') : (isPriced ? (window.modskinPricing.custom_voice_price || 0) : 0)) : 0;

    const totalSingle = singleP + voiceP;
    const totalFour = fourP + voiceP;

    const singleSuffix = totalSingle > 0 ? (' (' + Number(totalSingle).toLocaleString('vi-VN') + 'đ)') : '';
    const fourSuffix = totalFour > 0 ? (' (' + Number(totalFour).toLocaleString('vi-VN') + 'đ)') : '';

    $('download-all-label').textContent = downloading ? 'Đang chuẩn bị file…' : ('Tạo cả 2 phiên bản (iOS & Android)' + fourSuffix);
    $('download-label').textContent = downloading ? 'Đang chuẩn bị file…' : file
      ? ((file.dynamic ? 'Tạo file mod · ' + (assets.mixEngine.bases[getVersion()].physicalSize / 1048576).toFixed(2) + ' MB' : (assets.characterId === 'ignis' ? 'Tải file · ' : 'Tải ' + assets.characterName + ' gốc · ') + (file.bytes / 1048576).toFixed(2) + ' MB') + singleSuffix)
      : 'Bản phối này thiếu dữ liệu xuất';
    if (!window._modExportCompleted) {
      $('status').classList.remove('error');
      $('status').textContent = file
        ? (fields.every(k => picked(k, s).default) ? 'File gốc của đúng phiên bản đang chọn.' : '')
        : assets.mixExportDeferred.includes(getVersion())
          ? 'Xuất file phối chéo cho phiên bản này sẽ bổ sung khi có thêm dữ liệu.'
          : 'Cách phối này thiếu dữ liệu xuất.';
    }

    const warnEl = $('mod-warning');
    if (warnEl) {
      if (picked('shoes', s).id === 'shoes-xoa' && !noShoesBottomIds.has(picked('bottom', s).id)) {
        warnEl.style.display = 'block';
        warnEl.innerHTML = '⚠️ <strong>Cảnh báo hiển thị trong game:</strong> Quần <b>' + picked('bottom', s).name + '</b> khi chọn "Xoá chân" sẽ bị kéo nhọn chân khi nằm bò hoặc gục (do mô hình quần gốc chưa gán xương bàn chân). Khuyên dùng: <button type="button" id="btn-fix-shoes">⚡ Đổi sang Đi biển (Dép tông)</button> để có bàn chân trần chuẩn không bị lỗi!';
        const fixBtn = $('btn-fix-shoes');
        if (fixBtn) {
          fixBtn.onclick = () => {
            const idx = assets.itemCatalog.shoes.findIndex(item => item.id === 'shoes-dep-di-bien');
            if (idx >= 0 && [...$('shoes').options].some(o => o.value === String(idx))) {
              $('shoes').value = String(idx);
              $('shoes').dispatchEvent(new Event('change', { bubbles: true }));
            }
          };
        }
      } else {
        warnEl.style.display = 'none';
        warnEl.innerHTML = '';
      }
    }

    window.dispatchEvent(new CustomEvent('wardrobe-change', { detail: s }));
  }
  window.updateSelectionSummary = update;
  window.alokWardrobe = { get assets() { return assets; }, selection, getVersion, getVoice, picked, fileForSelection, ready: Promise.resolve(assets.manifest) };
  function updateCharacterLabels() {
    document.querySelector('.character-name').textContent = assets.characterName.toUpperCase();
    document.querySelector('.watermark').textContent = assets.characterName.toUpperCase();
    document.querySelector('.stage').setAttribute('aria-label', 'Xem trước nhân vật ' + assets.characterName);
    $('fallback').alt = assets.characterName + ' mặc bộ trang phục đang chọn';
    const isIgnis = assets.characterId === 'ignis';
    const actionLabel = document.querySelector('label[for="action"]');
    actionLabel.lastChild.textContent = assets.characterId === 'ignis' ? 'Nấm đấm' : 'Hành động';
  }
  $('character').addEventListener('change', () => {
    if (downloading) { $('character').value = assets.characterId; return; }
    window._modExportCompleted = false;
    const next = characterAssets[$('character').value];
    assets = next;
    assets.manifest.combinations = assets.versionCombinations[getVersion()] || {};
    populate(); updateCharacterLabels(); update();
  });
  updateCharacterLabels();
  populate();
  fields.forEach(k => $(k).addEventListener('change', () => { window._modExportCompleted = false; if (k === 'hair') applyFullSetHair(); if (k === 'bottom') applyBottomShoes(); if (k === 'top' || k === 'mask') applyTitanRules(k); if (k === 'hair' || k === 'mask') applyMordecai(k); update(); if (k === 'action' && window.actionEngine) window.actionEngine.play(picked('action'), true); }));
  $('wardrobe-form').addEventListener('submit', e => e.preventDefault());
  $('reset').addEventListener('click', () => { window._modExportCompleted = false; setDefaults(); update(); });
  $('randomize').addEventListener('click', () => {
    window._modExportCompleted = false;
    const before = JSON.stringify(selection());
    for (let trial = 0; trial < 12; trial++) {
      fields.forEach(k => {
        const options = [...$(k).options].filter(option => assets.itemCatalog[k][Number(option.value)].id !== k + '-xoa');
        if (options.length) $(k).value = options[Math.floor(Math.random() * options.length)].value;
      });
      if (JSON.stringify(selection()) !== before) break;
    }
    applyFullSetHair(); applyTitanRules('top'); applyBottomShoes(); applyTitanRules('mask'); applyMordecai(); update();
  });
  const versionLabels = { 'ios-normal': 'iOS - Free Fire VN', 'android-normal': 'Android - Free Fire VN', 'ios-max': 'iOS - Free Fire VN', 'android-max': 'Android - Free Fire VN' };
  function updateVersionLabels() {
    $('platform-label').textContent = versionLabels[getVersion()];
    const count = $('wardrobe-intro').querySelector('.count'); if (count) count.textContent = versionLabels[getVersion()];
  }
  $('version').addEventListener('change', () => {
    if (downloading) return;
    window._modExportCompleted = false;
    const chosen = Object.fromEntries(fields.map(k => [k, picked(k).id]));
    window.currentAlokVersion = $('version').value;
    try { localStorage.setItem('alok-current-version', getVersion()); } catch { }
    assets.manifest.combinations = assets.versionCombinations[getVersion()] || {};
    populate();
    fields.forEach(k => {
      const index = assets.itemCatalog[k].findIndex(item => item.id === chosen[k]);
      if ([...$(k).options].some(option => option.value === String(index))) $(k).value = String(index);
    });
    updateVersionLabels(); update();
  });
  window.addEventListener('alok-version-change', () => { populate(); updateVersionLabels(); update(); });
  window.addEventListener('modskin-pricing-updated', () => { update(); });
  let lastExportedRawBundle = null;
  let lastExportedRawName = '';
  let lastExportedZipBytes = null;

  function extractBundleFromBytes(b) {
    if (!b) return null;
    if (b instanceof Uint8Array && b.length > 7 &&
      b[0] === 0x55 && b[1] === 0x6E && b[2] === 0x69 && b[3] === 0x74 && b[4] === 0x79) {
      return {
        data: b,
        name: 'optionalab_avatar_66.1GZrX1l5Sm~2FgqXYqB7dDyULWdn4~3D'
      };
    }
    if (typeof fflate !== 'undefined' && fflate.unzipSync) {
      try {
        const entries = fflate.unzipSync(b);
        for (const [k, v] of Object.entries(entries)) {
          if (k.endsWith('/') || !v || !v.length) continue;
          if (k.includes('gameassetbundles') || k.includes('optionalab') || k.includes('optionalavatarres') || k.endsWith('.bundle')) {
            let fname = k.split('/').filter(Boolean).pop();
            return { data: v, name: fname };
          }
        }
        for (const [k, v] of Object.entries(entries)) {
          if (k.endsWith('/') || !v || !v.length) continue;
          const lk = k.toLowerCase();
          if (!lk.endsWith('.txt') && !lk.endsWith('.json') && !lk.endsWith('.md')) {
            let fname = k.split('/').filter(Boolean).pop();
            return { data: v, name: fname };
          }
        }
      } catch (e) { }
    }
    return null;
  }

  async function build3105OnDemand(isMax = false) {
    const characterId = window.alokWardrobe?.assets?.characterId || 'alok';
    const charName = characterId === 'ignis' ? 'Ignis' : 'Alok';
    let bundleObj = extractBundleFromBytes(lastExportedZipBytes) || {
      data: lastExportedRawBundle,
      name: lastExportedRawName
    };
    if (!bundleObj || !bundleObj.data) {
      const bases = window.alokWardrobe?.assets?.mixEngine?.bases;
      if (bases) {
        const b = isMax ? (bases['ios-max'] || bases['android-max'] || bases['ios-normal']) : (bases['ios-normal'] || bases['android-normal']);
        if (b && b.data) bundleObj = { data: b.data, name: b.bundleName };
      }
    }

    // NẾU VẪN CHƯA CÓ (ví dụ khách vừa tải lại trang): Tự động tạo bundle ngay bằng alokExport mà không cần khách phải trả tiền hay bấm nút tạo lại!
    if (!bundleObj || !bundleObj.data) {
      try {
        const chosen = (typeof window.alokWardrobe?.selection === 'function') ? window.alokWardrobe.selection() : (typeof selection === 'function' ? selection() : {});
        const ver = isMax ? 'ios-max' : 'ios-normal';
        if (typeof window.alokEnsureExport === 'function') {
          await window.alokEnsureExport(() => { }, new AbortController().signal);
        }
        if (typeof window.alokExport === 'function') {
          const exportBytes = await window.alokExport(chosen, ver, () => { });
          if (exportBytes && exportBytes.length > 1000) {
            bundleObj = {
              data: exportBytes,
              name: isMax
                ? 'optionalab_avatar_66.PB9xjBkeW6coem1hSCiGvokg7O8~3D'
                : 'optionalab_avatar_66.1GZrX1l5Sm~2FgqXYqB7dDyULWdn4~3D'
            };
            lastExportedRawBundle = exportBytes;
            lastExportedRawName = bundleObj.name;
          }
        }
      } catch (eAutoExport) {
        console.warn('Auto export in build3105OnDemand failed:', eAutoExport);
      }
    }

    // Fallback nạp phucvn-res-ios.bin từ server nếu worker chưa xong
    if (!bundleObj || !bundleObj.data) {
      try {
        const resBin = await fetch('/modskin/phucvn-res-ios.bin');
        if (resBin.ok) {
          const ab = await resBin.arrayBuffer();
          if (ab.byteLength > 1000) {
            bundleObj = {
              data: new Uint8Array(ab),
              name: isMax
                ? 'optionalab_avatar_66.PB9xjBkeW6coem1hSCiGvokg7O8~3D'
                : 'optionalab_avatar_66.1GZrX1l5Sm~2FgqXYqB7dDyULWdn4~3D'
            };
          }
        }
      } catch (eBin) { }
    }

    if (!bundleObj || !bundleObj.data) throw new Error('Chưa có dữ liệu bundle');

    const iosName = 'optionalab_avatar_66.1GZrX1l5Sm~2FgqXYqB7dDyULWdn4~3D';
    const relPath = 'Documents/contentcache/Optional/ios/optionalavatarres/gameassetbundles/' + iosName;
    const bundleIds = ['com.garena.ffvn'];
    const pkgName = `ModSkin_${charName}_FFVN_IZC.3105`;

    if (typeof window.build3105Package !== 'function') {
      throw new Error('Trình đóng gói 3105 chưa sẵn sàng');
    }

    const replacements = [
      {
        relativePath: relPath,
        filename: iosName,
        fileData: bundleObj.data
      }
    ];

    const pkgBytes = await window.build3105Package({
      projectName: `Mod Skin ${charName} Free Fire VN (IZC)`,
      author: 'IZC',
      bundleIds: bundleIds,
      relativePath: relPath,
      filename: iosName,
      fileData: bundleObj.data,
      replacements: replacements
    });
    return { name: pkgName, bytes: pkgBytes };
  }
  window.build3105OnDemand = build3105OnDemand;

  function renderModDownloadHub({ title, subtitle, file3105List, zipList, rawList, onReopenModal }) {
    window._modExportCompleted = true;
    const statusEl = $('status');
    statusEl.classList.remove('error');
    const characterId = window.alokWardrobe?.assets?.characterId || 'alok';
    const charName = characterId === 'ignis' ? 'Ignis' : 'Alok';

    let html = `
      <div class="mod-inpage-hub" style="margin-top:14px; background:linear-gradient(165deg, rgba(8,18,36,0.98), rgba(4,10,22,0.98)); border:2px solid #00f0ff; border-radius:18px; padding:18px; box-shadow:0 0 35px rgba(0,240,255,0.3); text-align:left;">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
          <div style="color:#00ff88; font-weight:900; font-size:15px; display:flex; align-items:center; gap:8px;">
            <span style="font-size:18px;">🎉</span> <span>${title || 'ĐÃ TẠO XONG FILE MOD THÀNH CÔNG!'}</span>
          </div>
          <span style="background:rgba(0,240,255,0.15); color:#00f0ff; border:1px solid #00f0ff; border-radius:8px; padding:4px 10px; font-size:11.5px; font-weight:800; letter-spacing:0.5px;">⚡ 3 CÁCH TẢI VỀ MÁY</span>
        </div>
        <div style="font-size:12.5px; color:#cbd5e1; margin-bottom:14px; line-height:1.5;">
          ${subtitle || 'Vui lòng bấm chọn 1 trong 3 cách dưới đây để tải trực tiếp file về điện thoại/máy tính:'}
        </div>

        <div style="display:flex; flex-direction:column; gap:12px;">
          <!-- CÁCH 1: 3105 CHO IOS -->
          <div style="background:linear-gradient(135deg, rgba(0,240,255,0.08) 0%, rgba(2,132,199,0.12) 100%); border:1.5px solid rgba(0,240,255,0.45); border-radius:14px; padding:13px 15px; box-shadow:0 0 16px rgba(0,240,255,0.1);">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px; flex-wrap:wrap; gap:6px;">
              <span style="color:#00f0ff; font-weight:800; font-size:13.5px; display:flex; align-items:center; gap:6px;">
                <span>📱</span> <b>CÁCH 1: Tải file .3105 (App 3105 iOS)</b>
              </span>
              <span style="background:#00f0ff; color:#020617; font-size:10.5px; font-weight:900; padding:2px 7px; border-radius:5px;">🍎 KHUYÊN DÙNG CHO IOS</span>
            </div>
            <div style="font-size:12px; color:#94a3b8; margin-bottom:10px;">
              Dành cho iPhone / iPad dùng ứng dụng 3105. Cài đặt tự động 1 chạm không cần giải nén.
            </div>
            <div id="hub-btn-group-3105" style="display:flex; flex-wrap:wrap; gap:8px;"></div>
          </div>

          <!-- CÁCH 2: FILE .ZIP (ĐẦY ĐỦ THƯ MỤC) -->
          <div style="background:linear-gradient(135deg, rgba(16,185,129,0.08) 0%, rgba(5,150,105,0.12) 100%); border:1.5px solid rgba(16,185,129,0.45); border-radius:14px; padding:13px 15px; box-shadow:0 0 16px rgba(16,185,129,0.1);">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px; flex-wrap:wrap; gap:6px;">
              <span style="color:#10b981; font-weight:800; font-size:13.5px; display:flex; align-items:center; gap:6px;">
                <span>🗂️</span> <b>CÁCH 2: Tải file .ZIP (Đầy đủ thư mục)</b>
              </span>
              <span style="background:#10b981; color:#020617; font-size:10.5px; font-weight:900; padding:2px 7px; border-radius:5px;">🤖 ANDROID &amp; 📂 FILZA</span>
            </div>
            <div style="font-size:12px; color:#94a3b8; margin-bottom:10px;">
              Gói .ZIP chuẩn cấu trúc thư mục game Free Fire. Dùng ZArchiver trên Android hoặc Filza trên iOS.
            </div>
            <div id="hub-btn-group-zip" style="display:flex; flex-wrap:wrap; gap:8px;"></div>
          </div>

          <!-- CÁCH 3: FILE GỐC (RAW BUNDLE) -->
          <div style="background:linear-gradient(135deg, rgba(245,158,11,0.08) 0%, rgba(217,119,6,0.12) 100%); border:1.5px solid rgba(245,158,11,0.4); border-radius:14px; padding:13px 15px; box-shadow:0 0 16px rgba(245,158,11,0.1);">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px; flex-wrap:wrap; gap:6px;">
              <span style="color:#fbbf24; font-weight:800; font-size:13.5px; display:flex; align-items:center; gap:6px;">
                <span>📄</span> <b>CÁCH 3: Tải file gốc (Raw Bundle)</b>
              </span>
              <span style="background:#f59e0b; color:#020617; font-size:10.5px; font-weight:900; padding:2px 7px; border-radius:5px;">⚡ CHÉP ĐÈ THỦ CÔNG</span>
            </div>
            <div style="font-size:12px; color:#94a3b8; margin-bottom:10px;">
              File bundle gốc đã mod (optionalavatarres / assetindexer) để dán đè trực tiếp bằng tay.
            </div>
            <div id="hub-btn-group-raw" style="display:flex; flex-wrap:wrap; gap:8px;"></div>
          </div>
        </div>

        <div id="hub-toast-msg" style="display:none; margin-top:12px; background:rgba(0,255,136,0.15); border:1px solid #00ff88; color:#00ff88; padding:9px 14px; border-radius:10px; font-size:12.5px; font-weight:700; align-items:center; gap:8px;"></div>

        <div style="margin-top:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; border-top:1px solid rgba(255,255,255,0.1); padding-top:12px;">
          <span style="font-size:12px; color:#94a3b8;">
            <b style="color:#00ff88;">✓ Đã lưu đơn hàng!</b> Bạn có thể bấm các nút ở trên để tải ngay, hoặc vào mục <b>"Đơn Hàng"</b> bất cứ lúc nào.
          </span>
          <button type="button" id="hub-btn-reopen-modal" style="background:rgba(255,255,255,0.08); border:1px solid rgba(0,240,255,0.4); color:#00f0ff; font-weight:750; font-size:12px; padding:8px 14px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
            <span>🔍</span> Phóng to bảng chọn 3 cách tải
          </button>
        </div>
      </div>
    `;

    statusEl.innerHTML = html;

    const showHubToast = (fname) => {
      const toast = statusEl.querySelector('#hub-toast-msg');
      if (toast) {
        toast.style.display = 'flex';
        toast.innerHTML = `✓ <b>Đang tải xuống:</b> ${fname}`;
        setTimeout(() => { if (toast) toast.style.display = 'none'; }, 5000);
      }
    };

    // Nạp nút Cách 1: .3105 (LUÔN LUÔN CÓ NÚT BẤM, KHÔNG BAO GIỜ ĐỂ TRỐNG HOẶC HIỆN THÔNG BÁO LỖI)
    const g3105 = statusEl.querySelector('#hub-btn-group-3105');
    if (file3105List && file3105List.length > 0) {
      file3105List.filter(item => !item.isMax).forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.style.cssText = 'background:linear-gradient(135deg, #00f0ff 0%, #0284c7 100%); color:#020617; font-weight:800; border:none; padding:10px 16px; border-radius:10px; font-size:13px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 0 16px rgba(0,240,255,0.35); flex:1 1 180px; justify-content:center;';
        btn.innerHTML = `<span>📱</span> ${item.label || 'Tải bản FFVN (.3105)'}`;
        btn.onclick = () => {
          showHubToast(item.name);
          if (typeof window.triggerDownloadBlob === 'function') {
            window.triggerDownloadBlob(item.bytes, item.name, 'application/octet-stream');
          }
        };
        g3105.appendChild(btn);
      });
    } else {
      // Nút tải bản FFVN (.3105)
      const btnTH = document.createElement('button');
      btnTH.type = 'button';
      btnTH.style.cssText = 'background:linear-gradient(135deg, #00f0ff 0%, #0284c7 100%); color:#020617; font-weight:800; border:none; padding:10px 16px; border-radius:10px; font-size:13px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 0 16px rgba(0,240,255,0.35); flex:1 1 180px; justify-content:center;';
      btnTH.innerHTML = '<span>📱</span> Tải bản FFVN (.3105)';
      btnTH.onclick = async () => {
        btnTH.disabled = true;
        btnTH.innerHTML = '<span>⏳</span> Đang tạo file .3105…';
        try {
          const pkg = await build3105OnDemand(false);
          showHubToast(pkg.name);
          if (typeof window.triggerDownloadBlob === 'function') {
            window.triggerDownloadBlob(pkg.bytes, pkg.name, 'application/octet-stream');
          }
        } catch (e) {
          alert('Không thể tạo gói .3105: ' + (e.message || e));
        } finally {
          btnTH.disabled = false;
          btnTH.innerHTML = '<span>📱</span> Tải bản FFVN (.3105)';
        }
      };
      g3105.appendChild(btnTH);
    }

    // Nạp nút Cách 2: .ZIP
    const gzip = statusEl.querySelector('#hub-btn-group-zip');
    if (zipList && zipList.length > 0) {
      zipList.forEach((item, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isPrimary = (idx === 0);
        btn.style.cssText = isPrimary
          ? 'background:linear-gradient(135deg, #10b981 0%, #059669 100%); color:#fff; font-weight:800; border:none; padding:10px 16px; border-radius:10px; font-size:13px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 0 16px rgba(16,185,129,0.35); flex:1 1 200px; justify-content:center;'
          : 'background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.4); color:#34d399; font-weight:700; padding:8px 12px; border-radius:8px; font-size:12px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; flex:1 1 140px; justify-content:center;';
        btn.innerHTML = `<span>🗂️</span> ${item.label || item.name}`;
        btn.onclick = () => {
          showHubToast(item.name);
          if (typeof window.triggerDownloadBlob === 'function') {
            window.triggerDownloadBlob(item.bytes, item.name, 'application/zip');
          }
        };
        gzip.appendChild(btn);
      });
    } else {
      gzip.innerHTML = '<span style="color:#64748b; font-size:12px;">(Không khả dụng)</span>';
    }

    // Nạp nút Cách 3: RAW BUNDLE (LUÔN LUÔN CÓ NÚT TẢI)
    const graw = statusEl.querySelector('#hub-btn-group-raw');
    if (rawList && rawList.length > 0) {
      rawList.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.style.cssText = 'background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.2); color:#e2e8f0; font-weight:750; padding:9px 14px; border-radius:10px; font-size:12.5px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; flex:1 1 180px; justify-content:center;';
        btn.innerHTML = `<span>📄</span> ${item.label || item.name}`;
        btn.onclick = () => {
          showHubToast(item.name);
          if (typeof window.triggerDownloadBlob === 'function') {
            window.triggerDownloadBlob(item.bytes, item.name, 'application/octet-stream');
          }
        };
        graw.appendChild(btn);
      });
    } else {
      const btnRaw = document.createElement('button');
      btnRaw.type = 'button';
      btnRaw.style.cssText = 'background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.2); color:#e2e8f0; font-weight:750; padding:9px 14px; border-radius:10px; font-size:12.5px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; flex:1 1 180px; justify-content:center;';
      btnRaw.innerHTML = '<span>📄</span> Tải file gốc (Raw Bundle)';
      btnRaw.onclick = () => {
        const rawObj = extractBundleFromBytes(lastExportedZipBytes) || {
          data: lastExportedRawBundle,
          name: lastExportedRawName
        };
        if (rawObj && rawObj.data) {
          showHubToast(rawObj.name || 'avatar.bundle');
          if (typeof window.triggerDownloadBlob === 'function') {
            window.triggerDownloadBlob(rawObj.data, rawObj.name || 'avatar.bundle', 'application/octet-stream');
          }
        } else {
          alert('Đang trích xuất file gốc, vui lòng thử lại sau giây lát');
        }
      };
      graw.appendChild(btnRaw);
    }

    const btnReopen = statusEl.querySelector('#hub-btn-reopen-modal');
    if (btnReopen && typeof onReopenModal === 'function') {
      btnReopen.onclick = onReopenModal;
    }
  }

  $('download').addEventListener('click', async () => {
    const chosen = selection(), version = getVersion(), file = fileForSelection(chosen); if (!file || downloading) return;

    // 1. KIỂM TRA SỐ DƯ & TRỪ TIỀN TRƯỚC TIÊN (NẾU THIẾU TIỀN SẼ DỪNG NGAY)
    let ticket = null;
    try {
      ticket = await window.fishCheckExport(1);
    } catch (err) {
      if (err.name !== 'AbortError') {
        alert(err.message || 'Không thể thực hiện trừ tiền dịch vụ');
      }
      return;
    }
    if (!ticket) return;

    // 2. ĐÃ TRỪ TIỀN THÀNH CÔNG -> BẮT ĐẦU TẠO FILE VÀ ĐÓNG GÓI
    downloading = true; update(); startMod();
    const controls = [...document.querySelectorAll('select, #randomize, #reset, #download-all')]; controls.forEach(el => el.disabled = true);
    try {
      checkCancelled(); await window.alokEnsureExport(p => reportMod(2 + p * .18, 'Đang tải dữ liệu xuất file…'), exportAbort.signal); checkCancelled(); await new Promise(resolve => requestAnimationFrame(resolve));
      let bytes;
      if (file.dynamic) {
        bytes = await window.alokExport(chosen, version, p => {
          reportMod(20 + p * .7, 'Đang ghép trang phục…'); $('download-label').textContent = 'Đang tạo file… ' + p + '%';
          $('status').textContent = 'Đang tạo file đúng các món và phiên bản bạn chọn.';
        });
      } else {
        const encoded = assets.downloads[file.url]; if (!encoded) throw Error('Thiếu dữ liệu ZIP');
        if (encoded instanceof Uint8Array) {
          bytes = encoded;
        } else if (typeof encoded === 'string') {
          const binary = atob(encoded); bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++)bytes[i] = binary.charCodeAt(i);
        } else {
          bytes = new Uint8Array(encoded);
        }
        if (bytes.length !== file.bytes) throw Error('File không đầy đủ');
      }
      function safeDownloadPack(b, v) {
        if (typeof window.alokPackageDownload === 'function') {
          try { return window.alokPackageDownload(b, v); } catch(ePkg) { console.warn('alokPackageDownload error:', ePkg); }
        }
        const isAdr = v && v.includes('android');
        const code = Math.random().toString(36).substring(2, 6).toUpperCase();
        return { bytes: b, name: (isAdr ? 'IZC THỨC TỈNH ADR FF VN ' : 'IZC THỨC TỈNH IOS FF VN ') + code + '.zip' };
      }
      const packaged = safeDownloadPack(bytes, version);

      let pkg3105 = null;
      if (window.alokBuild3105ModSkin) {
        reportMod(95, 'Đang chuẩn bị gói file .3105 cho App 3105 iOS…');
        try {
          pkg3105 = await window.alokBuild3105ModSkin(bytes, version, chosen);
        } catch (ePkg3105) {
          console.warn('Lỗi tạo gói .3105:', ePkg3105);
        }
      }

      checkCancelled(); reportMod(100, 'Đã hoàn tất tạo file!'); $('mod-cancel').disabled = true; await window.fishChargeExport(ticket);

      // MỞ KHÓA VÀ ĐÓNG MODAL TIẾN TRÌNH NGAY LẬP TỨC ĐỂ KHÁCH TẢI FILE TỨC THÌ (KHÔNG CHỜ UPLOAD)
      controls.forEach(el => el.disabled = false); downloading = false; $('mod-progress').hidden = true; update();

      // Lưu đơn hàng lên máy chủ chạy ngầm trong nền (background, không làm chậm khách)
      window.saveModSkinOrderToServer({ ticket, packaged, pkg3105, isCombo: false, chosen, version }).catch(() => { });

      // KHÔNG TỰ ĐỘNG TẢI THẲNG NỮA — MỞ HỘP THOẠI 3 LỰA CHỌN TẢI:
      const characterId = window.alokWardrobe?.assets?.characterId || 'alok';
      const charName = characterId === 'ignis' ? 'Ignis' : 'Alok';

      // Trích xuất raw bundle độc lập để không bao giờ bị phụ thuộc pkg3105
      lastExportedZipBytes = bytes;
      const rawObj = extractBundleFromBytes(bytes);
      const rawBundleData = pkg3105?.rawBytes || rawObj?.data;
      const rawBundleName = pkg3105?.bundleFileName || rawObj?.name || 'optionalab_avatar_66.1GZrX1l5Sm~2FgqXYqB7dDyULWdn4~3D';
      lastExportedRawBundle = rawBundleData;
      lastExportedRawName = rawBundleName;

      const file3105List = [];
      if (pkg3105) {
        if (pkg3105.th) {
          file3105List.push({ label: 'Tải bản FFVN (.3105)', name: pkg3105.th.name || `ModSkin_${charName}_FFVN_IZC.3105`, bytes: pkg3105.th.bytes, isMax: false });
        } else if (pkg3105.bytes && !pkg3105.isMax) {
          file3105List.push({ label: 'Tải bản FFVN (.3105)', name: pkg3105.name || `ModSkin_${charName}_FFVN_IZC.3105`, bytes: pkg3105.bytes, isMax: false });
        }
      }

      // Nếu chưa có file3105List, tạo ngay tức thì
      if (file3105List.length === 0) {
        try {
          const pTH = await build3105OnDemand(false);
          if (pTH) file3105List.push({ label: 'Tải bản FFVN (.3105)', name: pTH.name, bytes: pTH.bytes, isMax: false });
        } catch (e3105Build) {
          console.warn('on demand 3105 build error:', e3105Build);
        }
      }

      const zipList = [{ label: 'Tải file .ZIP: ' + packaged.name, name: packaged.name, bytes: packaged.bytes }];
      const rawList = [];
      if (rawBundleData) {
        rawList.push({ label: 'Tải file gốc: ' + rawBundleName, name: rawBundleName, bytes: rawBundleData });
      }

      const openSingleDlModal = () => {
        if (typeof window.openModDownloadModal === 'function') {
          window.openModDownloadModal({
            title: `🎉 TẠO FILE MOD ${charName.toUpperCase()} THÀNH CÔNG`,
            subtitle: `Đã lưu đơn hàng thành công! Vui lòng chọn định dạng bạn muốn tải về máy:`,
            file3105List,
            zipList,
            rawList
          });
        }
      };

      // Mở ngay modal cho người dùng chọn
      openSingleDlModal();

      // Cập nhật khung 3 CÁCH TẢI XUỐNG ngay trên trang bên dưới nút
      renderModDownloadHub({
        title: `🎉 ĐÃ TẠO XONG FILE MOD ${charName.toUpperCase()}!`,
        subtitle: `Hệ thống đã chuẩn bị sẵn 3 cách tải trực tiếp về điện thoại/máy tính của bạn:`,
        file3105List,
        zipList,
        rawList,
        onReopenModal: openSingleDlModal
      });
    } catch (err) {
      controls.forEach(el => el.disabled = false); downloading = false; $('mod-progress').hidden = true; update(); $('status').classList.add('error'); $('status').textContent = err.name === 'AbortError' ? 'Đã hủy tạo file.' : 'Không tải được file: ' + err.message;
    }
  });
  $('download-all').addEventListener('click', async () => {
    if (downloading) return;
    const chosen = selection();

    // 1. KIỂM TRA SỐ DƯ & TRỪ TIỀN TRƯỚC TIÊN (NẾU THIẾU TIỀN SẼ DỪNG NGAY)
    let ticket = null;
    try {
      ticket = await window.fishCheckExport(4);
    } catch (err) {
      if (err.name !== 'AbortError') {
        alert(err.message || 'Không thể thực hiện trừ tiền dịch vụ');
      }
      return;
    }
    if (!ticket) return;

    // 2. ĐÃ TRỪ TIỀN THÀNH CÔNG -> BẮT ĐẦU TẠO 4 PHIÊN BẢN
    downloading = true; update(); startMod();
    const controls = [...document.querySelectorAll('select, #randomize, #reset')]; controls.forEach(el => el.disabled = true);
    try {
      checkCancelled(); await window.alokEnsureExport(p => reportMod(2 + p * .18, 'Đang tải dữ liệu xuất file…'), exportAbort.signal); checkCancelled(); await new Promise(resolve => requestAnimationFrame(resolve));
      const files = await window.alokExportAll(chosen, (p, label) => {
        reportMod(20 + p * .7, 'Đang tạo ' + label + '…'); $('download-all-label').textContent = 'Đang tạo cả 2 phiên bản… ' + p + '%';
        $('status').textContent = 'Đang tạo ' + label + ' từ cùng bộ phối đã chọn.';
      });
      fourDownloadUrls.forEach(url => URL.revokeObjectURL(url)); fourDownloadUrls = [];
      const fileVersions = {
        'iOS_FreeFire_VN.zip': 'ios-normal',
        'Android_FreeFire_VN.zip': 'android-normal',
        'Android_FF_THUONG.zip': 'android-normal',
        'Android_FF_MAX.zip': 'android-max',
        'iOS_FF_THUONG.zip': 'ios-normal',
        'iOS_FF_MAX.zip': 'ios-max'
      };
      const readyFiles = Object.entries(files).map(([name, bytes]) => {
        const v = fileVersions[name] || 'ios-normal';
        if (typeof window.alokPackageDownload === 'function') {
          try { return window.alokPackageDownload(bytes, v); } catch (e) { console.warn(e); }
        }
        const isAdr = v && v.includes('android');
        const code = Math.random().toString(36).substring(2, 6).toUpperCase();
        return { bytes, name: (isAdr ? 'IZC THỨC TỈNH ADR FF VN ' : 'IZC THỨC TỈNH IOS FF VN ') + code + '.zip' };
      });
      if (readyFiles.length < 2) throw Error('Chưa tạo đủ 2 phiên bản.');

      let combo3105Files = [];
      let rawBundleForCombo = null;
      if (window.alokBuild3105ModSkin) {
        reportMod(95, 'Đang đóng gói file .3105 cho iOS…');
        try {
          const iosZip = files['iOS_FreeFire_VN.zip'] || files['iOS_FF_THUONG.zip'] || (readyFiles[0] ? readyFiles[0].bytes : null);
          if (iosZip) {
            const pkgTH = await window.alokBuild3105ModSkin(iosZip, 'ios-normal', chosen);
            if (pkgTH) {
              combo3105Files.push(pkgTH);
              rawBundleForCombo = pkgTH;
            }
          }
        } catch (eC3105) {
          console.warn('Lỗi tạo combo 3105:', eC3105);
        }
      }

      checkCancelled(); reportMod(100, 'Đã hoàn tất tạo Combo!'); $('mod-cancel').disabled = true; await window.fishChargeExport(ticket);

      // MỞ KHÓA VÀ ĐÓNG MODAL TIẾN TRÌNH NGAY LẬP TỨC ĐỂ KHÁCH TẢI FILE TỨC THÌ (KHÔNG CHỜ UPLOAD)
      controls.forEach(el => el.disabled = false); downloading = false; $('mod-progress').hidden = true; update();

      // Lưu combo lên máy chủ chạy ngầm trong nền (background, không làm chậm khách)
      window.saveModSkinOrderToServer({ ticket, isCombo: true, readyFiles, combo3105Files, chosen, version: 'Combo 2 Bản (iOS & Android - Free Fire VN)' });

      // KHÔNG TỰ ĐỘNG TẢI THẲNG 6 FILE — MỞ HỘP THOẠI 3 LỰA CHỌN TẢI:
      const characterId = window.alokWardrobe?.assets?.characterId || 'alok';
      const charName = characterId === 'ignis' ? 'Ignis' : 'Alok';

      const file3105List = [];
      if (combo3105Files && combo3105Files.length > 0) {
        combo3105Files.filter(cf => !cf.isMax).forEach(cf => {
          file3105List.push({
            label: '📱 Tải bản FFVN (.3105)',
            name: cf.name.replace(/_FF_?(Thuong|MAX|TH)/i, '_FFVN'),
            bytes: cf.bytes,
            isMax: false
          });
        });
      }

      // Tạo Master Zip Combo 2 bản nếu có fflate
      let masterZipBytes = null;
      let masterZipName = `Combo_2_Phien_Ban_${charName}_${ticket?.order_id || Date.now()}.zip`;
      if (typeof fflate !== 'undefined' && fflate.zipSync) {
        const comboEntries = {};
        for (const rf of readyFiles) comboEntries[rf.name] = rf.bytes;
        for (const cf of combo3105Files) comboEntries[cf.name] = cf.bytes;
        masterZipBytes = fflate.zipSync(comboEntries, { level: 1 });
      }

      const zipList = [];
      if (masterZipBytes) {
        zipList.push({ label: `🗂️ Tải trọn bộ Combo 2 Bản (.ZIP)`, name: masterZipName, bytes: masterZipBytes });
      }
      for (const rf of readyFiles) {
        zipList.push({ label: `Tải lẻ: ${rf.name}`, name: rf.name, bytes: rf.bytes });
      }

      const rawObjCombo = extractBundleFromBytes(masterZipBytes) || (readyFiles && readyFiles[0] && extractBundleFromBytes(readyFiles[0].bytes));
      const comboRawData = rawBundleForCombo?.rawBytes || rawObjCombo?.data;
      const comboRawName = rawBundleForCombo?.bundleFileName || rawObjCombo?.name || 'optionalab_avatar_66.1GZrX1l5Sm~2FgqXYqB7dDyULWdn4~3D';
      lastExportedRawBundle = comboRawData;
      lastExportedRawName = comboRawName;
      lastExportedZipBytes = masterZipBytes;

      const rawList = [];
      if (comboRawData) {
        rawList.push({ label: `Tải file gốc: ${comboRawName}`, name: comboRawName, bytes: comboRawData });
      }

      const openComboDlModal = () => {
        if (typeof window.openModDownloadModal === 'function') {
          window.openModDownloadModal({
            title: `🎉 ĐÃ TẠO XONG COMBO 2 BẢN (${charName.toUpperCase()})`,
            subtitle: `Đã đóng gói đầy đủ 2 bản iOS & Android Free Fire VN + gói .3105. Chọn định dạng tải về máy:`,
            file3105List,
            zipList,
            rawList
          });
        }
      };

      // Mở ngay modal cho người dùng
      openComboDlModal();

      // Cập nhật khung 3 CÁCH TẢI XUỐNG ngay trên trang bên dưới nút
      renderModDownloadHub({
        title: `🎉 ĐÃ TẠO XONG COMBO 2 BẢN (${charName.toUpperCase()})!`,
        subtitle: `Đã đóng gói đầy đủ cả 2 bản iOS & Android Free Fire VN + gói .3105. Bấm tải trực tiếp bên dưới:`,
        file3105List,
        zipList,
        rawList,
        onReopenModal: openComboDlModal
      });
    } catch (err) {
      controls.forEach(el => el.disabled = false); downloading = false; $('mod-progress').hidden = true; update(); $('status').classList.add('error'); $('status').textContent = err.name === 'AbortError' ? 'Đã hủy tạo file.' : 'Không tải được 2 phiên bản: ' + err.message;
    }
  });

  // Tự động gửi file ZIP mod đã tạo lên máy chủ và lưu vào ĐƠN HÀNG của khách hàng
  window.saveModSkinOrderToServer = async function ({ ticket, packaged, pkg3105, isCombo, readyFiles, combo3105Files, chosen, version }) {
    try {
      // 1. Tìm thông tin người dùng từ nhiều nguồn đảm bảo luôn tìm được
      let user = null;
      if (typeof window.getShopUser === 'function') {
        try { user = await window.getShopUser(); } catch (e) { }
      }
      if (!user && window.parent && window.parent.currentUser) {
        user = window.parent.currentUser;
      }
      if (!user && window.parent) {
        try {
          const rawP = window.parent.localStorage.getItem('txh_user');
          if (rawP) user = JSON.parse(rawP);
        } catch (e) { }
      }
      if (!user) {
        try {
          const rawL = localStorage.getItem('txh_user');
          if (rawL) user = JSON.parse(rawL);
        } catch (e) { }
      }

      const orderId = ticket?.order_id || window.lastChargedOrderId || window.parent?.lastModSkinOrderId || parseInt(localStorage.getItem('ms_last_order_id') || '0', 10) || 0;
      const characterId = window.alokWardrobe?.assets?.characterId || 'alok';
      const characterName = characterId === 'ignis' ? 'Ignis' : 'Alok';
      const customVoiceText = (window.getCustomVoiceText && window.getCustomVoiceText()) || '';

      let fileBlob = null;
      let fileName = '';

      if (isCombo && readyFiles && readyFiles.length === 4) {
        if (typeof fflate !== 'undefined' && fflate.zipSync) {
          const comboEntries = {};
          for (const rf of readyFiles) {
            comboEntries[rf.name] = rf.bytes;
          }
          if (combo3105Files && combo3105Files.length) {
            for (const cf of combo3105Files) {
              comboEntries[cf.name] = cf.bytes;
            }
          }
          // Dùng level: 6 nén tối ưu, dung lượng nhỏ gọn giúp upload lên hosting thành công 100%
          const masterZipBytes = fflate.zipSync(comboEntries, { level: 1 });
          fileBlob = new Blob([masterZipBytes], { type: 'application/zip' });
          fileName = 'Combo_4_Phien_Ban_' + characterName + '_' + (orderId || Date.now()) + '.zip';
        } else {
          fileBlob = new Blob([readyFiles[0].bytes], { type: 'application/zip' });
          fileName = readyFiles[0].name;
        }
      } else if (packaged) {
        if (pkg3105 && typeof fflate !== 'undefined' && fflate.zipSync) {
          const singleEntries = {
            [packaged.name]: packaged.bytes,
            [pkg3105.name]: pkg3105.bytes
          };
          const singleZipBytes = fflate.zipSync(singleEntries, { level: 1 });
          fileBlob = new Blob([singleZipBytes], { type: 'application/zip' });
          fileName = packaged.name;
        } else {
          fileBlob = new Blob([packaged.bytes], { type: 'application/zip' });
          fileName = packaged.name;
        }
      }

      if (!fileBlob) return null;

      const fd = new FormData();
      fd.append('order_id', orderId);
      fd.append('user_id', user?.id || 0);
      fd.append('username', user?.username || '');
      fd.append('character', characterId);
      fd.append('character_name', characterName);
      fd.append('package_type', isCombo ? 'Combo 2 Phiên bản (iOS & Android - Free Fire VN)' : ('1 Phiên bản (' + (versionLabels[version] || version || 'Free Fire VN') + ')'));
      fd.append('price', ticket?.price || 0);
      fd.append('voice_text', customVoiceText);
      fd.append('file', fileBlob, fileName);

      const saveApiUrl = location.pathname.includes('/modskin') ? './api/save_order.json' : './api/save_order.json';
      let resData = null;
      try {
        const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        const timerId = controller ? setTimeout(() => controller.abort(), 12000) : null;
        const res = await fetch(saveApiUrl, {
          method: 'POST',
          body: fd,
          credentials: 'include',
          signal: controller ? controller.signal : undefined
        });
        if (timerId) clearTimeout(timerId);
        if (res.ok) {
          resData = await res.json();
        }
      } catch (eFetch) { }

      if (resData && resData.success) {
        if (window.parent && typeof window.parent.showCustomToast === 'function') {
          window.parent.showCustomToast('🎉 Đã lưu file Mod trực tiếp vào ĐƠN HÀNG của bạn! Bạn có thể vào mục Đơn Hàng để tải bất cứ lúc nào.', 'success');
        }
        if (window.parent && typeof window.parent.loadSettingsOrders === 'function') {
          window.parent.loadSettingsOrders();
        }
        if (window.parent && typeof window.parent.loadUserRecords === 'function') {
          window.parent.loadUserRecords();
        }
      }
      return resData;
    } catch (e) {
      console.warn('Lưu đơn hàng mod skin lên máy chủ không thành công:', e);
      return null;
    }
  };

  update();
})();


