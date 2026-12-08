/**
 * ============================================================================
 * SECURE GOOGLE LOGIN + REAL-TIME MULTI-DEVICE SYNC + PRODUCT KEY  (secure-login.js v3)
 * Software design & development: Niloy (নিলয়)
 * ----------------------------------------------------------------------------
 * index.html-এ app.js এর ঠিক পরে:   <script src="secure-login.js"></script>
 *
 * নতুন কী আছে (v2):
 *  1. রিয়েল-টাইম সিঙ্ক: যেকোনো ডিভাইসে পরিবর্তন করলে কয়েক সেকেন্ডের মধ্যে লগইন থাকা
 *     অন্য সব ডিভাইসে নিজে থেকেই চলে আসে (প্রতি POLL_SEC সেকেন্ডে Drive পরীক্ষা করে)।
 *  2. মার্জ-ভিত্তিক সিঙ্ক: দুই ডিভাইসে একসাথে কাজ করলেও কারও ডাটা মুছে যায় না
 *     (প্রতিটি রেকর্ডের "সর্বশেষ পরিবর্তন" জিতে যায়, ডিলিটও সব ডিভাইসে পৌঁছায়)।
 *  3. প্রতিটি টেবিল আলাদা ফাইলে — তাই নম্বর/হাজিরা বদলালে ছবি-সহ শিক্ষার্থী ফাইল আবার আপলোড হয় না।
 *  4. Google-এর পপআপ আর নিজে থেকে "জোর করে" খোলে না: ব্যাকগ্রাউন্ডে শুধু নীরব (prompt:none)
 *     নবায়নের চেষ্টা হয়; না হলে স্ট্যাটাস বোতামে "পুনরায় সংযোগ" দেখায়, ক্লিক করলে তবেই পপআপ আসে।
 *  5. কোড কপি/ইনস্পেক্ট প্রতিরোধ (ডোমেইন লক, রাইট-ক্লিক/কপি/ডেভটুলস ব্লক, ফ্রেম-ব্লক)।
 *
 * নতুন কী আছে (v3.1 — মাল্টি-ইউজার):
 *  6. একাধিক Gmail: ALLOWED_EMAILS-এ যতগুলো ইমেইল দেবেন শুধু সেগুলোই লগইন করতে পারবে।
 *  7. সবার জন্য এক ডাটা: ডাটা মালিকের (OWNER_EMAIL) Google Drive-এর একটি শেয়ার্ড ফোল্ডারে থাকে;
 *     মালিক লগইন করলেই ফোল্ডারটি বাকি অনুমোদিত ইমেইলের সাথে অটো শেয়ার হয় (তালিকা থেকে বাদ দিলে অটো সরে যায়)।
 *     যে-কেউ তথ্য বদলালে কয়েক সেকেন্ডে বাকি সবার স্ক্রিনে চলে আসে।
 * ============================================================================
 */
(function () {
  'use strict';

  /* ======================= ✏️ আপনাকে শুধু এই অংশ বদলাতে হবে ======================= */
  const CONFIG = {
    // Google Cloud Console থেকে পাওয়া OAuth Client ID (Web application)
    CLIENT_ID: '844146152814-eonsr9nage9ajif2dojdviultqmkbafn.apps.googleusercontent.com',

    // শুধু এই ইমেইল(গুলো) দিয়ে লগইন করা যাবে (ছোট হাতের অক্ষরে লিখুন, কমা দিয়ে আলাদা করুন)।
    // নতুন ইমেইল যোগ করতে নিচের লাইনের শেষে , দিয়ে নতুন ইমেইল বসান। যেমন:
    // ALLOWED_EMAILS: ['niloyghs2027@gmail.com', 'teacher1@gmail.com', 'teacher2@gmail.com'],
    ALLOWED_EMAILS: ['niloyghs2027@gmail.com','niloyb.info@gmail.com' ],

    // ডাটার মালিক (এই অ্যাকাউন্টের Google Drive-এ শেয়ার্ড ফোল্ডার থাকবে)। ফাঁকা রাখলে ALLOWED_EMAILS-এর প্রথম ইমেইলই মালিক।
    // নতুন সেটআপে সবার আগে মালিককে একবার লগইন করতে হবে — তখনই বাকিদের সাথে ফোল্ডার শেয়ার হয়।
    OWNER_EMAIL: 'niloyghs2027@gmail.com',

    // মালিকের Drive-এ যে নামে শেয়ার্ড ফোল্ডার তৈরি হবে (বদলাবেন না — বদলালে নতুন ফোল্ডার তৈরি হবে)
    SHARED_FOLDER_NAME: 'SmartSchoolERP_SharedData',

    // প্রতিদিন সম্পূর্ণ ডাটার JSON ব্যাকআপ (যে ফাইলটি "ব্যাকআপ (.JSON)" বোতামে ডাউনলোড হয় হুবহু সেটি) তারিখ অনুযায়ী ফাইল করে
    // শেয়ার্ড ফোল্ডারের ভেতরের FOLDER_NAME নামের সাব-ফোল্ডারে জমা হয়। ফাইলের নাম: School_Full_Backup_<EIIN>_<YYYY-MM-DD>.json
    // কাজ করে: সেদিন প্রথম যে অনুমোদিত ব্যবহারকারী সফটওয়্যার খুলে লগইন করেন তখন (সার্ভার নেই, তাই কেউ না খুললে সেদিন নতুন ফাইল হয় না —
    // কিন্তু কেউ না খুললে ডাটাও বদলায় না)। পুরোনো ব্যাকআপ নিজে থেকে মোছা হয় না।
    DAILY_BACKUP: {
      ENABLED: true,
      FOLDER_NAME: 'DailyBackups'
    },

    // কাজ না করলে এত মিনিট পর অটো লক হবে (0 = বন্ধ)। পেজ রিফ্রেশ করলেও এই সময় পর্যন্ত লগইন ধরে রাখা হয়
    IDLE_LOCK_MINUTES: 30,

    // একবার লগইন করলে সর্বোচ্চ কত দিন পর্যন্ত রিফ্রেশে আবার লগইন চাইবে না (এরপর অবশ্যই নতুন করে লগইন)
    REMEMBER_LOGIN_DAYS: 7,

    // প্রোডাক্ট কি একবার দেওয়ার পর এই ডিভাইসে কত দিন মনে রাখবে
    REMEMBER_PRODUCT_KEY_DAYS: 90,

    // পরিবর্তনের কত সেকেন্ড পর Drive-এ আপলোড শুরু হবে
    AUTO_BACKUP_DELAY_SEC: 3,

    // অন্য ডিভাইসের পরিবর্তন কত সেকেন্ড পর পর খোঁজা হবে (রিয়েল-টাইম ভাব)
    POLL_SEC: 8,

    // টোকেনের মেয়াদ ফুরানোর আগে নীরবে (পপআপ ছাড়া/ক্লিক ছাড়া) নবায়নের চেষ্টা
    SILENT_RENEW: true,

    /* ---------- কোড কপি/ইনস্পেক্ট প্রতিরোধ ---------- */
    PROTECT: {
      ENABLED: true,                // নিচের সবগুলো এখন বন্ধ (false)। দরকার হলে আলাদা আলাদা true করুন
      // শুধু এই ডোমেইনে অ্যাপ চলবে। যেমন: ['myschool.web.app']  ([] = সব ডোমেইন; localhost/127.0.0.1 সবসময় চলবে)
      ALLOWED_HOSTS: [],
      BLOCK_CONTEXT_MENU: false,  // রাইট ক্লিক বন্ধ
      BLOCK_COPY: false,          // ইনপুট বাদে অন্য জায়গায় কপি/সিলেক্ট/ড্র্যাগ বন্ধ
      BLOCK_SHORTCUTS: false,     // F12, Ctrl+U, Ctrl+S, Ctrl+Shift+I/J/C বন্ধ
      BLOCK_DEVTOOLS: false,      // ডেভেলপার টুলস খোলা থাকলে অ্যাপ ঢেকে দেবে (ডেস্কটপ)
      BLOCK_IFRAME: true          // অন্য সাইটে iframe-এ বসিয়ে কপি করা বন্ধ
    },

    /* ---------- ক্রেডিট (হালকা, হাইলাইট ছাড়া) ---------- */
    CREDIT: {
      NAME_BN: 'নিলয়',
      NAME_EN: 'Niloy'
    },

    DEBUG: false                  // true দিলে window.__SERP চালু হয় (শুধু আপনার টেস্টের জন্য)
  };
  /* =================================================================================== */

  // 'drive' স্কোপ লাগে কারণ মালিকের শেয়ার করা ফোল্ডার অন্য ইউজার অ্যাক্সেস করবে। 'drive.appdata' শুধু পুরোনো (একক-ইউজার) ডাটা নতুন ফোল্ডারে আনার জন্য।
  const SCOPES = 'openid email profile https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/drive.appdata';
  const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
  const FOLDER_MIME = 'application/vnd.google-apps.folder';
  const LEGACY_FILE = 'school_erp_backup.json';           // v1 এর একক ব্যাকআপ ফাইল (পুরোনো ডাটা আনার জন্য)
  const FILE_PREFIX = 'serp_v2_';
  const DATA_STORES = ['students', 'subjects', 'attendance', 'marks', 'qrattendance', 'fees'];
  const ALL_STORES = ['settings'].concat(DATA_STORES);
  const KEYPATH = { settings: 'id', students: 'recordId', subjects: 'id', attendance: 'id', marks: 'id', qrattendance: 'id', fees: 'id' };
  const TOMB_KEEP_MS = 90 * 24 * 3600 * 1000;
  const LS = { dirty: 'serp_sync_dirty_v2', mtime: 'serp_sync_mtime_v2', last: 'serp_sync_last_time', tomb: 'serp_tomb_v2', theme: 'serp_theme', sess: 'serp_sess_v1', act: 'serp_act_v1', gate: 'serp_gate_lock', credit: 'serp_credit_off', folder: 'serp_folder_v3', migrated: 'serp_migrated_v3', daily: 'serp_daily_bk_day', dailyAt: 'serp_daily_bk_at' };

  const allowed = CONFIG.ALLOWED_EMAILS.map(e => String(e).trim().toLowerCase()).filter(Boolean);
  const OWNER = String(CONFIG.OWNER_EMAIL || allowed[0] || '').trim().toLowerCase();
  if (OWNER && !allowed.includes(OWNER)) allowed.unshift(OWNER);
  // Gmail-এ dot/+tag দিয়ে একই অ্যাকাউন্ট ভিন্নভাবে লেখা যায় — তুলনার জন্য একরূপ করা
  const normMail = e => {
    const m = String(e || '').trim().toLowerCase().split('@');
    if (m.length !== 2) return String(e || '').trim().toLowerCase();
    let u = m[0], d = m[1];
    if (d === 'gmail.com' || d === 'googlemail.com') { u = u.split('+')[0].replace(/\./g, ''); d = 'gmail.com'; }
    return u + '@' + d;
  };
  const configOK = CONFIG.CLIENT_ID && !/^YOUR_/.test(CONFIG.CLIENT_ID) && allowed.length && !allowed.some(e => /^your\./.test(e));

  /* ----------------------------- ছোট ইউটিলিটি ----------------------------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };
  const lsDel = k => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } };
  const jget = (k, d) => { try { const v = JSON.parse(lsGet(k)); return v == null ? d : v; } catch (e) { return d; } };
  const maskEmail = e => { const [u, d] = String(e).split('@'); return (u ? u[0] : '') + '•••' + (u && u.length > 1 ? u.slice(-1) : '') + '@' + (d || ''); };
  const fmtTime = iso => { try { return new Date(iso).toLocaleString('bn-BD'); } catch (e) { return iso || '—'; } };
  const isEditable = el => !!(el && el.closest && el.closest('input,textarea,select,[contenteditable="true"],[contenteditable=""]'));

  /* ====================================================================================
   *  কোড কপি / ইনস্পেক্ট প্রতিরোধ
   *  সত্য কথা: ব্রাউজারে যে কোড চলে তা ১০০% লুকানো যায় না — এগুলো "বাধা" (deterrent), যাতে সাধারণ মানুষ
   *  সহজে কপি করতে না পারে। আসল সুরক্ষা: ডোমেইন লক + Google লগইন + ডাটা আপনার নিজের Drive-এ।
   * ==================================================================================== */
  const Protect = {
    init() {
      const P = CONFIG.PROTECT;
      if (!P || !P.ENABLED) return true;
      const host = location.hostname;
      const local = !host || host === 'localhost' || host === '127.0.0.1' || location.protocol === 'file:';

      // ১) ডোমেইন লক — কেউ ফাইল কপি করে নিজের সাইটে চালালে অ্যাপ খুলবে না
      if (P.ALLOWED_HOSTS && P.ALLOWED_HOSTS.length && !local && !P.ALLOWED_HOSTS.includes(host)) {
        document.documentElement.innerHTML = '<body style="font:700 16px sans-serif;padding:40px;text-align:center;color:#be123c">⛔ এই ডোমেইন থেকে অ্যাপ চালানোর অনুমতি নেই।</body>';
        throw new Error('host-locked');
      }
      // ২) iframe/ক্লোন এম্বেড বন্ধ
      if (P.BLOCK_IFRAME && window.top !== window.self) {
        try { window.top.location = window.self.location; } catch (e) { /* cross-origin */ }
        document.documentElement.innerHTML = '<body style="font:700 16px sans-serif;padding:40px;text-align:center;color:#be123c">⛔ এই পেজ অন্য সাইটের ভেতরে খোলা যাবে না।</body>';
        throw new Error('framed');
      }
      // ৩) CSS: লেখা সিলেক্ট বন্ধ (ফর্মের ঘর বাদে) — প্রিন্টে কোনো প্রভাব নেই
      if (P.BLOCK_COPY) {
        const st = document.createElement('style');
        st.textContent = 'body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
          'input,textarea,select,[contenteditable]{-webkit-user-select:text;user-select:text}' +
          'img{-webkit-user-drag:none;user-drag:none}';
        (document.head || document.documentElement).appendChild(st);
      }
      if (P.BLOCK_CONTEXT_MENU) document.addEventListener('contextmenu', e => { if (!isEditable(e.target)) e.preventDefault(); }, true);
      if (P.BLOCK_COPY) {
        ['copy', 'cut', 'selectstart', 'dragstart'].forEach(ev =>
          document.addEventListener(ev, e => { if (!isEditable(e.target)) e.preventDefault(); }, true));
      }
      if (P.BLOCK_SHORTCUTS) {
        document.addEventListener('keydown', e => {
          const k = String(e.key || '').toLowerCase();
          const ctrl = e.ctrlKey || e.metaKey;
          const bad = e.key === 'F12' ||
            (ctrl && e.shiftKey && ['i', 'j', 'c', 'k'].includes(k)) ||
            (ctrl && !e.shiftKey && ['u', 's'].includes(k)) ||
            (e.metaKey && e.altKey && ['i', 'j', 'u'].includes(k));
          if (bad) { e.preventDefault(); e.stopPropagation(); }
        }, true);
      }
      if (P.BLOCK_DEVTOOLS && !(navigator.maxTouchPoints > 0)) this.watchDevtools();
      return true;
    },
    watchDevtools() {
      let veil = null;
      const open = () => {
        const dw = window.outerWidth - window.innerWidth, dh = window.outerHeight - window.innerHeight;
        return dw > 220 || dh > 480;                         // ডকড DevTools (পাশে/নিচে) ধরার জন্য নিরাপদ সীমা
      };
      setInterval(() => {
        const o = open();
        if (o && !veil) {
          veil = document.createElement('div');
          veil.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;font:700 16px sans-serif;text-align:center;padding:24px';
          veil.textContent = '🔒 নিরাপত্তার জন্য ডেভেলপার টুলস বন্ধ করুন, তারপর এই পেজ আবার ব্যবহার করুন।';
          document.body.appendChild(veil);
        } else if (!o && veil) { veil.remove(); veil = null; }
      }, 1000);
    }
  };
  Protect.init();

  /* ------------------------------ স্টাইল ------------------------------ */
  function injectStyle() {
    if ($('#serp-style')) return;
    const st = document.createElement('style');
    st.id = 'serp-style';
    st.textContent = `
      #serp-auth{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;
        background:linear-gradient(135deg,#1e3a8a 0%,#312e81 55%,#115e59 100%);font-family:'Noto Sans Bengali','Hind Siliguri',sans-serif}
      #serp-auth .card{width:100%;max-width:420px;background:#fff;color:#0f172a;border-radius:20px;padding:28px 24px;box-shadow:0 30px 70px -15px rgba(0,0,0,.55);text-align:center}
      #serp-auth .lock{width:64px;height:64px;margin:0 auto 12px;border-radius:18px;background:linear-gradient(135deg,#1d4ed8,#0d9488);display:flex;align-items:center;justify-content:center;font-size:30px}
      #serp-auth h1{font-size:19px;font-weight:800;margin:0 0 4px}
      #serp-auth p.sub{font-size:13px;color:#475569;margin:0 0 18px;line-height:1.6}
      #serp-auth button.gbtn{width:100%;display:flex;align-items:center;justify-content:center;gap:10px;padding:12px 14px;border-radius:12px;border:1.5px solid #cbd5e1;background:#fff;color:#1e293b;font-weight:700;font-size:14px;cursor:pointer;transition:.15s}
      #serp-auth button.gbtn:hover:not(:disabled){background:#f1f5f9;border-color:#2563eb}
      #serp-auth button.gbtn:disabled{opacity:.55;cursor:wait}
      #serp-auth .msg{margin-top:14px;font-size:13px;line-height:1.6;border-radius:10px;padding:10px 12px;text-align:left;display:none;white-space:pre-line}
      #serp-auth .msg.err{display:block;background:#ffe4e6;color:#9f1239;border:1px solid #fda4af}
      #serp-auth .msg.info{display:block;background:#e0f2fe;color:#075985;border:1px solid #7dd3fc}
      #serp-auth .foot{margin-top:16px;font-size:11px;color:#64748b;line-height:1.6}
      #serp-widget{position:fixed;left:12px;bottom:12px;z-index:2147482000;font-family:'Noto Sans Bengali','Hind Siliguri',sans-serif}
      #serp-pill{display:flex;align-items:center;gap:6px;background:#0f172a;color:#fff;border:1px solid #334155;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 8px 20px -6px rgba(0,0,0,.45)}
      #serp-pill .dot{width:8px;height:8px;border-radius:50%;background:#94a3b8}
      #serp-pill.ok .dot{background:#34d399}#serp-pill.busy .dot{background:#fbbf24;animation:serpPulse 1s infinite}
      #serp-pill.err .dot{background:#fb7185}#serp-pill.wait .dot{background:#60a5fa}
      #serp-pill.auth{background:#9a3412;border-color:#fb923c}#serp-pill.auth .dot{background:#fdba74;animation:serpPulse 1s infinite}
      @keyframes serpPulse{50%{opacity:.25}}
      #serp-panel{display:none;position:absolute;left:0;bottom:44px;width:290px;background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:14px;padding:14px;box-shadow:0 18px 40px -12px rgba(0,0,0,.5);font-size:12.5px}
      #serp-panel.open{display:block}
      #serp-panel .row{margin-bottom:8px;line-height:1.5}
      #serp-panel .row b{color:#1d4ed8}
      #serp-panel button{width:100%;margin-top:6px;padding:8px 10px;border-radius:10px;border:0;font-weight:800;font-size:12.5px;cursor:pointer}
      #serp-panel .b1{background:#10b981;color:#052e16}#serp-panel .b2{background:#fbbf24;color:#451a03}
      #serp-panel .b3{background:#e2e8f0;color:#0f172a}#serp-panel .b4{background:#fecdd3;color:#881337}
      #serp-modal{position:fixed;inset:0;z-index:2147483500;background:rgba(2,6,23,.65);display:flex;align-items:center;justify-content:center;padding:16px;font-family:'Noto Sans Bengali','Hind Siliguri',sans-serif}
      #serp-modal .box{background:#fff;color:#0f172a;border-radius:16px;max-width:440px;width:100%;padding:20px}
      #serp-modal h3{margin:0 0 8px;font-size:17px;font-weight:800}
      #serp-modal p{margin:0 0 14px;font-size:13.5px;line-height:1.65;white-space:pre-line}
      #serp-modal button{display:block;width:100%;margin-top:8px;padding:10px;border:0;border-radius:10px;font-weight:800;font-size:13.5px;cursor:pointer}
      #serp-widget{bottom:calc(12px + env(safe-area-inset-bottom,0px));left:calc(12px + env(safe-area-inset-left,0px))}
      #serp-panel{max-width:calc(100vw - 32px)}
      #serp-auth .card{max-height:calc(100vh - 32px);overflow-y:auto}
      .serp-credit,.serp-credit-line{margin-top:10px;font-size:11px;color:#94a3b8;text-align:center;font-weight:500}
      #serp-credit{display:flex;align-items:center;justify-content:center;gap:8px;padding:14px 8px 6px;font-size:11px;color:#94a3b8;text-align:center;flex-wrap:wrap}
      #serp-credit img{width:36px;height:36px;border-radius:4px;opacity:.85;background:#fff;padding:2px}
      body.serp-credit-off .serp-credit,body.serp-credit-off #serp-credit{display:none!important}
      #serp-gate input{width:100%;box-sizing:border-box;padding:12px 14px;border-radius:12px;border:1.5px solid #cbd5e1;font-size:16px;margin-bottom:10px;text-align:center;letter-spacing:.08em}
      @media print{#serp-widget,#serp-auth,#serp-modal,#serp-gate,#serp-credit{display:none!important}}
    `;
    document.head.appendChild(st);
  }

  /* ------------------------------ সাধারণ মোডাল ------------------------------ */
  function askChoice(title, text, choices) {
    return new Promise(resolve => {
      const m = document.createElement('div');
      m.id = 'serp-modal';
      m.innerHTML = `<div class="box"><h3>${esc(title)}</h3><p>${esc(text)}</p></div>`;
      const box = m.firstChild;
      choices.forEach(c => {
        const b = document.createElement('button');
        b.textContent = c.label;
        b.style.background = c.bg || '#e2e8f0';
        b.style.color = c.fg || '#0f172a';
        b.onclick = () => { m.remove(); resolve(c.value); };
        box.appendChild(b);
      });
      document.body.appendChild(m);
    });
  }

  /* ====================================================================================
   *  মার্জ ইঞ্জিন (বিশুদ্ধ ফাংশন — UI/নেটওয়ার্ক ছাড়া, তাই সহজে টেস্ট করা যায়)
   *  নিয়ম: প্রতিটি রেকর্ডে `_u` (সর্বশেষ পরিবর্তনের সময়)। যার `_u` বেশি সে জেতে।
   *         ডিলিট হলে "কবরফলক" (tombstone) থাকে; কবরফলকের সময় ≥ রেকর্ডের `_u` হলে রেকর্ড মুছে যায়।
   * ==================================================================================== */
  const Merge = {
    u: r => (r && Number(r._u)) || 0,

    special(store, win, lose) {
      if (!lose) return win;
      if (store === 'attendance') {
        // একই মাসের হাজিরা দুই ডিভাইসে আলাদা শিক্ষার্থীর জন্য নেওয়া হলে দুটোই রাখা
        const recs = Object.assign({}, win.records || {});
        let added = false;
        Object.keys(lose.records || {}).forEach(uid => { if (!(uid in recs)) { recs[uid] = lose.records[uid]; added = true; } });
        return added ? Object.assign({}, win, { records: recs }) : win;
      }
      if (store === 'settings') {
        const out = Object.assign({}, win);
        out.sessions = Array.from(new Set([].concat(win.sessions || [], lose.sessions || []))).sort();
        return out;
      }
      return win;
    },

    /** একটি টেবিলের লোকাল ও রিমোট মার্জ */
    store(store, localRecs, localTomb, remoteRecs, remoteTomb, now) {
      const kp = KEYPATH[store];
      const L = new Map((localRecs || []).filter(Boolean).map(r => [String(r[kp]), r]));
      const R = new Map((remoteRecs || []).filter(Boolean).map(r => [String(r[kp]), r]));
      const T = {};
      [localTomb || {}, remoteTomb || {}].forEach(t => Object.keys(t).forEach(k => { T[k] = Math.max(T[k] || 0, Number(t[k]) || 0); }));

      const out = new Map(), toPut = [], toDel = [];
      let remoteChanged = false;
      const keys = new Set([...L.keys(), ...R.keys()]);

      keys.forEach(k => {
        const l = L.get(k), r = R.get(k);
        let pick, fromRemote = false;
        if (l && r) {
          const ul = this.u(l), ur = this.u(r);
          if (ur > ul) { pick = this.special(store, r, l); fromRemote = true; }
          else if (ul > ur) { pick = this.special(store, l, r); }
          else { pick = this.special(store, l, r); }
        } else if (l) { pick = l; }
        else { pick = r; fromRemote = true; }

        const t = T[k] || 0;
        if (t && t >= this.u(pick)) {                      // মুছে ফেলা হয়েছে
          if (l) toDel.push(k);
          if (r) remoteChanged = true;
          return;
        }
        out.set(k, pick);

        if (!l) toPut.push(pick);                          // শুধু রিমোটে ছিল
        else if (fromRemote) toPut.push(pick);             // রিমোট নতুন
        else if (l !== pick) toPut.push(pick);             // স্পেশাল মার্জে লোকাল বদলেছে

        if (!r) remoteChanged = true;                      // শুধু লোকালে ছিল
        else if (!fromRemote && (this.u(l) > this.u(r) || pick !== l)) remoteChanged = true;
        else if (fromRemote && pick !== r) remoteChanged = true;
      });

      // কবরফলক ছাঁটাই: জীবিত রেকর্ডের চেয়ে পুরোনো বা ৯০ দিনের বেশি পুরোনো সরানো
      const tomb = {};
      Object.keys(T).forEach(k => {
        if (out.has(k)) return;                              // রেকর্ড আবার জীবিত → কবরফলক অপ্রয়োজনীয়
        if ((now || Date.now()) - T[k] > TOMB_KEEP_MS) return;  // ৯০ দিনের বেশি পুরোনো
        tomb[k] = T[k];
      });
      Object.keys(tomb).forEach(k => { if ((remoteTomb || {})[k] == null || remoteTomb[k] < tomb[k]) remoteChanged = true; });

      return { records: Array.from(out.values()), tomb, toPut, toDel, localChanged: !!(toPut.length || toDel.length), remoteChanged };
    }
  };

  /* ====================================================================================
   *  লোকাল ট্র্যাকিং: `_u` স্ট্যাম্প + কবরফলক + "ময়লা" (dirty) চিহ্ন
   * ==================================================================================== */
  const Track = {
    last: 0,
    stamp() { const n = Date.now(); this.last = n > this.last ? n : this.last + 1; return this.last; },
    tomb: jget(LS.tomb, {}),
    saveTomb() { lsSet(LS.tomb, JSON.stringify(this.tomb)); },
    addTomb(store, key) { (this.tomb[store] = this.tomb[store] || {})[String(key)] = this.stamp(); this.saveTomb(); },
    dropTomb(store, key) { if (this.tomb[store] && this.tomb[store][String(key)] != null) { delete this.tomb[store][String(key)]; this.saveTomb(); } },
    dirtySet() { return new Set(jget(LS.dirty, [])); },
    markDirty(store) { const s = this.dirtySet(); if (s.has(store)) return; s.add(store); lsSet(LS.dirty, JSON.stringify([...s])); },
    isDirty() { return this.dirtySet().size > 0; }
  };

  // মূল (র') মেথডগুলো ধরে রাখা — সিঙ্ক নিজে লিখলে এগুলো ব্যবহার করবে (স্ট্যাম্প/ট্র্যাকিং ছাড়া)
  const RAW = {
    put: LocalDB.prototype.put, bulkPut: LocalDB.prototype.bulkPut,
    delete: LocalDB.prototype.delete, clear: LocalDB.prototype.clear
  };

  LocalDB.prototype.put = async function (store, item) {
    if (item && typeof item === 'object' && KEYPATH[store]) { item._u = Track.stamp(); Track.dropTomb(store, item[KEYPATH[store]]); }
    const r = await RAW.put.apply(this, arguments);
    Sync.markDirty(store);
    return r;
  };
  LocalDB.prototype.bulkPut = async function (store, items) {
    if (Array.isArray(items) && KEYPATH[store]) items.forEach(it => { if (it && typeof it === 'object') { it._u = Track.stamp(); Track.dropTomb(store, it[KEYPATH[store]]); } });
    const r = await RAW.bulkPut.apply(this, arguments);
    Sync.markDirty(store);
    return r;
  };
  LocalDB.prototype.delete = async function (store, key) {
    if (KEYPATH[store]) Track.addTomb(store, key);
    const r = await RAW.delete.apply(this, arguments);
    Sync.markDirty(store);
    return r;
  };
  LocalDB.prototype.clear = async function (store) {
    if (KEYPATH[store]) {
      try { (await this.getAll(store)).forEach(r => Track.addTomb(store, r[KEYPATH[store]])); } catch (e) { /* ignore */ }
    }
    const r = await RAW.clear.apply(this, arguments);
    Sync.markDirty(store);
    return r;
  };

  /* ============================== GOOGLE AUTH ============================== */
  const Auth = {
    token: null,
    expiresAt: 0,
    email: null,
    tokenClient: null,
    lastSilentTry: 0,

    loadGIS() {
      return new Promise((resolve, reject) => {
        if (window.google && google.accounts && google.accounts.oauth2) return resolve();
        let s = $('script[data-serp-gis]');
        if (!s) {
          s = document.createElement('script');
          s.src = 'https://accounts.google.com/gsi/client';
          s.async = true; s.defer = true;
          s.setAttribute('data-serp-gis', '1');
          document.head.appendChild(s);
        }
        let tries = 0;
        const t = setInterval(() => {
          if (window.google && google.accounts && google.accounts.oauth2) { clearInterval(t); resolve(); }
          else if (++tries > 100) { clearInterval(t); reject(new Error('Google লগইন লাইব্রেরি লোড হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।')); }
        }, 100);
      });
    },

    /**
     * টোকেন আনে এবং Google-এর tokeninfo দিয়ে যাচাই করে (ইমেইল, ক্লায়েন্ট, স্কোপ)।
     * prompt = 'select_account' → ব্যবহারকারীর ক্লিকে (ইন্টারঅ্যাকটিভ)
     * prompt = 'none'           → নীরব নবায়ন (কোনো স্ক্রিন দেখায় না; ব্যর্থ হলে error)
     */
    async acquire(prompt) {
      await this.loadGIS();
      const resp = await new Promise((resolve, reject) => {
        if (!this.tokenClient) {
          this.tokenClient = google.accounts.oauth2.initTokenClient({ client_id: CONFIG.CLIENT_ID, scope: SCOPES, callback: () => {} });
        }
        this.tokenClient.callback = r => (r && r.error) ? reject(new Error(r.error_description || r.error)) : resolve(r);
        this.tokenClient.error_callback = e => reject(new Error((e && (e.message || e.type)) || 'popup_error'));
        const opts = { prompt: prompt };
        if (this.email) opts.hint = this.email; else if (allowed.length === 1) opts.hint = allowed[0];
        const tm = setTimeout(() => reject(new Error('popup_timeout')), prompt === 'none' ? 12000 : 180000);
        const done = fn => v => { clearTimeout(tm); fn(v); };
        this.tokenClient.callback = r => (r && r.error) ? done(reject)(new Error(r.error_description || r.error)) : done(resolve)(r);
        this.tokenClient.error_callback = e => done(reject)(new Error((e && (e.message || e.type)) || 'popup_error'));
        this.tokenClient.requestAccessToken(opts);
      });

      if (!google.accounts.oauth2.hasGrantedAllScopes(resp, DRIVE_SCOPE)) {
        try { google.accounts.oauth2.revoke(resp.access_token, () => {}); } catch (e) { /* ignore */ }
        throw new Error('Google Drive ব্যাকআপের অনুমতি দেওয়া আবশ্যক। আবার লগইন করে সব অনুমতি টিক দিন।');
      }

      const r = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(resp.access_token));
      if (!r.ok) throw new Error('টোকেন যাচাই করা যায়নি। আবার চেষ্টা করুন।');
      const info = await r.json();
      const email = String(info.email || '').toLowerCase();
      const cidOK = info.aud === CONFIG.CLIENT_ID || info.azp === CONFIG.CLIENT_ID;
      const verified = info.email_verified === true || info.email_verified === 'true';

      if (!cidOK || !verified || !email || !allowed.map(normMail).includes(normMail(email))) {
        try { google.accounts.oauth2.revoke(resp.access_token, () => {}); } catch (e) { /* ignore */ }
        const err = new Error(email && cidOK
          ? `এই Google অ্যাকাউন্টের (${email}) এই সিস্টেমে প্রবেশের অনুমতি নেই।\nশুধুমাত্র অনুমোদিত অ্যাকাউন্ট দিয়ে লগইন করুন।`
          : 'অ্যাকাউন্ট যাচাই ব্যর্থ হয়েছে।');
        err.denied = true;
        throw err;
      }
      if (this.email && this.email !== email) {
        try { google.accounts.oauth2.revoke(resp.access_token, () => {}); } catch (e) { /* ignore */ }
        throw new Error('সেশনের অ্যাকাউন্ট বদল হয়েছে। পুনরায় লগইন করুন।');
      }

      this.token = resp.access_token;
      this.email = email;
      this.expiresAt = Date.now() + (Number(resp.expires_in || info.expires_in || 3600) - 90) * 1000;
      return email;
    },

    /** ব্যাকগ্রাউন্ড কাজের জন্য: কখনোই ইউজারকে বিরক্ত করে এমন পপআপ/অ্যাকাউন্ট-সিলেক্ট খোলে না */
    async validToken() {
      if (this.token && Date.now() < this.expiresAt) return this.token;
      if (CONFIG.SILENT_RENEW && Date.now() - this.lastSilentTry > 120000 && !document.hidden) {
        this.lastSilentTry = Date.now();
        try { await this.acquire('none'); return this.token; } catch (e) { /* নীরব নবায়ন হয়নি */ }
      }
      const err = new Error('reauth_required');
      err.reauth = true;
      throw err;
    },

    clear() { this.token = null; this.expiresAt = 0; }
  };

  /* ============================== লগইন স্ক্রিন ============================== */
  function showLoginScreen(mode) {
    return new Promise(resolve => {
      injectStyle();
      const old = $('#serp-auth'); if (old) old.remove();
      const el = document.createElement('div');
      el.id = 'serp-auth';
      const maskedList = allowed.map(maskEmail).join(', ');
      el.innerHTML = `
        <div class="card">
          <div class="lock">🔐</div>
          <h1>${mode === 'lock' ? 'সেশন লক করা হয়েছে' : 'স্মার্ট স্কুল ইআরপি — নিরাপদ লগইন'}</h1>
          <p class="sub">${mode === 'lock' ? 'নিষ্ক্রিয় থাকায় নিরাপত্তার জন্য লক হয়েছে। আবার লগইন করুন।' : 'শুধুমাত্র অনুমোদিত Google অ্যাকাউন্ট দিয়ে প্রবেশ করা যাবে।'}<br><b>${esc(maskedList)}</b></p>
          <button class="gbtn" id="serp-login-btn" type="button">
            <svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
            <span>Google অ্যাকাউন্ট দিয়ে লগইন</span>
          </button>
          <div class="msg" id="serp-msg"></div>
          <div class="foot">🔒 লগইনের পর সব তথ্য মালিকের Google Drive-এর শেয়ার্ড ফোল্ডারে নিরাপদে সিঙ্ক হবে এবং অনুমোদিত সব ব্যবহারকারীর সব ডিভাইসে নিজে থেকে আপডেট থাকবে।</div>
          <div class="serp-credit">Developed by ${esc(CONFIG.CREDIT.NAME_EN)} (${esc(CONFIG.CREDIT.NAME_BN)})</div>
        </div>`;
      document.body.appendChild(el);
      const btn = $('#serp-login-btn', el);
      const msg = $('#serp-msg', el);
      const show = (t, cls) => { msg.className = 'msg ' + cls; msg.textContent = t; };

      if (!configOK) {
        btn.disabled = true;
        show('⚠ সেটআপ অসম্পূর্ণ: secure-login.js ফাইলের উপরে CLIENT_ID ও ALLOWED_EMAILS সেট করুন।\n(নিরাপত্তার জন্য সেটআপ ছাড়া অ্যাপ খুলবে না।)', 'err');
        return;
      }

      btn.onclick = async () => {
        btn.disabled = true;
        show('Google-এর সাথে সংযোগ হচ্ছে…', 'info');
        try {
          await Auth.acquire('select_account');
          el.remove();
          resolve(Auth.email);
        } catch (e) {
          btn.disabled = false;
          show(e && e.message ? e.message : 'লগইন ব্যর্থ হয়েছে।', 'err');
        }
      };
    });
  }

  /* ============================== GOOGLE DRIVE ============================== */
  const Drive = {
    folderId: null,
    shared: false,
    shareWarn: '',

    async req(url, opts) {
      const token = await Auth.validToken();
      const res = await fetch(url, Object.assign({}, opts, {
        headers: Object.assign({ Authorization: 'Bearer ' + token }, (opts && opts.headers) || {})
      }));
      if (res.status === 401) { Auth.expiresAt = 0; const e = new Error('reauth_required'); e.reauth = true; throw e; }
      if (!res.ok) {
        const t = await res.text().catch(() => '');
        const e = new Error('Drive ত্রুটি ' + res.status + (t ? ': ' + t.slice(0, 160) : ''));
        e.status = res.status;
        throw e;
      }
      return res;
    },

    qs(str) { return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); },

    resetFolder() { this.folderId = null; this.shared = false; this.bkFolderId = null; this.bkParent = null; lsDel(LS.folder); },

    /** মালিকের তৈরি শেয়ার্ড ফোল্ডার খোঁজা (মালিক যাচাই করা হয় — অন্য কারও একই নামের ফোল্ডার ধরা হবে না) */
    async findFolder() {
      const q = `mimeType='${FOLDER_MIME}' and name='${this.qs(CONFIG.SHARED_FOLDER_NAME)}' and trashed=false`;
      const res = await this.req(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=createdTime&pageSize=50&fields=files(id,name,createdTime,owners(emailAddress))`);
      const j = await res.json();
      const mine = (j.files || []).filter(f => (f.owners || []).some(o => normMail(o.emailAddress) === normMail(OWNER)));
      return mine.length ? mine[0] : null;          // একাধিক থাকলে সবচেয়ে পুরোনোটি (সবাই একই ফোল্ডারে যাবে)
    },

    /** শেয়ার্ড ফোল্ডারের আইডি। মালিক হলে না থাকলে তৈরি করে ও সবার সাথে শেয়ার করে */
    async ensureFolder() {
      if (this.folderId) return this.folderId;
      const c = jget(LS.folder, null);
      let id = (c && c.email === Auth.email && c.id) ? c.id : null;
      if (!id) {
        let f = await this.findFolder();
        if (!f) {
          if (normMail(Auth.email) !== normMail(OWNER)) {
            const e = new Error('শেয়ার্ড ডাটা ফোল্ডার পাওয়া যায়নি।\nমালিক (' + maskEmail(OWNER) + ') কে একবার এই সফটওয়্যারে লগইন করতে বলুন — তখন ফোল্ডারটি আপনার সাথে শেয়ার হবে। এরপর এখানে আবার চেষ্টা করুন।');
            e.noFolder = true;
            throw e;
          }
          const res = await this.req('https://www.googleapis.com/drive/v3/files?fields=id,name', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: CONFIG.SHARED_FOLDER_NAME, mimeType: FOLDER_MIME })
          });
          f = await res.json();
        }
        id = f.id;
        lsSet(LS.folder, JSON.stringify({ email: Auth.email, id }));
      }
      this.folderId = id;
      if (normMail(Auth.email) === normMail(OWNER) && !this.shared) {
        this.shared = true;
        await this.shareAll(id);                   // ব্যর্থ হলেও লগইন আটকাবে না (ভেতরে ধরা হয়)
        await this.migrateLegacy(id);
      }
      return id;
    },

    /** শুধুমাত্র মালিক: ALLOWED_EMAILS-এর সবাইকে ফোল্ডারে এডিটর বানানো, তালিকার বাইরের কাউকে সরানো */
    async shareAll(id) {
      this.shareWarn = '';
      try {
        const res = await this.req(`https://www.googleapis.com/drive/v3/files/${id}/permissions?fields=permissions(id,type,role,emailAddress)&pageSize=100`);
        const perms = (await res.json()).permissions || [];
        const have = new Map();
        perms.forEach(p => { if (p.type === 'user' && p.emailAddress) have.set(normMail(p.emailAddress), p); });
        const allowedN = allowed.map(normMail);
        const failed = [];
        for (const em of allowed) {
          const n = normMail(em);
          if (n === normMail(OWNER)) continue;
          const p = have.get(n);
          if (p && (p.role === 'writer' || p.role === 'owner')) continue;
          try {
            if (p) {
              await this.req(`https://www.googleapis.com/drive/v3/files/${id}/permissions/${p.id}`, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'writer' })
              });
            } else {
              await this.req(`https://www.googleapis.com/drive/v3/files/${id}/permissions?sendNotificationEmail=false&fields=id`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'user', role: 'writer', emailAddress: em })
              });
            }
          } catch (e) { if (e && e.reauth) throw e; failed.push(em); }
        }
        for (const [n, p] of have) {
          if (n === normMail(OWNER) || allowedN.includes(n) || p.role === 'owner') continue;
          try { await this.req(`https://www.googleapis.com/drive/v3/files/${id}/permissions/${p.id}`, { method: 'DELETE' }); }
          catch (e) { if (e && e.reauth) throw e; }
        }
        if (failed.length) this.shareWarn = 'এই ইমেইলে ফোল্ডার শেয়ার করা যায়নি (ইমেইল ঠিক আছে কিনা দেখুন): ' + failed.join(', ');
      } catch (e) {
        if (e && e.reauth) throw e;
        this.shareWarn = 'শেয়ার সেটআপ সম্পূর্ণ হয়নি: ' + ((e && e.message) || e);
      }
    },

    /** শুধুমাত্র মালিক, একবার: আগের (একক-ইউজার) appDataFolder-এর ডাটা নতুন শেয়ার্ড ফোল্ডারে কপি */
    async migrateLegacy(id) {
      if (lsGet(LS.migrated) === 'true') return;
      try {
        const cur = await this.listIn(id);
        if (Object.keys(cur).some(n => n.indexOf(FILE_PREFIX) === 0 || n === LEGACY_FILE)) { lsSet(LS.migrated, 'true'); return; }
        const q = encodeURIComponent('trashed=false');
        const res = await this.req(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&orderBy=modifiedTime%20desc&pageSize=100&fields=files(id,name,modifiedTime)`);
        const old = {};
        ((await res.json()).files || []).forEach(f => { if (!old[f.name]) old[f.name] = f; });
        for (const n of Object.keys(old)) {
          if (n.indexOf(FILE_PREFIX) !== 0 && n !== LEGACY_FILE) continue;
          await this.upload(null, n, await this.download(old[n].id));
        }
        lsSet(LS.migrated, 'true');
      } catch (e) { if (e && e.reauth) throw e; /* appdata অনুমতি নেই বা ফাঁকা — গুরুতর নয়, পরের বার আবার চেষ্টা হবে */ }
    },

    async listIn(id) {
      const q = encodeURIComponent(`'${id}' in parents and trashed=false`);
      const res = await this.req(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime&pageSize=100&fields=files(id,name,modifiedTime,createdTime,size)`);
      const j = await res.json();
      const map = {};
      // একই নামে একাধিক ফাইল (দুজন একসাথে প্রথমবার বানালে) হলে সবাই সবচেয়ে পুরোনোটি ধরবে — তাই সবার ডাটা একই ফাইলে মেলে
      (j.files || []).forEach(f => { if (!map[f.name]) map[f.name] = f; });
      return map;
    },

    /** শেয়ার্ড ফোল্ডারের সব ফাইল (নাম → ফাইল) — একটিই হালকা রিকোয়েস্ট */
    async listAll() {
      try {
        return await this.listIn(await this.ensureFolder());
      } catch (e) {
        if (e && (e.status === 404 || e.status === 403) && !e.reauth && !e.noFolder) {      // ফোল্ডার মুছে/সরে গেছে বা অ্যাক্সেস গেছে — আবার খুঁজে দেখা
          this.resetFolder();
          return await this.listIn(await this.ensureFolder());
        }
        throw e;
      }
    },

    /** শেয়ার্ড ফোল্ডারের ভেতরে দৈনিক-ব্যাকআপের সাব-ফোল্ডার (না থাকলে তৈরি)। আলাদা সাব-ফোল্ডার জরুরি: নইলে শত শত ব্যাকআপ ফাইল
     *  মূল ফোল্ডারের তালিকা (pageSize=100) ভরে সিঙ্কের ডাটা-ফাইল খুঁজে পাওয়া আটকে দিত। */
    bkFolderId: null,
    bkParent: null,
    async ensureBackupFolder() {
      const parent = await this.ensureFolder();
      if (this.bkFolderId && this.bkParent === parent) return this.bkFolderId;
      const nm = CONFIG.DAILY_BACKUP.FOLDER_NAME;
      const q = `'${parent}' in parents and mimeType='${FOLDER_MIME}' and name='${this.qs(nm)}' and trashed=false`;
      const res = await this.req(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=createdTime&pageSize=10&fields=files(id,name)`);
      let f = ((await res.json()).files || [])[0];
      if (!f) {
        const c = await this.req('https://www.googleapis.com/drive/v3/files?fields=id,name', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: nm, mimeType: FOLDER_MIME, parents: [parent] })
        });
        f = await c.json();
      }
      this.bkFolderId = f.id; this.bkParent = parent;
      return f.id;
    },

    /** ফোল্ডারের ভেতরে নির্দিষ্ট নামের ফাইল (সবচেয়ে পুরোনোটি) */
    async findInFolder(folderId, name) {
      const q = `'${folderId}' in parents and name='${this.qs(name)}' and trashed=false`;
      const res = await this.req(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=createdTime&pageSize=5&fields=files(id,name,modifiedTime,size)`);
      return ((await res.json()).files || [])[0] || null;
    },

    async modTime(id) {
      const res = await this.req(`https://www.googleapis.com/drive/v3/files/${id}?fields=modifiedTime`);
      return (await res.json()).modifiedTime;
    },

    async download(id) {
      const res = await this.req(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
      return res.text();
    },

    async upload(existingId, name, jsonText, parentId) {
      const parent = existingId ? null : (parentId || await this.ensureFolder());
      const meta = existingId ? { name } : { name, parents: [parent] };
      const fields = 'id,modifiedTime';
      const method = existingId ? 'PATCH' : 'POST';
      const base = 'https://www.googleapis.com/upload/drive/v3/files' + (existingId ? '/' + existingId : '');
      const bytes = new Blob([jsonText]).size;

      if (bytes > 4 * 1024 * 1024) {
        const init = await this.req(`${base}?uploadType=resumable&fields=${fields}`, {
          method,
          headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json' },
          body: JSON.stringify(meta)
        });
        const loc = init.headers.get('Location');
        if (loc) {
          const put = await fetch(loc, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: jsonText });
          if (!put.ok) throw new Error('Drive আপলোড ব্যর্থ ' + put.status);
          return put.json();
        }
      }
      const boundary = 'serp' + Math.random().toString(36).slice(2);
      const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${jsonText}\r\n--${boundary}--`;
      const res = await this.req(`${base}?uploadType=multipart&fields=${fields}`, {
        method,
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body
      });
      return res.json();
    }
  };

  /* ============================ লোকাল ডাটা পড়া/লেখা ============================ */
  async function readStore(store) {
    if (store === 'settings') { const s = await App.db.get('settings', 'main'); return s ? [s] : []; }
    return App.db.getAll(store);
  }

  async function localHasData() {
    const st = await App.db.get('settings', 'main');
    if (st && (st.nameBn || st.nameEn || st.eiin)) return true;
    for (const s of ['students', 'marks', 'attendance', 'fees', 'qrattendance']) {
      if ((await App.db.getAll(s)).length) return true;
    }
    return false;
  }

  /** মার্জের ফলাফল লোকাল IndexedDB-তে বসানো (স্ট্যাম্প/ট্র্যাকিং এড়িয়ে — মূল মেথড দিয়ে) */
  async function writeLocal(store, toPut, toDel) {
    const db = App.db;
    if (toDel.length) for (const k of toDel) await RAW.delete.call(db, store, store === 'settings' ? 'main' : k);
    if (toPut.length) {
      if (store === 'settings') {
        const cur = await db.get('settings', 'main');
        const next = Object.assign({}, toPut[0]);
        if (cur) { next.theme = cur.theme; next.activeSession = cur.activeSession; }       // এগুলো প্রতি ডিভাইসের নিজস্ব
        if (Array.isArray(next.sessions) && next.activeSession && !next.sessions.includes(next.activeSession)) next.sessions = next.sessions.concat(next.activeSession).sort();
        await RAW.put.call(db, 'settings', next);
      }
      else await RAW.bulkPut.call(db, store, toPut);
    }
  }

  /** ম্যানুয়াল সম্পূর্ণ রিস্টোর: লোকাল ডাটা Drive-এর ডাটা দিয়ে প্রতিস্থাপন */
  async function replaceLocalStore(store, records) {
    const db = App.db;
    if (store === 'settings') { if (records[0]) await RAW.put.call(db, 'settings', records[0]); return; }
    await RAW.clear.call(db, store);
    if (records.length) await RAW.bulkPut.call(db, store, records);
  }

  async function downloadLocalSnapshot(prefix) {
    const p = { meta: { app: 'SchoolERP_BD_v5', exportedAt: new Date().toISOString(), source: 'local-snapshot', schema: 2 }, settings: await App.db.get('settings', 'main') || App.settings };
    for (const s of DATA_STORES) p[s] = await App.db.getAll(s);
    const blob = new Blob([JSON.stringify(p)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${prefix}_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  /* ============================== সিঙ্ক ইঞ্জিন ============================== */
  const Sync = {
    enabled: false,
    appReady: false,
    paused: false,            // লক স্ক্রিনে থাকলে true
    running: false,
    again: false,
    timer: null,
    pollTimer: null,
    needAuth: false,
    state: 'idle',
    lastError: '',
    pendingUI: false,
    lastToast: 0,

    mtimes() { return jget(LS.mtime, {}); },
    setMtime(store, v) { const m = this.mtimes(); m[store] = v; lsSet(LS.mtime, JSON.stringify(m)); },

    isDirty() { return Track.isDirty(); },

    markDirty(store) {
      Track.markDirty(store);
      if (!this.enabled) return;
      this.setState('wait');
      this.schedule(CONFIG.AUTO_BACKUP_DELAY_SEC * 1000);
    },

    schedule(ms) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.cycle(), ms);
    },

    setState(s, err) {
      this.state = s;
      this.lastError = err || '';
      UI.refresh();
    },

    startPolling() {
      clearInterval(this.pollTimer);
      const tick = () => {
        if (!this.enabled || this.paused || this.needAuth || this.running) return;
        if (this.pendingUI && this.appReady && !(App.isUserEditing && App.isUserEditing())) this.refreshUI();
        this.cycle({ poll: true });
      };
      this.pollTimer = setInterval(tick, Math.max(5, CONFIG.POLL_SEC) * 1000);
    },

    /** একটি পূর্ণ সিঙ্ক রাউন্ড: Drive-এর পরিবর্তন টানা → মার্জ → লোকালে বসানো → আপলোড */
    async cycle(opts) {
      opts = opts || {};
      if (!this.enabled || this.paused) return false;
      if (this.running) { this.again = true; return false; }
      if (!navigator.onLine) { if (!opts.poll) this.setState('err', 'ইন্টারনেট নেই — সংযোগ ফিরলে অটো সিঙ্ক হবে'); return false; }
      if (this.needAuth && !opts.manual) return false;
      this.running = true;
      clearTimeout(this.timer);
      let localChanged = false;
      try {
        if (!opts.poll) this.setState('busy');
        const files = await Drive.listAll();
        this.needAuth = false;
        const mt = this.mtimes();
        const dirty = Track.dirtySet();
        const legacy = files[LEGACY_FILE];
        const hasAnyV2 = ALL_STORES.some(s => files[FILE_PREFIX + s + '.json']);
        let legacyData = null;

        // v1 এর পুরোনো একক ব্যাকআপ থেকে একবার ডাটা আনা (নতুন ফাইল এখনো নেই এমন অবস্থায়)
        if (!hasAnyV2 && legacy && !jget('serp_legacy_done', false)) {
          try { legacyData = JSON.parse(await Drive.download(legacy.id)); } catch (e) { legacyData = null; }
          if (!legacyData || !legacyData.meta || legacyData.meta.app !== 'SchoolERP_BD_v5') legacyData = null;
        }

        for (const store of ALL_STORES) {
          const name = FILE_PREFIX + store + '.json';
          let rf = files[name];
          let forcePull = false;

          // দুজন একই সময়ে লিখলে: আপলোডের ঠিক আগে ফাইল আবার যাচাই — বদলে গেলে নতুন ডাটা টেনে মার্জ করে তবেই আপলোড (সর্বোচ্চ ৩ বার)
          for (let attempt = 0; attempt < 3; attempt++) {
            const needPull = !!rf && (forcePull || rf.modifiedTime !== mt[store]);
            let needPush = dirty.has(store) || !!opts.force || attempt > 0;
            const seqDirty = dirty.has(store);

            let remoteRecs = null, remoteTomb = {};
            if (needPull) {
              const j = JSON.parse(await Drive.download(rf.id));
              if (!j || !Array.isArray(j.records)) throw new Error('Drive-এর ' + store + ' ফাইলের ফরম্যাট সঠিক নয়');
              remoteRecs = j.records; remoteTomb = j.tombstones || {};
            } else if (!rf && legacyData) {
              remoteRecs = store === 'settings' ? (legacyData.settings ? [legacyData.settings] : []) : (Array.isArray(legacyData[store]) ? legacyData[store] : []);
              needPush = true;                                       // নতুন ফরম্যাটে ফাইল তৈরি করতে হবে
            }

            const localRecs = await readStore(store);
            if (!rf && !legacyData && localRecs.length) needPush = true;   // Drive-এ নেই, লোকালে আছে

            if (!remoteRecs && !needPush) break;                      // কিছুই করার নেই

            let outRecs = localRecs, outTomb = Track.tomb[store] || {}, remoteChanged = true;
            if (remoteRecs) {
              const m = Merge.store(store, localRecs, Track.tomb[store] || {}, remoteRecs, remoteTomb, Date.now());
              if (m.localChanged) { await writeLocal(store, m.toPut, m.toDel); localChanged = true; }
              outRecs = m.records; outTomb = m.tomb; remoteChanged = m.remoteChanged || needPush || !rf;
              Track.tomb[store] = m.tomb; Track.saveTomb();
            }

            if (remoteChanged || opts.force) {
              if (rf && attempt < 2) {
                let cur = null;
                try { cur = await Drive.modTime(rf.id); } catch (e) { if (e && e.reauth) throw e; }
                if (cur && cur !== rf.modifiedTime) { rf = Object.assign({}, rf, { modifiedTime: cur }); forcePull = true; continue; }
              }
              const payload = { schema: 2, store, savedAt: new Date().toISOString(), records: outRecs, tombstones: outTomb };
              const up = await Drive.upload(rf ? rf.id : null, name, JSON.stringify(payload));
              this.setMtime(store, up.modifiedTime);
            } else if (rf) {
              this.setMtime(store, rf.modifiedTime);
            }
            if (seqDirty) { const d = Track.dirtySet(); d.delete(store); lsSet(LS.dirty, JSON.stringify([...d])); }
            break;
          }
        }

        if (legacyData) lsSet('serp_legacy_done', 'true');
        lsSet(LS.last, new Date().toISOString());
        // সিঙ্ক চলার সময় নতুন লেখা পড়লে (dirty ফিরে এলে) আবার শিডিউল
        if (Track.isDirty()) this.schedule(1500);
        this.setState(Track.isDirty() ? 'wait' : 'ok');
        if (localChanged) this.onRemoteChanges();
        setTimeout(() => DailyBackup.maybe(), 1500);           // সিঙ্ক শেষ হলে দৈনিক ব্যাকআপের সুযোগ দেখা
        return true;
      } catch (e) {
        this.handleError(e);
        return false;
      } finally {
        this.running = false;
        if (this.again) { this.again = false; this.schedule(800); }
      }
    },

    handleError(e) {
      const m = (e && e.message) || String(e);
      if ((e && e.reauth) || /reauth_required|popup|access_denied|immediate_failed|interaction_required|login_required|consent|অ্যাকাউন্ট বদল/i.test(m)) {
        this.needAuth = true;
        this.setState('err', 'Drive সংযোগের মেয়াদ শেষ — নিচের স্ট্যাটাস বোতামে ক্লিক করে পুনরায় সংযোগ করুন (ডাটা এই ডিভাইসে নিরাপদ আছে)');
      } else {
        this.setState('err', m);
        this.schedule(30000);
      }
    },

    /** অন্য ডিভাইসের পরিবর্তন লোকালে বসানো হয়েছে → স্ক্রিন আপডেট (কেউ গ্রিডে কাজ করছে হলে অপেক্ষা) */
    onRemoteChanges() {
      if (!this.appReady) return;
      if (App.isUserEditing && App.isUserEditing()) { this.pendingUI = true; return; }
      this.refreshUI();
    },

    async refreshUI() {
      this.pendingUI = false;
      try {
        await App.loadAllFromDB();
        App.renderSessionSelectors();
        const ae = document.activeElement;
        if (!(ae && ae.closest && ae.closest('#school-settings-form'))) App.bindSettingUI();
        App.syncAllUI();
        const fl = document.getElementById('fee-ledger-modal');
        if (fl && !fl.classList.contains('hidden') && App.renderFeeLedger) App.renderFeeLedger();
        if (App.activeTab === 'qratt' && App.renderQrAttendance && !App._qrStream) App.renderQrAttendance();
        if (App.renderFeeMultiList) { try { App.renderFeeMultiList(); } catch (e) { /* ignore */ } }
        if (Date.now() - this.lastToast > 15000 && App.toast) { this.lastToast = Date.now(); App.toast('☁ অন্য ডিভাইসের নতুন তথ্য সিঙ্ক হয়েছে'); }
      } catch (e) { console.error(e); }
    },

    /** Drive থেকে সম্পূর্ণ রিস্টোর (লোকাল প্রতিস্থাপন) — ম্যানুয়াল */
    async restoreAll() {
      const files = await Drive.listAll();
      let any = false;
      for (const store of ALL_STORES) {
        const rf = files[FILE_PREFIX + store + '.json'];
        if (!rf) continue;
        any = true;
        const j = JSON.parse(await Drive.download(rf.id));
        if (!j || !Array.isArray(j.records)) throw new Error('ব্যাকআপ ফাইলের ফরম্যাট সঠিক নয়।');
        await replaceLocalStore(store, j.records);
        Track.tomb[store] = j.tombstones || {};
        this.setMtime(store, rf.modifiedTime);
      }
      if (!any) {
        const legacy = files[LEGACY_FILE];
        if (!legacy) throw new Error('Drive-এ কোনো ব্যাকআপ পাওয়া যায়নি।');
        const data = JSON.parse(await Drive.download(legacy.id));
        if (!data || !data.meta || data.meta.app !== 'SchoolERP_BD_v5') throw new Error('ব্যাকআপ ফাইলের ফরম্যাট সঠিক নয়।');
        await replaceLocalStore('settings', data.settings ? [data.settings] : []);
        for (const s of DATA_STORES) if (Array.isArray(data[s])) await replaceLocalStore(s, data[s]);
      }
      Track.saveTomb();
      lsDel(LS.dirty);
      lsSet(LS.last, new Date().toISOString());
    },

    /** লগইনের ঠিক পর, অ্যাপ চালুর আগে একবার */
    async initialSync() {
      await App.db.init();
      this.enabled = true;
      const has = await localHasData();
      this.setState('busy');
      // নতুন ডিভাইস/খালি লোকাল: প্রথমে Drive-এর সব ডাটা টেনে আনা
      if (!has) lsDel(LS.mtime);
      await this.cycle({ manual: true });
      this.startPolling();
    },

    /** রিফ্রেশের পর সেশন পুনরুদ্ধার হলে: অ্যাপ আগে লোকাল ডাটা দিয়ে খুলে যায়, সিঙ্ক ব্যাকগ্রাউন্ডে চলে */
    async backgroundStart() {
      this.enabled = true;
      try { if (!(await localHasData())) lsDel(LS.mtime); } catch (e) { /* ignore */ }
      this.startPolling();
      this.cycle({ manual: true });
      // টোকেন না থাকলে প্রথম ক্লিকেই (ইউজার-জেসচার) নীরব নবায়নের চেষ্টা — না হলে "পুনরায় সংযোগ" বোতাম থাকে
      const once = () => {
        document.removeEventListener('pointerdown', once, true);
        if (!this.needAuth) return;
        Auth.acquire('none').then(() => { this.needAuth = false; this.cycle({ manual: true }); }).catch(() => {});
      };
      document.addEventListener('pointerdown', once, true);
    },

    /** নতুন শিক্ষার্থী/রশিদ তৈরির ঠিক আগে — অন্য ডিভাইসে একই আইডি/নম্বর তৈরি হওয়া ঠেকাতে */
    async pullNow() {
      if (!this.enabled || this.paused || this.needAuth || !navigator.onLine) return;
      try {
        await Promise.race([this.cycle({ poll: true }), new Promise(r => setTimeout(r, 4000))]);
        if (this.appReady && App.loadAllFromDB) await App.loadAllFromDB();
      } catch (e) { /* ignore */ }
    }
  };

  /* ============================== দৈনিক Drive ব্যাকআপ ============================== */
  const DailyBackup = {
    running: false,
    lastTry: 0,
    lastErr: '',

    todayStr() {                                  // স্থানীয় তারিখ (UTC নয় — বাংলাদেশে রাত ১২টা–ভোর ৬টায় আগের দিন দেখাত)
      const d = new Date(), p = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    },
    doneDay() { return lsGet(LS.daily) || ''; },
    fileName(day) {
      const eiin = String((App.settings && App.settings.eiin) || '').replace(/[^\w-]/g, '') || 'NA';
      return `School_Full_Backup_${eiin}_${day}.json`;
    },
    canRun() {
      const C = CONFIG.DAILY_BACKUP;
      return !!(C && C.ENABLED) && Sync.enabled && Sync.appReady && !Sync.paused && !Sync.needAuth && navigator.onLine && !Session.locked;
    },

    /** স্বয়ংক্রিয়: সেদিনের ব্যাকআপ না হয়ে থাকলে, সিঙ্ক শান্ত থাকলে এবং শেষ চেষ্টার ৫ মিনিট পর */
    maybe() {
      if (this.running || !this.canRun()) return;
      if (this.doneDay() === this.todayStr()) return;
      if (Track.isDirty() || Sync.running) return;
      if (Date.now() - this.lastTry < 5 * 60 * 1000) return;
      this.run({}).catch(() => { /* ত্রুটি lastErr-এ আছে; পরে আবার চেষ্টা হবে */ });
    },

    /** opts.force = true হলে আজকের ফাইল থাকলেও নতুন ডাটা দিয়ে হালনাগাদ করে */
    async run(opts) {
      opts = opts || {};
      if (this.running) return { busy: true };
      this.running = true; this.lastTry = Date.now(); UI.refresh();
      try {
        const day = this.todayStr();               // মাঝরাতে তারিখ বদলালেও এই রানের ফাইলনাম স্থির
        const name = this.fileName(day);
        const folder = await Drive.ensureBackupFolder();
        const existing = await Drive.findInFolder(folder, name);
        let result;
        if (existing && !opts.force) {
          result = { name, skipped: true };       // আজকের ফাইল আগেই (অন্য ডিভাইস/ব্যবহারকারী) বানিয়েছে
        } else {
          const payload = App.buildBackupPayload ? await App.buildBackupPayload() : { meta: { app: 'SchoolERP_BD_v5', exportedAt: new Date().toISOString() } };
          await Drive.upload(existing ? existing.id : null, name, JSON.stringify(payload, null, 2), folder);
          result = { name, updated: !!existing };
        }
        lsSet(LS.daily, day); lsSet(LS.dailyAt, new Date().toISOString());
        this.lastErr = '';
        return result;
      } catch (e) {
        this.lastErr = 'ডেইলি ব্যাকআপ: ' + ((e && e.message) || e);
        if (e && (e.status === 404 || e.status === 403)) Drive.bkFolderId = null;   // সাব-ফোল্ডার সরে/মুছে গেলে পরের বার আবার খুঁজবে
        throw e;
      } finally {
        this.running = false; UI.refresh();
      }
    }
  };

  /* ============================== ফ্লোটিং স্ট্যাটাস উইজেট ============================== */
  const UI = {
    el: null,
    mount() {
      if (this.el) return;
      injectStyle();
      const w = document.createElement('div');
      w.id = 'serp-widget';
      w.className = 'no-print';
      w.innerHTML = `
        <div id="serp-panel">
          <div class="row">👤 <b id="serp-p-mail"></b></div>
          <div class="row">☁ শেষ সিঙ্ক: <b id="serp-p-last">—</b></div>
          <div class="row">🗓 দৈনিক ব্যাকআপ: <b id="serp-p-daily">—</b></div>
          <div class="row" style="color:#475569">🔄 অন্য ব্যবহারকারী/ডিভাইসের পরিবর্তন প্রতি ${Math.max(5, CONFIG.POLL_SEC)} সেকেন্ডে আসে</div>
          <div class="row" id="serp-p-err" style="color:#be123c;display:none"></div>
          <button class="b1" id="serp-b-sync" type="button">⟳ এখনই সিঙ্ক করুন</button>
          <button class="b3" id="serp-b-daily" type="button">🗓 এখনই Drive-এ ব্যাকআপ নিন</button>
          <button class="b2" id="serp-b-restore" type="button">⬇ Drive থেকে সম্পূর্ণ রিস্টোর</button>
          <button class="b3" id="serp-b-credit" type="button">©</button>
          <button class="b3" id="serp-b-logout" type="button">⎋ লগআউট</button>
          <button class="b4" id="serp-b-wipe" type="button">🧹 লগআউট ও এই ডিভাইস থেকে ডাটা মুছুন</button>
        </div>
        <div id="serp-pill" class="wait" role="button" tabindex="0"><span class="dot"></span><span id="serp-pill-t">Drive</span></div>`;
      document.body.appendChild(w);
      this.el = w;

      const reconnect = async () => {
        try { await Auth.acquire('select_account'); Sync.needAuth = false; Sync.setState('busy'); await Sync.cycle({ manual: true }); }
        catch (e) { Sync.handleError(e); }
      };
      $('#serp-pill', w).onclick = () => {
        if (Sync.needAuth) return reconnect();                // ইউজারের ক্লিক = পপআপ খোলার অনুমতি
        $('#serp-panel', w).classList.toggle('open'); UI.refresh();
      };
      $('#serp-b-sync', w).onclick = async () => {
        if (Sync.needAuth) return reconnect();
        await Sync.cycle({ manual: true, force: true });
      };
      $('#serp-b-daily', w).onclick = async () => {
        if (Sync.needAuth) return reconnect();
        try {
          const r = await DailyBackup.run({ force: true });
          App.toast && App.toast(r && r.name ? `Drive-এ ব্যাকআপ সম্পন্ন: ${r.name}` : 'ব্যাকআপ চলছে — একটু অপেক্ষা করুন');
        } catch (e) {
          if (e && e.reauth) { Sync.needAuth = true; Sync.setState('err', 'Drive সংযোগের মেয়াদ শেষ — স্ট্যাটাস বোতামে ক্লিক করে পুনরায় সংযোগ করুন'); }
          else App.toast && App.toast('ডেইলি ব্যাকআপ ব্যর্থ: ' + ((e && e.message) || e), 'error');
        }
      };
      $('#serp-b-restore', w).onclick = async () => {
        const c = await askChoice('Drive থেকে সম্পূর্ণ রিস্টোর', 'এই ডিভাইসের বর্তমান ডাটা Drive-এর ডাটা দিয়ে সম্পূর্ণ বদলে যাবে। (আগে একটি ব্যাকআপ ফাইল ডাউনলোড হবে)', [
          { value: 'y', label: 'হ্যাঁ, রিস্টোর করুন', bg: '#f59e0b', fg: '#451a03' }, { value: 'n', label: 'বাতিল' }]);
        if (c !== 'y') return;
        try {
          if (Sync.needAuth) await Auth.acquire('select_account');
          Sync.needAuth = false;
          Sync.setState('busy');
          await downloadLocalSnapshot('Local_Before_DriveRestore');
          await Sync.restoreAll();
          await Sync.refreshUI();
          Sync.setState('ok');
          App.toast && App.toast('Drive থেকে ডাটা রিস্টোর হয়েছে!');
        } catch (e) { Sync.handleError(e); }
      };
      $('#serp-b-credit', w).onclick = () => Credit.toggle();
      Credit.label();
      $('#serp-b-logout', w).onclick = () => Session.logout(false);
      $('#serp-b-wipe', w).onclick = () => Session.logout(true);
      document.addEventListener('click', ev => { if (!w.contains(ev.target)) $('#serp-panel', w).classList.remove('open'); });
    },
    refresh() {
      if (!this.el) return;
      const pill = $('#serp-pill', this.el), t = $('#serp-pill-t', this.el);
      let key = Sync.state;
      if (Sync.needAuth) key = 'auth';
      const map = {
        ok: ['ok', '☁ সিঙ্ক হয়েছে'], busy: ['busy', '☁ সিঙ্ক হচ্ছে…'], wait: ['wait', '☁ আপলোড অপেক্ষমান'],
        err: ['err', '☁ সিঙ্ক ত্রুটি'], auth: ['auth', '🔑 পুনরায় সংযোগ করুন'], idle: ['wait', '☁ Drive']
      };
      const m = map[key] || map.idle;
      pill.className = m[0]; t.textContent = m[1];
      $('#serp-p-mail', this.el).textContent = Auth.email || '';
      const last = lsGet(LS.last);
      $('#serp-p-last', this.el).textContent = last ? fmtTime(last) : '—';
      const er = $('#serp-p-err', this.el);
      const dd = $('#serp-p-daily', this.el);
      if (dd) {
        const d = lsGet(LS.daily);
        dd.textContent = !(CONFIG.DAILY_BACKUP && CONFIG.DAILY_BACKUP.ENABLED) ? 'বন্ধ'
          : DailyBackup.running ? 'চলছে…'
          : d ? (d === DailyBackup.todayStr() ? `✓ আজ (${d})` : `শেষ: ${d}`) : 'এখনো হয়নি';
      }
      const warn = Sync.lastError || Drive.shareWarn || DailyBackup.lastErr;
      er.style.display = warn ? 'block' : 'none';
      er.textContent = warn;
    }
  };

  /* ============================ সেশন / লক / লগআউট ============================ */
  const Session = {
    idleTimer: null,
    locked: false,
    hadSession: false,
    lastTouch: 0,

    /** লগইন সফল হলে: এই ব্রাউজারে সেশন মনে রাখা (সর্বোচ্চ REMEMBER_LOGIN_DAYS দিন, নিষ্ক্রিয়তার সীমা IDLE_LOCK_MINUTES) */
    remember() {
      if (!Auth.email) return;
      lsSet(LS.sess, JSON.stringify({ email: Auth.email, exp: Date.now() + CONFIG.REMEMBER_LOGIN_DAYS * 864e5, last: Date.now(), locked: false }));
    },
    /** রিফ্রেশের পর: সেশন বৈধ থাকলে ইমেইল ফেরত দেয়, নইলে null (তখন লগইন স্ক্রিন আসবে) */
    restore() {
      const s = jget(LS.sess, null);
      this.hadSession = !!s;
      if (!configOK || !s || !s.email || s.locked) return null;
      if (!allowed.map(normMail).includes(normMail(s.email))) return null;
      if (!(CONFIG.REMEMBER_LOGIN_DAYS > 0) || Date.now() > Number(s.exp || 0)) return null;
      if (CONFIG.IDLE_LOCK_MINUTES && Date.now() - Number(s.last || 0) > CONFIG.IDLE_LOCK_MINUTES * 60000) return null;
      Auth.email = String(s.email).toLowerCase();
      return Auth.email;
    },
    touch() {
      const n = Date.now(); if (n - this.lastTouch < 10000) return; this.lastTouch = n;
      const s = jget(LS.sess, null); if (!s || s.locked) return; s.last = n; lsSet(LS.sess, JSON.stringify(s));
    },
    setLocked(v) { const s = jget(LS.sess, null); if (!s) return; s.locked = !!v; lsSet(LS.sess, JSON.stringify(s)); },
    forget() { lsDel(LS.sess); },

    startIdleWatch() {
      if (!CONFIG.IDLE_LOCK_MINUTES) return;
      let last = 0;
      const bump = () => {
        const n = Date.now(); if (n - last < 1000) return; last = n; this.touch();
        clearTimeout(this.idleTimer);
        if (!this.locked) this.idleTimer = setTimeout(() => this.lock(), CONFIG.IDLE_LOCK_MINUTES * 60000);
      };
      ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'].forEach(ev => document.addEventListener(ev, bump, { passive: true }));
      bump();
    },

    async lock() {
      if (this.locked) return;
      this.locked = true;
      this.setLocked(true);                // রিফ্রেশ দিয়েও লক এড়ানো যাবে না
      Sync.paused = true;
      if (Sync.isDirty() && !Sync.needAuth) { Sync.paused = false; try { await Sync.cycle(); } catch (e) { /* ignore */ } Sync.paused = true; }
      const prev = Auth.email;
      Auth.clear();
      Auth.email = prev;               // একই অ্যাকাউন্টেই আবার খুলতে হবে
      const w = $('#serp-widget'); if (w) w.style.display = 'none';
      await showLoginScreen('lock');
      this.locked = false;
      this.remember();
      Sync.paused = false;
      Sync.needAuth = false;
      if (w) w.style.display = '';
      UI.refresh();
      Sync.cycle({ manual: true });
      this.startIdleWatchReset();
    },
    startIdleWatchReset() { clearTimeout(this.idleTimer); if (CONFIG.IDLE_LOCK_MINUTES) this.idleTimer = setTimeout(() => this.lock(), CONFIG.IDLE_LOCK_MINUTES * 60000); },

    async logout(wipe) {
      if (wipe) {
        const c = await askChoice('⚠ ডাটা মুছে লগআউট', 'প্রথমে সব ডাটা Drive-এ সেভ করা হবে, নিশ্চিত হলে এই ডিভাইস থেকে সব ডাটা মুছে যাবে। (পাবলিক/শেয়ার্ড কম্পিউটারের জন্য উপযোগী)', [
          { value: 'y', label: 'হ্যাঁ, মুছে লগআউট করুন', bg: '#e11d48', fg: '#fff' }, { value: 'n', label: 'বাতিল' }]);
        if (c !== 'y') return;
      }
      Sync.setState('busy');
      let ok = true;
      if (Sync.isDirty() || wipe) {
        if (Sync.needAuth) { try { await Auth.acquire('select_account'); Sync.needAuth = false; } catch (e) { ok = false; } }
        if (ok) ok = await Sync.cycle({ manual: true, force: !!wipe });
      }
      if (wipe && !ok) { Sync.setState('err', 'Drive-এ সেভ করা যায়নি'); App.toast && App.toast('Drive-এ সেভ করা যায়নি — তাই ডাটা মোছা হয়নি।', 'error'); return; }
      this.forget();
      Sync.enabled = false;
      clearInterval(Sync.pollTimer);
      if (wipe) {
        try { App.db.db && App.db.db.close(); } catch (e) { /* ignore */ }
        await new Promise(res => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = r.onerror = r.onblocked = () => res(); setTimeout(res, 1500); });
        [LS.dirty, LS.mtime, LS.last, LS.tomb, LS.theme, LS.act, LS.folder, LS.daily, LS.dailyAt, 'serp_legacy_done'].forEach(lsDel);
      }
      try { if (Auth.token) google.accounts.oauth2.revoke(Auth.token, () => {}); } catch (e) { /* ignore */ }
      Auth.clear();
      location.reload();
    }
  };

  window.addEventListener('beforeunload', e => {
    if (Sync.enabled && Sync.isDirty() && Sync.state !== 'ok') { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('online', () => { if (Sync.enabled) Sync.cycle({ manual: true }); });
  document.addEventListener('visibilitychange', () => {
    if (!Sync.enabled) return;
    if (document.hidden) { if (Sync.isDirty()) Sync.cycle(); }
    else Sync.cycle({ poll: true });                         // ট্যাবে ফিরলেই সঙ্গে সঙ্গে নতুন তথ্য আনা
  });
  window.addEventListener('focus', () => { if (Sync.enabled) Sync.cycle({ poll: true }); });

  /* ======================= App.init কে লগইনের পেছনে আটকে দেওয়া ======================= */
  /* ====================================================================================
   *  ক্রেডিট (ছোট ও হালকা) — চাইলে প্যানেলের "©" বোতামে বন্ধ/চালু করা যায়
   * ==================================================================================== */
  const Credit = {
    off() { return lsGet(LS.credit) === '1'; },
    apply() { document.body.classList.toggle('serp-credit-off', this.off()); },
    label() { const b = $('#serp-b-credit'); if (b) b.textContent = this.off() ? '© ক্রেডিট দেখান' : '© ক্রেডিট লুকান'; },
    toggle() { if (this.off()) lsDel(LS.credit); else lsSet(LS.credit, '1'); this.apply(); this.label(); },
    mount() {
      if ($('#serp-credit')) return;
      const host = $('main') || document.body;
      const d = document.createElement('div');
      d.id = 'serp-credit'; d.className = 'no-print';
      let qr = '';
      try { qr = (App.generateQRDataURL && App.generateQRDataURL(CONFIG.CREDIT.NAME_EN, 120)) || ''; } catch (e) { qr = ''; }
      d.innerHTML = (qr ? `<img alt="${esc(CONFIG.CREDIT.NAME_EN)}" src="${qr}">` : '') +
        `<span>সফটওয়্যার ডিজাইন ও ডেভেলপমেন্ট: <b>${esc(CONFIG.CREDIT.NAME_BN)}</b> (${esc(CONFIG.CREDIT.NAME_EN)})</span>`;
      host.appendChild(d);
      this.apply();
    }
  };

  /* ====================================================================================
   *  প্রোডাক্ট কি (সিক্রেট পিন)
   *  - কি টি কোথাও লেখা নেই। এর বদলে অ্যাপের মূল কিছু ফাংশন (গ্রেডিং/বিষয় লজিক) AES-256-GCM দিয়ে
   *    এনক্রিপ্ট করে তিনটি ফাইলে ভেঙে রাখা হয়েছে: index.html, app.js, secure-login.js।
   *  - সঠিক কি দিলে তবেই ডিক্রিপ্ট হয়ে অ্যাপে বসে। ভুল কি/কোনো একটি ফাইল না থাকলে অ্যাপ চলবে না।
   * ==================================================================================== */
  const NK3 = 'v1uN9+E4ZLCBbcKfBgOkT6fTHDvlZkrgsICD6WBm1v47GL+bjsaE2gNySEdyutYlRm8biuLJzaZrrohSGgem5PT3d771X1jEzD6ZOT3TSbH+tarVtKldE1msk+OY3SZGQIqrgN9xSliuggYdfR22ImUum00L4UroD+ui6XGdy9ibfVoKYDhyAhEgQ+j8BJmuUIeVjtPC7SXmGaAu5/CUz6Q+DyLXz2T9w5ZzHU6h3eqZSJKSK92WBLuvDCYruEaovnRKkiIWTm9hmsGOsdEYrEh8WnhJXDm8+kurdvkJCA9evqiE5D/kT/3AUaSHuHCj7ShmM9t2c0gDVRGfIsEzYevv3j8L3GSuaegtUZ/dGSEqtLThsWGANpKfm/l3eVHPbGGyTLRAfGhT509XoU55qDjRmc0h4tom24XgfJCguKJw4eP4sHOlXqK7wTWVPnQIsbrDCrr+43fJPqNSIskFLHubmwpjylwzdzqThQoTCHCqMm4zQflGQgIRnsAMWnxbsw5Jm0nXD76K7FilSzuaKpPAaYfWAJz0itCN/nGaIHoPG0xFU//YwyhLMcVUxHoni98aYsueodNuH0eOqRKCe9zpsbuhq4v0y1b55WdWRyMmFmwr2/xWiwjNJ6Trc2Am2rz30OPnqUpFRYC9RulxwiIjDLeSpU7efNLpfgjkmBQuKqYiv1c5+eTmOdz2rdPXUcHymCnpo443K349gNY94K5GEDcbiUifkdpWgzqw/pE1AY/LvClfmLm5gVcRdnDDZntwt/Xy8xu8X/W6VKGltMoWDQBwdNge6t4Hip2L1uJgqDyuF6IhJGkkMVy4mEhgOWqeDLMy31GeowK3rgVNoYttxuop6zqNfHBOtI6QMX9K0pjmaAR5g5wAKU4EyxTTTH4oUEsupvse9gYtOkgrUw4+8YJlgxNA3lawwnWvYINY1e/5Ar6dzeRFmKVeSRPmDkbD19+WKQszXMENrLk84cA0ra3iO4qk5BN53yuy+CCmkHTiWRfKxqAImXykj6UEQRtwH3SNeSO7YF3j3MDjoVrBhtkBXj2tgwdT6IJFk2iVrp/b5FK/QOqDbxNwU0PlyH32hM0GWJb4847IS/tMDuieuKe4CMispOtjadVhCzb5zp9mJcjzToqF383RUlqXQd7kEvI/ZsHEldViyS1mAjISQhXMIs7s9vsXvVS6ouEycakywL3QZ0ZRo7AYwE0FqPhCT4EeiYNBHFtgrbd35xFHQe2vEmiXevKpv6VbqWqVUmVXahQ+HyOe4SmHREtbPsHzfgDQYHKIqWVmcDHRRJowKCEBu2ZjUzBi/BBeO9iOuSaD/uuuNDIXSHTJvCsRrtowhYEwz7Igx6uGmrpEG5w5RCHkExKWsMqrNANFhR4lnw0h9g82yA7TOi7N00rcgiymGNuZwIc3fbcrZK5Fb1KZ2R0IGs7NO13PYGOqoSE5vgI8PcCGcWLrQnFvaj+4ds9gY5POymFsdBMbyUoC9iM6oabcEDQ+YkXiGwARn4S5NIEZ+1l28yasILIbyIGFKBCZyX+oZL/UA3NKhtul5wCX7uNPcn98jcDkNWMjwwV3rXMbo58f1EGfSN8JKWZLmot4ktDN3Hd8PqAneyRWwXJB5eTVTqUTIjl5goRUZSN0kGywzTTW7MLCG9t97Egv4B/4yAaOMCeHAq/nHxOEhZF7S0q8soO2++14ppuP0ROkLmI9/NIlzJdQsiRmr4RNR7vz9O9FvDnFBJgjLKdNxWCsHZWV2Pd88Kyo9EnX+//DpWtJwcWXpqRFQpdBOy9bP7/Qr8PHzuiL3UyASQa4bn/Np8SRXyFLwhWAc7TG4cKS9O3ObRQ9WPhF69nf/SNoAObfEUi/DbAC+0yZYl2R04R3Ltn1BqVydzk83uIkCvWRncJcnWJCKFD02gh5AhgaWTj5zhZ5B0JU8PADxTAg3Nuvuf7MltrKN9dQWY6sUA89y6kJNtwXtS18N5yv9qHaiiQcREGSXHzLF7O+R4j4YF2c58DFEMkl6DIn3fcUrSHwnaCJmpg8xTcN9dAn0fdHESkWEukHjomqvWCFnsbG1SRo/vFQeR4hLpiDcfj2niGsD5kioC76nXLoCHxqkuY=';
  const Gate = {
    installed: false,
    b64(str) { return Uint8Array.from(atob(str), c => c.charCodeAt(0)); },
    toB64(u8) { let s = ''; u8.forEach(b => { s += String.fromCharCode(b); }); return btoa(s); },
    blob() {
      const m = document.querySelector('meta[name="build-ref"]');
      const p1 = (m && m.getAttribute('content')) || '';
      let p2 = ''; try { p2 = (typeof __NK2 === 'string') ? __NK2 : ''; } catch (e) { p2 = ''; }
      return p1 + p2 + NK3;
    },
    async deriveRaw(pw, salt) {
      const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
      return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, km, 256));
    },
    async open(raw) {
      const buf = this.b64(this.blob());
      const iv = buf.slice(16, 28), ct = buf.slice(28);
      const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
    },
    install(code) {
      const fns = (new Function('return (' + code + ')'))();
      Object.assign(App, fns);
      this.installed = true;
    },
    async unlockStored() {
      const a = jget(LS.act, null);
      if (!a || !a.k || Date.now() > Number(a.exp || 0)) { lsDel(LS.act); return false; }
      try { this.install(await this.open(this.b64(a.k))); return true; } catch (e) { lsDel(LS.act); return false; }
    },
    async unlockWith(pw) {
      const salt = this.b64(this.blob()).slice(0, 16);
      const raw = await this.deriveRaw(pw, salt);
      const code = await this.open(raw);                    // ভুল কি হলে এখানেই এরর
      this.install(code);
      lsSet(LS.act, JSON.stringify({ k: this.toB64(raw), exp: Date.now() + CONFIG.REMEMBER_PRODUCT_KEY_DAYS * 864e5 }));
    },
    screen() {
      return new Promise(resolve => {
        injectStyle();
        const el = document.createElement('div');
        el.id = 'serp-gate';
        el.style.cssText = 'position:fixed;inset:0;z-index:2147483100;display:flex;align-items:center;justify-content:center;padding:16px;background:linear-gradient(135deg,#1e3a8a 0%,#312e81 55%,#115e59 100%);font-family:\'Noto Sans Bengali\',\'Hind Siliguri\',sans-serif';
        el.innerHTML = `
          <div style="width:100%;max-width:400px;background:#fff;color:#0f172a;border-radius:20px;padding:26px 22px;box-shadow:0 30px 70px -15px rgba(0,0,0,.55);text-align:center">
            <div style="font-size:34px;margin-bottom:6px">🔑</div>
            <h1 style="font-size:18px;font-weight:800;margin:0 0 4px">প্রোডাক্ট কি দিন</h1>
            <p style="font-size:13px;color:#475569;margin:0 0 14px;line-height:1.6">এই সফটওয়্যার চালু করতে সিক্রেট প্রোডাক্ট কি (পিন) প্রয়োজন।</p>
            <input id="serp-gate-in" type="password" autocomplete="off" placeholder="প্রোডাক্ট কি" />
            <button id="serp-gate-go" type="button" style="width:100%;padding:12px;border:0;border-radius:12px;background:#1d4ed8;color:#fff;font-weight:800;font-size:14px;cursor:pointer">চালু করুন</button>
            <div id="serp-gate-msg" style="margin-top:12px;font-size:13px;color:#9f1239;white-space:pre-line;min-height:18px"></div>
            <div class="serp-credit">Developed by ${esc(CONFIG.CREDIT.NAME_EN)} (${esc(CONFIG.CREDIT.NAME_BN)})</div>
          </div>`;
        document.body.appendChild(el);
        const inp = $('#serp-gate-in', el), go = $('#serp-gate-go', el), msg = $('#serp-gate-msg', el);
        setTimeout(() => inp.focus(), 50);
        const submit = async () => {
          const lock = jget(LS.gate, { n: 0, until: 0 });
          if (Date.now() < lock.until) { msg.textContent = `অনেকবার ভুল! ${Math.ceil((lock.until - Date.now()) / 1000)} সেকেন্ড পর আবার চেষ্টা করুন।`; return; }
          const v = inp.value;
          if (!v) { msg.textContent = 'প্রোডাক্ট কি লিখুন।'; return; }
          go.disabled = true; msg.style.color = '#075985'; msg.textContent = 'যাচাই হচ্ছে…';
          try {
            await this.unlockWith(v);
            lsDel(LS.gate); el.remove(); resolve();
          } catch (e) {
            go.disabled = false; msg.style.color = '#9f1239';
            const n = (lock.n || 0) + 1;
            lsSet(LS.gate, JSON.stringify({ n: n >= 5 ? 0 : n, until: n >= 5 ? Date.now() + 60000 : 0 }));
            msg.textContent = this.blob().length < 64 ? 'অ্যাপের ফাইল অসম্পূর্ণ (তিনটি ফাইলই একসাথে আপলোড করুন)।' : (n >= 5 ? 'অনেকবার ভুল! ১ মিনিট অপেক্ষা করুন।' : 'ভুল প্রোডাক্ট কি। আবার চেষ্টা করুন।');
            inp.value = ''; inp.focus();
          }
        };
        go.onclick = submit;
        inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') submit(); });
      });
    },
    async run() {
      if (this.installed) return;
      if (!(window.crypto && crypto.subtle)) throw new Error('প্রোডাক্ট কি যাচাইয়ের জন্য HTTPS (নিরাপদ সংযোগ) প্রয়োজন।');
      if (await this.unlockStored()) return;
      await this.screen();
    }
  };

  /* ======================= App.init কে প্রোডাক্ট কি ও লগইনের পেছনে আটকে দেওয়া ======================= */
  const originalInit = App.init;
  let started = false;
  App.syncBeforeWrite = () => Sync.pullNow();
  App.init = async function () {
    if (started) return;
    started = true;
    injectStyle();
    Credit.apply();
    try {
      await Gate.run();                                   // ১) প্রোডাক্ট কি (একবার দিলে এই ডিভাইসে মনে থাকে)
      const restored = Session.restore();                // ২) রিফ্রেশে বৈধ সেশন থাকলে আবার লগইন লাগবে না
      if (!restored) {
        await showLoginScreen(Session.hadSession ? 'lock' : 'login');
        Session.remember();
      }
      if (restored) {
        Sync.enabled = true;
        await originalInit.apply(App, arguments);         // লোকাল ডাটা দিয়ে সাথে সাথে খুলে যায়
        Sync.appReady = true;
        UI.mount(); UI.refresh(); Credit.mount();
        Session.startIdleWatch();
        Sync.backgroundStart();                            // সিঙ্ক ব্যাকগ্রাউন্ডে
      } else {
        await Sync.initialSync();                          // Drive ↔ লোকাল মার্জ / নতুন ডিভাইসে রিস্টোর
        await originalInit.apply(App, arguments);
        Sync.appReady = true;
        UI.mount(); UI.refresh(); Credit.mount();
        Session.startIdleWatch();
      }
    } catch (e) {
      console.error(e);
      document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;z-index:2147483600;background:#fff;color:#be123c;padding:24px;font:600 15px sans-serif">অ্যাপ চালু করতে সমস্যা হয়েছে: ' + esc(e && e.message) + '<br><br><button onclick="location.reload()">আবার চেষ্টা করুন</button></div>');
    }
  };

  // ভেতরের অবজেক্ট (টোকেন-সহ) সাধারণত বাইরে খোলা থাকে না। শুধু টেস্ট/ডিবাগে চালু করুন।
  if (CONFIG.DEBUG) window.__SERP = { Sync, Auth, Drive, Merge, Track, CONFIG };
  if (window.__SERP_TEST) window.__SERP_TEST_API = { Merge, Track, KEYPATH, Sync, Auth, Drive, DailyBackup, UI };
})();
