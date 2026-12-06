(()=>{
  'use strict';
  const fields = ['hair','top','bottom','shoes','mask','face','action'];
  const pickers = new Map();
  let active = null;
  let originalValue = null;
  let confirmed = false;

  const thumbCache = new Map();
  function getCachedThumb(id){
    if(!id) return null;
    if(thumbCache.has(id)) return thumbCache.get(id);
    try{
      const saved = localStorage.getItem('phuc_thumb_' + id);
      if(saved){ thumbCache.set(id, saved); return saved; }
    }catch(e){}
    return null;
  }
  function setCachedThumb(id, url){
    if(!id || !url) return;
    thumbCache.set(id, url);
    try{ localStorage.setItem('phuc_thumb_' + id, url); }catch(e){}
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'item-picker-dialog';
  dialog.innerHTML = `
    <div class="item-picker-head">
      <div class="item-picker-head-title">
        <span class="item-picker-badge">PHỐI ĐỒ</span>
        <strong id="item-picker-title">Chọn trang phục</strong>
      </div>
      <button type="button" class="item-picker-close-btn" aria-label="Đóng">✕</button>
    </div>
    <div class="item-picker-preview-banner" id="item-picker-preview-banner">
      <div class="item-picker-preview-avatar">
        <img id="item-picker-preview-img" src="./assets/category-icons/hair.webp" alt="" width="56" height="56">
      </div>
      <div class="item-picker-preview-text">
        <span class="item-picker-preview-tag">XEM TRƯỚC TRỰC TIẾP</span>
        <strong id="item-picker-preview-name">Mặc định</strong>
      </div>
    </div>
    <input class="item-picker-search" type="search" placeholder="Tìm trang phục…" aria-label="Tìm trang phục">
    <div class="item-picker-list" role="listbox" aria-labelledby="item-picker-title"></div>
  `;
  document.body.append(dialog);

  const list = dialog.querySelector('.item-picker-list');
  const search = dialog.querySelector('input');
  const title = dialog.querySelector('#item-picker-title');
  const previewImg = dialog.querySelector('#item-picker-preview-img');
  const previewName = dialog.querySelector('#item-picker-preview-name');

  function img(field, option){
    const el = new Image();
    el.alt = '';
    el.width = 40;
    el.height = 40;
    el.loading = 'lazy';
    el.className = 'item-picker-option-thumb';
    const itemId = option?.dataset?.itemId;
    const fallbackSrc = './assets/category-icons/' + field + '.webp';

    const cached = getCachedThumb(itemId);
    if(cached){
      el.src = cached;
    }else{
      el.src = fallbackSrc;
      if(itemId && window.alokRenderItemThumbnail){
        window.alokRenderItemThumbnail(field, itemId).then(url => {
          if(url){
            el.src = url;
            setCachedThumb(itemId, url);
            if(active && active.select.value === option.value){
              updatePreviewCard(field, option, url);
            }
          }
        }).catch(()=>{});
      }
    }

    el.onerror = function(){
      this.onerror = null;
      this.src = fallbackSrc;
    };
    return el;
  }

  function updatePreviewCard(field, option, overrideImgUrl){
    if(!option) return;
    previewName.textContent = option.textContent || 'Đang chọn…';
    const itemId = option.dataset?.itemId;
    const cached = overrideImgUrl || getCachedThumb(itemId);
    if(cached){
      previewImg.src = cached;
    }else{
      previewImg.src = './assets/category-icons/' + field + '.webp';
      if(itemId && window.alokRenderItemThumbnail){
        window.alokRenderItemThumbnail(field, itemId).then(url => {
          if(url){
            previewImg.src = url;
            setCachedThumb(itemId, url);
          }
        }).catch(()=>{});
      }
    }
  }

  function sync(){
    for(const [field, {select, button}] of pickers){
      const option = select.selectedOptions[0];
      const imageEl = img(field, option);
      const text = document.createElement('span');
      text.textContent = option?.textContent || 'Đang tải…';
      button.replaceChildren(imageEl, text);
      button.disabled = select.disabled || !select.options.length;
    }
  }

  function render(){
    if(!active) return;
    const {field, select} = active;
    list.replaceChildren();
    const term = search.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();

    const currentOption = select.selectedOptions[0];
    updatePreviewCard(field, currentOption);

    for(const option of select.options){
      const name = option.textContent;
      if(term && !name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(term)) continue;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'item-picker-option';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(option.value === select.value));

      const thumb = img(field, option);
      const nameSpan = document.createElement('span');
      nameSpan.className = 'item-picker-option-name';
      nameSpan.textContent = name;

      button.append(thumb, nameSpan);

      // LIVE PREVIEW ON HOVER OR FOCUS (User sees the 3D character head/clothes update immediately!)
      const applyLivePreview = () => {
        if(select.value !== option.value){
          select.value = option.value;
          select.dispatchEvent(new Event('change', {bubbles: true}));
          if(field === 'action' && window.actionEngine && window.alokWardrobe){
            window.actionEngine.play(window.alokWardrobe.picked('action'), true);
          }
        }
        updatePreviewCard(field, option);
        for(const child of list.children){
          if(child.classList?.contains('item-picker-option')){
            child.setAttribute('aria-selected', String(child === button));
          }
        }
      };
      button.addEventListener('pointerenter', applyLivePreview);
      button.addEventListener('focus', applyLivePreview);

      // CONFIRM ON CLICK & CLOSE
      button.addEventListener('click', () => {
        confirmed = true;
        select.value = option.value;
        select.dispatchEvent(new Event('change', {bubbles: true}));
        sync();
        dialog.close();
        if(field === 'action' && window.actionEngine && window.alokWardrobe){
          window.actionEngine.play(window.alokWardrobe.picked('action'), true);
        }
      });

      list.append(button);
    }

    if(!list.children.length){
      const p = document.createElement('p');
      p.className = 'item-picker-empty';
      p.textContent = 'Không tìm thấy trang phục';
      list.append(p);
    }
  }

  for(const field of fields){
    const select = document.getElementById(field);
    if(!select) continue;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'item-picker-button';
    button.setAttribute('aria-haspopup', 'dialog');
    const label = document.querySelector('label[for="' + field + '"]');
    button.setAttribute('aria-label', 'Chọn ' + (label?.textContent || field));

    select.parentElement.classList.add('picker-ready');
    select.parentElement.append(button);
    pickers.set(field, {select, button});

    button.addEventListener('click', () => {
      active = {field, select, button};
      originalValue = select.value;
      confirmed = false;
      title.textContent = 'Chọn ' + (label?.textContent || field);
      search.value = '';
      render();
      dialog.showModal();
      search.focus();
    });

    new MutationObserver(() => {
      sync();
      if(dialog.open && active?.field === field) render();
    }).observe(select, {childList: true, attributes: true, subtree: true});

    select.addEventListener('change', sync);
  }

  search.addEventListener('input', render);
  dialog.querySelector('.item-picker-close-btn').addEventListener('click', () => dialog.close());

  dialog.addEventListener('close', () => {
    sync();
    active?.button.focus();
  });

  dialog.addEventListener('click', e => {
    if(e.target === dialog){
      const r = dialog.getBoundingClientRect();
      if(e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom){
        dialog.close();
      }
    }
  });

  list.addEventListener('keydown', e => {
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
    const buttons = [...list.querySelectorAll('.item-picker-option')];
    if(!buttons.length) return;
    e.preventDefault();
    const index = buttons.indexOf(document.activeElement);
    const targetIdx = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : Math.max(0, Math.min(buttons.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)));
    buttons[targetIdx].focus();
  });

  window.addEventListener('wardrobe-change', sync);
  window.addEventListener('alok-preview-ready', () => {
    sync();
    if(dialog.open) render();
  });

  sync();
})();
