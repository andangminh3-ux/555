// SHADER & DINH VI ENGINE FOR MODSKIN STUDIO - PHUCVN
window.activatePreset = window.activatePreset || function (val, shouldScroll = true) {
  if (window._realActivatePreset) return window._realActivatePreset(val, shouldScroll);
  window._pendingPreset = { val, shouldScroll };
};
window.loadServerFile = window.loadServerFile || function (type = 'shader', silent = false, shouldScroll = true) {
  if (window._realLoadServerFile) return window._realLoadServerFile(type, silent, shouldScroll);
  window._pendingLoadServerFile = { type, silent, shouldScroll };
};
/* ═══════════ ENGINE ĐÓNG GÓI CHUẨN APP 3105 (IOS) ═══════════ */
async function build3105Package({ projectName, author, bundleIds, relativePath, filename, fileData, replacements }) {
  if (fileData instanceof ArrayBuffer) fileData = new Uint8Array(fileData);
  else if (!(fileData instanceof Uint8Array)) fileData = new Uint8Array(fileData || []);

  function encodeBplist(rootObj) {
    const objects = [];
    function serializeObj(obj) {
      if (obj === false) return { type: 'bool', val: false };
      if (obj === true) return { type: 'bool', val: true };
      if (obj === null || obj === undefined) return { type: 'null' };
      if (typeof obj === 'number') {
        if (Number.isInteger(obj)) return { type: 'int', val: obj };
        return { type: 'real', val: obj };
      }
      if (obj instanceof Date) return { type: 'date', val: obj };
      if (typeof obj === 'string') return { type: 'string', val: obj };
      if (obj instanceof Uint8Array) return { type: 'data', val: obj };
      if (obj instanceof ArrayBuffer) return { type: 'data', val: new Uint8Array(obj) };
      if (Array.isArray(obj)) return { type: 'array', items: obj };
      if (typeof obj === 'object') return { type: 'dict', entries: Object.entries(obj) };
      throw new Error('Unsupported object in bplist: ' + typeof obj);
    }

    function addObject(obj) {
      const item = serializeObj(obj);
      const index = objects.length;
      objects.push(item);
      if (item.type === 'array') {
        item.refs = item.items.map(sub => addObject(sub));
      } else if (item.type === 'dict') {
        item.entries.sort((a, b) => (a[0] < b[0] ? -1 : (a[0] > b[0] ? 1 : 0)));
        item.keyRefs = item.entries.map(([k]) => addObject(k));
        item.valRefs = item.entries.map(([, v]) => addObject(v));
      }
      return index;
    }

    addObject(rootObj);

    const numObjects = objects.length;
    const refSize = numObjects > 255 ? 2 : 1;
    const enc = new TextEncoder();
    const objBuffers = [];
    const offsets = [];
    let curOffset = 8;

    function writeInt(val) {
      if (val >= 0 && val <= 255) return new Uint8Array([0x10, val]);
      if (val >= 0 && val <= 65535) return new Uint8Array([0x11, (val >> 8) & 0xff, val & 0xff]);
      if (val >= 0 && val <= 4294967295) {
        const b = new Uint8Array(5);
        b[0] = 0x12;
        new DataView(b.buffer).setUint32(1, val, false);
        return b;
      }
      const b = new Uint8Array(9);
      b[0] = 0x13;
      new DataView(b.buffer).setBigInt64(1, BigInt(val), false);
      return b;
    }

    for (let i = 0; i < objects.length; i++) {
      offsets.push(curOffset);
      const item = objects[i];
      let buf;
      if (item.type === 'bool') {
        buf = new Uint8Array([item.val ? 0x09 : 0x08]);
      } else if (item.type === 'null') {
        buf = new Uint8Array([0x00]);
      } else if (item.type === 'int') {
        buf = writeInt(item.val);
      } else if (item.type === 'real') {
        buf = new Uint8Array(9);
        buf[0] = 0x23;
        new DataView(buf.buffer).setFloat64(1, item.val, false);
      } else if (item.type === 'date') {
        buf = new Uint8Array(9);
        buf[0] = 0x33;
        const APPLE_EPOCH = 978307200000;
        const secs = (item.val.getTime() - APPLE_EPOCH) / 1000.0;
        new DataView(buf.buffer).setFloat64(1, secs, false);
      } else if (item.type === 'string') {
        let isAscii = true;
        for (let c = 0; c < item.val.length; c++) {
          if (item.val.charCodeAt(c) > 127) {
            isAscii = false;
            break;
          }
        }
        if (isAscii) {
          const sBytes = enc.encode(item.val);
          const len = sBytes.length;
          let header = len < 15 ? [0x50 | len] : [0x5f, ...writeInt(len)];
          buf = new Uint8Array(header.length + len);
          buf.set(header, 0);
          buf.set(sBytes, header.length);
        } else {
          const charCount = item.val.length;
          let header = charCount < 15 ? [0x60 | charCount] : [0x6f, ...writeInt(charCount)];
          buf = new Uint8Array(header.length + charCount * 2);
          buf.set(header, 0);
          for (let c = 0; c < charCount; c++) {
            const code = item.val.charCodeAt(c);
            buf[header.length + c * 2] = (code >> 8) & 0xff;
            buf[header.length + c * 2 + 1] = code & 0xff;
          }
        }
      } else if (item.type === 'data') {
        const dBytes = item.val;
        const len = dBytes.length;
        let header = len < 15 ? [0x40 | len] : [0x4f, ...writeInt(len)];
        buf = new Uint8Array(header.length + len);
        buf.set(header, 0);
        buf.set(dBytes, header.length);
      } else if (item.type === 'array') {
        const count = item.refs.length;
        let header = count < 15 ? [0xa0 | count] : [0xaf, ...writeInt(count)];
        buf = new Uint8Array(header.length + count * refSize);
        buf.set(header, 0);
        const view = new DataView(buf.buffer, header.length);
        for (let r = 0; r < count; r++) {
          if (refSize === 1) view.setUint8(r, item.refs[r]);
          else view.setUint16(r * 2, item.refs[r], false);
        }
      } else if (item.type === 'dict') {
        const count = item.keyRefs.length;
        let header = count < 15 ? [0xd0 | count] : [0xdf, ...writeInt(count)];
        buf = new Uint8Array(header.length + count * 2 * refSize);
        buf.set(header, 0);
        const view = new DataView(buf.buffer, header.length);
        for (let r = 0; r < count; r++) {
          if (refSize === 1) view.setUint8(r, item.keyRefs[r]);
          else view.setUint16(r * 2, item.keyRefs[r], false);
        }
        for (let r = 0; r < count; r++) {
          const offset = count * refSize + r * refSize;
          if (refSize === 1) view.setUint8(offset, item.valRefs[r]);
          else view.setUint16(offset, item.valRefs[r], false);
        }
      }
      objBuffers.push(buf);
      curOffset += buf.length;
    }

    const offsetTableOffset = curOffset;
    const offsetIntSize = offsetTableOffset > 65535 ? 4 : (offsetTableOffset > 255 ? 2 : 1);
    const offsetTableBuf = new Uint8Array(numObjects * offsetIntSize);
    const otView = new DataView(offsetTableBuf.buffer);
    for (let i = 0; i < numObjects; i++) {
      if (offsetIntSize === 1) otView.setUint8(i, offsets[i]);
      else if (offsetIntSize === 2) otView.setUint16(i * 2, offsets[i], false);
      else otView.setUint32(i * 4, offsets[i], false);
    }

    const trailerBuf = new Uint8Array(32);
    const trView = new DataView(trailerBuf.buffer);
    trView.setUint8(6, offsetIntSize);
    trView.setUint8(7, refSize);
    trView.setBigUint64(8, BigInt(numObjects), false);
    trView.setBigUint64(16, BigInt(0), false);
    trView.setBigUint64(24, BigInt(offsetTableOffset), false);

    const totalLen = curOffset + offsetTableBuf.length + 32;
    const finalBuf = new Uint8Array(totalLen);
    finalBuf.set(enc.encode('bplist00'), 0);
    let ptr = 8;
    for (const b of objBuffers) {
      finalBuf.set(b, ptr);
      ptr += b.length;
    }
    finalBuf.set(offsetTableBuf, ptr);
    ptr += offsetTableBuf.length;
    finalBuf.set(trailerBuf, ptr);

    return finalBuf;
  }

  function getUUID() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID().toUpperCase();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    }).toUpperCase();
  }

  const projectId = getUUID();
  const now = new Date();

  const rules = [];
  const replacementDigests = {};

  function clean3105Path(p) {
    if (!p) return '';
    let s = String(p).trim().replace(/\\/g, '/');
    s = s.replace(/^(Android\/data\/)?(com\.[a-zA-Z0-9._-]+)(\/files)?\//i, '');
    s = s.replace(/^documents\//i, 'Documents/');
    s = s.replace(/contencache\//gi, 'contentcache/');
    s = s.replace(/\/optional\//gi, '/Optional/');
    s = s.replace(/\/compulsory\//gi, '/Compulsory/');
    if (s.toLowerCase().startsWith('contentcache/')) {
      s = 'Documents/' + s;
    }
    return s;
  }

  const cleanBundleIds = (Array.isArray(bundleIds) && bundleIds.length > 0)
    ? [...new Set(bundleIds.map(id => (id === 'com.dts.freefireth' || id === 'com.dts.freefiremax') ? 'com.garena.ffvn' : id))]
    : ['com.garena.ffvn'];

  const items = (Array.isArray(replacements) && replacements.length > 0)
    ? replacements
    : [{ relativePath, filename, fileData }];

  for (const bId of cleanBundleIds) {
    for (const item of items) {
      let fData = item.fileData || fileData;
      if (fData instanceof ArrayBuffer) fData = new Uint8Array(fData);
      else if (!(fData instanceof Uint8Array)) fData = new Uint8Array(fData || []);

      const fileHashBuffer = await crypto.subtle.digest('SHA-256', fData);
      const fileHash = new Uint8Array(fileHashBuffer);
      const ruleId = getUUID();
      rules.push({
        id: ruleId,
        bundleID: bId,
        relativePath: clean3105Path(item.relativePath || relativePath),
        replacementFilename: item.filename,
        replacementData: fData
      });
      replacementDigests[ruleId] = fileHash;
    }
  }

  const project = {
    id: projectId,
    name: projectName || 'AIM HEAD Free Fire - IZC',
    author: author || 'PHUCIOSVN',
    isPrivate: false,
    createdAt: now,
    updatedAt: now,
    bundleIdentifiers: cleanBundleIds,
    directories: [],
    rules: rules
  };

  const payload = {
    project: project,
    replacementDigests: replacementDigests
  };

  const payloadBplist = encodeBplist(payload);

  const contentKey = crypto.getRandomValues(new Uint8Array(32));
  const keyFingerprint = new Uint8Array(await crypto.subtle.digest('SHA-256', contentKey));
  const nonce = crypto.getRandomValues(new Uint8Array(12));

  const aad = new TextEncoder().encode(`3105PATCH/v1/payload/${projectId}`);
  const cryptoKey = await crypto.subtle.importKey(
    'raw', contentKey, { name: 'AES-GCM' }, false, ['encrypt']
  );

  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: aad },
    cryptoKey,
    payloadBplist
  );

  const encryptedPayload = new Uint8Array(12 + encryptedBuffer.byteLength);
  encryptedPayload.set(nonce, 0);
  encryptedPayload.set(new Uint8Array(encryptedBuffer), 12);

  const envelope = {
    schemaVersion: 1,
    packageID: projectId,
    isPasswordProtected: false,
    publicContentKey: contentKey,
    keyFingerprint: keyFingerprint,
    encryptedPayload: encryptedPayload
  };

  const envelopeBplist = encodeBplist(envelope);

  const magic = new Uint8Array([0x33, 0x31, 0x30, 0x35, 0x50, 0x41, 0x54, 0x43, 0x48, 0x00]);
  const finalPackage = new Uint8Array(magic.length + envelopeBplist.length);
  finalPackage.set(magic, 0);
  finalPackage.set(envelopeBplist, magic.length);

  return finalPackage;
}
window.build3105Package = build3105Package;

(function () {
  function initShaderDvi() {
    const drop = document.getElementById('drop');
    if (!drop || window._shaderDviInitialized) return;
    window._shaderDviInitialized = true;

    /* ═══════════ tiện ích ═══════════ */
    const $ = s => document.querySelector(s);
    const hx = n => n.toString(16);
    const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const a4 = n => (n + 3) & ~3;

    const CRC_TAB = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
      }
      return t;
    })();
    const crc32 = b => {
      let c = 0xFFFFFFFF;
      for (let i = 0; i < b.length; i++) c = CRC_TAB[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
      return (c ^ 0xFFFFFFFF) >>> 0;
    };
    const enc = s => new TextEncoder().encode(s);

    /* ═══════════ LZ4 ═══════════ */
    function lz4dec(src, outSize) {
      const dst = new Uint8Array(outSize);
      const n = src.length;
      let i = 0, o = 0;
      while (i < n) {
        const tok = src[i++];

        let lit = tok >> 4;
        if (lit === 15) {
          let b;
          do { if (i >= n) throw new Error('LZ4: hết dữ liệu ở độ dài literal'); b = src[i++]; lit += b; }
          while (b === 255);
        }
        if (lit) {
          if (i + lit > n) throw new Error('LZ4: literal vượt biên');
          if (o + lit > outSize) throw new Error('LZ4: literal vượt kích thước đầu ra');
          dst.set(src.subarray(i, i + lit), o);
          i += lit; o += lit;
        }

        /* token cuối chỉ có literal, không kèm match */
        if (i >= n) break;

        const off = src[i] | (src[i + 1] << 8); i += 2;
        if (off === 0 || off > o) throw new Error(`LZ4: offset không hợp lệ (${off})`);
        let ml = tok & 15;
        if (ml === 15) {
          let b;
          do { if (i >= n) throw new Error('LZ4: hết dữ liệu ở độ dài match'); b = src[i++]; ml += b; }
          while (b === 255);
        }
        ml += 4;
        if (o + ml > outSize) throw new Error('LZ4: match vượt kích thước đầu ra');
        /* copy từng byte — vùng match có thể chồng lấn khi off < ml */
        let sp = o - off;
        for (let k = 0; k < ml; k++) dst[o++] = dst[sp++];
      }
      if (o !== outSize) throw new Error(`LZ4: giải ra ${o} byte, cần ${outSize}`);
      return dst;
    }

    /* Nén LZ4 block (greedy hash-chain). Tỉ lệ kém LZ4HC vài phần trăm nhưng
       đủ dùng để đóng gói lại block đã sửa. */
    function lz4enc(src) {
      const n = src.length;
      if (!n) return new Uint8Array(0);
      const out = [];
      const HLOG = 16, HSIZE = 1 << HLOG;
      const head = new Int32Array(HSIZE).fill(-1);
      const prev = new Int32Array(n).fill(-1);
      const MFLIMIT = 12, LASTLIT = 5, MAXDIST = 65535, CHAIN = 32;

      const h4 = i => {
        const v = (src[i] | (src[i + 1] << 8) | (src[i + 2] << 16) | (src[i + 3] << 24)) >>> 0;
        return (Math.imul(v, 2654435761) >>> (32 - HLOG));
      };
      const same4 = (a, b) =>
        src[a] === src[b] && src[a + 1] === src[b + 1] && src[a + 2] === src[b + 2] && src[a + 3] === src[b + 3];

      const emit = (ls, le, mlen, moff) => {
        const litlen = le - ls;
        const ml = mlen ? mlen - 4 : 0;
        out.push(((litlen >= 15 ? 15 : litlen) << 4) | (ml >= 15 ? 15 : ml));
        if (litlen >= 15) {
          let r = litlen - 15;
          while (r >= 255) { out.push(255); r -= 255; }
          out.push(r);
        }
        for (let k = ls; k < le; k++) out.push(src[k]);
        if (mlen) {
          out.push(moff & 255, (moff >> 8) & 255);
          if (ml >= 15) {
            let r = ml - 15;
            while (r >= 255) { out.push(255); r -= 255; }
            out.push(r);
          }
        }
      };

      let anchor = 0, i = 0;
      while (i < n - MFLIMIT) {
        const hv = h4(i);
        let bestLen = 0, bestOff = 0, cur = head[hv], cnt = 0;
        while (cur >= 0 && cnt < CHAIN) {
          const off = i - cur;
          if (off > MAXDIST) break;
          if (same4(cur, i)) {
            let l = 4;
            const lim = n - LASTLIT - i;
            while (l < lim && src[cur + l] === src[i + l]) l++;
            if (l > bestLen) { bestLen = l; bestOff = off; if (l >= 255) break; }
          }
          cur = prev[cur]; cnt++;
        }
        prev[i] = head[hv]; head[hv] = i;

        if (bestLen >= 4) {
          emit(anchor, i, bestLen, bestOff);
          const stop = Math.min(i + bestLen, n - 3);
          for (let k = i + 1; k < stop; k++) { const hk = h4(k); prev[k] = head[hk]; head[hk] = k; }
          i += bestLen; anchor = i;
        } else i++;
      }
      const litlen = n - anchor;
      out.push((litlen >= 15 ? 15 : litlen) << 4);
      if (litlen >= 15) {
        let r = litlen - 15;
        while (r >= 255) { out.push(255); r -= 255; }
        out.push(r);
      }
      for (let k = anchor; k < n; k++) out.push(src[k]);
      return new Uint8Array(out);
    }

    /* Truy vết nguồn gốc từng byte của kết quả giải nén.
       - literal  → { src: offset trong luồng nén }
       - match    → { from: vị trí byte đầu ra mà nó sao chép lại }
       Nhờ đó biết được sửa byte nào trong luồng nén để đổi byte đầu ra mong muốn. */
    function lz4Trace(src, outSize) {
      const litOf = new Int32Array(outSize).fill(-1);
      const copyOf = new Int32Array(outSize).fill(-1);
      let i = 0, o = 0;
      while (i < src.length && o < outSize) {
        const tok = src[i++];
        let lit = tok >> 4;
        if (lit === 15) { let b; do { b = src[i++]; lit += b; } while (b === 255); }
        for (let k = 0; k < lit; k++) { litOf[o++] = i++; }
        if (i >= src.length) break;
        const off = src[i] | (src[i + 1] << 8); i += 2;
        let ml = tok & 15;
        if (ml === 15) { let b; do { b = src[i++]; ml += b; } while (b === 255); }
        ml += 4;
        let sp = o - off;
        for (let k = 0; k < ml; k++) { copyOf[o] = sp; o++; sp++; }
      }
      /* Lần về gốc: byte match nào cuối cùng cũng bắt nguồn từ một literal. */
      const root = new Int32Array(outSize).fill(-1);
      for (let k = 0; k < outSize; k++) {
        let cur = k, guard = 0;
        while (litOf[cur] < 0 && copyOf[cur] >= 0 && guard++ < outSize) cur = copyOf[cur];
        root[k] = litOf[cur] >= 0 ? litOf[cur] : -1;
      }
      return root;
    }

    /* ═══════════ UnityFS ═══════════ */
    function parseBundle(u8) {
      const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      let p = 0;
      const cstr = () => { let s = ''; while (u8[p]) s += String.fromCharCode(u8[p++]); p++; return s; };

      const sig = cstr();
      if (sig !== 'UnityFS') throw new Error(`Không phải UnityFS bundle (signature "${sig}")`);
      const fmt = dv.getUint32(p, false); p += 4;
      const uv = cstr(), rev = cstr();
      const declared = Number(dv.getBigInt64(p, false)); p += 8;
      const ciSize = dv.getUint32(p, false); p += 4;
      const uiSize = dv.getUint32(p, false); p += 4;
      const flags = dv.getUint32(p, false); p += 4;
      const headerEnd = p;
      const ic = flags & 0x3F;

      let infoOff, info, dataStart;
      if (flags & 0x80) {
        /* blocksInfoAtTheEnd: blocksInfo nằm cuối phần dữ liệu thực dùng.
           Trường size có thể sai (file còn đuôi thừa) nên dò ngược để tìm.
           Vùng dữ liệu vẫn căn lề 16 sau header, kể cả khi cờ 0x200 không bật. */
        dataStart = (headerEnd + 15) & ~15;
        infoOff = null;
        const from = Math.min(declared, u8.length) - ciSize;
        for (let off = from; off >= Math.max(0, from - 80000); off--) {
          try {
            const cand = (ic === 2 || ic === 3)
              ? lz4dec(u8.subarray(off, off + ciSize), uiSize)
              : u8.subarray(off, off + ciSize).slice();
            info = cand; infoOff = off; break;
          } catch (e) { /* thử vị trí trước đó */ }
        }
        if (infoOff === null) throw new Error('Không tìm được blocksInfo ở cuối file.');
      } else {
        if (fmt >= 7 || (flags & 0x200)) p = (p + 15) & ~15;
        infoOff = p;
        const infoRaw = u8.subarray(p, p + ciSize);
        if (ic === 2 || ic === 3) info = lz4dec(infoRaw, uiSize);
        else if (ic === 0) info = infoRaw.slice();
        else throw new Error(`blocksInfo nén kiểu ${ic} (chưa hỗ trợ)`);
        /* sau blocksInfo còn căn lề 16 trước khi vào vùng dữ liệu */
        dataStart = infoOff + ciSize;
        if (flags & 0x200) dataStart = (dataStart + 15) & ~15;
      }

      const idv = new DataView(info.buffer, info.byteOffset, info.byteLength);
      let q = 16;
      const nB = idv.getUint32(q, false); q += 4;
      const blocks = [];
      for (let i = 0; i < nB; i++) {
        blocks.push({ u: idv.getUint32(q, false), c: idv.getUint32(q + 4, false), f: idv.getUint16(q + 8, false) });
        q += 10;
      }
      const nN = idv.getUint32(q, false); q += 4;
      const nodes = [];
      for (let i = 0; i < nN; i++) {
        const off = Number(idv.getBigInt64(q, false)), sz = Number(idv.getBigInt64(q + 8, false));
        const nf = idv.getUint32(q + 16, false); q += 20;
        let nm = ''; while (info[q]) nm += String.fromCharCode(info[q++]); q++;
        nodes.push({ off, size: sz, flags: nf, name: nm });
      }
      return {
        fmt, uv, rev, declared, ciSize, uiSize, flags, blocks, nodes,
        dataStart, infoOff, info, headerEnd
      };
    }

    /* ═══════════ SerializedFile ═══════════ */
    function parseSF(cab) {
      const dv = new DataView(cab.buffer, cab.byteOffset, cab.byteLength);
      const version = dv.getUint32(8, false);
      if (version !== 22) throw new Error(`SerializedFile v${version} (tool chỉ hỗ trợ v22)`);
      const metaSize = dv.getUint32(20, false);
      const fileSize = Number(dv.getBigInt64(24, false));
      const dataOffset = Number(dv.getBigInt64(32, false));

      let p = 48;
      const cstr = () => { let s = ''; while (cab[p]) s += String.fromCharCode(cab[p++]); p++; return s; };
      const unityVer = cstr();
      const target = dv.getInt32(p, true); p += 4;
      const hasTT = cab[p]; p += 1;

      const i32 = () => { const v = dv.getInt32(p, true); p += 4; return v; };
      const u32 = () => { const v = dv.getUint32(p, true); p += 4; return v; };

      const tcount = i32();
      const types = [];
      for (let i = 0; i < tcount; i++) {
        const cid = i32();
        p += 1;                              // stripped
        p += 2;                              // scriptTypeIndex
        if (cid === 114) p += 16;            // scriptHash
        const th = cab.slice(p, p + 16); p += 16;
        let nodes = null, sb = null;
        if (hasTT) {
          const nn = i32(), sbs = i32();
          nodes = [];
          for (let k = 0; k < nn; k++) {
            const ver = dv.getUint16(p, true);
            const level = cab[p + 2], tflags = cab[p + 3];
            const to = dv.getUint32(p + 4, true), no = dv.getUint32(p + 8, true);
            const bsize = dv.getInt32(p + 12, true), idx = dv.getInt32(p + 16, true), meta = dv.getInt32(p + 20, true);
            p += 32;
            nodes.push({ ver, level, tflags, to, no, bsize, idx, meta });
          }
          sb = cab.slice(p, p + sbs); p += sbs;
          const nd = i32(); p += nd * 4;     // typeDependencies
        }
        types.push({ cid, th, nodes, sb });
      }

      const ocount = i32();
      const objs = [];
      for (let i = 0; i < ocount; i++) {
        p = a4(p);
        const ent = p;
        const pid = dv.getBigInt64(p, true);
        const off = Number(dv.getBigInt64(p + 8, true));
        const size = dv.getUint32(p + 16, true);
        const tid = dv.getInt32(p + 20, true);
        p += 24;
        objs.push({ pid, off, size, tid, cid: types[tid].cid, ent });
      }
      return { version, metaSize, fileSize, dataOffset, unityVer, target, hasTT, types, objs, cab };
    }

    /* ═══════════ typetree reader ═══════════ */
    const COMMON = "AABB\0AnimationClip\0AnimationCurve\0AnimationState\0Array\0Base\0BitField\0bitset\0bool\0char\0ColorRGBA\0Component\0data\0deque\0double\0dynamic_array\0FastPropertyName\0first\0float\0Font\0GameObject\0Generic Mono\0GradientNEW\0GUID\0GUIStyle\0int\0list\0long long\0map\0Matrix4x4f\0MdFour\0MonoBehaviour\0MonoScript\0m_ByteSize\0m_Curve\0m_EditorClassIdentifier\0m_EditorHideFlags\0m_Enabled\0m_ExtensionPtr\0m_GameObject\0m_Index\0m_IsArray\0m_IsStatic\0m_MetaFlag\0m_Name\0m_ObjectHideFlags\0m_PrefabInternal\0m_PrefabParentObject\0m_Script\0m_StaticEditorFlags\0m_Type\0m_Version\0Object\0pair\0PPtr<Component>\0PPtr<GameObject>\0PPtr<Material>\0PPtr<MonoBehaviour>\0PPtr<MonoScript>\0PPtr<Object>\0PPtr<Prefab>\0PPtr<Sprite>\0PPtr<TextAsset>\0PPtr<Texture>\0PPtr<Texture2D>\0PPtr<Transform>\0Prefab\0Quaternionf\0Rectf\0RectInt\0RectOffset\0second\0set\0short\0size\0SInt16\0SInt32\0SInt64\0SInt8\0staticvector\0string\0TextAsset\0TextMesh\0Texture\0Texture2D\0Transform\0TypelessData\0UInt16\0UInt32\0UInt64\0UInt8\0unsigned int\0unsigned long long\0unsigned short\0vector\0Vector2f\0Vector3f\0Vector4f\0m_ScriptingClassIdentifier\0Gradient\0Type*\0int2_storage\0int3_storage\0BoundsInt\0m_CorrespondingSourceObject\0m_PrefabInstance\0m_PrefabAsset\0FileSize\0Hash128\0";
    const COMMON_B = enc(COMMON);

    function sname(sb, off) {
      const buf = (off & 0x80000000) ? COMMON_B : sb;
      let o = off & 0x7fffffff, s = '';
      while (buf[o]) s += String.fromCharCode(buf[o++]);
      return s;
    }
    function buildNodes(t) {
      return t.nodes.map(n => ({
        type: sname(t.sb, n.to), name: sname(t.sb, n.no),
        level: n.level, meta: n.meta
      }));
    }

    /* Đọc giá trị theo typetree; ghi lại offset của mọi chuỗi vào trace */
    function makeReader(data) {
      const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
      return { data, dv, p: 0, align() { this.p = a4(this.p); } };
    }
    function readVal(nodes, i, r, trace) {
      const n = nodes[i];
      const t = n.type;
      const doAlign = (n.meta & 0x4000) !== 0;
      const kids = [];
      let j = i + 1;
      while (j < nodes.length && nodes[j].level > n.level) {
        if (nodes[j].level === n.level + 1) kids.push(j);
        j++;
      }
      let v;
      switch (t) {
        case 'SInt8': v = r.dv.getInt8(r.p); r.p += 1; break;
        case 'UInt8': case 'char': v = r.data[r.p]; r.p += 1; break;
        case 'SInt16': case 'short': v = r.dv.getInt16(r.p, true); r.p += 2; break;
        case 'UInt16': case 'unsigned short': v = r.dv.getUint16(r.p, true); r.p += 2; break;
        case 'SInt32': case 'int': case 'Type*': v = r.dv.getInt32(r.p, true); r.p += 4; break;
        case 'UInt32': case 'unsigned int': v = r.dv.getUint32(r.p, true); r.p += 4; break;
        case 'SInt64': case 'long long': v = r.dv.getBigInt64(r.p, true); r.p += 8; break;
        case 'UInt64': case 'unsigned long long': case 'FileSize':
          v = r.dv.getBigUint64(r.p, true); r.p += 8; break;
        case 'float': v = r.dv.getFloat32(r.p, true); r.p += 4; break;
        case 'double': v = r.dv.getFloat64(r.p, true); r.p += 8; break;
        case 'bool': v = r.data[r.p] !== 0; r.p += 1; break;
        case 'string': {
          const st = r.p;
          const ln = r.dv.getInt32(r.p, true); r.p += 4;
          v = new TextDecoder().decode(r.data.subarray(r.p, r.p + ln)); r.p += ln;
          r.align();
          if (trace) trace.push({ node: n.name, start: st, len: ln, val: v });
          break;
        }
        case 'TypelessData': {
          const ln = r.dv.getInt32(r.p, true); r.p += 4;
          v = r.data.slice(r.p, r.p + ln); r.p += ln;
          break;
        }
        default: {
          if (kids.length && nodes[kids[0]].type === 'Array') {
            const ai = kids[0];
            const ak = [];
            let k = ai + 1;
            while (k < nodes.length && nodes[k].level > nodes[ai].level) {
              if (nodes[k].level === nodes[ai].level + 1) ak.push(k);
              k++;
            }
            const size = r.dv.getInt32(r.p, true); r.p += 4;
            v = [];
            for (let m = 0; m < size; m++) v.push(readVal(nodes, ak[1], r, trace));
            if (nodes[ai].meta & 0x4000) r.align();
          } else {
            v = {};
            for (const c of kids) v[nodes[c].name] = readVal(nodes, c, r, trace);
          }
        }
      }
      if (doAlign) r.align();
      return v;
    }

    function objBody(sf, o) { return sf.cab.subarray(sf.dataOffset + o.off, sf.dataOffset + o.off + o.size); }
    function readObj(sf, o, trace) {
      const nodes = buildNodes(sf.types[o.tid]);
      const r = makeReader(objBody(sf, o));
      const v = readVal(nodes, 0, r, trace);
      return v;
    }



    /* ═══════════ TÌM VÀ HOÁN ĐỔI XƯƠNG (SWAP TARGETS) ═══════════ */
    const HIPS = enc('bone_Hips'), HEAD = enc('bone_Head'), NECK = enc('bone_Neck');
    const H_HIPS = crc32(HIPS), H_HEAD = crc32(HEAD), H_NECK = crc32(NECK);

    function findSwapTargets(u8, from, to, nm1, nm2, lb1, lb2, h1, h2) {
      const hits = [];
      const want = [
        { nm: nm1, lb: lb1, h: h1, ot: nm2, ol: lb2, cons: true },
        { nm: nm2, lb: lb2, h: h2, ot: nm1, ol: lb1, cons: true },
        { nm: nm1, lb: lb1, h: h2, ot: nm2, ol: lb2, cons: false },
        { nm: nm2, lb: lb2, h: h1, ot: nm1, ol: lb1, cons: false }
      ];
      for (const w of want) {
        const pat = new Uint8Array(20);
        const pv = new DataView(pat.buffer);
        pv.setInt32(0, 9, true);
        pat.set(w.nm, 4);
        pv.setUint32(16, w.h, true);
        for (let i = from; i <= to - 20; i++) {
          let ok = true;
          for (let k = 0; k < 20; k++) if (u8[i + k] !== pat[k]) { ok = false; break; }
          if (ok) hits.push({ at: i + 4, ...w });
        }
      }
      return hits.sort((a, b) => a.at - b.at);
    }

    /* ═══════════ PRESET 1: AIM HEAD — Đặt bone_Head chuẩn lõi đầu gốc (Nam -0.1876, Nữ -0.1622), phủ đều 3 trục, KHÔNG giang tay ═══════════ */
    function applyPreset1(orig, b, opt = {}) {
      const numVal = (sel, def) => {
        const parsed = parseFloat($(sel)?.value);
        return Number.isFinite(parsed) ? parsed : def;
      };
      const fx = opt.fx !== undefined ? opt.fx : numVal('#fxAim', -0.1622);
      const fy = opt.fy !== undefined ? opt.fy : numVal('#fyAim', -0.0114);
      const fz = opt.fz !== undefined ? opt.fz : numVal('#fzAim', 0);
      const mx = opt.mx !== undefined ? opt.mx : numVal('#mxAim', -0.1876);
      const my = opt.my !== undefined ? opt.my : numVal('#myAim', -0.0013);
      const mz = opt.mz !== undefined ? opt.mz : 0;
      const rawScale = opt.s !== undefined ? opt.s : numVal('#scAim', 1.55);
      const s = Math.min(2.5, Math.max(0.1, rawScale));

      return applyPreset2(orig, b, {
        fx, fy, fz, mx, my, mz, s, uniformScale: true,
        note: 'Đã tạo mod <b>AIM HEAD</b> thành công — Đặt <code>bone_Head</code> chuẩn lõi đầu gốc (Nam mx=' + mx + ', my=' + my + '; Nữ fx=' + fx + ', fy=' + fy + '; scale=' + s + ' đồng nhất X/Y/Z), không bay vọt lên trời và KHÔNG giang tay!'
      }, 'bone_Head');
    }

    /* ═══════════ PRESET 10: AIM NECK (Tâm ghim cổ, kéo nhẹ full đỏ - KHÔNG GIANG TAY) ═══════════ */
    function applyPreset11(orig, b, opt = {}) {
      const fx = opt.fx !== undefined ? opt.fx : parseFloat($('#fxCo')?.value || '-0.14');
      const fz = opt.fz !== undefined ? opt.fz : parseFloat($('#fzCo')?.value || '-0.01');
      const mx = opt.mx !== undefined ? opt.mx : parseFloat($('#mxCo')?.value || '-0.20');
      const s = opt.s !== undefined ? opt.s : parseFloat($('#scCo')?.value || '1.55');

      return applyPreset2(orig, b, {
        fx, fz, mx, s,
        note: 'Đã tạo mod <b>AIM NECK</b> thành công — Tạo Hitbox Cổ chuẩn xác (hạ thấp hitbox đầu xuống đúng vị trí Cổ mx=' + mx + '), nhấn bắn vuốt nhẹ là đạn vào đầu Full Đỏ (ĐÃ FIX KHÔNG GIANG TAY, bot và người chơi animation mượt 100%)!'
      }, 'bone_Head');
    }

    /* ═══════════ PRESET 11: CÂN CHECK R8 (Scale 1.00 chuẩn game nhận đam + neo tâm giữa mặt-đầu, nhẹ tâm kéo & chống vọt lố) ═══════════ */
    window.setCanCheckR8Profile = function (mode) {
      const map = {
        balanced: { fx: -0.183, fy: -0.002, fz: 0, mx: -0.212, my: 0.008, s: 1.00 },
        light: { fx: -0.170, fy: -0.004, fz: 0, mx: -0.196, my: 0.006, s: 1.00 },
        lock: { fx: -0.195, fy: 0.000, fz: 0, mx: -0.226, my: 0.010, s: 1.00 }
      };
      const cfg = map[mode] || map.balanced;
      const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
      setV('fxR8', cfg.fx);
      setV('fyR8', cfg.fy);
      setV('fzR8', cfg.fz);
      setV('mxR8', cfg.mx);
      setV('myR8', cfg.my);
      setV('scR8', cfg.s.toFixed(2));
    };

    function applyPresetCanCheckR8(orig, b, opt = {}) {
      const numVal = (sel, def) => {
        const parsed = parseFloat($(sel)?.value);
        return Number.isFinite(parsed) ? parsed : def;
      };
      const fx = opt.fx !== undefined ? opt.fx : numVal('#fxR8', -0.183);
      const fy = opt.fy !== undefined ? opt.fy : numVal('#fyR8', -0.002);
      const fz = opt.fz !== undefined ? opt.fz : numVal('#fzR8', 0);
      const mx = opt.mx !== undefined ? opt.mx : numVal('#mxR8', -0.212);
      const my = opt.my !== undefined ? opt.my : numVal('#myR8', 0.008);
      const mz = opt.mz !== undefined ? opt.mz : 0;
      const rawScale = opt.s !== undefined ? opt.s : numVal('#scR8', 1.00);
      const s = Math.min(1.55, Math.max(1.00, rawScale));

      return applyPreset2(orig, b, {
        fx, fy, fz, mx, my, mz, s, uniformScale: true,
        note: 'Đã tạo mod <b>CÂN CHECK R8</b> thành công — Đặt <code>bone_Head</code> ở tâm mặt/mắt (Nam mx=' + mx + ', my=' + my + '; Nữ fx=' + fx + ', fy=' + fy + ') với <b>scale=' + s.toFixed(2) + ' chuẩn game</b>: nhận đam 100%, bám đầu êm, hạn chế lố đỉnh & không nặng tâm!'
      }, 'bone_Head');
    }


    /* ═══════════ PRESET 2: bone_Head giả + indexer 12 mục ═══════════ */
    const MALE_PID = -9165109095992080675n, FEMALE_PID = 2680591970127643204n;
    const BACKPACK = 'bone_Left_Spine_Backpack';

    /* Sửa một mesh: đổi tên xương Backpack → bone_Head, đặt position + scale */
    function patchMesh(sf, o, px, pz, s, targetName = 'bone_Head', py = null, uniformScale = false) {
      const trace = [];
      const val = readObj(sf, o, trace);
      const bones = val.meshData.umaBones;
      const names = trace.filter(t => t.node === 'name');
      if (names.length !== bones.length) throw new Error('Không khớp số xương với chuỗi tên.');

      const idx = bones.findIndex(b => b.name === BACKPACK);
      if (idx < 0) return null;                       // mesh này không có
      const tr = names[idx];

      const body = objBody(sf, o);
      const posOff = tr.start - 40;                   // position(12) rotation(16) scale(12) name
      const scOff = tr.start - 12;

      const oldFieldLen = 4 + tr.len + ((-(4 + tr.len)) & 3);
      const nb = enc(targetName);
      const newField = new Uint8Array(4 + nb.length + ((-(4 + nb.length)) & 3));
      new DataView(newField.buffer).setInt32(0, nb.length, true);
      newField.set(nb, 4);

      const out = new Uint8Array(body.length - oldFieldLen + newField.length);
      out.set(body.subarray(0, tr.start), 0);
      out.set(newField, tr.start);
      out.set(body.subarray(tr.start + oldFieldLen), tr.start + newField.length);

      const odv = new DataView(out.buffer);
      const before = {
        x: bones[idx].position.x, y: bones[idx].position.y, z: bones[idx].position.z,
        sx: bones[idx].scale.x, sy: bones[idx].scale.y, sz: bones[idx].scale.z
      };
      if (px !== null) odv.setFloat32(posOff, px, true);
      if (py !== null) odv.setFloat32(posOff + 4, py, true);
      if (pz !== null) odv.setFloat32(posOff + 8, pz, true);
      if (uniformScale) {
        odv.setFloat32(scOff, s, true);
        odv.setFloat32(scOff + 4, s, true);
        odv.setFloat32(scOff + 8, s, true);
      } else {
        odv.setFloat32(scOff, -s, true);
        odv.setFloat32(scOff + 4, s, true);
        odv.setFloat32(scOff + 8, 1.0, true);
      }

      return {
        body: out, idx, before,
        after: {
          x: px ?? before.x, y: py ?? before.y, z: pz ?? before.z,
          sx: uniformScale ? s : -s, sy: s, sz: uniformScale ? s : 1.0
        }
      };
    }

    /* Ghi một chuỗi Unity: [int32 độ dài][bytes][đệm căn 4] */
    function wstr(s) {
      const sb = enc(s);
      const f = new Uint8Array(a4(4 + sb.length));
      new DataView(f.buffer).setInt32(0, sb.length, true);
      f.set(sb, 4);
      return f;
    }

    /*
      Dựng lại UMAAssetIndexer:
       - Thêm mọi recipe/race có trong bundle mà indexer chưa liệt kê (4 mục _max).
       - Rút gọn _Path để tổng kích thước object khớp đúng `targetSize`,
         nhờ đó dung lượng file cuối bằng đúng bản gốc.
      _Name / _TypeIndex / m_Item (PPtr) giữ nguyên tuyệt đối — runtime chỉ dùng chúng.
    */
    function rebuildIndexer(sf, o, known, targetSize) {
      const trace = [];
      const val = readObj(sf, o, trace);
      const items = val.Items;
      const paths = trace.filter(t => t.node === '_Path');
      if (paths.length !== items.length) throw new Error('Không khớp số _Path với số mục indexer.');

      /* mục hiện có + mục còn thiếu (đối chiếu theo pathID của object trong bundle) */
      const have = new Set(items.map(it => it.m_Item.m_PathID));
      const added = [];
      for (const k of known) {
        if (have.has(k.pid)) continue;
        const sib = items.find(it => it._TypeIndex === k.typeIndex);
        added.push({
          _QualifiedName: '', _TypeIndex: k.typeIndex, _Name: k.name,
          m_Item: { m_FileID: 0, m_PathID: k.pid },
          _Path: sib ? sib._Path.replace(/[^/]+\.asset$/, k.name + '.asset') : k.name + '.asset'
        });
      }
      const all = [...items, ...added].sort((a, b) => a._Name < b._Name ? -1 : a._Name > b._Name ? 1 : 0);

      /* head = mọi thứ trước mảng Items (int32 số mục nằm ngay trước _QualifiedName đầu tiên) */
      const firstQN = trace.find(t => t.node === '_QualifiedName');
      if (!firstQN) throw new Error('Indexer không có mục nào để tham chiếu bố cục.');
      const body0 = objBody(sf, o);
      const head = body0.subarray(0, firstQN.start - 4);
      const fixed = all.reduce((acc, it) =>
        acc + a4(4 + enc(it._QualifiedName).length) + 4 + a4(4 + enc(it._Name).length) + 12, 0);
      const budget = targetSize - head.length - 4 - fixed - 24;    // 4 = size mảng, 24 = 2 PPtr cuối
      if (budget < all.length * 4)
        throw new Error(`Không đủ chỗ cho ${all.length} mục (_Path cần tối thiểu ${all.length * 4} B, còn ${budget} B).`);

      /* rút gọn _Path: bắt đầu từ tên file, nối dần thư mục cha cho đến sát ngân sách */
      const cur = all.map(it => it._Path.split('/').pop());
      const total = () => cur.reduce((a, p) => a + a4(4 + enc(p).length), 0);
      if (total() > budget) throw new Error('Không đủ chỗ cho _Path ngay cả khi chỉ giữ tên file.');
      for (let k = 0; k < all.length; k++) {
        const parts = all[k]._Path.split('/');
        for (let d = 2; d <= parts.length; d++) {
          const old = cur[k];
          cur[k] = parts.slice(-d).join('/');
          if (total() > budget) { cur[k] = old; break; }
        }
      }
      /* phần dư còn lại: nới thêm thư mục cha cho mục nào vừa khít, không chèn ký tự rác */
      let guard = 0;
      while (total() < budget && guard++ < 2000) {
        let done = true;
        for (let k = 0; k < all.length; k++) {
          const parts = all[k]._Path.split('/');
          const depth = cur[k].split('/').length;
          if (depth >= parts.length) continue;
          const old = cur[k];
          cur[k] = parts.slice(-(depth + 1)).join('/');
          if (total() > budget) { cur[k] = old; } else { done = false; break; }
        }
        if (done) break;
      }
      /* nếu vẫn thiếu vài byte, đệm bằng './' ở đầu một đường dẫn (vẫn là path hợp lệ) */
      guard = 0;
      while (total() < budget && guard++ < 500) {
        let j = 0;
        for (let k = 1; k < cur.length; k++) if (cur[k].length < cur[j].length) j = k;
        cur[j] = './' + cur[j];
      }
      if (total() !== budget)
        throw new Error(`Không khớp ngân sách _Path (${total()} ≠ ${budget}).`);

      /* ghi lại object */
      const parts = [head];
      const cnt = new Uint8Array(4);
      new DataView(cnt.buffer).setInt32(0, all.length, true);
      parts.push(cnt);
      for (let k = 0; k < all.length; k++) {
        const it = all[k];
        parts.push(wstr(it._QualifiedName));
        const ti = new Uint8Array(4);
        new DataView(ti.buffer).setInt32(0, it._TypeIndex, true);
        parts.push(ti);
        parts.push(wstr(it._Name));
        const pp = new Uint8Array(12);
        const pv = new DataView(pp.buffer);
        pv.setInt32(0, it.m_Item.m_FileID, true);
        pv.setBigInt64(4, it.m_Item.m_PathID, true);
        parts.push(pp);
        parts.push(wstr(cur[k]));
      }
      const tail = new Uint8Array(24);
      const tv = new DataView(tail.buffer);
      tv.setInt32(0, val.BaseMaleBone.m_FileID, true);
      tv.setBigInt64(4, val.BaseMaleBone.m_PathID, true);
      tv.setInt32(12, val.BaseFemaleBone.m_FileID, true);
      tv.setBigInt64(16, val.BaseFemaleBone.m_PathID, true);
      parts.push(tail);

      const len = parts.reduce((a, x) => a + x.length, 0);
      if (len !== targetSize) throw new Error(`Indexer dựng ra ${len} B, cần ${targetSize} B.`);
      const out = new Uint8Array(len);
      let w = 0;
      for (const x of parts) { out.set(x, w); w += x.length; }
      return { body: out, names: all.map(i => i._Name), paths: cur, addedCount: added.length };
    }

    /* Dựng lại CAB với các object đã thay */
    function rebuildCab(sf, repl) {
      const old = sf.cab.subarray(sf.dataOffset);
      const order = [...sf.objs].sort((a, b) => a.off - b.off);
      const chunks = [];
      const newOff = new Map();
      let prevEnd = 0, cursor = 0;
      for (const o of order) {
        const gap = old.subarray(prevEnd, o.off);
        chunks.push(gap); cursor += gap.length;
        const body = repl.get(o.pid) ?? old.subarray(o.off, o.off + o.size);
        newOff.set(o.pid, cursor);
        chunks.push(body); cursor += body.length;
        prevEnd = o.off + o.size;
      }
      const tail = old.subarray(prevEnd);
      chunks.push(tail); cursor += tail.length;

      const data = new Uint8Array(cursor);
      let w = 0;
      for (const c of chunks) { data.set(c, w); w += c.length; }

      const meta = sf.cab.slice(0, sf.dataOffset);
      const mdv = new DataView(meta.buffer);
      for (const o of sf.objs) {
        if (mdv.getBigInt64(o.ent, true) !== o.pid) throw new Error('Lệch bảng object.');
        const sz = repl.has(o.pid) ? repl.get(o.pid).length : o.size;
        mdv.setBigInt64(o.ent + 8, BigInt(newOff.get(o.pid)), true);
        mdv.setUint32(o.ent + 16, sz, true);
      }
      const cabLen = sf.dataOffset + data.length;
      mdv.setBigInt64(0x18, BigInt(cabLen), false);      // m_FileSize (big-endian)

      const cab = new Uint8Array(cabLen);
      cab.set(meta, 0); cab.set(data, meta.length);
      return cab;
    }

    /* Dựng lại bundle, tái dùng luồng LZ4 blocksInfo của file gốc */
    function rebuildBundle(orig, b, cab) {
      /* Bản gốc đệm block thêm một số byte 0 sau node (ở đây là 4). Giữ đúng
         lượng đệm đó thì block — và do đó cả file — dài đúng như cũ. */
      const pad = b.blocks.reduce((a, x) => a + x.u, 0) - b.nodes[0].size;
      const block = new Uint8Array(cab.length + Math.max(0, pad));
      block.set(cab, 0);

      const info = b.info.slice();
      const idv = new DataView(info.buffer);
      idv.setUint32(20, block.length, false);           // block.u
      idv.setUint32(24, block.length, false);           // block.c
      idv.setBigInt64(42, BigInt(cab.length), false);   // node.size

      const ic = b.flags & 0x3F;
      let infoOut;
      if (ic === 0) {
        infoOut = info;
      } else {
        /* blocksInfo mới chỉ khác bản gốc ở vài byte kích thước, và những byte đó
           nằm trong vùng literal của luồng LZ4 — vá thẳng vào luồng đã nén để giữ
           nguyên độ dài như bản gốc (tự nén lại sẽ dài hơn, làm lệch dung lượng). */
        const compOrig = orig.slice(b.infoOff, b.infoOff + b.ciSize);
        const root = lz4Trace(compOrig, b.uiSize);
        const patched = compOrig.slice();
        /* Một byte trong luồng nén có thể sinh ra nhiều byte đầu ra (qua match),
           nên gom yêu cầu lại và chỉ chấp nhận khi mọi byte liên quan cùng giá trị. */
        const want = new Map();
        for (let i = 0; i < info.length; i++) {
          const src = root[i];
          if (src < 0) {
            if (info[i] !== b.info[i])
              throw new Error(`blocksInfo: byte ${i} không truy được về literal.`);
            continue;
          }
          if (want.has(src) && want.get(src) !== info[i])
            throw new Error(`blocksInfo: byte ${i} xung đột với byte khác dùng chung nguồn.`);
          want.set(src, info[i]);
        }
        for (const [src, val] of want) patched[src] = val;
        const check = lz4dec(patched, b.uiSize);
        for (let i = 0; i < info.length; i++)
          if (check[i] !== info[i]) throw new Error('blocksInfo vá xong không khớp.');
        infoOut = patched;
      }

      const head = [];
      head.push(enc('UnityFS'), new Uint8Array([0]));
      const fb = new Uint8Array(4); new DataView(fb.buffer).setUint32(0, b.fmt, false);
      head.push(fb);
      head.push(enc(b.uv), new Uint8Array([0]), enc(b.rev), new Uint8Array([0]));
      const tailH = new Uint8Array(20);
      const tdv = new DataView(tailH.buffer);
      tdv.setUint32(8, infoOut.length, false);
      tdv.setUint32(12, b.uiSize, false);
      tdv.setUint32(16, b.flags, false);
      head.push(tailH);
      let hl = head.reduce((a, x) => a + x.length, 0);
      const padded = (b.fmt >= 7 || (b.flags & 0x200)) ? ((hl + 15) & ~15) : hl;
      const hdr = new Uint8Array(padded);
      let w = 0;
      for (const x of head) { hdr.set(x, w); w += x.length; }
      const sizePos = hdr.length - padded + (hl - 20);
      const total = padded + infoOut.length + block.length;
      new DataView(hdr.buffer).setBigInt64(sizePos, BigInt(total), false);

      const out = new Uint8Array(total);
      out.set(hdr, 0); out.set(infoOut, padded); out.set(block, padded + infoOut.length);
      return out;
    }

    function applyPreset2(orig, b, opt, targetName = 'bone_Head') {
      if (b.blocks.some(x => (x.f & 0x3F) !== 0))
        throw new Error('Bundle có block bị nén — chưa hỗ trợ.');
      const node = b.nodes[0];
      const cab = orig.subarray(b.dataStart + node.off, b.dataStart + node.off + node.size);
      const sf = parseSF(cab);

      const male = sf.objs.find(o => o.pid === MALE_PID);
      const female = sf.objs.find(o => o.pid === FEMALE_PID);
      if (!male || !female) throw new Error('Không tìm thấy 2 UMAMeshAsset quen thuộc trong file này.');

      const rows = [];
      const repl = new Map();

      const pm = patchMesh(sf, male, opt.mx, opt.mz ?? null, opt.s, targetName, opt.my ?? null, !!opt.uniformScale);
      if (pm) {
        repl.set(MALE_PID, pm.body);
        rows.push(['mesh nam', `umaBones[${pm.idx}]`, BACKPACK, targetName]);
        rows.push(['', 'position.x', pm.before.x.toFixed(6), pm.after.x.toFixed(6)]);
        if (opt.my !== undefined && opt.my !== null) rows.push(['', 'position.y', pm.before.y.toFixed(6), pm.after.y.toFixed(6)]);
        rows.push(['', 'scale', `(${pm.before.sx.toFixed(4)}, ${pm.before.sy.toFixed(4)}, ${pm.before.sz.toFixed(4)})`,
          `(${pm.after.sx.toFixed(4)}, ${pm.after.sy.toFixed(4)}, ${pm.after.sz.toFixed(4)})`]);
      }
      const pf = patchMesh(sf, female, opt.fx, opt.fz, opt.s, targetName, opt.fy ?? null, !!opt.uniformScale);
      if (pf) {
        repl.set(FEMALE_PID, pf.body);
        rows.push(['mesh nữ', `umaBones[${pf.idx}]`, BACKPACK, targetName]);
        rows.push(['', 'position.x', pf.before.x.toFixed(6), pf.after.x.toFixed(6)]);
        if (opt.fy !== undefined && opt.fy !== null) rows.push(['', 'position.y', pf.before.y.toFixed(6), pf.after.y.toFixed(6)]);
        rows.push(['', 'position.z', pf.before.z.toFixed(6), pf.after.z.toFixed(6)]);
        rows.push(['', 'scale', `(${pf.before.sx.toFixed(4)}, ${pf.before.sy.toFixed(4)}, ${pf.before.sz.toFixed(4)})`,
          `(${pf.after.sx.toFixed(4)}, ${pf.after.sy.toFixed(4)}, ${pf.after.sz.toFixed(4)})`]);
      }
      if (!repl.size) throw new Error(`Không tìm thấy xương ${BACKPACK} trong mesh nào — file có thể đã được sửa rồi.`);

      /* Tìm UMAAssetIndexer */
      const idxObj = sf.objs.find(o => {
        const t = sf.types[o.tid];
        if (t.cid !== 114 || !t.nodes) return false;
        return buildNodes(t).some(n => n.level === 1 && n.name === 'Items');
      });
      if (!idxObj) throw new Error('Không tìm thấy UMAAssetIndexer.');

      /* Mọi RaceData / UMATextRecipe trong bundle — để bổ sung mục còn thiếu */
      const known = [];
      for (const o of sf.objs) {
        const t = sf.types[o.tid];
        if (t.cid !== 114 || !t.nodes || o.pid === idxObj.pid) continue;
        const nn = buildNodes(t).filter(n => n.level === 1).map(n => n.name);
        const isRace = nn.includes('raceName');
        const isRecipe = nn.includes('recipeData');
        if (!isRace && !isRecipe) continue;
        const v = readObj(sf, o, null);
        known.push({ pid: o.pid, name: v.m_Name, typeIndex: isRace ? 2 : 3 });
      }

      /* Kích thước đích của indexer: bù lại đúng phần mà 2 mesh đã co lại,
         để tổng CAB — và do đó dung lượng file — không đổi. */
      let delta = 0;
      for (const [pid, body] of repl) delta += body.length - sf.objs.find(o => o.pid === pid).size;
      const targetSize = idxObj.size - delta;

      const si = rebuildIndexer(sf, idxObj, known, targetSize);
      repl.set(idxObj.pid, si.body);
      rows.push(['indexer', `${si.names.length} mục`,
        `${si.names.length - si.addedCount} mục ban đầu`,
        `thêm ${si.addedCount} mục · _Path rút gọn`]);

      const newCab = rebuildCab(sf, repl);
      const out = rebuildBundle(orig, b, newCab);
      return {
        out,
        note: `Đã dựng lại bundle — ${repl.size} object thay đổi, dung lượng giữ nguyên ${out.length.toLocaleString('vi-VN')} byte.`,
        cols: ['Vùng', 'Trường', 'Trước', 'Sau'], rows,
        extra: si
      };
    }

    /* ═══════════ PRESET 3: shader định vị + đổi màu ═══════════ */

    /* 3 shader X-Ray trich tu ban mod, nen deflate + base64.
       Dung de ghep vao bundle GOC o preset 3. */
    const XRAY_BLOB = { "backweapon": { "pid": "-3333330928057165289", "size": 8560, "z": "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" }, "brmobilebumpspecdecal": { "pid": "893500320385684910", "size": 4656, "z": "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" }, "brmobilebumpspec": { "pid": "3504935391519681939", "size": 8560, "z": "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" } };

    /* Giải nén một shader đã nhúng (deflate + base64) */
    async function loadXray(key) {
      const e = XRAY_BLOB[key];
      if (!e) throw new Error(`Không có shader nhúng tên "${key}".`);
      const raw = Uint8Array.from(atob(e.z), c => c.charCodeAt(0));
      const ds = new DecompressionStream('deflate');
      const buf = new Uint8Array(await new Response(
        new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer());
      if (buf.length !== e.size)
        throw new Error(`Shader nhúng "${key}" giải ra ${buf.length} byte, cần ${e.size}.`);
      return { body: buf, pid: BigInt(e.pid) };
    }

    /* Đọc danh sách property của một Shader (class 48) và offset byte của m_DefValue.
       SerializedProperty: m_Name, m_Description, m_Attributes[], m_Type(i32),
       m_Flags(u32), m_DefValue[0..3](f32), m_DefTexture{m_DefaultName, m_TexDim} */
    function readShaderProps(body) {
      const dv = new DataView(body.buffer, body.byteOffset, body.byteLength);
      let p = 0;
      const rd = () => { const v = dv.getInt32(p, true); p += 4; return v; };
      const str = () => {
        const n = rd();
        if (n < 0 || p + n > body.length) throw new Error('chuỗi hỏng trong shader');
        const s = new TextDecoder().decode(body.subarray(p, p + n));
        p = a4(p + n);
        return s;
      };
      str();                                   // Shader.m_Name
      const cnt = rd();
      if (cnt < 0 || cnt > 500) throw new Error(`số property bất thường: ${cnt}`);
      const props = [];
      for (let i = 0; i < cnt; i++) {
        const name = str(), desc = str();
        const na = rd();
        if (na < 0 || na > 100) throw new Error('m_Attributes hỏng');
        for (let k = 0; k < na; k++) str();
        const type = rd();
        p += 4;                                // m_Flags
        const valOff = p;
        const val = [dv.getFloat32(p, true), dv.getFloat32(p + 4, true),
        dv.getFloat32(p + 8, true), dv.getFloat32(p + 12, true)];
        p += 16;
        str();                                 // m_DefTexture.m_DefaultName
        p += 4;                                // m_TexDim
        props.push({ name, desc, type, valOff, val });
      }
      return props;
    }

    const hex2rgb = h => {
      const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
      if (!m) return null;
      const n = parseInt(m[1], 16);
      return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    };
    const rgb2hex = v =>
      '#' + v.slice(0, 3).map(x => Math.round(Math.max(0, Math.min(1, x)) * 255)
        .toString(16).padStart(2, '0')).join('').toUpperCase();

    // Tên thân thiện chỉ dùng để hiển thị trong bảng kết quả.
    const DISPLAY_PROP = {
      _XRayColor: 'Màu súng', _OutLineColor: 'Màu viền súng', _DimColor: 'Màu keo',
      _OutLineWidth: 'Độ dày viền', _TintColor: 'Màu nhân vật', _RimColor: 'Màu sáng mép',
      _ScanColor: 'Màu quét', _Line: 'Đường quét ngang', _LineAndGlitch: 'Nhiễu / giật'
    };
    const displayProp = name => DISPLAY_PROP[name] || name;

    /* Những property tool biết cách chỉnh, và lấy giá trị từ đâu */
    const COLOR_MAP = {
      _XRayColor: { kind: 'color', src: 'xray', label: 'màu súng' },
      _OutLineColor: { kind: 'color', src: 'line', label: 'màu viền súng' },
      _DimColor: { kind: 'color', src: 'dim', label: 'màu keo' },
      _OutLineWidth: { kind: 'float', src: 'width', label: 'độ dày viền' }
    };

    /* Chỉ đụng đúng 3 shader định vị. Các shader gốc của game cũng có
       _OutLineColor / _DimColor (uibgglass, toonoutline…) nhưng không liên quan
       wallhack — đổi chúng sẽ hỏng giao diện và viền toon. */
    const XRAY_SHADERS = ['backweapon', 'brmobilebumpspec', 'brmobilebumpspecdecal'];
    const isXrayShader = path => {
      const f = path.split('/').pop().replace(/\.shader$/, '');
      return XRAY_SHADERS.includes(f);
    };

    /* Ghi màu vào một shader body (sửa tại chỗ, không đổi độ dài) */
    function paintShader(body, opt, short, rows) {
      const props = readShaderProps(body);
      const dv = new DataView(body.buffer, body.byteOffset, body.byteLength);
      let n = 0;
      for (const p of props) {
        const spec = COLOR_MAP[p.name];
        if (!spec) continue;
        let next;
        if (spec.kind === 'color') {
          const rgb = opt[spec.src];
          const alpha = (p.name === '_XRayColor') ? opt.alpha : p.val[3];
          next = [rgb[0], rgb[1], rgb[2], alpha];
        } else {
          next = [opt.width, p.val[1], p.val[2], p.val[3]];
        }
        const before = spec.kind === 'color' ? rgb2hex(p.val) : p.val[0].toFixed(2);
        const after = spec.kind === 'color' ? rgb2hex(next) : next[0].toFixed(2);
        for (let i = 0; i < 4; i++) dv.setFloat32(p.valOff + i * 4, next[i], true);
        n++;
        if (rows) {
          const sw = spec.kind === 'color' ? `<span class="swatch" style="background:${before}"></span>` : '';
          const sw2 = spec.kind === 'color' ? `<span class="swatch" style="background:${after}"></span>` : '';
          rows.push([short, displayProp(p.name), sw + before, sw2 + after]);
        }
      }
      return n;
    }

    async function applyPreset3(orig, b, opt) {
      const node = b.nodes[0];
      if (!node) throw new Error('Bundle không có node nào.');

      const { data, blockAt } = decompressAll(orig, b);
      const cab = data.subarray(node.off, node.off + node.size);
      const sf = parseSF(cab);

      /* Ánh xạ pathID → đường dẫn asset, để nhận diện shader theo tên */
      const abObj = sf.objs.find(o => o.cid === 142);
      const nameOf = new Map();
      if (abObj) {
        const v = readObj(sf, abObj, null);
        for (const c of v.m_Container) nameOf.set(c.second.asset.m_PathID, c.first);
      }

      /* Xem 3 shader định vị đang ở dạng nào */
      const slots = new Map();                  // key → object
      for (const o of sf.objs) {
        if (o.cid !== 48) continue;
        const path = nameOf.get(o.pid);
        if (!path || !isXrayShader(path)) continue;
        slots.set(path.split('/').pop().replace(/\.shader$/, ''), o);
      }
      if (!slots.size)
        throw new Error('Không tìm thấy backweapon / brmobilebumpspec / brmobilebumpspecdecal ' +
          'trong bundle này. Đây có phải file shaders của game không?');

      const rows = [];
      const repl = new Map();                   // pid → body mới
      let swapped = 0, painted = 0;

      for (const [key, o] of slots) {
        const bodyStart = sf.dataOffset + o.off;
        const cur = cab.subarray(bodyStart, bodyStart + o.size);

        /* Đã là bản X-Ray chưa? (nhận biết qua property đặc trưng) */
        let isXray = false;
        try {
          isXray = readShaderProps(cur).some(p => p.name === '_XRayColor' || p.name === '_DimColor');
        } catch (e) { /* không đọc được -> coi như chưa */ }

        let body;
        if (isXray) {
          body = cur.slice();                   // giữ nguyên, chỉ sơn lại màu
        } else {
          const x = await loadXray(key);        // thay bằng shader X-Ray nhúng sẵn
          if (x.pid !== o.pid)
            throw new Error(`pathID của ${key} không khớp shader nhúng ` +
              `(${o.pid} ≠ ${x.pid}) — bundle này khác phiên bản.`);
          if (x.body.length > o.size)
            throw new Error(`Shader X-Ray của ${key} (${x.body.length} B) lớn hơn shader gốc ` +
              `(${o.size} B) — không đệm vừa.`);
          /* Giữ NGUYÊN kích thước object: phần dư đệm 0.
             Nhờ vậy chỉ những block chứa shader mới phải nén lại, các block khác
             giữ nguyên byte gốc — nếu để object co lại thì mọi block phía sau đều
             dịch, phải nén lại toàn bộ, và bộ nén ở đây kém LZ4HC ~5% nên sẽ vượt
             dung lượng gốc. Đệm 0 lại nén rất tốt. */
          body = new Uint8Array(o.size);
          body.set(x.body, 0);
          swapped++;
          rows.push([key + '.shader', '(toàn bộ shader)',
          `gốc ${o.size.toLocaleString('vi-VN')} B`,
          `X-Ray ${x.body.length.toLocaleString('vi-VN')} B + đệm`]);
        }
        painted += paintShader(body, opt, key + '.shader', rows);
        repl.set(o.pid, body);
      }

      const out = rebuildShaders(orig, b, data, blockAt, sf, node, repl);
      const what = swapped
        ? `Đã tạo mod <b>Định vị súng (X-Ray)</b> thành công (thay ${swapped} shader X-Ray súng, viền súng & keo)`
        : `Đã đổi màu <b>${slots.size}</b> shader định vị súng`;
      return {
        out,
        note: `${what} — ${painted} giá trị, dung lượng giữ nguyên ` +
          `${out.length.toLocaleString('vi-VN')} byte.`,
        cols: ['Shader', 'Property', 'Trước', 'Sau'], rows, html: true
      };
    }

    /* Giải nén mọi block, ghi lại block nào phủ vùng nào */
    function decompressAll(orig, b) {
      const parts = [];
      const blockAt = [];
      let pos = b.dataStart, outPos = 0;
      for (const blk of b.blocks) {
        const raw = orig.subarray(pos, pos + blk.c);
        const ct = blk.f & 0x3F;
        const dec = (ct === 2 || ct === 3) ? lz4dec(raw, blk.u) : raw.slice();
        parts.push(dec);
        blockAt.push({ start: outPos, end: outPos + blk.u, comp: blk.c, ct, srcOff: pos });
        outPos += blk.u; pos += blk.c;
      }
      const data = new Uint8Array(outPos);
      let w = 0;
      for (const p of parts) { data.set(p, w); w += p.length; }
      return { data, blockAt };
    }

    /*
      Dựng lại bundle shaders sau khi thay/sơn shader.
    
      Thay shader làm object đổi độ dài → phải dựng lại CAB (bảng object + vùng dữ
      liệu), rồi nén lại toàn bộ block. Bộ nén ở đây kém LZ4HC gốc vài phần trăm;
      phần phình ra được bù bằng vùng đệm cuối file để dung lượng không đổi.
    */
    function rebuildShaders(orig, b, data, blockAt, sf, node, repl) {
      /* Mọi object giữ nguyên kích thước (shader X-Ray đã được đệm 0 cho bằng
         shader gốc), nên chỉ cần ghi đè tại chỗ vào luồng dữ liệu đã giải nén và
         nén lại đúng những block bị đụng. */
      const touched = new Set();
      for (const o of sf.objs) {
        const body = repl.get(o.pid);
        if (!body) continue;
        if (body.length !== o.size)
          throw new Error(`Object ${o.pid} đổi kích thước (${o.size} → ${body.length}) — chưa hỗ trợ.`);
        const abs = node.off + sf.dataOffset + o.off;
        data.set(body, abs);
        for (let i = 0; i < blockAt.length; i++) {
          const s = blockAt[i];
          if (abs < s.end && abs + body.length > s.start) touched.add(i);
        }
      }
      if (!touched.size) throw new Error('Không có gì thay đổi.');

      /* Nén lại block bị đụng, giữ nguyên byte gốc cho các block còn lại */
      const parts = [], newBlocks = [];
      for (let i = 0; i < b.blocks.length; i++) {
        const blk = b.blocks[i], at = blockAt[i];
        if (!touched.has(i)) {
          parts.push(orig.subarray(at.srcOff, at.srcOff + blk.c));
          newBlocks.push({ u: blk.u, c: blk.c, f: blk.f });
          continue;
        }
        const raw = data.subarray(at.start, at.end);
        let comp, flags = blk.f;
        if ((blk.f & 0x3F) === 0) {
          comp = raw;
        } else {
          comp = lz4enc(raw);
          const back = lz4dec(comp, raw.length);
          for (let k = 0; k < raw.length; k++)
            if (back[k] !== raw[k]) throw new Error(`Nén lại block ${i} sai ở byte ${k}.`);
          if (comp.length >= raw.length) { comp = raw; flags = blk.f & ~0x3F; }
        }
        parts.push(comp);
        newBlocks.push({ u: blk.u, c: comp.length, f: flags });
      }

      /* blocksInfo: giữ nguyên bố cục gốc, chỉ cập nhật kích thước block */
      const info = b.info.slice();
      const idv = new DataView(info.buffer, info.byteOffset, info.byteLength);
      let q = 20;
      for (const nb of newBlocks) {
        idv.setUint32(q, nb.u, false);
        idv.setUint32(q + 4, nb.c, false);
        idv.setUint16(q + 8, nb.f, false);
        q += 10;
      }
      const infoOut = ((b.flags & 0x3F) === 0) ? info : lz4enc(info);

      /* 5. ráp lại, đệm 0 cho bằng đúng dung lượng file nguồn */
      const dataLen = parts.reduce((a, x) => a + x.length, 0);
      const atEnd = !!(b.flags & 0x80);
      const headLen = atEnd ? b.dataStart : b.infoOff;
      let core = headLen + dataLen + infoOut.length;
      if (!atEnd && (b.flags & 0x200))
        core = ((headLen + infoOut.length + 15) & ~15) + dataLen;
      if (core > orig.length)
        throw new Error(`Nén lại phình ${(core - orig.length).toLocaleString('vi-VN')} byte so với ` +
          `dung lượng gốc — không đủ chỗ đệm.`);

      const out = new Uint8Array(orig.length);           // phần dư tự là 0
      if (atEnd) {
        out.set(orig.subarray(0, headLen), 0);
        let p = headLen;
        for (const x of parts) { out.set(x, p); p += x.length; }
        out.set(infoOut, p);
      } else {
        out.set(orig.subarray(0, b.infoOff), 0);
        out.set(infoOut, b.infoOff);
        let p = b.infoOff + infoOut.length;
        if (b.flags & 0x200) p = (p + 15) & ~15;
        for (const x of parts) { out.set(x, p); p += x.length; }
      }
      const sp = findSizePos(out);
      const odv = new DataView(out.buffer);
      /* Với blocksInfoAtTheEnd, blocksInfo nằm ngay sau vùng dữ liệu chứ không ở
         cuối file — phần đệm nằm sau nó. Trường size phải khai đúng phần thực
         dùng, nếu không hàm dò blocksInfo sẽ tìm sai chỗ. */
      odv.setBigInt64(sp, BigInt(atEnd ? core : out.length), false);
      odv.setUint32(sp + 8, infoOut.length, false);      // ciSize
      odv.setUint32(sp + 12, info.length, false);        // uiSize
      return out;
    }

    /* Vị trí trường size (int64 BE) trong header UnityFS */
    function findSizePos(u8) {
      let p = 0;
      while (u8[p]) p++;               // "UnityFS"
      p++; p += 4;                     // \0 + version
      while (u8[p]) p++; p++;          // unityVersion
      while (u8[p]) p++; p++;          // unityRevision
      return p;
    }

    /* ═══════════ PRESET 4: định vị nhân vật (hologram) ═══════════ */

    /* hologram.shader goc, nen deflate + base64. Dung de thay toan bo
       shader nhan vat o preset 4. */
    const HOLO_BLOB = { "hologram": { "pid": "-8478029966577821520", "size": 7072, "z": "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" } };

    /* 48 shader nhân vật đều được thay bằng hologram, nên mọi thứ trên người
       (da, tóc, quần áo, mũ) đều vẽ bằng shader phát sáng này. */
    const HOLO_PROPS = {
      _TintColor: { kind: 'color', src: 'tint', label: 'màu nhân vật' },
      _RimColor: { kind: 'color', src: 'rim', label: 'màu sáng mép' },
      _ScanColor: { kind: 'color', src: 'scan', label: 'màu quét' },
      /* Bật/tắt hiệu ứng: tắt = (0,0,0,0), bật = giá trị gốc của shader */
      _Line: { kind: 'vec4', src: 'line', on: [100, 100, 50, 50], off: [0, 0, 0, 0] },
      _LineAndGlitch: { kind: 'vec4', src: 'glitch', on: [0.5, 0.5, 5, 0.1], off: [0, 0, 0, 0] }
    };

    async function loadHolo() {
      const e = HOLO_BLOB.hologram;
      const raw = Uint8Array.from(atob(e.z), c => c.charCodeAt(0));
      const ds = new DecompressionStream('deflate');
      const buf = new Uint8Array(await new Response(
        new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer());
      if (buf.length !== e.size)
        throw new Error(`Shader hologram giải ra ${buf.length} byte, cần ${e.size}.`);
      return { body: buf, pid: BigInt(e.pid) };
    }

    /*
      zTest quyết định XUYÊN TƯỜNG, và nó KHÔNG phải property — nằm trong
      m_ParsedForm.m_SubShaders[].m_Passes[].m_State.zTest (float 4 byte).
        4 = LEqual  → chỉ vẽ khi ở gần hơn, bị tường che (mặc định)
        8 = Always  → luôn vẽ, xuyên qua mọi vật cản
      Bản mod gốc đặt 8. Dò offset bằng chính typetree thay vì hardcode. */
    const ZTEST_NAMES = {
      0: 'Disabled', 1: 'Never', 2: 'Less', 3: 'Equal', 4: 'LEqual',
      5: 'Greater', 6: 'NotEqual', 7: 'GEqual', 8: 'Always'
    };

    /* Tìm offset byte của m_State (zTest, rtBlend0, culling) và m_ParsedForm.m_Name trong Shader */
    function traceShaderLayout(body, type) {
      const nodes = buildNodes(type);
      const r = makeReader(body);
      const zTests = [];
      const blends = [];
      const culls = [];
      let parsedName = null;
      const walk = (i, parent, grand, inState) => {
        const n = nodes[i];
        const align = (n.meta & 0x4000) !== 0;
        const kids = [];
        let j = i + 1;
        while (j < nodes.length && nodes[j].level > n.level) {
          if (nodes[j].level === n.level + 1) kids.push(j);
          j++;
        }
        const start = r.p;
        const t = n.type;
        if (t === 'SInt8' || t === 'UInt8' || t === 'char' || t === 'bool') r.p += 1;
        else if (t === 'SInt16' || t === 'UInt16' || t === 'short' || t === 'unsigned short') r.p += 2;
        else if (t === 'SInt32' || t === 'int' || t === 'Type*' || t === 'UInt32' ||
          t === 'unsigned int' || t === 'float') r.p += 4;
        else if (t === 'SInt64' || t === 'UInt64' || t === 'long long' ||
          t === 'unsigned long long' || t === 'FileSize' || t === 'double') r.p += 8;
        else if (t === 'string') {
          const ln = r.dv.getInt32(r.p, true);
          const s = (n.name === 'm_Name' && parent === 'm_ParsedForm')
            ? new TextDecoder().decode(r.data.subarray(r.p + 4, r.p + 4 + ln))
            : null;
          r.p += 4 + ln; r.align();
          if (s !== null) parsedName = { start, fieldLen: r.p - start, val: s };
        } else if (t === 'TypelessData') {
          const ln = r.dv.getInt32(r.p, true); r.p += 4 + ln;
        } else if (kids.length && nodes[kids[0]].type === 'Array') {
          const ai = kids[0];
          const ak = [];
          let k = ai + 1;
          while (k < nodes.length && nodes[k].level > nodes[ai].level) {
            if (nodes[k].level === nodes[ai].level + 1) ak.push(k);
            k++;
          }
          const size = r.dv.getInt32(r.p, true); r.p += 4;
          for (let m = 0; m < size; m++) walk(ak[1], n.name, parent, inState);
          if (nodes[ai].meta & 0x4000) r.align();
        } else {
          if (inState && parent === 'rtBlend0' &&
            (n.name === 'srcBlend' || n.name === 'destBlend' ||
              n.name === 'srcBlendAlpha' || n.name === 'destBlendAlpha')) {
            blends.push({ name: n.name, off: start });
          } else if (inState && n.name === 'culling') {
            culls.push(start);
          }
          for (const c of kids) walk(c, n.name, parent, inState || n.name === 'm_State');
        }
        if (align) r.align();
        /* SerializedShaderFloatValue { float val; FastPropertyName name; } */
        if (n.name === 'zTest' && inState) zTests.push(start);
      };
      walk(0, '', '', false);
      return { zTests, blends, culls, parsedName };
    }

    function findZTest(body, type) {
      return traceShaderLayout(body, type).zTests;
    }

    function spliceUnityString(body, start, oldFieldLen, str) {
      const nf = wstr(str);
      const out = new Uint8Array(body.length - oldFieldLen + nf.length);
      out.set(body.subarray(0, start), 0);
      out.set(nf, start);
      out.set(body.subarray(start + oldFieldLen), start + nf.length);
      return out;
    }

    /* Tách rtBlend0 khỏi _SourceAlpha/_DestAlpha của Material gốc để đồ không bị mất alpha/tàng hình */
    function detachHoloBlendState(body, type) {
      const layout = traceShaderLayout(body, type);
      const dv = new DataView(body.buffer, body.byteOffset, body.byteLength);
      const noninit = wstr('<noninit>');
      for (const b of layout.blends) {
        const curLen = dv.getInt32(b.off + 4, true);
        const curFieldLen = 4 + a4(curLen);
        if (curFieldLen === noninit.length) {
          const val = (b.name === 'srcBlend' || b.name === 'srcBlendAlpha') ? 5.0 : 10.0;
          dv.setFloat32(b.off, val, true);
          body.set(noninit, b.off + 4);
        }
      }
    }

    /* Ghi 3 màu + 2 vector hiệu ứng + zTest + blend chuẩn vào một bản sao hologram */
    function paintHolo(body, opt, rows, label, type) {
      const props = readShaderProps(body);
      const dv = new DataView(body.buffer, body.byteOffset, body.byteLength);
      let n = 0;
      for (const p of props) {
        if (p.name === '_Cull') {
          dv.setFloat32(p.valOff, 0.0, true);
          continue;
        }
        const spec = HOLO_PROPS[p.name];
        if (!spec) continue;
        let next, before, after;
        if (spec.kind === 'color') {
          const rgb = opt[spec.src];
          const a = opt[spec.src + 'A'];
          next = [rgb[0], rgb[1], rgb[2], a];
          before = rgb2hex(p.val); after = rgb2hex(next);
        } else {
          next = opt[spec.src] ? spec.on : spec.off;
          before = `(${p.val.map(x => +x.toFixed(2)).join(', ')})`;
          after = `(${next.join(', ')})`;
        }
        for (let i = 0; i < 4; i++) dv.setFloat32(p.valOff + i * 4, next[i], true);
        n++;
        if (rows) {
          const sw = spec.kind === 'color' ? `<span class="swatch" style="background:${before}"></span>` : '';
          const sw2 = spec.kind === 'color' ? `<span class="swatch" style="background:${after}"></span>` : '';
          rows.push([label, displayProp(p.name), sw + before, sw2 + after]);
        }
      }

      /* zTest — thứ thực sự làm xuyên tường */
      const want = opt.xray ? 8 : 4;
      const zs = findZTest(body, type);
      for (const off of zs) {
        const old = dv.getFloat32(off, true);
        if (old === want) continue;
        dv.setFloat32(off, want, true);
        n++;
        if (rows) rows.push([label, 'Xuyên tường',
          `${old} · ${ZTEST_NAMES[old] || '?'}`, `${want} · ${ZTEST_NAMES[want]}`]);
      }
      if (!zs.length && rows)
        rows.push([label, 'Xuyên tường', 'Không tìm thấy thiết lập', 'Bỏ qua']);
      detachHoloBlendState(body, type);
      return n;
    }

    /* Đổi tên property màu trên bản sao hologram (cùng độ dài) để Material gốc của trang phục không ghi đè alpha/màu */
    function renameHoloColorProps(body, limit) {
      const pairs = [
        [enc('_TintColor'), enc('_HoloTintC')],
        [enc('_RimColor'), enc('_HoloRimC')],
        [enc('_ScanColor'), enc('_HoloScanC')]
      ];
      const end = Math.min(limit, body.length);
      for (const [from, to] of pairs) {
        if (from.length !== to.length) continue;
        for (let i = 0; i <= end - from.length; i++) {
          let ok = true;
          for (let k = 0; k < from.length; k++) {
            if (body[i + k] !== from[k]) { ok = false; break; }
          }
          if (ok) body.set(to, i);
        }
      }
    }

    /* Rút gọn metadata m_Description/m_Attributes để vừa các shader nhỏ như cloth_2uv_3p (6636 B) */
    function buildCompactHolo(body) {
      const dv = new DataView(body.buffer, body.byteOffset, body.byteLength);
      let p = 0;
      const rd = () => { const v = dv.getInt32(p, true); p += 4; return v; };
      const rBytes = () => { const n = rd(); const s = body.subarray(p, p + n); p = a4(p + n); return s; };
      const wBytes = b => {
        const out = new Uint8Array(a4(4 + b.length));
        new DataView(out.buffer).setInt32(0, b.length, true);
        out.set(b, 4);
        return out;
      };
      const chunks = [wBytes(rBytes())];
      const cnt = rd();
      const cb = new Uint8Array(4);
      new DataView(cb.buffer).setInt32(0, cnt, true);
      chunks.push(cb);
      const emptyStr = new Uint8Array(4);
      const zeroArr = new Uint8Array(4);
      for (let i = 0; i < cnt; i++) {
        const nm = rBytes();
        rBytes(); // skip m_Description
        const na = rd();
        for (let k = 0; k < na; k++) rBytes(); // skip m_Attributes
        const rest = body.slice(p, p + 24); p += 24;
        const tex = rBytes();
        const tdim = body.slice(p, p + 4); p += 4;
        chunks.push(wBytes(nm), emptyStr, zeroArr, rest, wBytes(tex), tdim);
      }
      chunks.push(body.subarray(p));
      const len = chunks.reduce((a, x) => a + x.length, 0);
      const out = new Uint8Array(len);
      let w = 0;
      for (const c of chunks) { out.set(c, w); w += c.length; }
      return out;
    }

    const MAIN_AVATAR_SHADERS = new Set([
      'matcap_cloth.shader', 'matcap_clothspecial.shader', 'matcap_halflambert.shader',
      'toon_auraoutline.shader', 'toon_auraoutline3p.shader',
      'toonoutline.shader', 'toonoutline_detail_shadow.shader',
      'hair_vfx.shader', 'skin_ugc.shader', 'hologram.shader',
      'brmobilefur.shader', 'brmobilefursway.shader',
      'brmobiledissolve2texloophandson.shader', 'brmobiledissolve2texloophandson3p.shader',
      'brmobilediffusenoreceiveshadow.shader', 'brmobilediffusemaskalpha.shader',
      'brmobilediffusemaskalphablend.shader', 'brmobilediffusemaskcolor.shader',
      'brmobilediffusetwosidescolor.shader', 'brmobilefresnel.shader',
      'brmobilecutofftwosidescolor.shader', 'brmobileunlitcutofftwosidescolor.shader',
      'brmobileunlitcutofftwosidescolormask.shader',
      'brmobilebumpspecunlit.shader', 'brmobilebumpspecemissive.shader',
      'brmobilebumpspecuvanim.shader', 'brmobilebumpspeccustomlightmap.shader',
      'malfunction.shader', 'dissolvepans.shader',
      'effect_diffusepanu.shader', 'effect_specularpanu.shader',
      'effect_textransitionspecularpanu.shader',
      'effect_cartoon.shader', 'effect_cartoon3d.shader',
      'effect_matcap.shader', 'effect_fresnel.shader',
      'effect_advanced.shader', 'effect_cutoffpanu.shader',
      'effect_reflectspecularuvanim.shader', 'effect_bumpspecuvanim.shader',
      'reflectspecular.shader', 'reflectspecularemission.shader', 'reflectspeculartrans.shader',
      'effect_2tex_dissolve.shader', 'effect_2tex_dissolve_decal.shader',
      'effect_2tex_dis_additive.shader', 'effect_dissolvefresnelpanu.shader',
      'effect_dissolve_fire.shader', 'effect_dissolve_ice.shader', 'effect_2tex_emit.shader'
    ]);

    function isMainAvatarShader(path) {
      if (!path) return false;
      const pl = path.toLowerCase();
      if (pl.endsWith('maskstencil.shader')) return false;
      if (pl.includes('/avatar/')) return true;
      return MAIN_AVATAR_SHADERS.has(pl.split('/').pop());
    }

    function prepareHoloVariant(baseBody, shType, withNoCull) {
      let out = baseBody;
      const lay = traceShaderLayout(out, shType);
      if (withNoCull && lay.culls.length) {
        const coff = lay.culls[0];
        const cdv = new DataView(out.buffer, out.byteOffset, out.byteLength);
        const clen = cdv.getInt32(coff + 4, true);
        out = spliceUnityString(out, coff + 4, 4 + a4(clen), '<noninit>');
        new DataView(out.buffer, out.byteOffset, out.byteLength).setFloat32(coff, 0.0, true);
      }
      return { body: out, layout: traceShaderLayout(out, shType) };
    }

    async function patchBundleWithHolo(orig, b, opt, shouldPatchShader, errEmptyMsg) {
      const node = b.nodes[0];
      if (!node) throw new Error('Bundle không có node nào.');

      const { data, blockAt } = decompressAll(orig, b);
      const cab = data.subarray(node.off, node.off + node.size);
      const sf = parseSF(cab);

      const abObj = sf.objs.find(o => o.cid === 142);
      const nameOf = new Map();
      if (abObj) {
        const v = readObj(sf, abObj, null);
        for (const c of v.m_Container) nameOf.set(c.second.asset.m_PathID, c.first);
      }

      const shaders = sf.objs.filter(o => o.cid === 48);
      if (!shaders.length) throw new Error(errEmptyMsg);

      const holo = await loadHolo();
      const rows = [];
      /* Sơn màu + đặt zTest + khóa blend một lần rồi dựng cả bản chuẩn (7072B) lẫn bản gọn (6548B) */
      const shType = sf.types[shaders[0].tid];
      const painted = holo.body.slice();
      paintHolo(painted, opt, rows, 'hologram', shType);
      const paintedPreLayout = traceShaderLayout(painted, shType);
      if (paintedPreLayout.parsedName) {
        renameHoloColorProps(painted, paintedPreLayout.parsedName.start);
      }
      const compactPainted = buildCompactHolo(painted);

      const variants = [
        prepareHoloVariant(painted, shType, true),
        prepareHoloVariant(painted, shType, false),
        prepareHoloVariant(compactPainted, shType, true),
        prepareHoloVariant(compactPainted, shType, false)
      ];

      /* Thay từng shader mục tiêu bằng biến thể hologram phù hợp, giữ nguyên m_ParsedForm.m_Name gốc */
      const repl = new Map();
      let swapped = 0;
      let wallhackCount = 0;
      for (const o of shaders) {
        const cpath = nameOf.get(o.pid) || '';
        if (!shouldPatchShader(cpath, o)) continue;

        const bodyStart = sf.dataOffset + o.off;
        const cur = cab.subarray(bodyStart, bodyStart + o.size);
        const type = sf.types[o.tid];
        const origLayout = traceShaderLayout(cur, type);
        const origName = origLayout.parsedName ? origLayout.parsedName.val : null;

        let cand = null;
        for (const v of variants) {
          if (origName && v.layout.parsedName) {
            const c = spliceUnityString(v.body, v.layout.parsedName.start, v.layout.parsedName.fieldLen, origName);
            if (c.length <= o.size) { cand = c; break; }
          } else if (v.body.length <= o.size) {
            cand = v.body; break;
          }
        }
        if (!cand) {
          const fit = variants.find(v => v.body.length <= o.size);
          if (fit) cand = fit.body;
        }

        if (cand) {
          const body = new Uint8Array(o.size);
          body.set(cand, 0);
          repl.set(o.pid, body);
          swapped++;
        } else {
          /* Shader quá nhỏ (<6548 B): kích hoạt zTest = 8.0 để xuyên tường */
          const body = cur.slice();
          const zs = findZTest(body, type);
          if (zs && zs.length) {
            const dv = new DataView(body.buffer, body.byteOffset, body.byteLength);
            for (const off of zs) dv.setFloat32(off, opt.xray ? 8.0 : 4.0, true);
            repl.set(o.pid, body);
            wallhackCount++;
          }
        }
      }

      rows.push(['— áp dụng —', `${swapped + wallhackCount} shader`,
        `${shaders.length} shader trong bundle`,
        `thay ${swapped} hologram, kích hoạt xuyên tường ${wallhackCount}`]);

      const out = rebuildShaders(orig, b, data, blockAt, sf, node, repl);
      return { out, swapped, wallhackCount, totalShaders: shaders.length, rows };
    }

    async function applyPreset4Holo(orig, b, opt) {
      const r = await patchBundleWithHolo(
        orig, b, opt,
        () => true,
        'Bundle này không có shader nào — đây có phải optionalavatarres_commonab_shader không?'
      );
      return {
        out: r.out,
        note: `Đã tạo mod <b>Định vị quần áo (Chams)</b> thành công — áp dụng ${r.swapped + r.wallhackCount} shader, dung lượng giữ nguyên ${r.out.length.toLocaleString('vi-VN')} byte.`,
        cols: ['Vùng', 'Property', 'Trước', 'Sau'], rows: r.rows, html: true
      };
    }

    async function applyPreset4MainShaders(orig, b, opt) {
      const r = await patchBundleWithHolo(
        orig, b, opt,
        path => isMainAvatarShader(path),
        'Bundle shaders không chứa shader nhân vật nào.'
      );
      return {
        out: r.out,
        note: `Đã patch thêm <b>${r.swapped + r.wallhackCount}</b> shader nhân vật trong file shaders chính, dung lượng giữ nguyên ${r.out.length.toLocaleString('vi-VN')} byte.`,
        cols: ['Vùng', 'Property', 'Trước', 'Sau'], rows: r.rows, html: true
      };
    }

    async function applyPreset4(orig, b, opt) {
      const det = detectKind(orig, b);
      if (det && det.kind === 'holo') {
        return await applyPreset4Holo(orig, b, opt);
      }
      if (det && det.kind === 'shader') {
        return await applyPreset4MainShaders(orig, b, opt);
      }
      const p3Opt = {
        xray: opt.tint || [0.07, 0.07, 0.07],
        alpha: opt.tintA !== undefined ? opt.tintA : 1.0,
        line: opt.rim || [0.0, 0.94, 1.0],
        dim: opt.scan || [1.0, 0.0, 0.33],
        width: 0.1
      };
      return await applyPreset3(orig, b, p3Opt);
    }

    /* ═══════════ PRESET 5: Antena Aim Mới (Đầy đủ cả Nhân Vật Nam & Nữ) ═══════════ */
    const P5_TARGETS = [
      {
        name: 'Nhân vật Nam (bone_RightHand)',
        find: new Uint8Array([0x00, 0x00, 0x80, 0x3F, 0x16, 0x08, 0x0E, 0xBF]),
        replace: new Uint8Array([0x00, 0x00, 0x80, 0x63, 0x16, 0x08, 0x0E, 0xBF])
      },
      {
        name: 'Nhân vật Nữ (bone_RightHand)',
        find: new Uint8Array([0x00, 0x00, 0x80, 0x3F, 0x21, 0x13, 0x17, 0xBE]),
        replace: new Uint8Array([0x00, 0x00, 0x80, 0x63, 0x21, 0x13, 0x17, 0xBE])
      }
    ];

    function applyPreset5(orig, b) {
      const out = orig.slice();
      const from = b.dataStart;
      const to = orig.length - 8;
      const rows = [];
      let totalHits = 0;

      for (const target of P5_TARGETS) {
        for (let i = from; i <= to; i++) {
          let matched = true;
          for (let k = 0; k < 8; k++) {
            if (orig[i + k] !== target.find[k]) {
              matched = false;
              break;
            }
          }
          if (matched) {
            out.set(target.replace, i);
            totalHits++;
            rows.push([
              target.name,
              `0x${hx(i).padStart(6, '0')}`,
              Array.from(target.find).map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' '),
              Array.from(target.replace).map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ')
            ]);
          }
        }
      }

      if (!totalHits) throw new Error('Không tìm thấy offset antena nhân vật (nam/nữ) trong file này.');

      return {
        out,
        note: `Đã kích hoạt Antena định vị cho toàn bộ nhân vật <b>Nam & Nữ</b> (tìm thấy <b>${totalHits}</b> mục tiêu — hiển thị đầy đủ 100% người chơi, khắc phục lỗi chỉ hiện 2-2 trong trận 4-4).`,
        cols: ['Mục tiêu', 'Offset', 'Bytes trước', 'Bytes sau'],
        rows
      };
    }

    /* ═══════════ giao diện ═══════════ */
    let FILE = null, ORIG = null, BUN = null, KIND = null, DET = null;

    function render(el, html) { $(el).innerHTML = html; }

    /*
      Vân tay của các bản gốc đã biết, để phân biệt Free Fire Thường và Max.
    
      shaders: số shader là dấu hiệu bền — preset 3 không thêm/bớt shader nào.
    
      assetindexer: hai bản khác nhau DUY NHẤT ở indexer (Thường 8 mục, Max 12).
      Preset 2 thêm 4 mục vào bản Thường nên nó thành 12 — trùng dấu hiệu của Max.
      Vì vậy phải dựa vào DUNG LƯỢNG, thứ mà cả 3 preset đều giữ nguyên tuyệt đối.
    */
    const BUILDS = {
      uma: [
        { name: 'Free Fire Thường', size: 46096, objs: 24, items: 8 },
        { name: 'Free Fire Max', size: 46640, objs: 24, items: 12 }
      ],
      shader: [
        { name: 'Free Fire Thường (Mới nhất)', size: 1486274, shaders: 149 },
        { name: 'Free Fire Thường', size: 1443632, shaders: 146 },
        { name: 'Free Fire Max', size: 1419165, shaders: 144 }
      ],
      holo: [
        { name: 'Free Fire Thường (Mới nhất)', size: 381140, shaders: 48 },
        { name: 'Free Fire Thường', size: 382493, shaders: 48 },
        { name: 'Free Fire Max', size: 391791, shaders: 50 }
      ]
    };

    /* Tên file gốc trên CDN = Base64(SHA1(nội dung)), '/'→~2F '+'→~2B '='→~3D */
    function sha1b64(bytes) {
      const ml = bytes.length;
      const pad = new Uint8Array((((ml + 8) >> 6) + 1) << 6);
      pad.set(bytes); pad[ml] = 0x80;
      const dv = new DataView(pad.buffer);
      dv.setUint32(pad.length - 4, (ml << 3) >>> 0, false);
      dv.setUint32(pad.length - 8, Math.floor(ml / 536870912), false);
      let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
      const w = new Uint32Array(80);
      const rol = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;
      for (let i = 0; i < pad.length; i += 64) {
        for (let j = 0; j < 16; j++) w[j] = dv.getUint32(i + j * 4, false);
        for (let j = 16; j < 80; j++) w[j] = rol(w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16], 1);
        let a = h0, b2 = h1, c = h2, d = h3, e = h4;
        for (let j = 0; j < 80; j++) {
          let f, k;
          if (j < 20) { f = (b2 & c) | (~b2 & d); k = 0x5A827999; }
          else if (j < 40) { f = b2 ^ c ^ d; k = 0x6ED9EBA1; }
          else if (j < 60) { f = (b2 & c) | (b2 & d) | (c & d); k = 0x8F1BBCDC; }
          else { f = b2 ^ c ^ d; k = 0xCA62C1D6; }
          const t = (rol(a, 5) + f + e + k + w[j]) >>> 0;
          e = d; d = c; c = rol(b2, 30); b2 = a; a = t;
        }
        h0 = (h0 + a) >>> 0; h1 = (h1 + b2) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
      }
      const o = new Uint8Array(20), odv = new DataView(o.buffer);
      [h0, h1, h2, h3, h4].forEach((h, i) => odv.setUint32(i * 4, h, false));
      return btoa(String.fromCharCode(...o));
    }
    const cdnSuffix = b64 => b64.replace(/\+/g, '~2B').replace(/\//g, '~2F').replace(/=/g, '~3D');

    /*
      Nhận diện bundle thuộc loại nào, dựa vào NỘI DUNG chứ không theo tên file.
        'uma'    → có UMAMeshAsset / UMAAssetIndexer  → preset 1, 2
        'shader' → có 3 shader định vị                → preset 3
    */
    function detectKind(orig, b) {
      const node = b.nodes[0];
      if (!node) return { kind: null, why: 'Bundle không có node nào.' };

      let isUMA = false;
      /* Bundle UMA: 1 block thô, nhận diện nhanh bằng chuỗi tên xương */
      if (!b.blocks.some(x => (x.f & 0x3F) !== 0)) {
        const from = b.dataStart + node.off, to = from + node.size;
        const probe = ['bone_Hips', 'bone_Left_Spine_Backpack', 'UMAAssetIndexer'];
        const hay = orig.subarray(from, to);
        for (const kw of probe) {
          const pat = enc(kw);
          outer: for (let i = 0; i <= hay.length - pat.length; i++) {
            for (let k = 0; k < pat.length; k++) if (hay[i + k] !== pat[k]) continue outer;
            isUMA = true; break;
          }
          if (isUMA) break;
        }
      }

      try {
        const { data } = decompressAll(orig, b);
        const cab = data.subarray(node.off, node.off + node.size);
        const sf = parseSF(cab);
        const nShader = sf.objs.filter(o => o.cid === 48).length;

        if (nShader) {
          const ab = sf.objs.find(o => o.cid === 142);
          let hit = 0, hasHolo = false, hasDecal = false;
          if (ab) {
            const v = readObj(sf, ab, null);
            for (const c of v.m_Container) {
              if (isXrayShader(c.first)) hit++;
              const f = c.first.split('/').pop();
              if (f === 'hologram.shader') hasHolo = true;
              if (f === 'brmobilebumpspecdecal.shader') hasDecal = true;
            }
          }

          /* Hai bundle đều chứa backweapon + brmobilebumpspec, và cả hai đều có
             hologram — nên phải tách bằng brmobilebumpspecdecal, thứ chỉ bundle
             súng mới có. Bundle nhân vật = có hologram nhưng không có decal. */
          if (hasHolo && !hasDecal) {
            let build = BUILDS.holo.find(x => x.shaders === nShader && x.size === orig.length);
            let guess = false;
            if (!build) { build = BUILDS.holo.find(x => x.shaders === nShader); guess = !!build; }
            return {
              kind: 'holo', build: build ? build.name : null, guess,
              detail: `bundle shader nhân vật — ${nShader} shader, có hologram`
            };
          }

          if (!hit)
            return { kind: null, why: `Bundle có ${nShader} shader nhưng không có backweapon / brmobilebumpspec / brmobilebumpspecdecal.` };
          /* Số shader là dấu hiệu bền (preset 3 không thêm/bớt shader nào);
             dung lượng dùng để xác nhận. Lệch dung lượng thì chỉ là phỏng đoán. */
          let build = BUILDS.shader.find(x => x.shaders === nShader && x.size === orig.length);
          let guess = false;
          if (!build) {
            build = BUILDS.shader.find(x => x.shaders === nShader);
            guess = !!build;
          }
          return {
            kind: 'shader', build: build ? build.name : null, guess,
            detail: `bundle shader súng — ${nShader} shader, ${hit} shader định vị`
          };
        }

        if (isUMA || sf.types.some(t => t.cid === 114)) {
          /* số mục indexer là dấu hiệu phân biệt Thường (8) và Max (12) */
          let items = null;
          const idx = sf.objs.find(o => {
            const t = sf.types[o.tid];
            return t.cid === 114 && t.nodes &&
              buildNodes(t).some(n => n.level === 1 && n.name === 'Items');
          });
          if (idx) {
            try { items = readObj(sf, idx, null).Items.length; } catch (e) { /* bỏ qua */ }
          }
          /* Phân biệt theo dung lượng: Thường 46.096, Max 46.640.
             Không dùng số mục indexer làm căn cứ chính, vì preset 2 thêm 4 mục vào
             bản Thường khiến nó cũng thành 12 mục — trùng dấu hiệu của Max. */
          let build = BUILDS.uma.find(x => x.size === orig.length && x.objs === sf.objs.length);
          let guess = false;
          if (!build && items !== null) {
            /* Dung lượng lạ (game cập nhật?) — đoán tạm theo số mục indexer.
               Chỉ đáng tin khi file chưa qua preset 2. */
            build = BUILDS.uma.find(x => x.items === items);
            guess = !!build;
          }
          return {
            kind: 'uma', build: build ? build.name : null, guess,
            detail: `bundle UMA — ${sf.objs.length} object` +
              (items !== null ? `, indexer ${items} mục` : '')
          };
        }
      } catch (e) {
        return { kind: null, why: `Không đọc được nội dung: ${e.message}` };
      }
      return { kind: null, why: 'Không nhận ra đây là bundle UMA hay bundle shader.' };
    }

    window.SHADER_PRESETS_CONFIG = {
      "1": { "name": "AIM HEAD", "sub": "Đặt tâm bone_Head chuẩn lõi đầu gốc (Nam -0.1876, Nữ -0.1622, scale 1.55 đồng nhất) — Kéo/bắt thẳng tâm lên đầu, không bay vọt lên trời và không giang tay.", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "2": { "name": "AIMDRAG 85%", "sub": "Kéo tâm đỏ đỉnh đầu cực chuẩn (Chỉ mỗi đỉnh đầu).", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "3": { "name": "Định vị vũ khí (Súng & Keo)", "sub": "X-Ray súng, viền súng, màu keo, xuyên tường.", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "4": { "name": "Định vị người (Chams)", "sub": "Màu nhân vật, sáng mép, quét, xuyên tường.", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "5": { "name": "Định vị Antena", "sub": "Cột sóng anten định vị vị trí kẻ địch từ xa.", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "6": { "name": "Định vị quần áo", "sub": "Định vị trang phục, quần áo, mũ, tóc phát sáng xuyên vật cản.", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "7": { "name": "AIM HEAD + Antena", "sub": "Kết hợp AIM HEAD chuẩn lõi đầu (scale 1.55 đồng nhất) và cột anten định vị người.", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "8": { "name": "AIMDRAG 85% + Antena", "sub": "Kéo tâm đỏ đỉnh đầu kết hợp cột anten định vị người từ xa.", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "9": { "name": "AIM NECK + Antena", "sub": "Tâm tự kéo lên cổ khi bắn kết hợp cột anten định vị từ xa (Full Đỏ, KHÔNG GIANG TAY).", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "10": { "name": "AIM NECK", "sub": "Tâm tự động kéo lên cổ khi bắn, chỉ cần kéo nhẹ là vào đầu full đỏ.", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "11": { "name": "CÂN CHECK R8", "sub": "Neo tâm giữa mặt-đầu (Nam -0.212/+0.008, Nữ -0.183/-0.002, scale 1.00 chuẩn game), nhận đam 100%, bám đầu êm, hạn chế lố đỉnh & không nặng tâm.", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" },
      "12": { "name": "CÂN CHECK R8 + Antena", "sub": "Neo tâm giữa mặt-đầu (Nam -0.212/+0.008, Nữ -0.183/-0.002, scale 1.00 chuẩn game), nhận đam 100%, bám đầu êm, hạn chế lố đỉnh & không nặng tâm, kết hợp cột anten định vị từ xa.", "status": "stable", "note": "Có sẵn file gốc (Dùng ngay)" }
    };

    window.loadShaderPresetsConfig = async function () {
      const candidateUrls = [
        './shader-status.json',
        '../shader-status.json',
        './shader_presets_config.json',
        '../shader_presets_config.json'
      ];
      for (const url of candidateUrls) {
        try {
          const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
          if (res.ok) {
            const json = await res.json();
            if (json && (json['1'] || json[1])) {
              window.SHADER_PRESETS_CONFIG = json;
              if (typeof applyKind === 'function') {
                applyKind(window.KIND !== undefined ? window.KIND : null);
              } else if (typeof syncPanels === 'function') {
                syncPanels();
                updatePresetNotice();
              }
              break;
            }
          }
        } catch (e) { }
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', window.loadShaderPresetsConfig);
    } else {
      setTimeout(window.loadShaderPresetsConfig, 50);
    }

    const PRESET_BUNDLE_MAP = {
      '1': { type: 'uma', boxId: 'aimBox', name: 'AIM HEAD', fileLabel: 'File Aim (46 KB)' },
      '2': { type: 'uma', boxId: 'advBox', name: 'AIMDRAG 85%', fileLabel: 'File Aim (46 KB)' },
      '3': { type: 'shader', boxId: 'colBox', name: 'Định vị súng & keo', fileLabel: 'File Súng (1.48 MB)' },
      '4': { type: 'holo', boxId: 'holoBox', name: 'Quần áo (Chams)', fileLabel: 'File Quần Áo (381 KB)' },
      '5': { type: 'uma', boxId: 'antenaBox', name: 'Antena định vị', fileLabel: 'File Aim & Antena (46 KB)' },
      '6': { type: 'holo', boxId: 'holoBox', name: 'Quần áo phát sáng', fileLabel: 'File Quần Áo (381 KB)' },
      '7': { type: 'uma', boxId: 'aimBox', name: 'AIM HEAD + Antena', fileLabel: 'File Aim & Antena (46 KB)' },
      '8': { type: 'uma', boxId: 'advBox', name: 'AIMDRAG 85% + Antena', fileLabel: 'File Aim & Antena (46 KB)' },
      '9': { type: 'uma', boxId: 'aimCoBox', name: 'AIM NECK + Antena', fileLabel: 'File Aim & Antena (46 KB)' },
      '10': { type: 'uma', boxId: 'aimCoBox', name: 'AIM NECK', fileLabel: 'File Aim (46 KB)' },
      '11': { type: 'uma', boxId: 'canCheckR8Box', name: 'CÂN CHECK R8', fileLabel: 'File Aim (46 KB)' },
      '12': { type: 'uma', boxId: 'canCheckR8Box', name: 'CÂN CHECK R8 + Antena', fileLabel: 'File Aim & Antena (46 KB)' }
    };

    /* Bật/tắt preset và hiển thị trạng thái file tương ứng */
    function applyKind(kind) {
      const pres = [...document.querySelectorAll('.pre')];
      for (const el of pres) {
        const inp = el.querySelector('input');
        const v = inp.value;
        const bundleInfo = PRESET_BUNDLE_MAP[v];
        const isComboPreset = bundleInfo && bundleInfo.type && bundleInfo.type.startsWith('combo_');
        const isCurActiveFile = (bundleInfo && (bundleInfo.type === kind || (isComboPreset && (kind === 'uma' || kind === 'holo' || kind === 'shader'))));

        const cfg = (window.SHADER_PRESETS_CONFIG && window.SHADER_PRESETS_CONFIG[v]) || {
          status: 'stable',
          note: 'Có sẵn file gốc (Dùng ngay)'
        };
        const status = cfg.status || 'stable';
        const isMaint = (status === 'maintenance');

        if (cfg.name && bundleInfo) {
          bundleInfo.name = cfg.name;
        }

        // Dynamic Title & Subtitle from Admin config
        if (cfg.name) {
          const tEl = el.querySelector('.t');
          if (tEl) {
            const numStr = String(v).padStart(2, '0');
            tEl.textContent = numStr + ' · ' + cfg.name;
          }
        }
        const dEl = el.querySelector('.d');
        if (cfg.sub && dEl) {
          let subSpan = dEl.querySelector('.sub-text');
          if (!subSpan) {
            const oldTag = dEl.querySelector('.compat-tag');
            const textNodes = Array.from(dEl.childNodes).filter(n => n.nodeType === 3);
            textNodes.forEach(n => n.remove());
            subSpan = document.createElement('span');
            subSpan.className = 'sub-text';
            subSpan.textContent = cfg.sub + ' ';
            if (oldTag) dEl.insertBefore(subSpan, oldTag);
            else dEl.appendChild(subSpan);
          } else {
            subSpan.textContent = cfg.sub + ' ';
          }
        }

        el.classList.remove('off'); // Luôn cho phép bấm chọn để tự chuyển file
        el.classList.toggle('is-maint', isMaint);
        el.classList.toggle('is-unstable', status === 'unstable');
        el.classList.toggle('is-stable', status === 'stable');
        inp.disabled = false;

        // Cập nhật huy hiệu trạng thái tương thích
        let tagEl = el.querySelector('.compat-tag');
        if (!tagEl) {
          tagEl = document.createElement('span');
          tagEl.className = 'compat-tag';
          if (dEl) dEl.appendChild(tagEl);
          else el.appendChild(tagEl);
        }

        if (status === 'maintenance') {
          tagEl.className = 'compat-tag tag-maint';
          tagEl.style.borderColor = '';
          tagEl.style.color = '';
          tagEl.textContent = '⏳ ' + (cfg.note ? cfg.note : 'Chờ cập nhật file');
        } else if (status === 'unstable') {
          tagEl.className = 'compat-tag tag-unstable';
          tagEl.style.borderColor = '';
          tagEl.style.color = '';
          tagEl.textContent = '⚠️ ' + (cfg.note ? cfg.note : 'Đang thử nghiệm');
        } else if (isCurActiveFile) {
          tagEl.className = 'compat-tag tag-ok';
          tagEl.style.borderColor = '#00f0ff';
          tagEl.style.color = '#00f0ff';
          tagEl.textContent = isComboPreset ? '✔ Tự động kết hợp đa file' : ('✔ Đang dùng (' + bundleInfo.fileLabel + ')');
        } else {
          tagEl.className = 'compat-tag tag-ok';
          tagEl.style.borderColor = 'rgba(16,185,129,0.3)';
          tagEl.style.color = '#a7f3d0';
          tagEl.textContent = isComboPreset ? '⚡ Tự động gộp đa file' : ('⚡ Chuyển sang ' + (bundleInfo ? bundleInfo.fileLabel : 'File gốc'));
        }
      }

      syncPanels();
      updatePresetNotice();
    }

    function updatePresetNotice() {
      const sel = document.querySelector('input[name=p]:checked');
      const noticeBox = $('#presetNoticeBox');
      if (!noticeBox) return;
      if (!sel) {
        noticeBox.style.display = 'none';
        return;
      }
      const v = sel.value;
      const cfg = (window.SHADER_PRESETS_CONFIG && window.SHADER_PRESETS_CONFIG[v]) || {};
      const status = cfg.status || 'stable';
      const rawName = cfg.name || (v === '11' ? 'CÂN CHECK R8' : (v === '12' ? 'CÂN CHECK R8 + Antena' : ('Preset ' + v)));
      const name = rawName;
      const note = cfg.note || '';
      const title = (name && name.toLowerCase() !== ('preset ' + v).toLowerCase()) ? `Preset ${v} · ${name}` : (v === '11' ? 'Preset 11 · CÂN CHECK R8' : (v === '12' ? 'Preset 12 · CÂN CHECK R8 + Antena' : `Preset ${v}`));

      if (status === 'maintenance') {
        noticeBox.style.display = 'block';
        noticeBox.style.background = 'rgba(239, 68, 68, 0.15)';
        noticeBox.style.border = '1.5px solid rgba(239, 68, 68, 0.55)';
        noticeBox.style.color = '#fca5a5';
        noticeBox.innerHTML = `🔧 <b>Thông báo Bảo trì:</b> Tính năng <b>${title}</b> hiện đang trong trạng thái <b>BẢO TRÌ</b>${note ? ' (' + note + ')' : ''}. Bạn vui lòng chọn tính năng <b>Ổn định</b> khác để tạo file nhé!`;
      } else if (status === 'unstable') {
        noticeBox.style.display = 'block';
        noticeBox.style.background = 'rgba(245, 158, 11, 0.15)';
        noticeBox.style.border = '1.5px solid rgba(245, 158, 11, 0.55)';
        noticeBox.style.color = '#fde68a';
        noticeBox.innerHTML = `⚠️ <b>Lưu ý:</b> Tính năng <b>${title}</b> hiện tại đang ở trạng thái <b>KHÔNG ỔN ĐỊNH</b>${note ? ' (' + note + ')' : ''}. Bạn vẫn có thể tạo file nhưng hãy cân nhắc khi sử dụng!`;
      } else if (status === 'stable') {
        noticeBox.style.display = 'block';
        noticeBox.style.background = 'rgba(16, 185, 129, 0.12)';
        noticeBox.style.border = '1px solid rgba(16, 185, 129, 0.45)';
        noticeBox.style.color = '#86efac';
        noticeBox.innerHTML = `✓ <b>Sẵn sàng:</b> Tính năng <b>${title}</b> hoạt động <b>ỔN ĐỊNH 100%</b>${note ? ' · ' + note : ''}. Bạn có thể chỉnh thông số và nhấn "Tạo file" để tải ngay!`;
      } else {
        noticeBox.style.display = 'none';
      }
    }

    /* Hiện đúng khung tinh chỉnh cho preset đang chọn */
    function syncPanels() {
      const sel = document.querySelector('input[name=p]:checked');
      const v = sel ? sel.value : '3';

      document.querySelectorAll('.pre').forEach(el => {
        const isCur = (el.querySelector('input') === sel);
        el.classList.toggle('sel', isCur);
      });

      const aim = $('#aimBox'), aimCo = $('#aimCoBox'), canCheckR8 = $('#canCheckR8Box'), adv = $('#advBox'), col = $('#colBox'), holo = $('#holoBox'), antena = $('#antenaBox');
      const showAim = (v === '1' || v === '7');
      const showAimCo = (v === '9' || v === '10');
      const showCanCheckR8 = (v === '11' || v === '12');
      const showAdv = (v === '2' || v === '8');
      const showCol = (v === '3');
      const showHolo = (v === '4' || v === '6');
      const showAntena = (v === '5' || v === '7' || v === '8' || v === '9' || v === '12');

      [
        { box: aim, show: showAim },
        { box: aimCo, show: showAimCo },
        { box: canCheckR8, show: showCanCheckR8 },
        { box: adv, show: showAdv },
        { box: col, show: showCol },
        { box: holo, show: showHolo },
        { box: antena, show: showAntena }
      ].forEach(({ box, show }) => {
        if (!box) return;
        box.style.display = show ? 'block' : 'none';
        box.open = show;
        if (show) {
          box.style.borderColor = '#00f0ff';
          box.style.boxShadow = '0 0 20px rgba(0,240,255,0.3)';
          box.style.background = 'rgba(4,18,36,0.85)';
        } else {
          box.style.borderColor = 'rgba(255,255,255,0.12)';
          box.style.boxShadow = 'none';
          box.style.background = 'rgba(4,10,24,0.55)';
        }
      });
    }

    async function load(file) {
      if (!file) return;
      FILE = file; ORIG = null; BUN = null; KIND = null; DET = null;
      const goBtn = $('#go');
      if (goBtn) goBtn.disabled = false;
      render('#out', '');

      // 1. CẬP NHẬT GIAO DIỆN NGAY LẬP TỨC ĐỂ NGƯỜI DÙNG THẤY SHOP ĐÃ NHẬN FILE
      const drop = $('#drop');
      const dropText = $('#dropText');
      if (drop) drop.classList.add('has');
      // Cập nhật khung tên file đang chọn ngay dưới nút
      const curBoxName = document.getElementById('currentLoadedFileName');
      const curBoxMeta = document.getElementById('currentLoadedFileMeta');
      if (curBoxName) curBoxName.textContent = file.name;
      if (curBoxMeta) curBoxMeta.textContent = `${(file.size || 0).toLocaleString('vi-VN')} byte · Sẵn sàng dùng`;
      if (dropText) {
        dropText.innerHTML = `<b style="color:#00ff88; font-size:14px; display:block; margin-bottom:4px;">✓ Đã nhận: ${esc(file.name)}</b><span style="color:#a9eaff; font-size:11.5px;">Dung lượng: ${file.size.toLocaleString('vi-VN')} byte — Đang xử lý file…</span>`;
      }

      let buf;
      try { buf = await file.arrayBuffer(); }
      catch (e) {
        applyKind(null);
        if (dropText) dropText.innerHTML = `<b style="color:#ff6b81; font-size:14px; display:block; margin-bottom:4px;">❌ Lỗi đọc file: ${esc(file.name)}</b><span style="font-size:11.5px; color:#cbd5e1;">${esc(e.message)}</span>`;
        return render('#info', `<div class="msg bad">Không đọc được file: ${esc(e.message)}</div>`);
      }
      ORIG = new Uint8Array(buf);
      try { BUN = parseBundle(ORIG); }
      catch (e) {
        applyKind(null);
        if (dropText) dropText.innerHTML = `<b style="color:#ff6b81; font-size:14px; display:block; margin-bottom:4px;">⚠️ File không phải định dạng UnityFS: ${esc(file.name)}</b><span style="font-size:11.5px; color:#cbd5e1;">(${ORIG.length.toLocaleString('vi-VN')} byte) — Bấm để chọn lại</span>`;
        return render('#info', `<div class="msg bad">Lỗi phân tích file bundle: ${esc(e.message)}. Tool hỗ trợ file shaders hoặc assetindexer của Free Fire.</div>`);
      }

      const node = BUN.nodes[0];
      const comp = BUN.blocks.filter(x => (x.f & 0x3F) !== 0).length;
      const det = detectKind(ORIG, BUN);
      KIND = det.kind; DET = det;

      const warn = BUN.declared !== ORIG.length
        ? `<div class="msg warn">Trường size trong header (${BUN.declared.toLocaleString('vi-VN')}) khác dung lượng thật (${ORIG.length.toLocaleString('vi-VN')}) — file có thể còn dữ liệu thừa ở đuôi. Tạo file mới sẽ sửa luôn.</div>` : '';
      const bad = KIND ? '' :
        `<div class="msg bad">${esc(det.why || 'Không nhận ra loại bundle.')} Tool này làm việc tốt nhất với <code>assetindexer</code> và <code>shaders</code>.</div>`;

      /* Tên gốc trên CDN là Base64(SHA1) — file đã mod thì hash không còn khớp */
      const suffix = file.name.includes('.') ? file.name.slice(file.name.indexOf('.') + 1) : '';
      const nowHash = cdnSuffix(sha1b64(ORIG));
      const isPristine = suffix && suffix === nowHash;

      const buildRow = det.build
        ? `<tr><td>Phiên bản</td><td><b>${esc(det.build)}</b>${det.guess ? ' <span class="dim">(phỏng đoán — dung lượng không khớp bản gốc đã biết)</span>'
          : (isPristine ? ' · bản gốc' : ' · đã chỉnh sửa')}</td></tr>`
        : (KIND ? `<tr><td>Phiên bản</td><td>không rõ — dung lượng ${ORIG.length.toLocaleString('vi-VN')} byte không khớp Thường hay Max</td></tr>` : '');

      render('#info', `${warn}${bad}<div class="panel"><h2>File nguồn</h2><table>
    <tr><td>Tên</td><td>${esc(file.name)}</td></tr>
    <tr><td>Dung lượng</td><td>${ORIG.length.toLocaleString('vi-VN')} byte</td></tr>
    ${buildRow}
    <tr><td>Định dạng</td><td>UnityFS fmt ${BUN.fmt} · ${esc(BUN.rev)}</td></tr>
    <tr><td>Block</td><td>${BUN.blocks.length} · ${comp ? 'có nén' : 'uncompressed'} · flags 0x${hx(BUN.flags)}</td></tr>
    ${node ? `<tr><td>Node</td><td>${esc(node.name)} · ${node.size.toLocaleString('vi-VN')} byte</td></tr>` : ''}
    ${det.detail ? `<tr><td>Nhận diện</td><td>${esc(det.detail)}</td></tr>` : ''}
  </table></div>`);

      if (dropText) {
        dropText.innerHTML =
          `<b style="color:#00ff88; font-size:14px; display:block; margin-bottom:4px;">✓ Đã nạp thành công: ${esc(file.name)}</b><span style="font-size:11.5px; color:#cbd5e1;">${ORIG.length.toLocaleString('vi-VN')} byte — bấm vào đây để đổi file khác</span>`;
      }
      applyKind(KIND);
      if (goBtn) goBtn.disabled = false;
    }

    $('#go').onclick = async () => {
      const selP = document.querySelector('input[name=p]:checked')?.value || '3';
      const selCfg = (window.SHADER_PRESETS_CONFIG && window.SHADER_PRESETS_CONFIG[selP]) || {};
      if (selCfg.status === 'maintenance') {
        alert(`🔧 Tính năng "${selCfg.name || ('Preset ' + selP)}" hiện đang trong trạng thái BẢO TRÌ${selCfg.note ? ' (' + selCfg.note + ')' : ''}.\n\nVui lòng chọn tính năng Ổn định khác để tạo file!`);
        return;
      }

      const btn = $('#go');
      const originalHtml = btn.innerHTML;

      // 1. Tự động nạp file gốc nếu chưa có file nào trong bộ nhớ
      if (!FILE || !ORIG || !BUN) {
        btn.disabled = true;
        btn.innerHTML = '<span>⏳ Đang nạp file gốc Free Fire…</span>';
        try {
          await loadServerShader(false);
        } catch (eLoad) {
          console.warn('loadServerShader err:', eLoad);
        }
        btn.disabled = false;
        btn.innerHTML = originalHtml;
      }

      if (!FILE || !ORIG || !BUN) {
        alert('Vui lòng chọn tệp game từ máy hoặc bấm nút "⚡ Dùng File Gốc Này" ở trên để nạp file trước khi tạo!');
        const dropEl = document.getElementById('serverShaderCard') || document.getElementById('drop');
        if (dropEl) dropEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      // 1. Kiểm tra preset đang chọn có tương thích với loại file bundle đang nạp không
      let p = document.querySelector('input[name=p]:checked')?.value || '3';
      const okForKind = (kind, val) => {
        if (kind === 'shader') return (val === '3' || val === '4' || val === '6');
        if (kind === 'holo') return (val === '4' || val === '6');
        if (kind === 'uma') return (val === '1' || val === '2' || val === '5' || val === '7' || val === '8' || val === '9' || val === '10' || val === '11' || val === '12');
        return false;
      };

      const presetLabels = {
        '1': 'AIM HEAD',
        '2': 'AIMDRAG 85%',
        '3': 'Định vị vũ khí & súng',
        '4': 'Định vị người (Chams)',
        '5': 'Antena',
        '6': 'Định vị quần áo',
        '7': 'AIM HEAD + Antena',
        '8': 'AIMDRAG 85% + Antena',
        '9': 'AIM NECK + Antena',
        '10': 'AIM NECK',
        '11': 'CÂN CHECK R8',
        '12': 'CÂN CHECK R8 + Antena'
      };
      const pName = presetLabels[p] || ('Preset ' + p);

      if (!okForKind(KIND, p)) {
        const needType = (p === '1' || p === '2' || p === '5' || p === '7' || p === '8' || p === '9' || p === '10' || p === '11' || p === '12') ? 'uma' : ((p === '4' || p === '6') ? 'holo' : 'shader');
        const loadSuccess = await loadServerFile(needType, true);
        if (!loadSuccess || !okForKind(KIND, p)) {
          alert(`Vui lòng nạp đúng file gốc cho Preset ${p} (${pName})!`);
          btn.disabled = false;
          btn.innerHTML = originalHtml;
          return;
        }
      }

      const presetName = pName;

      // Kiểm tra phí dịch vụ & tài khoản người dùng
      if (!window.chargeDinhviService && window._loadPricingPromise) {
        try { await window._loadPricingPromise; } catch (e) { }
      }

      if (window.chargeDinhviService) {
        try {
          const ok = await window.chargeDinhviService(presetName, p);
          if (!ok) {
            btn.disabled = false;
            btn.innerHTML = originalHtml;
            return;
          }
        } catch (err) {
          console.warn('chargeDinhviService error:', err);
          alert('Không thể hoàn tất thanh toán tạo file: ' + (err.message || err));
          btn.disabled = false;
          btn.innerHTML = originalHtml;
          return;
        }
      } else {
        alert('Hệ thống kiểm tra thanh toán đang khởi động, vui lòng thử lại sau giây lát!');
        btn.disabled = false;
        btn.innerHTML = originalHtml;
        return;
      }

      btn.disabled = true;
      btn.innerHTML = '<span>⏳</span> Đang xử lý…';
      let res;

      const grabColor = (colorId, textId, defaultHex, name) => {
        const cEl = $('#' + colorId);
        const tEl = $('#' + textId);
        let val = defaultHex;
        if (tEl && tEl.value && /^#[0-9A-Fa-f]{6}$/.test(tEl.value.trim())) {
          val = tEl.value.trim();
        } else if (cEl && cEl.value) {
          val = cEl.value;
        }
        const v = hex2rgb(val);
        if (!v) throw new Error(`Mã màu ${name} không hợp lệ: "${val}" (cần dạng #RRGGBB).`);
        return v;
      };

      const getWeaponOpt = () => ({
        xray: grabColor('cXray', 'tXray', '#111111', 'súng'),
        line: grabColor('cLine', 'tLine', '#ffffff', 'viền súng'),
        dim: grabColor('cDim', 'tDim', '#111111', 'keo'),
        width: parseFloat($('#rWidth')?.value || '4'),
        alpha: parseFloat($('#rAlpha')?.value || '1')
      });

      const getHoloOpt = () => ({
        tint: grabColor('cTint', 'tTint', '#00ffff', 'nhân vật'), tintA: parseFloat($('#rTintA')?.value || '1'),
        rim: grabColor('cRim', 'tRim', '#ffffff', 'viền'), rimA: parseFloat($('#rRimA')?.value || '1'),
        scan: grabColor('cScan', 'tScan', '#00ffff', 'quét'), scanA: parseFloat($('#rScanA')?.value || '1'),
        xray: $('#kXray')?.checked ?? true,
        line: $('#kLine')?.checked ?? true,
        glitch: $('#kGlitch')?.checked ?? false
      });

      const getDragOpt = (noteText) => ({
        fx: parseFloat($('#fx')?.value || '-0.23'),
        fz: parseFloat($('#fz')?.value || '-0.01'),
        mx: parseFloat($('#mx')?.value || '-0.313'),
        s: parseFloat($('#sc')?.value || '1.55'),
        note: noteText || 'Đã tạo mod <b>AIMDRAG 85%</b> thành công — Kéo tâm đỏ đỉnh đầu (Chỉ mỗi đỉnh đầu, KHÔNG giang tay).'
      });

      async function getRawBundle(t) {
        if (KIND === t && ORIG && BUN) return { bytes: ORIG, bun: BUN };
        if (window._SERVER_BUNDLE_CACHE && window._SERVER_BUNDLE_CACHE[t]) {
          return { bytes: window._SERVER_BUNDLE_CACHE[t].ORIG, bun: window._SERVER_BUNDLE_CACHE[t].BUN };
        }
        let buf = _CACHED_BUFFERS[t];
        if (!buf) {
          const b64Map = {
            uma: (typeof window !== 'undefined' && window.UMA_RAW_B64) || null,
            holo: (typeof window !== 'undefined' && window.HOLO_RAW_B64) || null,
            shader: (typeof window !== 'undefined' && window.SHADER_RAW_B64) || null
          };
          const b64 = b64Map[t];
          if (b64 && b64.length > 1000) {
            buf = decodeBase64ToBufferFast(b64);
            _CACHED_BUFFERS[t] = buf;
          }
        }
        if (!buf) {
          const target = SERVER_FILES[t] || SERVER_FILES.shader;
          const fastUrls = [`get_shader.php?type=${t}`, `modskin/${target.filename}`, target.filename];
          for (const u of fastUrls) {
            try {
              const r = await fetch(u);
              if (r.ok) {
                const b = await r.arrayBuffer();
                if (b && b.byteLength >= target.minSize) {
                  buf = b;
                  _CACHED_BUFFERS[t] = buf;
                  break;
                }
              }
            } catch (e) { }
          }
        }
        if (!buf) throw new Error('Không thể nạp file gốc máy chủ: ' + t);
        const bytes = new Uint8Array(buf);
        const bun = parseBundle(bytes);
        return { bytes, bun };
      }

      try {
        if (p === '1') res = applyPreset1(ORIG, BUN);
        else if (p === '2') {
          res = applyPreset2(ORIG, BUN, getDragOpt(), 'bone_Head');
        }
        else if (p === '3') {
          res = await applyPreset3(ORIG, BUN, getWeaponOpt());
        }
        else if (p === '4' || p === '6') {
          const holoOpt = getHoloOpt();
          const holoBundle = await getRawBundle('holo');
          const mainBundle = await getRawBundle('shader');
          const resHolo = await applyPreset4Holo(holoBundle.bytes, holoBundle.bun, holoOpt);
          const resMain = await applyPreset4MainShaders(mainBundle.bytes, mainBundle.bun, holoOpt);
          const holoName = (KIND === 'holo' && FILE && FILE.name && FILE.name.includes('optionalavatarres') && FILE.name.includes('~3D'))
            ? FILE.name : 'optionalavatarres_commonab_shader.BNrjwQsbTrqz6jACY9i6FB6DyYI~3D';
          const mainName = (KIND === 'shader' && FILE && FILE.name && FILE.name.includes('shaders.') && FILE.name.includes('~3D'))
            ? FILE.name : 'shaders.P0K3UG2TfecMBhWMMV~2Fu8ReudIk~3D';
          res = {
            isMultiFile: true,
            out: resHolo.out,
            file1: {
              name: holoName,
              label: 'Chams Quần Áo (Opti)',
              data: resHolo.out,
              iosRelPath: 'Documents/contentcache/Optional/ios/optionalavatarres/gameassetbundles/',
              androidRelPath: 'Android/data/com.garena.ffvn/files/contentcache/Optional/android/optionalavatarres/gameassetbundles/'
            },
            file2: {
              name: mainName,
              label: 'Chams Nhân Vật (Full)',
              data: resMain.out,
              iosRelPath: 'Documents/contentcache/Optional/ios/gameassetbundles/',
              androidRelPath: 'Android/data/com.garena.ffvn/files/contentcache/Optional/android/gameassetbundles/'
            },
            note: 'Đã tạo combo 2 file <b>Chams Nhân Vật &amp; Quần Áo Full</b> (gồm cả <code>optionalavatarres</code> + toàn bộ shader nhân vật trong <code>shaders</code>)!',
            cols: resHolo.cols,
            rows: [...resHolo.rows, ...resMain.rows],
            html: true
          };
        }
        else if (p === '5') res = applyPreset5(ORIG, BUN);
        else if (p === '7') {
          let res1 = applyPreset1(ORIG, BUN);
          let bun1 = parseBundle(new Uint8Array(res1.out));
          res = applyPreset5(new Uint8Array(res1.out), bun1);
          res.note = 'Đã tạo mod <b>AIM HEAD + Antena</b> thành công — Đặt tâm <code>bone_Head</code> chuẩn lõi đầu gốc kết hợp Antena hiển thị 100% Nam & Nữ (KHÔNG giang tay)!';
        }
        else if (p === '8') {
          let res2 = applyPreset2(ORIG, BUN, getDragOpt());
          let bun2 = parseBundle(new Uint8Array(res2.out));
          res = applyPreset5(new Uint8Array(res2.out), bun2);
          res.note = 'Đã tạo mod <b>AIMDRAG 85% + Antena</b> thành công — Kéo tâm đỏ đỉnh đầu kết hợp định vị Antena từ xa (KHÔNG giang tay)!';
        }
        else if (p === '9') {
          // Preset 09: AIM NECK + Antena (Tạo Hitbox Cổ kết hợp cột Antena - Đều trong file assetindexer, KHÔNG GIANG TAY)
          let resNeck = applyPreset11(ORIG, BUN);
          let bunNeck = parseBundle(new Uint8Array(resNeck.out));
          res = applyPreset5(new Uint8Array(resNeck.out), bunNeck);
          res.note = 'Đã tạo mod <b>AIM NECK + Antena</b> thành công — Tạo Hitbox Cổ cực chuẩn kết hợp cột Antena định vị từ xa (Full Đỏ, KHÔNG GIANG TAY)!';
        }
        else if (p === '10') {
          res = applyPreset11(ORIG, BUN);
        }
        else if (p === '11') {
          res = applyPresetCanCheckR8(ORIG, BUN);
        }
        else if (p === '12') {
          let resR8 = applyPresetCanCheckR8(ORIG, BUN);
          let bunR8 = parseBundle(new Uint8Array(resR8.out));
          res = applyPreset5(new Uint8Array(resR8.out), bunR8);
          res.note = 'Đã tạo mod <b>CÂN CHECK R8 + Antena</b> thành công — Đặt <code>bone_Head</code> ở tâm mặt/mắt (scale <b>1.00 chuẩn game</b>, nhận đam 100%, bám đầu êm & không nặng tâm) kết hợp Antena hiển thị 100% Nam & Nữ!';
        }
        else {
          res = await applyPreset4(ORIG, BUN, getHoloOpt());
        }
      } catch (e) {
        btn.disabled = false;
        btn.innerHTML = originalHtml;
        alert('Không thể tạo file mod: ' + (e.message || e));
        render('#out', `<div class="msg bad">Lỗi: ${esc(e.message || e)}</div>`);
        return;
      }

      // Chỉ hiển thị tiến trình hoàn tất và kết quả tải xuống; không xuất bảng thay đổi.
      btn.disabled = true;
      btn.innerHTML = '<span>⏳</span> Đang hoàn tất…';
      const waitMs = 800;
      render('#out', `
    <div class="panel finish-panel" role="status" aria-live="polite">
      <div class="finish-icon"><span class="finish-spinner"></span></div>
      <h2>Đang hoàn tất file</h2>
      <p class="finish-copy">Vui lòng đợi trong giây lát…</p>
      <div class="progress-track"><div id="finishProgress" class="progress-fill"></div></div>
      <div class="progress-meta"><span id="finishLabel">Đang xử lý</span><b id="finishPct">0%</b></div>
    </div>`);
      const outEl = document.getElementById('out');
      if (outEl) outEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      const progress = $('#finishProgress');
      const pct = $('#finishPct');
      const progressLabel = $('#finishLabel');
      const startedAt = Date.now();
      await new Promise(resolve => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        const tick = () => {
          if (done) return;
          const elapsed = Date.now() - startedAt;
          const ratio = Math.min(1, elapsed / waitMs);
          const eased = 1 - Math.pow(1 - ratio, 1.7);
          const value = Math.min(100, Math.floor(eased * 100));
          if (progress) progress.style.width = value + '%';
          if (pct) pct.textContent = value + '%';
          if (progressLabel) progressLabel.textContent = value < 35 ? 'Đang chuẩn bị' : value < 75 ? 'Đang hoàn tất' : 'Sắp xong';
          if (ratio < 1) requestAnimationFrame(tick);
          else finish();
        };
        requestAnimationFrame(tick);
        setTimeout(finish, waitMs + 100);
      });

      try {
        const fileNameLower = ((FILE && FILE.name) || '').toLowerCase();
        const isAssetIndexer = (KIND === 'uma' || fileNameLower.includes('assetindexer') || p === '1' || p === '2' || p === '5' || p === '7' || p === '8' || p === '9' || p === '10' || p === '11' || p === '12' || p === '13');
        const isAvatar = (KIND === 'holo' || fileNameLower.includes('optionalavatarres') || fileNameLower.includes('avatarres') || p === '4' || p === '6');

        // Chuẩn hóa tên file xuất ra đúng chuẩn Free Fire yêu cầu:
        // 1. Aim: assetindexer.U6Zffc4YIR3DslNj3cXvYGAqz58~3D
        // 2. Chams Quần Áo: optionalavatarres_commonab_shader.BNrjwQsbTrqz6jACY9i6FB6DyYI~3D
        // 3. Định Vị Súng: shaders.P0K3UG2TfecMBhWMMV~2Fu8ReudIk~3D
        const targetBundleFileName = isAssetIndexer
          ? (FILE && FILE.name && FILE.name.includes('assetindexer.') && FILE.name.includes('~3D') ? FILE.name : 'assetindexer.U6Zffc4YIR3DslNj3cXvYGAqz58~3D')
          : (isAvatar
            ? (FILE && FILE.name && FILE.name.includes('optionalavatarres') && FILE.name.includes('~3D') ? FILE.name : 'optionalavatarres_commonab_shader.BNrjwQsbTrqz6jACY9i6FB6DyYI~3D')
            : (FILE && FILE.name && FILE.name.includes('shaders.') && FILE.name.includes('~3D') ? FILE.name : 'shaders.P0K3UG2TfecMBhWMMV~2Fu8ReudIk~3D'));

        // Chuẩn hóa đường dẫn xuất ra theo yêu cầu:
        // 1. Aim (assetindexer.U6Zffc4YIR3DslNj3cXvYGAqz58~3D): Documents/contentcache/Compulsory/ios/gameassetbundles/avatar/
        // 2. Chams Quần Áo (optionalavatarres_commonab_shader.BNrjwQsbTrqz6jACY9i6FB6DyYI~3D): Documents/contentcache/Optional/ios/optionalavatarres/gameassetbundles/
        // 3. Định Vị Súng (shaders.P0K3UG2TfecMBhWMMV~2Fu8ReudIk~3D): Documents/contentcache/Optional/ios/gameassetbundles/
        const iosRelPath = isAssetIndexer
          ? 'Documents/contentcache/Compulsory/ios/gameassetbundles/avatar/'
          : (isAvatar
            ? 'Documents/contentcache/Optional/ios/optionalavatarres/gameassetbundles/'
            : 'Documents/contentcache/Optional/ios/gameassetbundles/');

        const legacyIosRelPath = iosRelPath;

        const androidRelPath = isAssetIndexer
          ? 'Android/data/com.garena.ffvn/files/contentcache/Compulsory/android/gameassetbundles/avatar/'
          : (isAvatar
            ? 'Android/data/com.garena.ffvn/files/contentcache/Optional/android/optionalavatarres/gameassetbundles/'
            : 'Android/data/com.garena.ffvn/files/contentcache/Optional/android/gameassetbundles/');

        const androidMaxRelPath = isAssetIndexer
          ? 'Android/data/com.dts.freefiremax/files/contentcache/Compulsory/android/gameassetbundles/avatar/'
          : (isAvatar
            ? 'Android/data/com.dts.freefiremax/files/contentcache/Optional/android/optionalavatarres/gameassetbundles/'
            : 'Android/data/com.dts.freefiremax/files/contentcache/Optional/android/gameassetbundles/');

        const preset3105Names = {
          '1': 'AIM HEAD Free Fire',
          '2': 'AIMDRAG 85% Free Fire',
          '3': 'Định Vị Súng Free Fire',
          '4': 'Định Vị Quần Áo Chams Free Fire',
          '5': 'Antena Free Fire',
          '6': 'Định Vị Quần Áo Free Fire',
          '7': 'AIM HEAD & Antena Free Fire',
          '8': 'AIMDRAG 85% & Antena Free Fire',
          '9': 'AIM NECK & Antena Free Fire',
          '10': 'AIM NECK Free Fire',
          '11': 'CÂN CHECK R8 Free Fire',
          '12': 'CÂN CHECK R8 & Antena Free Fire'
        };
        const preset3105FileNames = {
          '1': 'Aim_Head_IZC.3105',
          '2': 'AimDrag_85_IZC.3105',
          '3': 'DinhVi_Sung_IZC.3105',
          '4': 'DinhVi_Chams_IZC.3105',
          '5': 'Antena_IZC.3105',
          '6': 'DinhVi_QuanAo_IZC.3105',
          '7': 'Aim_Head_Antena_IZC.3105',
          '8': 'AimDrag_85_Antena_IZC.3105',
          '9': 'AimNeck_Antena_IZC.3105',
          '10': 'Aim_Neck_IZC.3105',
          '11': 'Can_Check_R8_IZC.3105',
          '12': 'Can_Check_R8_Antena_IZC.3105'
        };
        const baseName = preset3105Names[p] || 'Mod Free Fire';
        const baseFileName = preset3105FileNames[p] || 'Mod_IZC.3105';

        let pkg3105BytesTH = null;
        const pkg3105FileNameTH = baseFileName.replace('.3105', '_FFVN.3105');

        try {
          const replacementsTH = res.isMultiFile ? [
            {
              relativePath: res.file1.iosRelPath + res.file1.name,
              filename: res.file1.name,
              fileData: res.file1.data
            },
            ...(res.file1.iosFallbackPath ? [{
              relativePath: res.file1.iosFallbackPath + res.file1.name,
              filename: res.file1.name,
              fileData: res.file1.data
            }] : []),
            {
              relativePath: res.file2.iosRelPath + res.file2.name,
              filename: res.file2.name,
              fileData: res.file2.data
            },
            ...(res.file2.iosFallbackPath ? [{
              relativePath: res.file2.iosFallbackPath + res.file2.name,
              filename: res.file2.name,
              fileData: res.file2.data
            }] : [])
          ] : [
            {
              relativePath: legacyIosRelPath + targetBundleFileName,
              filename: targetBundleFileName,
              fileData: res.out
            }
          ];

          // Gói riêng cho Free Fire VN (chuẩn com.garena.ffvn)
          pkg3105BytesTH = await build3105Package({
            projectName: baseName + ' (FFVN) - IZC',
            author: 'PHUCIOSVN',
            bundleIds: ['com.garena.ffvn'],
            relativePath: res.isMultiFile ? (res.file1.iosRelPath + res.file1.name) : (legacyIosRelPath + targetBundleFileName),
            filename: res.isMultiFile ? res.file1.name : targetBundleFileName,
            fileData: res.isMultiFile ? res.file1.data : res.out,
            replacements: replacementsTH
          });
        } catch (ePkg) {
          console.warn('build3105Package err:', ePkg);
        }

        // Tạo thêm gói ZIP đầy đủ thư mục game (Android & iOS) kèm file bản quyền và hướng dẫn
        let pkgZipBytes = null;
        const baseAimName = baseName;
        const pkgZipFileName = baseFileName.replace('.3105', '_Full_CaiDat.zip');

        try {
          if (typeof fflate !== 'undefined' && fflate.zipSync && fflate.strToU8) {
            let readmeContent = `BẢN QUYỀN THUỘC VỀ PHUCIOSVN.COM\n`
              + `Mod: ${baseAimName}\n`;
            if (res.isMultiFile) {
              readmeContent += `Gói Combo bao gồm 2 file:\n`
                + `  1. ${res.file1.name} (${res.file1.label})\n`
                + `  2. ${res.file2.name} (${res.file2.label})\n\n`
                + `═══════════════════════════════════════════════════\n`
                + `HƯỚNG DẪN CÀI ĐẶT BẰNG FILE .ZIP / FILE GỐC\n`
                + `═══════════════════════════════════════════════════\n\n`
                + `1. DÀNH CHO IPHONE / IPAD (App 3105 / Filza / TrollStore / Tệp):\n`
                + `   - File 1 dán vào: ${res.file1.iosRelPath}\n`
                + `   - File 2 dán vào: ${res.file2.iosRelPath}\n\n`
                + `2. DÀNH CHO ANDROID (ZArchiver):\n`
                + `   - File 1 dán vào: ${res.file1.androidRelPath}\n`
                + `   - File 2 dán vào: ${res.file2.androidRelPath}\n\n`
                + `⚠️ QUAN TRỌNG: Sau khi dán file, bắt buộc phải vuốt tắt hoàn toàn đa nhiệm game rồi mới mở lại Free Fire!\n`;
            } else {
              readmeContent += `Tên file: ${targetBundleFileName}\n\n`
                + `═══════════════════════════════════════════════════\n`
                + `HƯỚNG DẪN CÀI ĐẶT BẰNG FILE .ZIP / FILE GỐC\n`
                + `═══════════════════════════════════════════════════\n\n`
                + `1. DÀNH CHO IPHONE / IPAD (App 3105 / Filza / TrollStore / Tệp):\n`
                + `   - Thư mục cài đặt: ${iosRelPath}\n`
                + `   - Sao chép file "${targetBundleFileName}" vào đường dẫn trên và chọn Ghi đè (Replace).\n\n`
                + `2. DÀNH CHO ANDROID (ZArchiver):\n`
                + `   - Bản Free Fire VN: ${androidRelPath}\n`
                + `   - Dán file "${targetBundleFileName}" vào đường dẫn trên.\n\n`
                + `⚠️ QUAN TRỌNG: Sau khi dán file, bắt buộc phải vuốt tắt hoàn toàn đa nhiệm game rồi mới mở lại Free Fire!\n`;
            }

            const zipMap = {
              'BAN_QUYEN_PHUCIOSVN.TXT': fflate.strToU8(readmeContent),
              'HUONG_DAN_CAI_DAT.TXT': fflate.strToU8(readmeContent)
            };
            if (res.isMultiFile) {
              zipMap[res.file1.androidRelPath + res.file1.name] = res.file1.data;
              zipMap[res.file1.iosRelPath + res.file1.name] = res.file1.data;
              if (res.file1.iosFallbackPath) {
                zipMap[res.file1.iosFallbackPath + res.file1.name] = res.file1.data;
              }

              zipMap[res.file2.androidRelPath + res.file2.name] = res.file2.data;
              zipMap[res.file2.iosRelPath + res.file2.name] = res.file2.data;
              if (res.file2.iosFallbackPath) {
                zipMap[res.file2.iosFallbackPath + res.file2.name] = res.file2.data;
              }
            } else {
              zipMap[androidRelPath + targetBundleFileName] = res.out;
              zipMap[iosRelPath + targetBundleFileName] = res.out;
            }

            pkgZipBytes = fflate.zipSync(zipMap, { level: 6 });
          }
        } catch (eZip) {
          console.warn('Tạo file zip định vị lỗi:', eZip);
        }

        // Danh sách các lựa chọn để hiển thị trong Modal 3 lựa chọn
        const file3105List = [];
        if (pkg3105BytesTH) {
          file3105List.push({
            label: '📱 Tải bản FFVN (.3105)',
            name: pkg3105FileNameTH,
            bytes: pkg3105BytesTH,
            isMax: false
          });
        }

        const zipList = [];
        if (pkgZipBytes) {
          zipList.push({
            label: '🗂️ Tải trọn bộ .ZIP (Android & iOS)',
            name: pkgZipFileName,
            bytes: pkgZipBytes
          });
        }

        const rawList = res.isMultiFile ? [
          {
            label: `📄 File 1: ${res.file1.label} (${res.file1.name})`,
            name: res.file1.name,
            bytes: res.file1.data
          },
          {
            label: `📄 File 2: ${res.file2.label} (${res.file2.name})`,
            name: res.file2.name,
            bytes: res.file2.data
          }
        ] : [
          {
            label: `📄 Tải file gốc (${targetBundleFileName})`,
            name: targetBundleFileName,
            bytes: res.out
          }
        ];

        const openAimDlModal = () => {
          try {
            if (typeof window.openModDownloadModal === 'function') {
              window.openModDownloadModal({
                title: '🎉 TẠO FILE MOD THÀNH CÔNG',
                subtitle: 'Đã tạo xong ' + esc(baseAimName) + '. Chọn 1 trong 3 định dạng bạn cần để tải về máy:',
                file3105List,
                zipList,
                rawList
              });
            }
          } catch (eModal) {
            console.warn('openAimDlModal err:', eModal);
          }
        };

        const downloadButtonsHtml = `
        <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:14px; max-width:480px; margin-left:auto; margin-right:auto;">
          <button id="btn-reopen-aim-modal" type="button" class="download-main" style="background:linear-gradient(135deg, #00f0ff 0%, #0284c7 100%); color:#020617; font-weight:800; box-shadow:0 0 25px rgba(0,240,255,0.45); border:none; padding:13px 20px; border-radius:12px; font-size:15px; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:8px;">
            📥 Mở bảng chọn 3 định dạng tải (.3105 · .ZIP · File gốc)
          </button>
          ${pkg3105BytesTH ? `
          <button id="dl3105_th" type="button" style="background:rgba(0,240,255,0.12); border:1.5px solid #00f0ff; color:#00f0ff; font-weight:750; padding:10px 10px; border-radius:10px; font-size:13px; cursor:pointer; width:100%;">
            📱 .3105 FFVN ${res.isMultiFile ? '(Tự cài cả 2 file 1 chạm)' : ''}
          </button>` : ''}
          ${pkgZipBytes ? `
          <button id="dl_zip" type="button" style="background:linear-gradient(135deg, rgba(16,185,129,0.2) 0%, rgba(5,150,105,0.25) 100%); border:1.5px solid #10b981; color:#34d399; font-weight:750; padding:11px 16px; border-radius:10px; font-size:13.5px; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;">
            🗂️ 2. Tải file .ZIP đầy đủ ${res.isMultiFile ? 'cả 2 file ' : ''}(Android &amp; iOS)
          </button>` : ''}
          ${res.isMultiFile ? `
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <button id="dl_raw_1" type="button" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.18); color:#cbd5e1; border-radius:10px; padding:10px 8px; font-size:12px; font-weight:600; cursor:pointer;">
              📄 File 1: ${esc(res.file1.label)}
            </button>
            <button id="dl_raw_2" type="button" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.18); color:#cbd5e1; border-radius:10px; padding:10px 8px; font-size:12px; font-weight:600; cursor:pointer;">
              📄 File 2: ${esc(res.file2.label)}
            </button>
          </div>` : `
          <button id="dl" type="button" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.18); color:#cbd5e1; border-radius:10px; padding:10px 14px; font-size:12.5px; font-weight:600; cursor:pointer;">
            📄 3. Tải file gốc (${esc(targetBundleFileName)}) cho Filza / Android
          </button>`}
        </div>`;

        const tab3105GuideHtml = pkg3105BytesTH
          ? `
          <!-- TAB 1: 3105 -->
          <div class="ios-tab-pane active" id="pane-3105">
            <ol>
              <li>Bấm nút tải: <b>.3105 FFVN</b> ở trên.</li>
              <li>Mở ứng dụng <b>3105</b> > chọn mục <b>Patch</b> > bấm dấu <b>+</b> > chọn <b>Nhập .3105</b> <i>(hoặc vào app Tệp, chạm vào file .3105 vừa tải > chọn Chia sẻ sang 3105)</i>.</li>
              <li>Bấm <b>Áp dụng bản chỉnh sửa</b>. Ứng dụng sẽ tự động ghi đè file mod vào đúng thư mục game Free Fire VN mà không cần máy tính!</li>
              <li>Mở game Free Fire VN và tận hưởng!</li>
            </ol>
          </div>` : '';

        // KHỐI HƯỚNG DẪN CÀI ĐẶT TRÊN IOS & ANDROID (CHUẨN THƯ MỤC CHO SÚNG & NHÂN VẬT)
        render('#out', `
      <div class="panel">
        <h2>🎉 Tệp đã tạo thành công!</h2>
        <p style="color:#00ff88; font-size:13px; margin-top:-6px; margin-bottom:12px;">Đã tối ưu chuẩn 100% cho <b>Free Fire VN</b> (iOS &amp; Android).</p>
        
        ${downloadButtonsHtml}

        <div class="ios-guide-box">
          <div class="ios-guide-title">
            <span>📋</span> Hướng dẫn cài đặt vào game
          </div>
        <div style="font-size:11.5px; color:#94a3b8; margin-top:4px; margin-bottom:8px; word-break:break-all;">
          ${res.isMultiFile
            ? `📄 File 1 iOS: <b style="color:#00f0ff;">${esc(res.file1.iosRelPath + res.file1.name)}</b><br>📄 File 2 iOS: <b style="color:#00f0ff;">${esc(res.file2.iosRelPath + res.file2.name)}</b>`
            : `📄 File đích iOS: <b style="color:#00f0ff;">${esc(iosRelPath + targetBundleFileName)}</b>`}
        </div>

        <div style="font-size:12px; color:#cbd5e1; margin-top:8px; margin-bottom:5px; font-weight:600;">📁 Đường dẫn thư mục dán file trên Android:</div>
        <div class="ios-path-bar">
          <code class="ios-path-code" id="androidPathCode">${res.isMultiFile ? res.file1.androidRelPath : androidRelPath}</code>
          <button type="button" class="ios-btn-copy" onclick="copyAndroidGamePath(this)">📋 Sao chép Android</button>
        </div>
        <div style="font-size:11.5px; color:#94a3b8; margin-top:4px; margin-bottom:8px; word-break:break-all;">
          ${res.isMultiFile
            ? `📄 File 1 Android: <b style="color:#00ff88;">${esc(res.file1.androidRelPath + res.file1.name)}</b><br>📄 File 2 Android: <b style="color:#00ff88;">${esc(res.file2.androidRelPath + res.file2.name)}</b>`
            : `📄 File đích Android: <b style="color:#00ff88;">${esc(androidRelPath + targetBundleFileName)}</b>`}
        </div>

        <div style="margin:12px 0 14px; padding:10px 14px; background:rgba(255,107,129,0.14); border:1px solid rgba(255,107,129,0.45); border-radius:10px; color:#ff94a2; font-size:12px; line-height:1.5;">
          ⚠️ <b>LƯU Ý CỰC KỲ QUAN TRỌNG:</b> Sau khi dán file xong, bắt buộc phải <b>vuốt tắt hoàn toàn đa nhiệm game Free Fire</b> (đóng hẳn game đang chạy ngầm) rồi mới mở lại game thì hiệu ứng mod mới hiển thị!
        </div>

        <div class="ios-tabs-nav">
          <button type="button" class="ios-tab-btn active" data-tab="3105" onclick="switchIosGuideTab('3105')">📱 iOS · App 3105</button>
          <button type="button" class="ios-tab-btn" data-tab="filza" onclick="switchIosGuideTab('filza')">⚡ iOS · Filza</button>
          <button type="button" class="ios-tab-btn" data-tab="files" onclick="switchIosGuideTab('files')">📂 iOS · Tệp (Files)</button>
          <button type="button" class="ios-tab-btn" data-tab="android" onclick="switchIosGuideTab('android')">🤖 Android · ZArchiver</button>
        </div>

          <div class="ios-tabs-header">
            ${pkg3105BytesTH ? '<button type="button" class="ios-tab-btn active" data-tab="3105" onclick="switchIosGuideTab(\'3105\')">📱 App 3105 (Khuyên dùng iOS)</button>' : ''}
            <button type="button" class="ios-tab-btn ${!pkg3105BytesTH ? 'active' : ''}" data-tab="ios" onclick="switchIosGuideTab(\'ios\')">🍎 iOS (Filza / Tệp)</button>
            <button type="button" class="ios-tab-btn" data-tab="adr" onclick="switchIosGuideTab(\'adr\')">🤖 Android (ZArchiver)</button>
          </div>

          ${tab3105GuideHtml}

          <!-- TAB 2: IOS THỦ CÔNG -->
          <div class="ios-tab-pane ${!pkg3105BytesTH ? 'active' : ''}" id="pane-ios">
            <ol>
              <li>Tải file <b>.ZIP</b> hoặc <b>File gốc</b> ở trên về máy.</li>
              <li>Mở Filza (hoặc app Tệp) sao chép file <code>${targetBundleFileName}</code>.</li>
              <li>Dán đè vào đường dẫn:</li>
            </ol>
            <div class="ios-path-bar">
              <code class="ios-path-code" id="iosPathCode">${iosRelPath}</code>
              <button type="button" class="ios-btn-copy" onclick="copyIosGamePath(this)">📋 Sao chép</button>
            </div>
          </div>

          <!-- TAB 3: ANDROID -->
          <div class="ios-tab-pane" id="pane-adr">
            <ol>
              <li>Dùng ZArchiver giải nén file <b>.ZIP</b> (hoặc dùng file gốc).</li>
              <li>Dán vào đường dẫn game:</li>
            </ol>
            <div class="ios-path-bar">
              <code class="ios-path-code" id="androidPathCode">${androidRelPath}</code>
              <button type="button" class="ios-btn-copy" onclick="copyAndroidGamePath(this)">📋 Sao chép Android</button>
            </div>
          </div>
        </div>

        <!-- TAB 4: ANDROID -->
        <div class="ios-tab-pane" id="pane-android">
          <ol>
            <li>Bấm <b>Tải file gốc</b> về máy (tên: <code>${esc(targetBundleFileName)}</code>).</li>
            <li>Mở ứng dụng <b>ZArchiver</b> > vào thư mục <b>Download</b> > nhấn giữ file vừa tải chọn <b>Sao chép (Copy)</b> hoặc <b>Cắt (Cut)</b>.</li>
            <li>Truy cập vào đúng thư mục game: <code>${androidRelPath}</code> (hoặc Free Fire MAX: <code>${androidMaxRelPath}</code>).</li>
            <li>Bấm biểu tượng Dán ở góc dưới > tick <b>Áp dụng cho tất cả các tệp</b> > bấm <b>Ghi đè (Replace)</b>.</li>
            <li><b>Vuốt tắt hoàn toàn đa nhiệm game</b> rồi mở lại Free Fire để trải nghiệm!</li>
          </ol>
        </div>

        <div class="continue-wrap"><button id="continueCreate" class="continue-small" type="button">＋ Tạo file khác</button></div>
      </div>`);
        if (outEl) outEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

        if (outEl) outEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

        // Mở ngay modal 3 lựa chọn sau khi tạo xong
        try { openAimDlModal(); } catch (eOpen) { console.warn('openAimDlModal auto err:', eOpen); }

        const triggerDl = (bytes, fname, mime = 'application/octet-stream') => {
          if (typeof window.triggerDownloadBlob === 'function') {
            window.triggerDownloadBlob(bytes, fname, mime);
          } else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.saveFile) {
            const CHUNK = 65536;
            const parts = [];
            for (let i = 0; i < bytes.length; i += CHUNK)
              parts.push(String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CHUNK, bytes.length))));
            window.webkit.messageHandlers.saveFile.postMessage({ name: fname, b64: btoa(parts.join('')) });
          } else {
            const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
            const a = document.createElement('a');
            a.href = url; a.download = fname;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
          }
        };

        const btnReopenAim = document.getElementById('btn-reopen-aim-modal');
        if (btnReopenAim) btnReopenAim.onclick = openAimDlModal;

        if ($('#dl3105_th') && pkg3105BytesTH) {
          window._lastPkgTH = pkg3105BytesTH;
          window._lastPkgNameTH = pkg3105FileNameTH;
          $('#dl3105_th').onclick = () => triggerDl(pkg3105BytesTH, pkg3105FileNameTH);
        }
        if ($('#dl_zip') && pkgZipBytes) {
          $('#dl_zip').onclick = () => triggerDl(pkgZipBytes, pkgZipFileName, 'application/zip');
        }

        if (res.isMultiFile) {
          const dl1 = $('#dl_raw_1');
          const dl2 = $('#dl_raw_2');
          if (dl1) dl1.onclick = () => triggerDl(res.file1.data, res.file1.name);
          if (dl2) dl2.onclick = () => triggerDl(res.file2.data, res.file2.name);
        } else {
          const dl = $('#dl');
          if (dl) dl.onclick = () => triggerDl(res.out, targetBundleFileName);
        }
        $('#continueCreate').onclick = () => {
          $('#file').value = '';
          $('#out').innerHTML = '';
          $('#info').innerHTML = '';
          $('#drop').classList.remove('has');
          $('#dropText').innerHTML = '<b>Chọn tệp để bắt đầu</b><span>File hỗ trợ: <code>assetindexer</code> · <code>shaders</code> · <code>optionalavatarres_commonab_shader</code></span>';
          $('#go').disabled = false;
          applyKind(null);
          for (const id of ['advBox', 'colBox', 'holoBox']) $('#' + id).classList.add('off');
          FILE = null; ORIG = null; BUN = null; KIND = null; DET = null;
          window.scrollTo({ top: 0, behavior: 'smooth' });
          $('#file').click();
        };
      } catch (errPost) {
        console.error('Lỗi khi hoàn tất file:', errPost);
        render('#out', `
        <div class="panel">
          <h2>🎉 Tệp đã tạo thành công!</h2>
          <p style="color:#00ff88; font-size:13px; margin-top:-6px; margin-bottom:12px;">File mod đã được tạo thành công cho Free Fire VN.</p>
          <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:14px; max-width:480px; margin-left:auto; margin-right:auto;">
            <button id="dl_fallback" type="button" class="download-main" style="background:linear-gradient(135deg, #00f0ff 0%, #0284c7 100%); color:#020617; font-weight:800; border:none; padding:13px 20px; border-radius:12px; font-size:15px; cursor:pointer;">
              📄 Tải file mod
            </button>
          </div>
          <div class="continue-wrap"><button id="continueCreateFb" class="continue-small" type="button" onclick="location.reload()">＋ Tạo file khác</button></div>
        </div>`);
        const dlFb = document.getElementById('dl_fallback');
        if (dlFb) dlFb.onclick = () => {
          const blob = new Blob([res.out], { type: 'application/octet-stream' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = url; a.download = 'assetindexer.U6Zffc4YIR3DslNj3cXvYGAqz58~3D';
          document.body.appendChild(a); a.click(); a.remove();
        };
      } finally {
        btn.disabled = false;
        btn.innerHTML = originalHtml;
      }
    };

    /* Chọn preset và tự động chuyển ngay sang file gốc tương ứng 0ms */
    function activatePreset(val, shouldScroll = true) {
      const inp = document.querySelector(`input[name="p"][value="${val}"]`);
      if (inp) inp.checked = true;

      const info = PRESET_BUNDLE_MAP[val] || PRESET_BUNDLE_MAP['3'];
      let targetType = info.type;
      if (targetType && targetType.startsWith('combo_')) {
        targetType = 'uma';
      }
      if (KIND !== targetType) {
        // Chuyển sang đúng file gốc của preset đó
        loadServerFile(targetType, false, shouldScroll);
      } else {
        syncPanels();
        updatePresetNotice();
        if (shouldScroll) {
          setTimeout(() => {
            const box = document.getElementById(info.boxId);
            if (box) {
              box.scrollIntoView({ behavior: 'smooth', block: 'center' });
              box.classList.remove('panel-pulse-highlight');
              void box.offsetWidth;
              box.classList.add('panel-pulse-highlight');
            }
          }, 30);
        }
      }
      if (window.updateModskinButtonPrices) {
        try { window.updateModskinButtonPrices(); } catch (e) { }
      }
    }
    window._realActivatePreset = activatePreset;
    window.activatePreset = activatePreset;
    if (window._pendingPreset) {
      const p = window._pendingPreset;
      window._pendingPreset = null;
      activatePreset(p.val, p.shouldScroll);
    }

    for (const el of document.querySelectorAll('.pre')) {
      el.addEventListener('click', (e) => {
        const inp = el.querySelector('input');
        if (inp) {
          activatePreset(inp.value, true);
        }
      });
    }

    document.querySelectorAll('input[name="p"]').forEach(inp => {
      inp.addEventListener('change', () => {
        activatePreset(inp.value, true);
      });
      inp.addEventListener('click', (e) => {
        e.stopPropagation();
        activatePreset(inp.value, true);
      });
    });

    /* Khởi tạo: Giữ nút Tạo file LUÔN bấm được, đồng bộ hiển thị panel theo preset đang chọn (mặc định Preset 3 Vũ khí) */
    if ($('#go')) $('#go').disabled = false;
    const checkedRadio = document.querySelector('input[name=p]:checked');
    if (!checkedRadio) {
      const p3 = document.querySelector('input[name=p][value="3"]') || document.querySelector('input[name=p]');
      if (p3) p3.checked = true;
    }
    syncPanels();

    // Lắng nghe bấm vào tiêu đề của bất kỳ khung nào để tự động kích hoạt preset tương ứng
    ['aimBox', 'aimCoBox', 'canCheckR8Box', 'advBox', 'colBox', 'holoBox', 'antenaBox'].forEach(boxId => {
      const box = $('#' + boxId);
      const pMap = { aimBox: '1', advBox: '2', colBox: '3', holoBox: '4', antenaBox: '5', aimCoBox: '10', canCheckR8Box: '11' };
      if (box) {
        box.querySelector('summary')?.addEventListener('click', () => {
          const targetVal = pMap[boxId];
          activatePreset(targetVal, false);
        });
      }
    });

    /* bộ chọn màu: đồng bộ hai chiều giữa ô màu và ô mã hex */
    for (const [c, t] of [['cXray', 'tXray'], ['cLine', 'tLine'], ['cDim', 'tDim'],
    ['cTint', 'tTint'], ['cRim', 'tRim'], ['cScan', 'tScan']]) {
      const cel = $('#' + c), tel = $('#' + t);
      if (cel && tel) {
        cel.addEventListener('input', () => {
          tel.value = cel.value.toUpperCase();
          tel.classList.remove('bad');
        });
        tel.addEventListener('input', () => {
          const v = hex2rgb(tel.value);
          tel.classList.toggle('bad', !v);
          if (v) cel.value = rgb2hex(v).toLowerCase();
        });
      }
    }
    if ($('#rWidth') && $('#wVal')) {
      $('#rWidth').addEventListener('input', e => { $('#wVal').textContent = (+e.target.value).toFixed(1); });
    }
    if ($('#rAlpha') && $('#aVal')) {
      $('#rAlpha').addEventListener('input', e => { $('#aVal').textContent = (+e.target.value).toFixed(2); });
    }
    for (const [r, out] of [['rTintA', 'tintAVal'], ['rRimA', 'rimAVal'], ['rScanA', 'scanAVal']]) {
      const rel = $('#' + r), oel = $('#' + out);
      if (rel && oel) {
        rel.addEventListener('input', e => { oel.textContent = (+e.target.value).toFixed(2); });
      }
    }

    /* drag & drop và chọn tệp tin từ máy */
    const input = $('#file');
    if (input) {
      input.onchange = async function () {
        const f = this.files && this.files[0];
        if (!f) return;
        await load(f);
        setTimeout(() => { try { input.value = ''; } catch (e) { } }, 600);
      };
    }
    if (drop) {
      drop.onclick = e => {
        if (e.target !== input && input) {
          input.click();
        }
      };
      ['dragenter', 'dragover'].forEach(ev =>
        drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev =>
        drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
      drop.addEventListener('drop', async e => {
        e.preventDefault();
        drop.classList.remove('over');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) await load(f);
      });
    }

    /* ═══════════ TÍCH HỢP 3 FILE GỐC CÓ SẴN TRÊN MÁY CHỦ ═══════════ */
    const UMA_RAW_B64 = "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YW5nZW50cwBTdWJNZXNoVHJpYW5nbGVzAHN1Ym1lc2hlcwB0cmlhbmdsZXMAdHJpYW5nbGVzTGlzdABVTUFUcmFuc2Zvcm0AdW1hQm9uZXMAcG9zaXRpb24Acm90YXRpb24Ac2NhbGUAbmFtZQBoYXNoAHBhcmVudAB1bWFCb25lQ291bnQAcm9vdEJvbmVIYXNoAGJvbmVOYW1lSGFzaGVzAHN1Yk1lc2hDb3VudAB2ZXJ0ZXhDb3VudABSb290Qm9uZU5hbWUAb3B0aW1pemVkAG9wdGltaXplZHV2AE9wdGltaXplZEJvbmVXZWlnaHQAb3B0aW1pemVkQm9uZVdlaWdodHMAYm9uZUluZGV4AHdlaWdodDAxAHdlaWdodDIzAE9wdGltaXplZEJvbmVXZWlnaHRWMgBvcHRpbWl6ZWRCb25lV2VpZ2h0c1YyAHdlaWdodABvcHRpbWl6ZWRUYW5nZW50cwBvcHRpbWl6ZWROb3JtYWxzAG9wdGltaXplZHV2MgBvcHRpbWl6ZWRWZXJ0QXJyYXkAb3B0aW1pemVkTm9ybWFsQXJyYXkAb3B0aW1pemVkVVZBcnJheQBvcHRpbWl6ZWRCb25lV2VpZ2h0QXJyYXkAU3ViTWVzaFRyaWFuZ2xlc05ldwBvcHRpbWl6ZWRTdWJNZXNoQXJyYXkAdHJpYW5nbGVzQXJyYXkAb3B0aW1pemVkQ29tcHJlc3NOb3JtYWxBcnJheQBvcHRpbWl6ZWRDb21wcmVzc1RhbmdlbnRBcnJheQBvcHRpbWl6ZWRDb21wcmVzc1RhbmdlbnRBcnJheVcAb3B0aW1pemVkM1BCb25lV2VpZ2h0QXJyYXkAZXh0cmFCaW5kUG9zZXMAZXh0cmFCb25lTmFtZUhhc2hlcwBleHRyYUJvbmVzAGlzTWFsZQBzbG90R3JvdXAAAAAAAHIAAAAAAwBn7OJ6Pb+6y7gx4CE4q3w0t8cKHhrbI+q+J5phHOsmzi4AAACvAAAAAQAAAAcBAIA3AACA/////wAAAAAAgAAAAAAAAAAAAAABAAEANAIAgHYBAIAMAAAAAQAAAEEAAAAAAAAAAAAAAAEAAgDeAACAAAAAAAQAAAACAAAAQQAAAAAAAAAAAAAAAQACAC4DAIAJAAAACAAAAAMAAABBAAAAAAAAAAAAAAABAAEAoAMAgF0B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BwAAAAEAgAAAAAAAAAAAAAEAAQBIAwCAqwEAgP////8IAAAAAYAIAAAAAAAAAAAAAQACATEAAIAxAACA/////wkAAAABQAgAAAAAAAAAAAABAAMA3gAAgBsDAIAEAAAACgAAAAEACAAAAAAAAAAAAAEAAwBRAACAagAAgAEAAAALAAAAAQAIAAAAAAAAAAAAAQABAEgDAIASAAAA/////wwAAAAAgAAAAAAAAAAAAAABAAIBMQAAgDEAAID/////DQAAAAFAAAAAAAAAAAAAAAEAAwDeAACAGwMAgAQAAAAOAAAAAQAAAAAAAAAAAAAAAQADAFEAAIBqAACAAQAAAA8AAAABAAAAAAAAAAAAAAABAAEA1QMAgB8AAAD/////EAAAAACAAAAAAAAAAAAAAAEAAgExAACAMQAAgP////8RAAAAAMAAAAAAAAAAAAAAAQADAN4AAIAbAwCABAAAABIAAAAAAAAAAAAAAAAAAAABAAMASAMAgGoAAID/////EwAAAACAAAAAAAAAAAAAAAEABAExAACAMQAAgP////8UAAAAAUAAAAAAAAAAAAAAAQAFAN4AAIAbAwCABAAAABUAAAABAAAAAAAAAAAAAAABAAUAUQAAgGoAAIABAAAAFgAAAAEAAAAAAAAAAAAAAAEAAQBIAwCALwAAAP////8XAAAAAIAAAAAAAAAAAAAAAQACATEAAIAxAACA/////xgAAAABQAAAAAAAAAAAAAABAAMA3gAAgBsDAIAEAAAAGQAAAAEAAAAAAAAAAAAAAAEAAwBRAACAagAAgAEAAAAaAAAAAQAAAAAAAAAAAAAAAQABANUDAIA8AAAA/////xsAAAAAgAAAAAAAAAAAAAABAAIBMQAAgDEAAID/////HAAAAADAAAAAAAAAAAAAAAEAAwDeAACAGwMAgAQAAAAdAAAAAAAAAAAAAAAAAAAAAQADAEgDAIBqAACA/////x4AAAAAgAAAAAAAAAAAAAABAAQBMQAAgDEAAID/////HwAAAAFAAAAAAAAAAAAAAAEABQDeAACAGwMAgAQAAAAgAAAAAQAAAAAAAAAAAAAAAQAFAFEAAIBqAACAAQAAACEAAAABAAAAAAAAAAAAAAABAAEA1QMAgEIAAAD/////IgAAAACAAAAAAAAAAAAAAAEAAgExAACAMQAAgP////8jAAAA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OAAAAEFzc2V0cy9BcnRzL0F2YXRhckFzc2V0cy9OZXdNYWxlL1JhY2VCYXNlL0Jhc2VNYWxlLmFzc2V0AAAAAAIAAAAKAAAAQmFzZU1hbGVfTgAAAAAAAJlgj8usO6ceOgAAAEFzc2V0cy9BcnRzL0F2YXRhckFzc2V0cy9OZXdNYWxlL1JhY2VCYXNlL0Jhc2VNYWxlX04uYXNzZXQAAAAAAAADAAAAEAAAAEZlbWFsZUJhc2VSZWNpcGUAAAAAO48kK2vZcXRNAAAAQXNzZXRzL0FydHMvQXZhdGFyQXNzZXRzL05ld0ZlbWFsZS9SYWNlQmFzZS9CYXNlUmVjaXBlL0ZlbWFsZUJhc2VSZWNpcGUuYXNzZXQAAAAAAAAAAwAAABIAAABGZW1hbGVCYXNlUmVjaXBlX04AAAAAAAC/7uX7MDiVl1UAAABBc3NldHMvQXJ0cy9BdmF0YXJBc3NldHMvTmV3RmVtYWxlL1JhY2VCYXNlL0Jhc2VSZWNpcGVOb3JtYWwvRmVtYWxlQmFzZVJlY2lwZV9OLmFzc2V0AAAAAAAAAAMAAAAOAAAATWFsZUJhc2VSZWNpcGUAAAAAAACHr5WvXnpp2UkAAABBc3NldHMvQXJ0cy9BdmF0YXJBc3NldHMvTmV3TWFsZS9SYWNlQmFzZS9CYXNlUmVjaXBlL01hbGVCYXNlUmVjaXBlLmFzc2V0AAAAAAAAAAMAAAAQAAAATWFsZUJhc2VSZWNpcGVfTgAAAAD/gW+y97iUlFEAAABBc3NldHMvQXJ0cy9BdmF0YXJBc3NldHMvTmV3TWFsZS9SYWNlQmFzZS9CYXNlUmVjaXBlTm9ybWFsL01hbGVCYXNlUmVjaXBlX04uYXNzZXQAAAAAAAAA3cawBdb9zoAAAAAARAI5xzFgMyUAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAACwMxsA35f1RIAAABNYWxlQmFzZVJlY2lwZV9tYXgAAAAAAAAAAAAABAAAAE5vbmUAAAAAAAAAAAAAAAAIAAAAQmFzZU1hbGUIAAAAEQAAAEJhc2VfbWFsZV9DaGVzdF8xAAAAZAAAAP////8BAAAAFgAAAEJhc2VfbWFsZV9ib2R5X092ZXJsYXkAAA8AAABCYXNlX21hbGVfQ2hlc3QAZAAAAP////8AAAAAHAAAAG1hbGVfY29zX3RvcF9uZXdfbWF4X092ZXJsYXkOAAAAQmFzZV9tYWxlX0ZlZXQAAGQAAAD/////AAAAAB0AAABtYWxlX2Nvc19zaG9lX25ld19tYXhfT3ZlcmxheQAAAA4AAABCYXNlX21hbGVfSGVhZAAAZAAAAP////8BAAAAHQAAAG1hbGVfY29zX25vMV9oZWFkXzAwMV9PdmVybGF5AAAADgAAAEJhc2VfbWFsZV9IYWlyAABkAAAA/////wAAAAAdAAAAbWFsZV9jb3Nfbm8xX2hhaXJfMDAxX092ZXJsYXkAAAANAAAAQmFzZV9tYWxlX0xlZwAAAGQAAAD/////AAAAAB8AAABtYWxlX2Nvc19ib3R0b21fbmV3X21heF9PdmVybGF5AA8AAABCYXNlX21hbGVfTGVnXzEAZAAAAAAAAAAAAAAAAAAAABwAAABIZWFkX0hhaXJfQmFzZV9BZGRpdGl2ZV9TbG90ZAAAAP////8AAAAAJgAAAE1hbGVfSGFpcnJvb3RfU2NfQnJhemlsU29sZGllcl9PdmVybGF5AAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAACwMxsA35f1RAAAABNYWxlQmFzZVJlY2lwZV9OAAAAAAAAAAAEAAAATm9uZQAAAAAAAAAAAAAAAAoAAABCYXNlTWFsZV9OAAAIAAAAEwAAAEJhc2VfbWFsZV9DaGVzdF9OXzEAZAAAAP////8BAAAAGAAAAEJhc2VfbWFsZV9ib2R5X092ZXJsYXlfThEAAABCYXNlX21hbGVfQ2hlc3RfTgAAAGQAAAD/////AAAAABoAAABtYWxlX3RvcF9jb3NfbmV3X092ZXJsYXlfTgAAEAAAAEJhc2VfbWFsZV9GZWV0X05kAAAA/////wAAAAAaAAAAbWFsZV9zaG9lX2Nvc19uZXdfT3ZybGF5X04AABAAAABCYXNlX21hbGVfSGFpcl9OZAAAAP////8AAAAAHwAAAG1hbGVfY29zX25vMV9oYWlyXzAwMV9PdmVybGF5X04AEAAAAEJhc2VfbWFsZV9IZWFkX05kAAAA/////wEAAAAfAAAAbWFsZV9jb3Nfbm8xX2hlYWRfMDAxX092ZXJsYXlfTgAPAAAAQmFzZV9tYWxlX0xlZ19OAGQAAAD/////AAAAAB0AAABtYWxlX2JvdHRvbV9jb3NfbmV3X092ZXJsYXlfTgAAABEAAABCYXNlX21hbGVfTGVnX05fMQAAAGQAAAAAAAAAAAAAAAAAAAAcAAAASGVhZF9IYWlyX0Jhc2VfQWRkaXRpdmVfU2xvdGQAAAD/////AAAAACYAAABNYWxlX0hhaXJyb290X1NjX0JyYXppbFNvbGRpZXJfT3ZlcmxheQAAAAAAAAAAAAAAAAAAAQAAAAAAAAACwMxsA35f1RIAAABGZW1hbGVCYXNlUmVjaXBlX04AAAAAAAAAAAAABAAAAE5vbmUAAAAAAAAAAAAAAAAMAAAAQmFzZUZlbWFsZV9OCAAAABMAAABCYXNlX2ZlbWFsZV9DaGVzdF9OAGQAAAD/////AAAAABwAAABmZW1hbGVfdG9wX2Nvc19uZXdfT3ZlcmxheV9OFQAAAEJhc2VfZmVtYWxlX0NoZXN0X05fMQAAAGQAAAD/////AQAAABUAAABmZW1hbGVfYm9keV9PdmVybGF5X04AAAARAAAAQmFzZV9mZW1hbGVfTGVnX04AAABkAAAA/////wAAAAAfAAAAZmVtYWxlX2JvdHRvbV9jb3NfbmV3X092ZXJsYXlfTgATAAAAQmFzZV9mZW1hbGVfTGVnX05fMQBkAAAAAQAAAAAAAAAAAAAAGAAAAEJhc2VfbG9iYnlfRmVtYWxlX0hlYWRfTmQAAAD/////AQAAABgAAABmZW1hbGVfaGVhZDAwMV9PdmVybGF5X04YAAAAQmFzZV9sb2JieV9GZW1hbGVfSGFpcl9OZAAAAP////8AAAAAGQAAAGZlbWFsZV9oYWlyXzAwMV9PdmVybGF5X04AAAASAAAAQmFzZV9mZW1hbGVfRmVldF9OAABkAAAA/////wAAAAAdAAAAZmVtYWxlX3Nob2VfY29zX25ld19PdmVybGF5X04AAAAcAAAASGVhZF9IYWlyX0Jhc2VfQWRkaXRpdmVfU2xvdGQAAAD/////AAAAACAAAABGZW1hbGVfSGFpcnJvb3RfU2NfQWdlbnRfT3ZlcmxheQAAAAAAAAAAAAAAAAEAAAAAAAAAAsDMbAN+X9UWAAAARmVtYWxlQmFzZVJlY2lwZV9tYXhfTgAAAAAAAAAAAAAEAAAATm9uZQAAAAAAAAAAAAAAAAwAAABCYXNlRmVtYWxlX04IAAAAEwAAAEJhc2VfZmVtYWxlX0NoZXN0X04AZAAAAP////8AAAAAIAAAAGZlbWFsZV9jb3NfdG9wX25ld19tYXhfT3ZlcmxheV9OFQAAAEJhc2VfZmVtYWxlX0NoZXN0X05fMQAAAGQAAAD/////AQAAABUAAABmZW1hbGVfYm9keV9PdmVybGF5X04AAAARAAAAQmFzZV9mZW1hbGVfTGVnX04AAABkAAAA/////wAAAAAjAAAAZmVtYWxlX2Nvc19ib3R0b21fbmV3X21heF9PdmVybGF5X04AEwAAAEJhc2VfZmVtYWxlX0xlZ19OXzEAZAAAAAEAAAAAAAAAAAAAABgAAABCYXNlX2xvYmJ5X0ZlbWFsZV9IZWFkX05kAAAA/////wEAAAAYAAAAZmVtYWxlX2hlYWQwMDFfT3ZlcmxheV9OGAAAAEJhc2VfbG9iYnlfRmVtYWxlX0hhaXJfTmQAAAD/////AAAAABkAAABmZW1hbGVfaGFpcl8wMDFfT3ZlcmxheV9OAAAAEgAAAEJhc2VfZmVtYWxlX0ZlZXRfTgAAZAAAAP////8AAAAAIQAAAGZlbWFsZV9jb3Nfc2hvZV9uZXdfbWF4X092ZXJsYXlfTgAAABwAAABIZWFkX0hhaXJfQmFzZV9BZGRpdGl2ZV9TbG90ZAAAAP////8AAAAAIAAAAEZlbWFsZV9IYWlycm9vdF9TY19BZ2VudF9PdmVybGF5AAAAAAAAAAAAAAAAAQAAAAAAAACLRLEmRDI8ZA8AAABCYXNlX01hbGVfVFBvc2UAJAAAAAAAAAAAAAAAzcxMPQAAAADNzEw9AAAAPwAAAD8AAAA/AAAAPwAAAAAAAAAAAAAAAAEAAAAAAAAAieodR77N/4UMAAAAQmFzZUZlbWFsZV9OAAAAAAHG4J+2UDypAAAAAA8AAAAEAAAATm9uZQUAAABIYW5kcwAAAAQAAABIZWFkBAAAAEZlZXQEAAAATGVncwUAAABDaGVzdAAAAAYAAABIZWxtZXQAAAcAAABCYWdQYWNrAAQAAABWZXN0BwAAAExlZ1BhY2sADAAAAFBhcmFjaHV0ZUJhZwQAAABIYWlyAwAAAFNldAAEAAAARmFjZQwAAABIZWFkQWRkaXRpdmUAAAAAAQAAAAoAAABCYXNlRmVtYWxlAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAAAEJhc2VGZW1hbGVfTgAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAQAAAgD4AAEhCAAAAAAAAAAAAAAAAAQAAAAAAAAACwMxsA35f1Q4AAABNYWxlQmFzZVJlY2lwZQAAAAAAAAAAAAAEAAAATm9uZQAAAAAAAAAAAAAAAAgAAABCYXNlTWFsZQgAAAARAAAAQmFzZV9tYWxlX0NoZXN0XzEAAABkAAAA/////wEAAAAWAAAAQmFzZV9tYWxlX2JvZHlfT3ZlcmxheQAADwAAAEJhc2VfbWFsZV9DaGVzdABkAAAA/////wAAAAAYAAAAbWFsZV90b3BfY29zX25ld19PdmVybGF5DgAAAEJhc2VfbWFsZV9GZWV0AABkAAAA/////wAAAAAYAAAAbWFsZV9zaG9lX2Nvc19uZXdfT3ZybGF5DgAAAEJhc2VfbWFsZV9IZWFkAABkAAAA/////wEAAAAdAAAAbWFsZV9jb3Nfbm8xX2hlYWRfMDAxX092ZXJsYXkAAAAOAAAAQmFzZV9tYWxlX0hhaXIAAGQAAAD/////AAAAAB0AAABtYWxlX2Nvc19ubzFfaGFpcl8wMDFfT3ZlcmxheQAAAA0AAABCYXNlX21hbGVfTGVnAAAAZAAAAP////8AAAAAGwAAAG1hbGVfYm90dG9tX2Nvc19uZXdfT3ZlcmxheQAPAAAAQmFzZV9tYWxlX0xlZ18xAGQAAAAAAAAAAAAAAAAAAAAcAAAASGVhZF9IYWlyX0Jhc2VfQWRkaXRpdmVfU2xvdGQAAAD/////AAAAACYAAABNYWxlX0hhaXJyb290X1NjX0JyYXppbFNvbGRpZXJfT3ZlcmxheQAAAAAAAAAAAAAAAAAAAQAAAAAAAACJ6h1Hvs3/hQgAAABCYXNlTWFsZQAAAABhcm4AxZexiwABAAAPAAAABAAAAE5vbmUFAAAASGFuZHMAAAAEAAAASGVhZAQAAABGZWV0BAAAAExlZ3MFAAAAQ2hlc3QAAAAGAAAASGVsbWV0AAAHAAAAQmFnUGFjawAEAAAAVmVzdAcAAABMZWdQYWNrAAwAAABQYXJhY2h1dGVCYWcEAAAASGFpcgMAAABTZXQABAAAAEZhY2UMAAAASGVhZEFkZGl0aXZlDgAAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAQmFzZU1hbGUAAAAATKliEY/rl6oBAAAAAAAAAAAAAEAAAIA+AABIQgAAAAAAAAAAAAAAAAEAAAAAAAAAieodR77N/4UKAAAAQmFzZUZlbWFsZQAAAAAAAFiJ7bz9uNkVAAEAAA8AAAAEAAAATm9uZQUAAABIYW5kcwAAAAQAAABIZWFkBAAAAEZlZXQEAAAATGVncwUAAABDaGVzdAAAAAYAAABIZWxtZXQAAAcAAABCYWdQYWNrAAQAAABWZXN0BwAAAExlZ1BhY2sADAAAAFBhcmFjaHV0ZUJhZwQAAABIYWlyAwAAAFNldAAEAAAARmFjZQwAAABIZWFkQWRkaXRpdmUOAAAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAoAAABCYXNlRmVtYWxlAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAEAAAIA+AABIQhMAAABhdmF0YXIvYXNzZXRpbmRleGVyABcAAAAAAAAA3cawBdb9zoAAAAAAtomn/DDmNIIAAAAAieodR77N/4UAAAAAYXJuAMWXsYsAAAAA/4Fvsve4lJQAAAAAv+7l+zA4lZcAAAAAAcbgn7ZQPKkAAAAATKliEY/rl6oAAAAA2kiZXZUHEcMAAAAAAsDMbAN+X9UAAAAAh6+Vr156adkAAAAAlqgjaWB9pewAAAAA+zXw9DJCye0AAAAANHLgrtorNAEAAAAA6nUbCG3Z0Q4AAAAAWIntvP242RUAAAAAmWCPy6w7px4AAAAARAI5xzFgMyUAAAAAyJOuDfMFnUkAAAAAhkAJP3beT0wAAAAA9lwMyey28FEAAAAAi0SxJkQyPGQAAAAAO48kK2vZcXQBAAAAKwAAAGFzc2V0cy9yZXNvdXJjZXMvYXZhdGFyL2Fzc2V0aW5kZXhlci5wcmVmYWIAAAAAABcAAAAAAAAA6nUbCG3Z0Q4AAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAATAAAAYXZhdGFyL2Fzc2V0aW5kZXhlcgAAAAAAAAAAAAAAAAAHAAAAAAAAAAAAAAACAAAAAAAAAIZACT923k9MAAAAALaJp/ww5jSCAAAAAAwAAABBc3NldEluZGV4ZXIAAAEAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAsDMbAN+X9UUAAAARmVtYWxlQmFzZVJlY2lwZV9tYXgAAAAAAAAAAAQAAABOb25lAAAAAAAAAAAAAAAACgAAAEJhc2VGZW1hbGUAAAgAAAAQAAAAQmFzZV9GZW1hbGVfSGFpcmQAAAD/////AAAAABcAAABmZW1hbGVfaGFpcl8wMDFfT3ZlcmxheQAXAAAAQmFzZV9GZW1hbGVfSGVhZF9pbmdhbWUAZAAAAP////8BAAAAFgAAAGZlbWFsZV9oZWFkMDAxX092ZXJsYXkAABAAAABCYXNlX2ZlbWFsZV9GZWV0ZAAAAP////8AAAAAHwAAAGZlbWFsZV9jb3Nfc2hvZV9uZXdfbWF4X092ZXJsYXkADwAAAEJhc2VfZmVtYWxlX0xlZwBkAAAA/////wAAAAAhAAAAZmVtYWxlX2Nvc19ib3R0b21fbmV3X21heF9PdmVybGF5AAAAEQAAAEJhc2VfZmVtYWxlX0NoZXN0AAAAZAAAAP////8AAAAAHgAAAGZlbWFsZV9jb3NfdG9wX25ld19tYXhfT3ZlcmxheQAAEwAAAEJhc2VfZmVtYWxlX0NoZXN0XzEAZAAAAP////8BAAAAEwAAAGZlbWFsZV9ib2R5X092ZXJsYXkAEQAAAEJhc2VfZmVtYWxlX0xlZ18xAAAAZAAAAAUAAAAAAAAAAAAAABwAAABIZWFkX0hhaXJfQmFzZV9BZGRpdGl2ZV9TbG90ZAAAAP////8AAAAAIAAAAEZlbWFsZV9IYWlycm9vdF9TY19BZ2VudF9PdmVybGF5AAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAieodR77N/4UKAAAAQmFzZU1hbGVfTgAAAAAAAPZcDMnstvBRAAAAAA8AAAAEAAAATm9uZQUAAABIYW5kcwAAAAQAAABIZWFkBAAAAEZlZXQEAAAATGVncwUAAABDaGVzdAAAAAYAAABIZWxtZXQAAAcAAABCYWdQYWNrAAQAAABWZXN0BwAAAExlZ1BhY2sADAAAAFBhcmFjaHV0ZUJhZwQAAABIYWlyAwAAAFNldAAEAAAARmFjZQwAAABIZWFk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ZHlfT3ZlcmxheV9OEQAAAEJhc2VfbWFsZV9DaGVzdF9OAAAAZAAAAP////8AAAAAHgAAAG1hbGVfY29zX3RvcF9uZXdfbWF4X092ZXJsYXlfTgAAEAAAAEJhc2VfbWFsZV9GZWV0X05kAAAA/////wAAAAAfAAAAbWFsZV9jb3Nfc2hvZV9uZXdfbWF4X092ZXJsYXlfTgAQAAAAQmFzZV9tYWxlX0hhaXJfTmQAAAD/////AAAAAB8AAABtYWxlX2Nvc19ubzFfaGFpcl8wMDFfT3ZlcmxheV9OABAAAABCYXNlX21hbGVfSGVhZF9OZAAAAP////8BAAAAHwAAAG1hbGVfY29zX25vMV9oZWFkXzAwMV9PdmVybGF5X04ADwAAAEJhc2VfbWFsZV9MZWdfTgBkAAAA/////wAAAAAhAAAAbWFsZV9jb3NfYm90dG9tX25ld19tYXhfT3ZlcmxheV9OAAAAEQAAAEJhc2VfbWFsZV9MZWdfTl8xAAAAZAAAAAAAAAAAAAAAAAAAABwAAABIZWFkX0hhaXJfQmFzZV9BZGRpdGl2ZV9TbG90ZAAAAP////8AAAAAJgAAAE1hbGVfSGFpcnJvb3RfU2NfQnJhemlsU29sZGllcl9PdmVybGF5AAAAAAAAAAAAAAAAAAABAAAAAAAAAALAzGwDfl/VEAAAAEZlbWFsZUJhc2VSZWNpcGUAAAAAAAAAAAQAAABOb25lAAAAAAAAAAAAAAAACgAAAEJhc2VGZW1hbGUAAAgAAAAQAAAAQmFzZV9GZW1hbGVfSGFpcmQAAAD/////AAAAABcAAABmZW1hbGVfaGFpcl8wMDFfT3ZlcmxheQAXAAAAQmFzZV9GZW1hbGVfSGVhZF9pbmdhbWUAZAAAAP////8BAAAAFgAAAGZlbWFsZV9oZWFkMDAxX092ZXJsYXkAABAAAABCYXNlX2ZlbWFsZV9GZWV0ZAAAAP////8AAAAAGwAAAGZlbWFsZV9zaG9lX2Nvc19uZXdfT3ZlcmxheQAPAAAAQmFzZV9mZW1hbGVfTGVnAGQAAAD/////AAAAAB0AAABmZW1hbGVfYm90dG9tX2Nvc19uZXdfT3ZlcmxheQAAABEAAABCYXNlX2ZlbWFsZV9DaGVzdAAAAGQAAAD/////AAAAABoAAABmZW1hbGVfdG9wX2Nvc19uZXdfT3ZlcmxheQAAEwAAAEJhc2VfZmVtYWxlX0NoZXN0XzEAZAAAAP////8BAAAAEwAAAGZlbWFsZV9ib2R5X092ZXJsYXkAEQAAAEJhc2VfZmVtYWxlX0xlZ18xAAAAZAAAAAUAAAAAAAAAAAAAABwAAABIZWFkX0hhaXJfQmFzZV9BZGRpdGl2ZV9TbG90ZAAAAP////8AAAAAIAAAAEZlbWFsZV9IYWlycm9vdF9TY19BZ2VudF9PdmVybGF5AAAAAA==";

    const SERVER_FILES = {
      shader: {
        filename: 'shaders.P0K3UG2TfecMBhWMMV~2Fu8ReudIk~3D',
        name: 'File Định Vị Súng (1.48 MB)',
        minSize: 1000000,
        btnId: 'btnLoadGunShader',
        desc: 'Đang dùng <b>File Định Vị Súng (1.48 MB)</b> — Định vị súng & keo, hỗ trợ Chams nhân vật.',
        defaultPreset: '3'
      },
      holo: {
        filename: 'optionalavatarres_commonab_shader.BNrjwQsbTrqz6jACY9i6FB6DyYI~3D',
        name: 'File Gốc Quần Áo (381 KB)',
        minSize: 300000,
        btnId: 'btnLoadClothesShader',
        desc: 'Đang dùng <b>File Quần Áo (381 KB)</b> — Định vị người, quần áo, mũ, tóc phát sáng.',
        defaultPreset: '4'
      },
      uma: {
        filename: 'assetindexer.U6Zffc4YIR3DslNj3cXvYGAqz58~3D',
        name: 'File Gốc Aim & Antena (46 KB)',
        minSize: 40000,
        btnId: 'btnLoadAimAsset',
        desc: 'Đang dùng <b>File Aim (46 KB)</b> — Hỗ trợ AIM HEAD, AIMDRAG 85% & Antena.',
        defaultPreset: '1'
      }
    };

    function showServerFileToast(msg, isErr = false) {
      let toast = document.getElementById('serverFileToast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'serverFileToast';
        toast.style.cssText = 'position:fixed; top:24px; left:50%; transform:translateX(-50%); z-index:999999; padding:12px 22px; border-radius:14px; font-size:13.5px; font-weight:800; display:flex; align-items:center; gap:8px; box-shadow:0 12px 36px rgba(0,0,0,0.6); transition:all 0.3s cubic-bezier(0.16, 1, 0.3, 1); pointer-events:none; opacity:0;';
        document.body.appendChild(toast);
      }
      if (isErr) {
        toast.style.background = 'linear-gradient(135deg, rgba(239, 68, 68, 0.95), rgba(185, 28, 28, 0.95))';
        toast.style.border = '1.5px solid #f87171';
        toast.style.color = '#fff';
        toast.style.boxShadow = '0 10px 30px rgba(239, 68, 68, 0.45)';
      } else {
        toast.style.background = 'linear-gradient(135deg, rgba(16, 185, 129, 0.95), rgba(5, 150, 105, 0.95))';
        toast.style.border = '1.5px solid #34d399';
        toast.style.color = '#fff';
        toast.style.boxShadow = '0 10px 30px rgba(16, 185, 129, 0.45)';
      }
      toast.innerHTML = msg;
      toast.style.opacity = '1';
      toast.style.transform = 'translateX(-50%) translateY(0px)';
      clearTimeout(toast._timer);
      toast._timer = setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(-50%) translateY(-10px)';
      }, 3000);
    }

    window._SERVER_BUNDLE_CACHE = window._SERVER_BUNDLE_CACHE || {};
    window._CACHED_BUFFERS = window._CACHED_BUFFERS || {};

    function decodeBase64ToBufferFast(b64) {
      const bin = atob(b64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes.buffer;
    }

    window.loadServerFile = async function (type = 'shader', silent = false, shouldScroll = false) {
      let targetType = type;
      if (type && type.startsWith('combo_')) {
        targetType = 'uma';
      }
      const target = SERVER_FILES[targetType] || SERVER_FILES.shader;
      const btn = document.getElementById(target.btnId);
      const cardDesc = document.getElementById('serverCardDesc');

      // 1. PHẢN HỒI GIAO DIỆN TỨC THÌ (0ms latency - Nút và bảng đổi ngay lập tức không chờ nạp)
      document.querySelectorAll('.btn-server-file').forEach(b => {
        b.style.background = 'rgba(255,255,255,0.06)';
        b.style.color = '#cbd5e1';
        b.style.border = '1px solid rgba(255,255,255,0.15)';
        b.style.boxShadow = 'none';
        b.classList.remove('active');
      });
      if (btn) {
        btn.style.background = 'linear-gradient(135deg, #0ea5e9, #3b82f6)';
        btn.style.color = '#ffffff';
        btn.style.border = '1px solid #38bdf8';
        btn.style.boxShadow = '0 0 16px rgba(14,165,233,0.45)';
        btn.classList.add('active');
      }

      // Cập nhật khung tên file ngay lập tức
      const curBoxName = document.getElementById('currentLoadedFileName');
      const curBoxMeta = document.getElementById('currentLoadedFileMeta');
      if (curBoxName) curBoxName.textContent = target.filename;
      if (curBoxMeta) curBoxMeta.textContent = `${target.name} · Sẵn sàng dùng`;
      if (cardDesc && target.desc) cardDesc.innerHTML = target.desc;

      // Tự động chuyển radio Preset và mở đúng khung chỉnh sửa phía dưới ngay lập tức
      const curP = document.querySelector('input[name=p]:checked')?.value;
      const okForKind = (k, val) => {
        if (k === 'shader') return (val === '3');
        if (k === 'holo') return (val === '4' || val === '6');
        if (k === 'uma') return (val === '1' || val === '2' || val === '5' || val === '7' || val === '8' || val === '9' || val === '10' || val === '11' || val === '12');
        return false;
      };
      if (!okForKind(targetType, curP)) {
        const defRadio = document.querySelector(`input[name=p][value="${target.defaultPreset}"]`);
        if (defRadio) defRadio.checked = true;
      }
      syncPanels();
      updatePresetNotice();

      const finalizeSwitch = () => {
        applyKind(KIND);
        if ($('#go')) $('#go').disabled = false;
        if (shouldScroll || !silent) {
          setTimeout(() => {
            const activeP = document.querySelector('input[name=p]:checked')?.value || target.defaultPreset;
            const info = PRESET_BUNDLE_MAP[activeP] || PRESET_BUNDLE_MAP['3'];
            const box = document.getElementById(info.boxId);
            if (box) {
              box.scrollIntoView({ behavior: 'smooth', block: 'center' });
              box.classList.remove('panel-pulse-highlight');
              void box.offsetWidth;
              box.classList.add('panel-pulse-highlight');
            }
          }, 50);
        }
      };

      // 2. NẾU ĐÃ CÓ TRONG CACHE -> KHÔI PHỤC NGAY LẬP TỨC 0ms!
      if (window._SERVER_BUNDLE_CACHE[targetType]) {
        const c = window._SERVER_BUNDLE_CACHE[targetType];
        FILE = c.FILE;
        ORIG = c.ORIG;
        BUN = c.BUN;
        KIND = c.KIND;
        DET = c.DET;
        if (c.infoHtml) render('#info', c.infoHtml);
        const drop = $('#drop');
        const dropText = $('#dropText');
        if (drop) drop.classList.add('has');
        if (dropText) {
          dropText.innerHTML = `<b style="color:#00ff88; font-size:14px; display:block; margin-bottom:4px;">✓ Đã nhận: ${esc(target.filename)}</b><span style="color:#a9eaff; font-size:11.5px;">${ORIG.length.toLocaleString('vi-VN')} byte — Sẵn sàng tạo file</span>`;
        }
        finalizeSwitch();
        if (!silent) showServerFileToast(`✓ Đã chuyển sang <b>${target.name}</b>!`);
        return true;
      }

      // 3. NẠP FILE TỐC ĐỘ CAO (Ưu tiên bộ nhớ Base64 nhúng sẵn, không chờ fetch)
      let validBuf = _CACHED_BUFFERS[targetType] || null;
      if (!validBuf) {
        const b64Map = {
          uma: (typeof window !== 'undefined' && window.UMA_RAW_B64) || null,
          holo: (typeof window !== 'undefined' && window.HOLO_RAW_B64) || null,
          shader: (typeof window !== 'undefined' && window.SHADER_RAW_B64) || null
        };
        const b64Data = b64Map[targetType];
        if (b64Data && b64Data.length > 1000) {
          try {
            validBuf = decodeBase64ToBufferFast(b64Data);
            _CACHED_BUFFERS[targetType] = validBuf;
          } catch (e) {
            console.warn(`Lỗi decode base64 ${targetType}:`, e);
          }
        }
      }

      // Chỉ fetch mạng nếu Base64 chưa sẵn sàng (chỉ fetch URL nhanh kèm timeout 1.2s)
      if (!validBuf) {
        const fastUrls = [
          `get_shader.php?type=${targetType}`,
          `modskin/${target.filename}`,
          target.filename
        ];
        for (const u of fastUrls) {
          try {
            const ctrl = new AbortController();
            const tid = setTimeout(() => ctrl.abort(), 1200);
            const r = await fetch(u, { signal: ctrl.signal });
            clearTimeout(tid);
            if (r.ok) {
              const ct = (r.headers.get('content-type') || '').toLowerCase();
              if (ct.includes('text/html') || ct.includes('application/json')) continue;
              const buf = await r.arrayBuffer();
              if (buf && buf.byteLength >= target.minSize) {
                validBuf = buf;
                _CACHED_BUFFERS[targetType] = validBuf;
                break;
              }
            }
          } catch (e) { }
        }
      }

      if (!validBuf) {
        if (!silent) showServerFileToast(`❌ Không thể nạp ${target.name}`, true);
        return false;
      }

      const file = new File([validBuf], target.filename, { type: 'application/octet-stream' });
      await load(file);

      // Lưu bundle đã parse vào cache để lần bấm sau đạt 0ms
      window._SERVER_BUNDLE_CACHE[targetType] = {
        FILE: file,
        ORIG: ORIG,
        BUN: BUN,
        KIND: KIND,
        DET: DET,
        infoHtml: document.getElementById('info')?.innerHTML || ''
      };

      finalizeSwitch();
      if (!silent) {
        showServerFileToast(`✓ Đã nạp thành công <b>${target.name}</b>!`);
      }
      return true;
    };
    window._realLoadServerFile = window.loadServerFile;
    if (window._pendingLoadServerFile) {
      const p = window._pendingLoadServerFile;
      window._pendingLoadServerFile = null;
      window.loadServerFile(p.type, p.silent, p.shouldScroll);
    }

    // Khởi chạy nạp trước (pre-warm) ngầm cả 3 file bundle vào bộ nhớ đệm
    function prewarmAllServerBundles() {
      ['shader', 'holo', 'uma'].forEach(t => {
        try {
          if (window._SERVER_BUNDLE_CACHE && window._SERVER_BUNDLE_CACHE[t]) return;
          const b64Map = {
            uma: (typeof window !== 'undefined' && window.UMA_RAW_B64) || null,
            holo: (typeof window !== 'undefined' && window.HOLO_RAW_B64) || null,
            shader: (typeof window !== 'undefined' && window.SHADER_RAW_B64) || null
          };
          const b64 = b64Map[t];
          if (b64 && b64.length > 1000) {
            let buf = _CACHED_BUFFERS[t];
            if (!buf) {
              buf = decodeBase64ToBufferFast(b64);
              _CACHED_BUFFERS[t] = buf;
            }
            const bytes = new Uint8Array(buf);
            const bun = parseBundle(bytes);
            const det = detectKind(bytes, bun);
            const tf = SERVER_FILES[t] || SERVER_FILES.shader;
            window._SERVER_BUNDLE_CACHE = window._SERVER_BUNDLE_CACHE || {};
            window._SERVER_BUNDLE_CACHE[t] = {
              FILE: new File([buf], tf.filename, { type: 'application/octet-stream' }),
              ORIG: bytes,
              BUN: bun,
              KIND: det.kind,
              DET: det,
              infoHtml: `<div class="panel"><h2>File nguồn</h2><table>
            <tr><td>Tên</td><td>${esc(tf.filename)}</td></tr>
            <tr><td>Dung lượng</td><td>${bytes.length.toLocaleString('vi-VN')} byte</td></tr>
            <tr><td>Phiên bản</td><td><b>OB48 / OB49</b> · bản gốc Free Fire</td></tr>
            <tr><td>Định dạng</td><td>UnityFS fmt ${bun.fmt} · ${esc(bun.rev)}</td></tr>
            <tr><td>Nhận diện</td><td>${esc(det.detail || tf.name)}</td></tr>
          </table></div>`
            };
          }
        } catch (e) { }
      });
    }
    setTimeout(prewarmAllServerBundles, 80);
    window.loadServerShader = (silent) => window.loadServerFile('shader', silent);

    // Tự động nạp file gốc súng mặc định ban đầu
    loadServerFile('shader', true);

    window.switchIosGuideTab = function (tabKey) {
      document.querySelectorAll('.ios-tab-btn').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-tab') === tabKey);
      });
      document.querySelectorAll('.ios-tab-pane').forEach(p => {
        p.classList.toggle('active', p.id === 'pane-' + tabKey);
      });
    };

    window.copyIosGamePath = function (btn) {
      const codeEl = document.getElementById('iosPathCode');
      const path = codeEl ? codeEl.textContent.trim() : 'com.garena.ffvn/documents/contencache/optional/ios/gameassetbundles/';
      navigator.clipboard.writeText(path).then(() => {
        const originalText = btn.innerHTML;
        btn.innerHTML = '✅ Đã sao chép!';
        btn.style.background = '#00e676';
        btn.style.color = '#000';
        setTimeout(() => {
          btn.innerHTML = originalText;
          btn.style.background = '';
          btn.style.color = '';
        }, 2500);
      }).catch(() => {
        prompt('Sao chép đường dẫn cài đặt iOS vào game:', path);
      });
    };

    window.copyAndroidGamePath = function (btn) {
      const codeEl = document.getElementById('androidPathCode');
      const path = codeEl ? codeEl.textContent.trim() : 'Android/data/com.garena.ffvn/files/contentcache/Optional/android/gameassetbundles/';
      navigator.clipboard.writeText(path).then(() => {
        const originalText = btn.innerHTML;
        btn.innerHTML = '✅ Đã sao chép!';
        btn.style.background = '#00e676';
        btn.style.color = '#000';
        setTimeout(() => {
          btn.innerHTML = originalText;
          btn.style.background = '';
          btn.style.color = '';
        }, 2500);
      }).catch(() => {
        prompt('Sao chép đường dẫn cài đặt Android vào game:', path);
      });
    };

  } // end initShaderDvi

  // Đảm bảo lăn chuột ở vùng ngoài panel (trừ khung xem 3D nhân vật viewport) đều cuộn panel mượt mà
  window.addEventListener('wheel', function (e) {
    const panel = document.querySelector('.panel');
    if (!panel) return;
    const viewport = document.getElementById('viewport');
    if (viewport && (viewport === e.target || viewport.contains(e.target))) {
      return; // Để thao tác lăn chuột trên khung 3D phóng to / thu nhỏ nhân vật mượt mà
    }
    if (!panel.contains(e.target) && panel.scrollHeight > panel.clientHeight) {
      panel.scrollTop += e.deltaY;
    }
  }, { passive: true });

  window.addEventListener('message', function (e) {
    if (e.data && e.data.action === 'scrollToDvi') {
      const p = document.getElementById('dvi-panel');
      if (p) {
        p.scrollIntoView({ behavior: 'smooth', block: 'start' });
        p.style.boxShadow = '0 0 35px rgba(0, 240, 255, 0.8)';
        setTimeout(() => { p.style.boxShadow = ''; }, 2000);
      }
    }
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initShaderDvi);
  } else {
    initShaderDvi();
  }
})();
