/**
 * MASHATI SMS — Core Bundle
 * Loads Supabase from CDN as a global, then exposes:
 *   window.SUPA        — Supabase client
 *   window.Auth        — auth helpers
 *   window.UI          — toast / modal / formatters
 *   window.Layout      — sidebar + topbar renderer
 *
 * Usage in any HTML page (adjust depth prefix as needed):
 *   <script src="../../mashati-core.js"></script>   (from depth-2 pages)
 *   <script src="mashati-core.js"></script>          (from root index.html)
 *
 * Page navigation uses relative paths baked into each page's own links —
 * this file contains NO paths, so it works at any depth.
 */

(function () {
  'use strict';

  /* ─── 1. Inject Supabase from CDN ─────────────────────
     We load the UMD build so it becomes window.supabase.  */
  function loadScript(src, cb) {
    const s = document.createElement('script');
    s.src = src;
    s.onload = cb;
    s.onerror = () => console.error('[Mashati] Failed to load:', src);
    document.head.appendChild(s);
  }

  /* ─── 2. Bootstrap everything once Supabase is ready ── */
  function bootstrap() {
    const { createClient } = window.supabase;

    const SUPABASE_URL     = 'https://ihxytwhzldibexocxaqo.supabase.co';
    const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImloeHl0d2h6bGRpYmV4b2N4YXFvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM4MTk5NTAsImV4cCI6MjA4OTM5NTk1MH0.YGC8tWWJR3EVoeJPTlNnnoRzrkY-lQRBCX9tdU-BZ9w';

    window.SUPA = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

    /* ── 3. AUTH ─────────────────────────────────────────── */
    window.Auth = {
      async getSession() {
        const { data: { session } } = await window.SUPA.auth.getSession();
        return session;
      },

      /**
       * Protect a page. If not authenticated, redirect to loginPath.
       * loginPath is relative to the current page (e.g. '../../index.html').
       */
      async requireAuth(loginPath) {
        const session = await this.getSession();
        if (!session) {
          window.location.replace(loginPath || '../../index.html');
          return null;
        }
        return session;
      },

      /**
       * On the login page — redirect to dashPath if already logged in.
       */
      async redirectIfAuthed(dashPath) {
        const session = await this.getSession();
        if (session) {
          window.location.replace(dashPath || 'app/dashboard/index.html');
        }
      },

      async signIn(email, password) {
        const { data, error } = await window.SUPA.auth.signInWithPassword({ email, password });
        if (error) throw error;
        return data;
      },

      async signOut(loginPath) {
        await window.SUPA.auth.signOut();
        window.location.replace(loginPath || '../../index.html');
      },

      async getUser() {
        const session = await this.getSession();
        return session?.user ?? null;
      }
    };

    /* ── 4. UI HELPERS ───────────────────────────────────── */
    window.UI = {

      /* Toast */
      _container: null,
      _ensureContainer() {
        if (!this._container) {
          this._container = Object.assign(document.createElement('div'), { id: 'toast-container' });
          document.body.appendChild(this._container);
        }
        return this._container;
      },
      toast(message, type = 'info', duration = 3800) {
        const c = this._ensureContainer();
        const icons = { success: '✓', error: '✕', info: 'ℹ' };
        const el = document.createElement('div');
        el.className = `toast toast-${type}`;
        el.innerHTML = `<span style="font-size:15px;flex-shrink:0">${icons[type]??'ℹ'}</span><span style="flex:1">${message}</span>`;
        el.onclick = () => dismiss(el);
        c.appendChild(el);
        const t = setTimeout(() => dismiss(el), duration);
        el._t = t;
        function dismiss(el) {
          clearTimeout(el._t);
          el.classList.add('removing');
          el.addEventListener('animationend', () => el.remove(), { once: true });
        }
      },

      /* Button loading */
      setLoading(btn, loading, text = 'Please wait…') {
        if (!btn) return;
        if (loading) {
          btn.dataset.orig = btn.innerHTML;
          btn.disabled = true;
          btn.innerHTML = `<span class="spinner"></span>${text}`;
        } else {
          btn.disabled = false;
          btn.innerHTML = btn.dataset.orig ?? btn.innerHTML;
          delete btn.dataset.orig;
        }
      },

      /* Modal */
      openModal({ title, body, footer = '', size = '600px', onClose, icon } = {}) {
        const backdrop = document.createElement('div');
        backdrop.className = 'modal-backdrop';
        backdrop.innerHTML = `
          <div class="modal" style="max-width:${size}" role="dialog" aria-modal="true">
            <div class="modal-header">
              <div style="display:flex;align-items:center;gap:10px">
                ${icon ? `<div style="width:32px;height:32px;border-radius:8px;background:var(--gold-dim);display:flex;align-items:center;justify-content:center;color:var(--gold)">${icon}</div>` : ''}
                <h3 style="font-family:var(--font-display);font-size:18px;color:var(--text)">${title}</h3>
              </div>
              <button class="modal-close" aria-label="Close">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div class="modal-body">${body}</div>
            ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
          </div>`;
        document.body.appendChild(backdrop);
        document.body.style.overflow = 'hidden';
        const close = () => {
          backdrop.style.animation = 'fadeOut .15s forwards';
          setTimeout(() => { backdrop.remove(); document.body.style.overflow = ''; onClose?.(); }, 150);
        };
        backdrop.querySelector('.modal-close').onclick = close;
        backdrop.onclick = e => { if (e.target === backdrop) close(); };
        document.addEventListener('keydown', function esc(e) {
          if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); }
        });
        return { close };
      },

      /* Confirm dialog */
      confirm({ title = 'Are you sure?', message, confirmText = 'Confirm', cancelText = 'Cancel', danger = false } = {}) {
        return new Promise(resolve => {
          const { close } = this.openModal({
            title, size: '440px',
            body: `<p style="color:var(--text-muted);font-size:14px;line-height:1.6">${message}</p>`,
            footer: `<button class="btn btn-ghost btn-sm" id="_cc">${cancelText}</button>
                     <button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm" id="_co">${confirmText}</button>`,
            onClose: () => resolve(false)
          });
          document.getElementById('_cc').onclick = () => { close(); resolve(false); };
          document.getElementById('_co').onclick = () => { close(); resolve(true); };
        });
      },

      /* Formatters */
      formatDate(d) {
        if (!d) return '—';
        try { return new Date(d).toLocaleDateString('en-TZ', { day:'2-digit', month:'short', year:'numeric' }); }
        catch { return d; }
      },
      formatDatetime(d) {
        if (!d) return '—';
        try {
          const dt = new Date(d);
          return dt.toLocaleDateString('en-TZ',{day:'2-digit',month:'short',year:'numeric'})
               + ' · ' + dt.toLocaleTimeString('en-TZ',{hour:'2-digit',minute:'2-digit'});
        } catch { return d; }
      },
      formatCurrency(n) {
        if (n == null) return '—';
        return new Intl.NumberFormat('sw-TZ',{style:'currency',currency:'TZS',maximumFractionDigits:0}).format(n);
      },
      getInitials(name = '') {
        return name.split(' ').filter(Boolean).slice(0,2).map(w=>(w[0]??'').toUpperCase()).join('');
      },
      skeletonRows(cols = 4, rows = 5) {
        const ws = ['60%','45%','70%','55%','65%','40%','75%'];
        return Array.from({length:rows},(_,r)=>
          `<tr>${Array.from({length:cols},(_,c)=>
            `<td><div class="skeleton" style="height:13px;width:${ws[(r*cols+c)%ws.length]};border-radius:4px"></div></td>`
          ).join('')}</tr>`
        ).join('');
      },
      animateNumber(el, from, to, dur = 800) {
        if (!el) return;
        const start = performance.now();
        const tick = now => {
          const t = Math.min((now-start)/dur, 1);
          const e = t < .5 ? 2*t*t : -1+(4-2*t)*t;
          el.textContent = Math.round(from+(to-from)*e).toLocaleString();
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    };

    /* ── 5. LAYOUT ───────────────────────────────────────── */
    window.Layout = {

      /**
       * Inject sidebar + topbar CSS once into <head>.
       * Call before renderLayout().
       */
      injectStyles() {
        if (document.getElementById('mashati-layout-css')) return;
        const s = document.createElement('style');
        s.id = 'mashati-layout-css';
        s.textContent = `
          #app-shell{display:flex;height:100vh;overflow:hidden}
          .sidebar{width:224px;flex-shrink:0;background:var(--bg-2);border-right:1px solid var(--border);display:flex;flex-direction:column;transition:transform .28s cubic-bezier(.4,0,.2,1);z-index:100}
          .sidebar-logo{display:flex;align-items:center;gap:10px;padding:20px 18px 18px;border-bottom:1px solid var(--border)}
          .logo-mark{width:36px;height:36px;border-radius:10px;flex-shrink:0;background:linear-gradient(135deg,var(--gold),#8a5c20);display:flex;align-items:center;justify-content:center;font-family:var(--font-display);font-weight:900;font-size:18px;color:#080d18;box-shadow:0 4px 16px rgba(201,168,76,.3)}
          .logo-text{display:flex;flex-direction:column;line-height:1.15;min-width:0}
          .logo-name{font-family:var(--font-display);font-size:15px;font-weight:700;color:var(--text)}
          .logo-sub{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.15em;color:var(--gold)}
          .sidebar-nav{flex:1;padding:14px 10px;display:flex;flex-direction:column;gap:2px;overflow-y:auto}
          .nav-item{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:var(--radius-sm);color:var(--text-muted);font-size:13.5px;font-weight:500;text-decoration:none;transition:all var(--t);position:relative}
          .nav-item:hover{color:var(--text);background:rgba(255,255,255,.045)}
          .nav-item.active{color:var(--gold);background:var(--gold-dim);font-weight:600}
          .nav-icon{display:flex;flex-shrink:0}
          .nav-label{flex:1}
          .nav-indicator{width:3px;height:18px;background:var(--gold);border-radius:4px;position:absolute;right:0;top:50%;transform:translateY(-50%)}
          .sidebar-footer{padding:12px;border-top:1px solid var(--border);display:flex;align-items:center;gap:8px}
          .user-info{display:flex;align-items:center;gap:8px;flex:1;min-width:0}
          .user-details{min-width:0}
          .user-name{font-size:13px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .user-role{font-size:11px;color:var(--text-muted)}
          .btn-logout{width:30px;height:30px;border-radius:var(--radius-sm);background:none;border:1px solid var(--border);color:var(--text-muted);cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:all var(--t)}
          .btn-logout:hover{color:var(--red);border-color:rgba(231,76,60,.4);background:rgba(231,76,60,.08)}
          .main-wrap{flex:1;display:flex;flex-direction:column;overflow:hidden;min-width:0}
          .topbar{height:54px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:12px;padding:0 24px;background:var(--bg);flex-shrink:0}
          .sidebar-toggle{display:none;background:none;border:none;color:var(--text-muted);cursor:pointer;padding:4px;border-radius:6px;transition:color var(--t)}
          .sidebar-toggle:hover{color:var(--text)}
          .topbar-breadcrumb{flex:1;font-size:13px;color:var(--text);display:flex;align-items:center}
          .topbar-right{display:flex;align-items:center;gap:10px}
          .topbar-school{font-size:12px;color:var(--text-muted);display:flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid var(--border);border-radius:99px}
          .page-content{flex:1;overflow-y:auto;padding:28px 32px}
          .sidebar-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);backdrop-filter:blur(2px);z-index:99}
          @media(max-width:768px){
            .sidebar{position:fixed;top:0;left:0;height:100vh;transform:translateX(-100%)}
            .sidebar.open{transform:translateX(0)}
            .sidebar-toggle{display:flex}
            .page-content{padding:20px 16px}
            .topbar{padding:0 14px}
            .topbar-school{display:none}
          }
        `;
        document.head.appendChild(s);
      },

      /**
       * Build the sidebar + topbar shell inside #app-shell.
       * @param {string} activeId   — which nav item to highlight
       * @param {object} paths      — relative links from THIS page's location
       *   paths = {
       *     dashboard:  './index.html',         (or '../dashboard/index.html')
       *     register:   '../students/register.html',
       *     students:   '../students/index.html',
       *     alumni:     '../alumni/index.html',
       *     audit:      './audit.html',
       *     rules:      './rules.html',
       *     logout:     '../../index.html',
       *   }
       */
      async render(activeId, paths = {}) {
        const user = await Auth.getUser();
        const name = user?.user_metadata?.name ?? user?.email?.split('@')[0] ?? 'Admin';
        const ini  = UI.getInitials(name);

        const NAV = [
          { id:'dashboard', label:'Dashboard',    path: paths.dashboard  ?? '#', icon: icons.grid      },
          { id:'register',  label:'Register',     path: paths.register   ?? '#', icon: icons.userPlus  },
          { id:'students',  label:'Students',     path: paths.students   ?? '#', icon: icons.users     },
          { id:'alumni',    label:'Alumni',       path: paths.alumni     ?? '#', icon: icons.award     },
          { id:'audit',     label:'Audit Log',    path: paths.audit      ?? '#', icon: icons.clipboard },
          { id:'rules',     label:'School Rules', path: paths.rules      ?? '#', icon: icons.shield    },
        ];

        const navHtml = NAV.map(item => {
          const active = item.id === activeId;
          return `<a href="${item.path}" class="nav-item${active?' active':''}" title="${item.label}">
            <span class="nav-icon">${item.icon}</span>
            <span class="nav-label">${item.label}</span>
            ${active ? '<span class="nav-indicator"></span>' : ''}
          </a>`;
        }).join('');

        const shell = document.getElementById('app-shell');
        if (!shell) return;

        shell.innerHTML = `
          <aside class="sidebar" id="sidebar">
            <div class="sidebar-logo">
              <div class="logo-mark">M</div>
              <div class="logo-text">
                <span class="logo-name">Mashati</span>
                <span class="logo-sub">Registration</span>
              </div>
            </div>
            <nav class="sidebar-nav">${navHtml}</nav>
            <div class="sidebar-footer">
              <div class="user-info">
                <div class="avatar">${ini}</div>
                <div class="user-details">
                  <div class="user-name">${name}</div>
                  <div class="user-role">Administrator</div>
                </div>
              </div>
              <button class="btn-logout" id="btn-logout" title="Sign out">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                  <polyline points="16 17 21 12 16 7"/>
                  <line x1="21" y1="12" x2="9" y2="12"/>
                </svg>
              </button>
            </div>
          </aside>

          <div class="sidebar-overlay hidden" id="sidebar-overlay"></div>

          <div class="main-wrap">
            <header class="topbar">
              <button class="sidebar-toggle" id="sidebar-toggle" aria-label="Toggle menu">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="3" y1="6" x2="21" y2="6"/>
                  <line x1="3" y1="12" x2="21" y2="12"/>
                  <line x1="3" y1="18" x2="21" y2="18"/>
                </svg>
              </button>
              <div class="topbar-breadcrumb" id="topbar-breadcrumb">
                <span style="color:var(--text-muted)">Mashati Registration</span>
                <span style="color:var(--text-dim);margin:0 8px">/</span>
                <span>${NAV.find(n=>n.id===activeId)?.label ?? ''}</span>
              </div>
              <div class="topbar-right">
                <div class="topbar-school">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                  </svg>
                  Mashati Secondary School
                </div>
              </div>
            </header>
            <main class="page-content" id="page-content"></main>
          </div>`;

        document.getElementById('sidebar-toggle')?.addEventListener('click', () => {
          document.getElementById('sidebar').classList.toggle('open');
          document.getElementById('sidebar-overlay').classList.toggle('hidden');
        });
        document.getElementById('sidebar-overlay')?.addEventListener('click', () => {
          document.getElementById('sidebar').classList.remove('open');
          document.getElementById('sidebar-overlay').classList.add('hidden');
        });
        document.getElementById('btn-logout')?.addEventListener('click', () =>
          Auth.signOut(paths.logout ?? '../../index.html')
        );
      }
    };

    /* ── 6. SVG icon strings ─────────────────────────────── */
    const icons = {
      grid:      `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
      userPlus:  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>`,
      users:     `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
      award:     `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>`,
      clipboard: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></svg>`,
      shield:    `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    };

    /* ── 7. Inject global CSS from app.css inline ─────────── */
    injectGlobalCSS();

    /* Signal that core is ready */
    window.dispatchEvent(new Event('mashati:ready'));
    console.log('[Mashati] Core ready ✓');
  }

  /* ─────────────────────────────────────────────────────── */
  function injectGlobalCSS() {
    if (document.getElementById('mashati-global-css')) return;
    const s = document.createElement('style');
    s.id = 'mashati-global-css';
    s.textContent = `
@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,400&display=swap');
:root{
  --bg:#080d18;--bg-2:#0c1220;--bg-card:#101828;--bg-card-2:#172135;--bg-card-3:#1e2d44;
  --border:rgba(255,255,255,.07);--border-hover:rgba(255,255,255,.14);
  --gold:#c9a84c;--gold-light:#e8c97a;--gold-dim:rgba(201,168,76,.12);
  --text:#e4e8f0;--text-muted:#7a8299;--text-dim:#3f4b62;
  --green:#27ae60;--green-light:#2ecc71;--red:#e74c3c;
  --blue:#2980b9;--blue-light:#3498db;--orange:#e67e22;
  --radius:14px;--radius-lg:20px;--radius-sm:8px;--radius-xs:5px;
  --font-display:'Playfair Display',Georgia,serif;
  --font-body:'DM Sans',system-ui,sans-serif;
  --shadow-card:0 4px 24px rgba(0,0,0,.45),0 1px 4px rgba(0,0,0,.3);
  --shadow-gold:0 8px 40px rgba(201,168,76,.18);
  --t:220ms cubic-bezier(.4,0,.2,1);--t-slow:380ms cubic-bezier(.4,0,.2,1);
  --transition:var(--t);--transition-slow:var(--t-slow);
}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth;-webkit-font-smoothing:antialiased}
body{font-family:var(--font-body);background:var(--bg);color:var(--text);min-height:100vh;font-size:14px;line-height:1.6}
::-webkit-scrollbar{width:5px;height:5px}
::-webkit-scrollbar-track{background:transparent}
::-webkit-scrollbar-thumb{background:var(--bg-card-3);border-radius:99px}
::-webkit-scrollbar-thumb:hover{background:rgba(201,168,76,.3)}
h1,h2,h3,h4{font-family:var(--font-display);line-height:1.2}
a{color:var(--gold);text-decoration:none;transition:color var(--t)}
a:hover{color:var(--gold-light)}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes fadeOut{to{opacity:0}}
@keyframes slideUp{from{transform:translateY(28px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes slideDown{from{transform:translateY(-16px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes slideInRight{from{transform:translateX(110%);opacity:0}to{transform:translateX(0);opacity:1}}
@keyframes slideOutRight{to{transform:translateX(110%);opacity:0}}
@keyframes shimmer{from{background-position:-200% 0}to{background-position:200% 0}}
@keyframes scaleIn{from{transform:scale(.92);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-5px)}40%,80%{transform:translateX(5px)}}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:9px 18px;border:none;border-radius:var(--radius-sm);font-family:var(--font-body);font-size:13.5px;font-weight:500;cursor:pointer;transition:all var(--t);white-space:nowrap;text-decoration:none;position:relative;overflow:hidden}
.btn:active{transform:scale(.97)}
.btn:disabled{opacity:.45;cursor:not-allowed;pointer-events:none}
.btn-primary{background:linear-gradient(135deg,var(--gold) 0%,#a8793a 100%);color:#080d18;font-weight:600;box-shadow:0 2px 12px rgba(201,168,76,.2)}
.btn-primary:hover{background:linear-gradient(135deg,var(--gold-light) 0%,var(--gold) 100%);box-shadow:var(--shadow-gold);transform:translateY(-1px)}
.btn-secondary{background:var(--bg-card-2);color:var(--text);border:1px solid var(--border)}
.btn-secondary:hover{border-color:var(--border-hover);background:var(--bg-card-3)}
.btn-ghost{background:transparent;color:var(--text-muted);border:1px solid var(--border)}
.btn-ghost:hover{color:var(--text);border-color:var(--border-hover);background:rgba(255,255,255,.04)}
.btn-danger{background:rgba(231,76,60,.1);color:var(--red);border:1px solid rgba(231,76,60,.25)}
.btn-danger:hover{background:rgba(231,76,60,.2);border-color:rgba(231,76,60,.4)}
.btn-sm{padding:6px 13px;font-size:12.5px;border-radius:6px}
.btn-lg{padding:13px 28px;font-size:15px}
.btn-full{width:100%}
.btn .spinner{width:15px;height:15px;border:2px solid rgba(255,255,255,.25);border-top-color:currentColor;border-radius:50%;animation:spin .65s linear infinite;flex-shrink:0}
.form-group{display:flex;flex-direction:column;gap:5px}
.form-label{font-size:11.5px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:.07em}
.form-input{background:var(--bg-card-2);border:1px solid var(--border);color:var(--text);border-radius:var(--radius-sm);padding:10px 14px;font-family:var(--font-body);font-size:14px;transition:all var(--t);width:100%;outline:none}
.form-input:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(201,168,76,.1);background:var(--bg-card-3)}
.form-input:hover:not(:focus){border-color:var(--border-hover)}
.form-input::placeholder{color:var(--text-dim)}
textarea.form-input{resize:vertical;min-height:80px}
.form-select{background:var(--bg-card-2);border:1px solid var(--border);color:var(--text);border-radius:var(--radius-sm);padding:10px 36px 10px 14px;font-family:var(--font-body);font-size:14px;transition:all var(--t);width:100%;outline:none;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%237a8299' d='M6 8L1 3h10z'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 12px center;cursor:pointer}
.form-select:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(201,168,76,.1);background-color:var(--bg-card-3)}
.input-wrapper{position:relative}
.input-icon{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--text-dim);pointer-events:none;display:flex}
.input-icon+.form-input{padding-left:38px}
.input-action{position:absolute;right:10px;top:50%;transform:translateY(-50%);color:var(--text-dim);cursor:pointer;background:none;border:none;padding:4px;transition:color var(--t);display:flex;border-radius:4px}
.input-action:hover{color:var(--text)}
.form-error{font-size:12px;color:var(--red);display:flex;align-items:center;gap:4px;animation:slideDown .2s ease}
.form-hint{font-size:12px;color:var(--text-muted)}
.card{background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow-card)}
.card-header{padding:18px 24px;border-bottom:1px solid var(--border)}
.card-body{padding:24px}
.card-footer{padding:14px 24px;border-top:1px solid var(--border)}
.badge{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:99px;font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase}
.badge-green{background:rgba(39,174,96,.14);color:#2ecc71;border:1px solid rgba(39,174,96,.25)}
.badge-red{background:rgba(231,76,60,.14);color:var(--red);border:1px solid rgba(231,76,60,.25)}
.badge-gold{background:var(--gold-dim);color:var(--gold);border:1px solid rgba(201,168,76,.25)}
.badge-blue{background:rgba(41,128,185,.14);color:#3498db;border:1px solid rgba(41,128,185,.25)}
.badge-orange{background:rgba(230,126,34,.14);color:var(--orange);border:1px solid rgba(230,126,34,.25)}
.badge-muted{background:rgba(255,255,255,.05);color:var(--text-muted);border:1px solid var(--border)}
.alert{padding:12px 16px;border-radius:var(--radius-sm);font-size:13px;display:flex;align-items:flex-start;gap:10px}
.alert-error{background:rgba(231,76,60,.1);border:1px solid rgba(231,76,60,.25);color:#f5a09a}
.alert-success{background:rgba(39,174,96,.1);border:1px solid rgba(39,174,96,.25);color:#7de8a9}
.alert-info{background:rgba(41,128,185,.1);border:1px solid rgba(41,128,185,.25);color:#7ec8f0}
.alert-warning{background:rgba(230,126,34,.1);border:1px solid rgba(230,126,34,.25);color:#f5c76e}
.table-wrap{overflow-x:auto}
.table{width:100%;border-collapse:collapse}
.table th{padding:10px 16px;text-align:left;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:var(--text-muted);border-bottom:1px solid var(--border);white-space:nowrap;background:var(--bg-card);position:sticky;top:0;z-index:1}
.table td{padding:13px 16px;border-bottom:1px solid rgba(255,255,255,.035);vertical-align:middle;transition:background var(--t)}
.table tbody tr{transition:background 150ms}
.table tbody tr:hover td{background:rgba(255,255,255,.025)}
.table tbody tr:last-child td{border-bottom:none}
.modal-backdrop{position:fixed;inset:0;background:rgba(4,7,16,.85);backdrop-filter:blur(6px);z-index:1000;display:flex;align-items:center;justify-content:center;padding:20px;opacity:0;animation:fadeIn .2s forwards}
.modal{background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-lg);width:100%;max-width:600px;max-height:90vh;overflow-y:auto;box-shadow:0 24px 80px rgba(0,0,0,.65);animation:scaleIn .3s cubic-bezier(.34,1.56,.64,1) forwards}
.modal-header{padding:22px 28px 18px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;background:var(--bg-card);z-index:2}
.modal-body{padding:28px}
.modal-footer{padding:18px 28px;border-top:1px solid var(--border);display:flex;gap:10px;justify-content:flex-end;position:sticky;bottom:0;background:var(--bg-card)}
.modal-close{background:none;border:none;color:var(--text-muted);cursor:pointer;padding:6px;transition:all var(--t);display:flex;border-radius:6px}
.modal-close:hover{color:var(--text);background:rgba(255,255,255,.06)}
#toast-container{position:fixed;bottom:28px;right:28px;z-index:9999;display:flex;flex-direction:column;gap:10px;align-items:flex-end;pointer-events:none}
.toast{padding:13px 18px;border-radius:var(--radius-sm);font-size:13.5px;font-weight:500;box-shadow:0 8px 32px rgba(0,0,0,.5);display:flex;align-items:center;gap:10px;animation:slideInRight .35s cubic-bezier(.34,1.56,.64,1) forwards;max-width:360px;pointer-events:all;cursor:pointer}
.toast.removing{animation:slideOutRight .22s ease forwards}
.toast-success{background:#152b1e;border:1px solid rgba(39,174,96,.4);color:#7de8a9}
.toast-error{background:#2b1515;border:1px solid rgba(231,76,60,.4);color:#f5a09a}
.toast-info{background:#152038;border:1px solid rgba(41,128,185,.4);color:#7ec8f0}
.skeleton{background:linear-gradient(90deg,var(--bg-card) 25%,var(--bg-card-2) 50%,var(--bg-card) 75%);background-size:200% 100%;animation:shimmer 1.6s infinite;border-radius:4px}
.avatar{width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,var(--gold-dim),rgba(201,168,76,.06));border:1.5px solid rgba(201,168,76,.3);display:flex;align-items:center;justify-content:center;font-family:var(--font-display);font-size:13px;color:var(--gold);font-weight:700;overflow:hidden;flex-shrink:0}
.avatar img{width:100%;height:100%;object-fit:cover}
.avatar-lg{width:52px;height:52px;font-size:18px}
.avatar-xl{width:88px;height:88px;font-size:28px}
.pagination{display:flex;align-items:center;gap:5px}
.page-btn{width:32px;height:32px;border-radius:var(--radius-sm);display:flex;align-items:center;justify-content:center;font-size:13px;cursor:pointer;background:var(--bg-card-2);border:1px solid var(--border);color:var(--text-muted);transition:all var(--t);font-family:var(--font-body)}
.page-btn:hover{border-color:var(--border-hover);color:var(--text)}
.page-btn.active{background:var(--gold-dim);border-color:rgba(201,168,76,.4);color:var(--gold);font-weight:700}
.page-btn:disabled{opacity:.3;cursor:not-allowed}
.hidden{display:none!important}
.text-muted{color:var(--text-muted)!important}
.text-gold{color:var(--gold)!important}
.text-green{color:var(--green-light)!important}
.text-red{color:var(--red)!important}
.font-display{font-family:var(--font-display)}
.font-mono{font-family:monospace}
.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media(max-width:768px){
  #toast-container{bottom:16px;right:16px;left:16px;align-items:stretch}
  .toast{max-width:100%}
  .modal{border-radius:var(--radius) var(--radius) 0 0}
  .modal-backdrop{align-items:flex-end;padding:0}
}
    `;
    document.head.appendChild(s);
  }

  /* ─── Kick off: load Supabase UMD, then bootstrap ──────── */
  loadScript(
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js',
    bootstrap
  );

})();
