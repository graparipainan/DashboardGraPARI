import {
  bootstrapUserSession,
  firebaseInitError,
  onUserAuthChange,
  signInWithGoogle,
  signOutUser,
  updateOwnMemberUnit,
} from './firebase.js';
import { DEFAULT_BRANCH_UNITS, escHtml } from './engine.js';

const INVITED_UNIT_KEY = 'grapari_invited_unit_v1';
const ADMIN_UNIT_PREF_KEY = 'grapari_admin_selected_unit_v1';

export const MENU_ITEMS = [
  {
    id: 'tnpsmobile',
    href: './tnpsmobile.html',
    label: 'tNPS Mobile',
    subtitle: 'Monitor tNPS Mobile Branch Padang',
    icon: `<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z"/><path stroke-linecap="round" stroke-linejoin="round" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z"/></svg>`,
  },
  {
    id: 'tnpsfix',
    href: './tnpsfix.html',
    label: 'tNPS Fixed',
    subtitle: 'Monitor tNPS IndiHome / Fixed Broadband',
    icon: `<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.14 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"/></svg>`,
  },
  {
    id: 'visit',
    href: './visit.html',
    label: 'Visit Monitor',
    subtitle: 'Rekap kunjungan GraPARI & MyGraPARI',
    icon: `<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>`,
  },
  {
    id: 'fcrmobile',
    href: './fcrmobile.html',
    label: 'FCR Mobile',
    subtitle: 'First Contact Resolution (Target 90%)',
    icon: `<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
  },
  {
    id: 'shifting',
    href: './shifting.html',
    label: 'Shift to Self-Care',
    subtitle: 'Migrasi walk-in ke MyGraPARI / MyTelkomsel',
    icon: `<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>`,
  },
  {
    id: 'dailyreport',
    href: './dailyreport.html',
    label: 'Daily Report',
    subtitle: 'Konsolidasi laporan harian & Salin WA',
    icon: `<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>`,
  },
  {
    id: 'settings',
    href: './settings.html',
    label: 'Pengaturan CS',
    subtitle: 'Direktori CS, Akun & Link GraPARI',
    icon: `<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>`,
  },
  {
    id: 'insla_mobile',
    href: './insla_mobile.html',
    label: 'InSLA Mobile',
    subtitle: 'Kepatuhan SLA layanan (Target 90%)',
    icon: `<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
  },
  {
    id: 'setoran',
    href: './setoran.html',
    label: 'Setoran',
    subtitle: 'Rekonsiliasi & verifikasi setoran harian',
    icon: `<svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/></svg>`,
  },
];

function captureInvitedUnitFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const unitParam = params.get('unit');
    if (unitParam && unitParam.trim()) {
      localStorage.setItem(INVITED_UNIT_KEY, unitParam.trim().slice(0, 100));
    }
  } catch {
    // Abaikan jika URLSearchParams gagal
  }
  try {
    return localStorage.getItem(INVITED_UNIT_KEY) || '';
  } catch {
    return '';
  }
}

export function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm';
    document.body.appendChild(container);
  }

  const colors = {
    success: 'bg-emerald-600 text-white border-emerald-700',
    error: 'bg-rose-600 text-white border-rose-700',
    warning: 'bg-amber-600 text-white border-amber-700',
    info: 'bg-slate-900 text-white border-slate-800',
  };

  const toast = document.createElement('div');
  toast.className = `px-4 py-3 rounded-xl shadow-lg border text-sm font-medium transition-all duration-200 ${colors[type] || colors.info}`;
  toast.textContent = String(message || '');
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    setTimeout(() => toast.remove(), 220);
  }, 3400);
}

export function showConfirmModal({ title = 'Konfirmasi', message = '', confirmText = 'Lanjutkan', danger = false }) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[90] bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4';
    overlay.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6">
        <h3 class="text-base font-bold text-slate-900">${escHtml(title)}</h3>
        <p class="mt-2 text-sm text-slate-600 leading-relaxed">${escHtml(message)}</p>
        <div class="mt-5 flex justify-end gap-2">
          <button type="button" data-action="cancel" class="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer">
            Batal
          </button>
          <button type="button" data-action="confirm" class="px-4 py-2 rounded-lg text-sm font-semibold text-white cursor-pointer ${danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#E60012] hover:bg-red-700'}">
            ${escHtml(confirmText)}
          </button>
        </div>
      </div>
    `;

    const cleanup = (val) => {
      overlay.remove();
      resolve(val);
    };

    overlay.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (btn) {
        cleanup(btn.dataset.action === 'confirm');
      } else if (e.target === overlay) {
        cleanup(false);
      }
    });

    document.body.appendChild(overlay);
  });
}

function renderSidebar(activePageId, session) {
  const host = document.getElementById('sidebar-root');
  if (!host) return;

  const unitLabel = session.isAdmin
    ? 'Branch Admin • Semua Unit'
    : session.member.unitName || 'Pilih Unit GraPARI';

  host.innerHTML = `
    <div id="mobile-sidebar-backdrop" class="hidden fixed inset-0 z-40 bg-slate-950/60 lg:hidden"></div>
    <aside id="app-sidebar" class="fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 bg-[#0F172A] text-slate-200 flex flex-col border-r border-slate-800 -translate-x-full lg:translate-x-0 transition-transform duration-200">
      <div class="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
        <a href="./tnpsmobile.html" class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-[#E60012] flex items-center justify-center font-extrabold text-white text-sm tracking-tight shadow-sm">
            GP
          </div>
          <div>
            <div class="text-sm font-bold text-white leading-tight">GraPARI Ops</div>
            <div class="text-[11px] text-slate-400 font-medium">${escHtml(session.branch.branchName)}</div>
          </div>
        </a>
        <button id="close-sidebar-btn" type="button" class="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="px-3 pt-4 pb-2">
        <div class="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Menu Utama</div>
      </div>

      <nav class="flex-1 overflow-y-auto px-3 space-y-1">
        ${MENU_ITEMS.map((item) => {
          const isActive = item.id === activePageId;
          return `
            <a href="${item.href}" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
              isActive
                ? 'bg-[#E60012] text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }">
              <span class="shrink-0">${item.icon}</span>
              <span class="truncate">${escHtml(item.label)}</span>
            </a>
          `;
        }).join('')}
      </nav>

      <div class="p-4 border-t border-slate-800 bg-slate-900/60">
        <div class="text-xs font-semibold text-white truncate">${escHtml(session.member.displayName)}</div>
        <div class="text-[11px] text-slate-400 truncate mt-0.5">${escHtml(unitLabel)}</div>
        <button id="sidebar-logout-btn" type="button" class="mt-3 w-full px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer">
          Keluar Akun
        </button>
      </div>
    </aside>
  `;

  const closeBtn = document.getElementById('close-sidebar-btn');
  const backdrop = document.getElementById('mobile-sidebar-backdrop');
  const sidebarEl = document.getElementById('app-sidebar');

  const closeDrawer = () => {
    sidebarEl?.classList.add('-translate-x-full');
    backdrop?.classList.add('hidden');
  };

  closeBtn?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);

  document.getElementById('sidebar-logout-btn')?.addEventListener('click', async () => {
    await signOutUser();
    window.location.reload();
  });
}

function renderTopbar(activePageId, session, activeUnitFilter, onAdminUnitChange) {
  const host = document.getElementById('topbar-root');
  if (!host) return;

  const meta = MENU_ITEMS.find((m) => m.id === activePageId) || MENU_ITEMS[0];
  const unitOptions = session.branch.unitList || DEFAULT_BRANCH_UNITS;

  host.innerHTML = `
    <header class="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3 min-w-0">
        <button id="open-sidebar-btn" type="button" class="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>
        </button>
        <div class="min-w-0">
          <h1 class="text-lg font-bold text-slate-900 tracking-tight truncate">${escHtml(meta.label)}</h1>
          <p class="text-xs text-slate-500 truncate">${escHtml(meta.subtitle)}</p>
        </div>
      </div>

      <div class="flex items-center gap-3">
        ${
          session.isAdmin
            ? `
            <div class="flex items-center gap-2">
              <label for="topbar-unit-filter" class="hidden sm:inline text-xs font-semibold text-slate-500">Filter Unit:</label>
              <select id="topbar-unit-filter" class="text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#E60012]/25 focus:border-[#E60012]">
                <option value="ALL" ${activeUnitFilter === 'ALL' ? 'selected' : ''}>Semua GraPARI (Branch Padang)</option>
                ${unitOptions
                  .map(
                    (u) =>
                      `<option value="${escHtml(u)}" ${activeUnitFilter === u ? 'selected' : ''}>${escHtml(u)}</option>`
                  )
                  .join('')}
              </select>
            </div>
          `
            : `
            <div class="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
              Unit: ${escHtml(session.member.unitName)}
            </div>
          `
        }
      </div>
    </header>
  `;

  document.getElementById('open-sidebar-btn')?.addEventListener('click', () => {
    document.getElementById('app-sidebar')?.classList.remove('-translate-x-full');
    document.getElementById('mobile-sidebar-backdrop')?.classList.remove('hidden');
  });

  const selectEl = document.getElementById('topbar-unit-filter');
  selectEl?.addEventListener('change', (e) => {
    const val = e.target.value;
    try {
      localStorage.setItem(ADMIN_UNIT_PREF_KEY, val);
    } catch {
      // Abaikan
    }
    onAdminUnitChange(val);
  });
}

function showLoginScreen(invitedUnit) {
  let overlay = document.getElementById('auth-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'auth-overlay';
    document.body.appendChild(overlay);
  }
  overlay.className = 'fixed inset-0 z-[80] bg-slate-950/90 flex items-center justify-center p-4';
  overlay.innerHTML = `
    <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-8">
      <div class="flex items-center gap-3 mb-6">
        <div class="w-11 h-11 rounded-xl bg-[#E60012] flex items-center justify-center text-white font-extrabold text-base">
          GP
        </div>
        <div>
          <h2 class="text-lg font-bold text-slate-900">GraPARI Branch Padang</h2>
          <p class="text-xs text-slate-500">Operasional &amp; tNPS Monitor</p>
        </div>
      </div>

      ${
        invitedUnit
          ? `<div class="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-100 text-xs text-red-900">
              Link undangan terdeteksi untuk unit <strong>${escHtml(invitedUnit)}</strong>. Setelah login Google, akun Anda otomatis terhubung ke unit ini.
            </div>`
          : `<p class="text-sm text-slate-600 leading-relaxed mb-6">
              Masuk dengan akun Google untuk mengakses dashboard unit GraPARI Anda. Data tersimpan otomatis di Firebase Firestore dan terfilter sesuai nama GraPARI masing-masing.
            </p>`
      }

      <button id="google-login-btn" type="button" class="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer">
        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.48-1.71 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.69 3.15 12.17 3.15 7.28 3.15 3.32 7.11 3.32 12s3.96 8.85 8.85 8.85c5.11 0 8.5-3.59 8.5-8.65 0-.58-.06-1.02-.17-1.1z"/></svg>
        Masuk dengan Google
      </button>

      <div id="login-error-msg" class="hidden mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"></div>
    </div>
  `;

  document.getElementById('google-login-btn')?.addEventListener('click', async () => {
    const errEl = document.getElementById('login-error-msg');
    errEl?.classList.add('hidden');
    try {
      await signInWithGoogle();
    } catch (err) {
      if (errEl) {
        errEl.textContent = err?.message || 'Gagal login Google. Coba lagi.';
        errEl.classList.remove('hidden');
      }
    }
  });
}

function showUnitOnboardingModal(user, unitList, invitedUnit, onComplete) {
  let overlay = document.getElementById('auth-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'auth-overlay';
    document.body.appendChild(overlay);
  }
  overlay.className = 'fixed inset-0 z-[80] bg-slate-950/90 flex items-center justify-center p-4';
  const defaultUnit = unitList.includes(invitedUnit) ? invitedUnit : unitList[0];

  overlay.innerHTML = `
    <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-7">
      <h2 class="text-lg font-bold text-slate-900">Pilih Unit GraPARI Anda</h2>
      <p class="mt-1.5 text-sm text-slate-600">
        Halo <strong>${escHtml(user.displayName || user.email)}</strong>. Pilih GraPARI tempat Anda bertugas agar data dashboard dan upload CSV otomatis difilter khusus untuk unit Anda.
      </p>

      <form id="onboarding-unit-form" class="mt-5 space-y-4">
        <div>
          <label for="onboarding-unit-select" class="block text-xs font-semibold text-slate-700 mb-1.5">Nama GraPARI</label>
          <select id="onboarding-unit-select" class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#E60012]/25 focus:border-[#E60012]">
            ${unitList
              .map(
                (u) => `<option value="${escHtml(u)}" ${u === defaultUnit ? 'selected' : ''}>${escHtml(u)}</option>`
              )
              .join('')}
          </select>
        </div>

        <button type="submit" id="onboarding-submit-btn" class="w-full py-2.5 px-4 rounded-xl bg-[#E60012] hover:bg-red-700 text-white text-sm font-semibold cursor-pointer">
          Simpan &amp; Masuk Dashboard
        </button>
      </form>
    </div>
  `;

  document.getElementById('onboarding-unit-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const chosen = document.getElementById('onboarding-unit-select').value;
    const btn = document.getElementById('onboarding-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Menyimpan unit...';
    try {
      await updateOwnMemberUnit(user.uid, chosen);
      try {
        localStorage.removeItem(INVITED_UNIT_KEY);
      } catch {
        // Abaikan
      }
      overlay.remove();
      onComplete(chosen);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Simpan & Masuk Dashboard';
      showToast(err?.message || 'Gagal menyimpan unit GraPARI.', 'error');
    }
  });
}

function hideAuthOverlay() {
  document.getElementById('auth-overlay')?.remove();
}

function showLoadingState(show) {
  let loader = document.getElementById('shell-loader');
  if (show) {
    if (!loader) {
      loader = document.createElement('div');
      loader.id = 'shell-loader';
      loader.className = 'fixed inset-0 z-[75] bg-slate-50 flex items-center justify-center';
      loader.innerHTML = `
        <div class="flex flex-col items-center gap-3">
          <div class="w-9 h-9 rounded-full border-3 border-slate-200 border-t-[#E60012] animate-spin"></div>
          <p class="text-xs font-semibold text-slate-600">Memuat workspace Branch Padang...</p>
        </div>
      `;
      document.body.appendChild(loader);
    }
  } else {
    loader?.remove();
  }
}

/**
 * Inisialisasi halaman untuk setiap file js/<halaman>.js.
 * Menyediakan:
 * - ctx.user, ctx.member, ctx.isAdmin, ctx.branch, ctx.unitScope
 * - ctx.getActiveUnitFilter() -> 'ALL' atau nama GraPARI spesifik
 * - ctx.onUnitFilterChange(cb) -> dipanggil saat Admin mengganti filter unit di topbar
 */
export function initPageShell(activePageId, onReady) {
  if (firebaseInitError) {
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[95] bg-slate-950/90 flex items-center justify-center p-4';
    overlay.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-7">
        <h2 class="text-base font-bold text-rose-700">Konfigurasi Firebase Belum Lengkap</h2>
        <p class="mt-2 text-sm text-slate-600 leading-relaxed">${escHtml(firebaseInitError)}</p>
      </div>
    `;
    document.body.appendChild(overlay);
    return;
  }

  const invitedUnit = captureInvitedUnitFromUrl();
  showLoadingState(true);

  const unitChangeListeners = [];

  onUserAuthChange(async (user) => {
    if (!user) {
      showLoadingState(false);
      showLoginScreen(invitedUnit);
      return;
    }

    hideAuthOverlay();
    showLoadingState(true);

    try {
      const session = await bootstrapUserSession(user, invitedUnit);

      // Jika member biasa belum punya unitName, tampilkan modal pilih GraPARI sekali saja
      if (!session.isAdmin && !session.member.unitName) {
        showLoadingState(false);
        showUnitOnboardingModal(user, session.branch.unitList, invitedUnit, async () => {
          window.location.reload();
        });
        return;
      }

      if (invitedUnit && session.member.unitName) {
        try {
          localStorage.removeItem(INVITED_UNIT_KEY);
        } catch {
          // Abaikan
        }
      }

      let activeUnitFilter = session.isAdmin
        ? localStorage.getItem(ADMIN_UNIT_PREF_KEY) || 'ALL'
        : session.member.unitName;

      if (
        session.isAdmin &&
        activeUnitFilter !== 'ALL' &&
        !session.branch.unitList.includes(activeUnitFilter)
      ) {
        activeUnitFilter = 'ALL';
      }

      renderSidebar(activePageId, session);
      renderTopbar(activePageId, session, activeUnitFilter, (newUnit) => {
        activeUnitFilter = newUnit;
        unitChangeListeners.forEach((cb) => cb(newUnit));
      });

      showLoadingState(false);

      const ctx = {
        user,
        member: session.member,
        isAdmin: session.isAdmin,
        branch: session.branch,
        unitScope: session.unitScope,
        getActiveUnitFilter: () => (session.isAdmin ? activeUnitFilter : session.member.unitName),
        onUnitFilterChange: (cb) => unitChangeListeners.push(cb),
      };

      await onReady(ctx);
    } catch (err) {
      showLoadingState(false);
      // Tetap tampilkan Sidebar & Topbar agar menu navigasi tidak hilang saat ada error izin Firestore
      const fallbackSession = {
        branch: { branchName: 'Branch Padang', unitList: DEFAULT_BRANCH_UNITS },
        member: {
          displayName: user.displayName || user.email || 'Petugas GraPARI',
          unitName: 'Belum Terhubung',
          role: 'member',
        },
        isAdmin: false,
      };
      renderSidebar(activePageId, fallbackSession);
      renderTopbar(activePageId, fallbackSession, 'ALL', () => {});
      showToast(
        'Izin Firestore ditolak. Pastikan firestore.rules terbaru sudah di-Publish di Firebase Console.',
        'error'
      );
      console.error('Gagal bootstrap workspace:', err);
    }
  });
}
