// Mashati SMS — UI Utilities v2.0 (Chromebook Version)
// Path: app/components/ui.js

/* ─── Toast Management ─────────────────────────────── */
let _toastContainer = null;
function _ensureToast() {
  if (!_toastContainer) {
    _toastContainer = Object.assign(document.createElement('div'), { id: 'toast-container' });
    document.body.appendChild(_toastContainer);
  }
  return _toastContainer;
}

/**
 * Hiari ya kuonyesha ujumbe mfupi (Toast)
 */
function toast(message, type = 'info', duration = 3800) {
  const container = _ensureToast();
  const icons = { success: '✓', error: '✕', info: 'ℹ' };
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `
    <span style="font-size:15px;flex-shrink:0">${icons[type] ?? 'ℹ'}</span>
    <span style="flex:1">${message}</span>`;
  
  const dismiss = (element) => {
    clearTimeout(element._timer);
    element.classList.add('removing');
    element.addEventListener('animationend', () => element.remove(), { once: true });
  };

  el.addEventListener('click', () => dismiss(el));
  container.appendChild(el);

  const t = setTimeout(() => dismiss(el), duration);
  el._timer = t;

  return { dismiss: () => dismiss(el) };
}

/* ─── Page Loader ────────────────────────────────────── */
function showPageLoader(text = '') {
  const el = document.createElement('div');
  el.id = 'page-loader'; el.className = 'page-loader';
  el.innerHTML = `
    <div class="loader-ring"></div>
    ${text ? `<div class="loader-text">${text}</div>` : ''}`;
  document.body.appendChild(el);
  return el;
}

function hidePageLoader() {
  const el = document.getElementById('page-loader');
  if (el) { 
    el.style.animation = 'fadeOut .2s forwards'; 
    setTimeout(() => el.remove(), 200); 
  }
}

/* ─── Button Loading State ───────────────────────────── */
function setButtonLoading(btn, loading, text = 'Please wait…') {
  if (!btn) return;
  if (loading) {
    btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span>${text}`;
  } else {
    btn.disabled = false;
    btn.innerHTML = btn.dataset.origHtml ?? btn.innerHTML;
    delete btn.dataset.origHtml;
  }
}

/* ─── Modal System ───────────────────────────────────── */
function openModal({ title, body, footer = '', size = '600px', onClose, icon } = {}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal" style="max-width:${size}" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:10px">
          ${icon ? `<div style="width:32px;height:32px;border-radius:8px;background:var(--gold-dim);display:flex;align-items:center;justify-content:center;color:var(--gold)">${icon}</div>` : ''}
          <h3 style="font-family:var(--font-display);font-size:18px;color:var(--text)">${title}</h3>
        </div>
        <button class="modal-close" aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <path d="M18 6L6 18M6 6l12 12"/>
          </svg>
        </button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
    </div>`;

  document.body.appendChild(backdrop);
  document.body.style.overflow = 'hidden';

  const close = () => {
    backdrop.style.animation = 'fadeOut .15s forwards';
    const modal = backdrop.querySelector('.modal');
    if (modal) modal.style.animation = 'none';
    setTimeout(() => {
      backdrop.remove();
      document.body.style.overflow = '';
      onClose?.();
    }, 150);
  };

  backdrop.querySelector('.modal-close').addEventListener('click', close);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });

  const escHandler = e => { 
    if (e.key === 'Escape') { 
      close(); 
      document.removeEventListener('keydown', escHandler); 
    } 
  };
  document.addEventListener('keydown', escHandler);

  const modal = backdrop.querySelector('.modal');
  const focusable = modal?.querySelectorAll('button,input,select,textarea,a[href]');
  focusable?.[0]?.focus();

  return { backdrop, close };
}

/* ─── Confirm Dialog (Promise based) ─────────────────── */
function confirm({ title = 'Are you sure?', message, confirmText = 'Confirm', cancelText = 'Cancel', danger = false } = {}) {
  return new Promise(resolve => {
    const { close } = openModal({
      title,
      size: '440px',
      body: `<p style="color:var(--text-muted);font-size:14px;line-height:1.6">${message}</p>`,
      footer: `
        <button class="btn btn-ghost btn-sm" id="confirm-cancel">${cancelText}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm" id="confirm-ok">${confirmText}</button>`,
      onClose: () => resolve(false),
    });
    document.getElementById('confirm-cancel')?.addEventListener('click', () => { close(); resolve(false); });
    document.getElementById('confirm-ok')?.addEventListener('click',      () => { close(); resolve(true);  });
  });
}

/* ─── Avatar & Formatting Helpers ────────────────────── */
function getInitials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map(w => (w[0] ?? '').toUpperCase()).join('');
}

function formatDate(dateStr, opts = {}) {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('en-TZ', {
      day: '2-digit', month: 'short', year: 'numeric', ...opts
    });
  } catch { return dateStr; }
}

function formatDatetime(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-TZ', { day:'2-digit',month:'short',year:'numeric' })
           + ' · ' + d.toLocaleTimeString('en-TZ', { hour:'2-digit',minute:'2-digit' });
  } catch { return dateStr; }
}

function formatCurrency(amount, currency = 'TZS') {
  if (amount == null || amount === '') return '—';
  return new Intl.NumberFormat('sw-TZ', {
    style: 'currency', currency, maximumFractionDigits: 0
  }).format(amount);
}

function formatPhone(phone) {
  if (!phone) return '—';
  const d = phone.replace(/\D/g, '');
  return d.length === 10
    ? d.replace(/(\d{4})(\d{3})(\d{3})/, '$1 $2 $3')
    : phone;
}

function formatRelativeTime(dateStr) {
  if (!dateStr) return '—';
  const now  = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = Math.round((now - then) / 1000);
  if (diff < 60)    return 'just now';
  if (diff < 3600)  return `${Math.floor(diff/60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff/86400)}d ago`;
  return formatDate(dateStr);
}

/* ─── Field Error Helpers ────────────────────────────── */
function setFieldError(fieldId, message) {
  const field = document.getElementById(fieldId);
  const group = field?.closest('.form-group');
  if (field) {
    field.style.borderColor = message ? 'var(--red)' : '';
    field.style.boxShadow   = message ? '0 0 0 3px rgba(231,76,60,.08)' : '';
    field.classList.toggle('error', !!message);
  }
  const errEl = group?.querySelector('.form-error');
  if (errEl) errEl.textContent = message ?? '';
}

function clearFieldErrors(...ids) { ids.forEach(id => setFieldError(id, '')); }

/* ─── Skeleton Loading ───────────────────────────────── */
function skeletonRows(cols = 4, rows = 5) {
  const widths = ['60%','45%','70%','55%','65%','40%','75%'];
  return Array.from({ length: rows }, (_, r) =>
    `<tr>${Array.from({ length: cols }, (_, c) =>
      `<td><div class="skeleton" style="height:13px;width:${widths[(r*cols+c)%widths.length]};border-radius:4px"></div></td>`
    ).join('')}</tr>`
  ).join('');
}

/* ─── Utilities ──────────────────────────────────────── */
function animateNumber(el, from, to, duration = 800, prefix = '', suffix = '') {
  if (!el) return;
  const start = performance.now();
  const update = now => {
    const t    = Math.min((now - start) / duration, 1);
    const ease = t < .5 ? 2*t*t : -1+(4-2*t)*t;
    const val  = Math.round(from + (to - from) * ease);
    el.textContent = prefix + val.toLocaleString() + suffix;
    if (t < 1) requestAnimationFrame(update);
  };
  requestAnimationFrame(update);
}

function scrollTop(smooth = true) {
  const main = document.getElementById('page-content');
  if (main) main.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
  else window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
}

async function copyText(text, label = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${label}!`, 'success', 2000);
    return true;
  } catch {
    toast('Copy failed — please copy manually.', 'error');
    return false;
  }
}

// Tunaunganisha kila kitu kwenye Object moja ya UI ili iwe rahisi kuitumia globally
window.UI = {
  toast,
  showPageLoader,
  hidePageLoader,
  setButtonLoading,
  openModal,
  confirm,
  getInitials,
  formatDate,
  formatDatetime,
  formatCurrency,
  formatPhone,
  formatRelativeTime,
  setFieldError,
  clearFieldErrors,
  skeletonRows,
  animateNumber,
  scrollTop,
  copyText
};