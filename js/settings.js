import {
  deleteCsDirectoryEntry,
  fetchBranchMembers,
  fetchCsDirectory,
  removeBranchMember,
  saveBranchSettings,
  updateBranchMemberAccess,
  upsertCsDirectoryEntry,
} from './firebase.js';
import { escHtml } from './engine.js';
import { initPageShell, showConfirmModal, showToast } from './sidebar.js';

initPageShell('settings', async (ctx) => {
  let csList = [...ctx.branch.csList];
  let unitList = [...ctx.branch.unitList];
  let gasUrl = ctx.branch.gasUrl || '';
  let membersList = [];

  const el = {
    tabButtons: document.querySelectorAll('[data-tab-target]'),
    tabPanels: document.querySelectorAll('[data-tab-panel]'),
    // Tab 1: Direktori CS
    csForm: document.getElementById('cs-form'),
    csNikInput: document.getElementById('cs-nik'),
    csNameInput: document.getElementById('cs-name'),
    csRoleSelect: document.getElementById('cs-role'),
    csUnitSelect: document.getElementById('cs-unit'),
    csTableBody: document.getElementById('cs-table-body'),
    // Tab 2: Akun & Link GraPARI
    inviteUnitSelect: document.getElementById('invite-unit-select'),
    inviteUrlOutput: document.getElementById('invite-url-output'),
    copyInviteBtn: document.getElementById('copy-invite-btn'),
    membersAdminSection: document.getElementById('members-admin-section'),
    membersTableBody: document.getElementById('members-table-body'),
    // Tab 3: Daftar Unit GraPARI
    unitsAdminNote: document.getElementById('units-admin-note'),
    unitForm: document.getElementById('unit-form'),
    newUnitInput: document.getElementById('new-unit-input'),
    unitListContainer: document.getElementById('unit-list-container'),
    // Tab 4: GAS Opsional
    gasForm: document.getElementById('gas-form'),
    gasUrlInput: document.getElementById('gas-url-input'),
    gasSaveBtn: document.getElementById('gas-save-btn'),
  };

  function switchTab(targetId) {
    el.tabButtons.forEach((btn) => {
      const active = btn.dataset.tabTarget === targetId;
      btn.className = `px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
        active
          ? 'bg-slate-900 text-white'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`;
    });
    el.tabPanels.forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.tabPanel !== targetId);
    });
  }

  el.tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tabTarget));
  });

  function updateInviteLink() {
    if (!el.inviteUnitSelect || !el.inviteUrlOutput) return;
    const chosenUnit = el.inviteUnitSelect.value;
    const baseUrl = window.location.href.replace(/[^/]*$/, 'tnpsmobile.html');
    const url = `${baseUrl}?unit=${encodeURIComponent(chosenUnit)}`;
    el.inviteUrlOutput.value = url;
  }

  function renderSelects() {
    const csUnits = ctx.isAdmin ? unitList : [ctx.member.unitName];
    if (el.csUnitSelect) {
      el.csUnitSelect.innerHTML = csUnits
        .map((u) => `<option value="${escHtml(u)}">${escHtml(u)}</option>`)
        .join('');
      if (!ctx.isAdmin) el.csUnitSelect.disabled = true;
    }

    if (el.inviteUnitSelect) {
      const inviteUnits = ctx.isAdmin ? unitList : [ctx.member.unitName];
      el.inviteUnitSelect.innerHTML = inviteUnits
        .map((u) => `<option value="${escHtml(u)}">${escHtml(u)}</option>`)
        .join('');
      updateInviteLink();
    }
  }

  function renderCsTable() {
    if (!el.csTableBody) return;
    if (csList.length === 0) {
      el.csTableBody.innerHTML = `<tr><td colspan="5" class="px-4 py-8 text-center text-sm text-slate-400">Belum ada data CS terdaftar.</td></tr>`;
      return;
    }
    el.csTableBody.innerHTML = csList
      .map(
        (cs) => `
      <tr class="border-t border-slate-100 hover:bg-slate-50/70">
        <td class="px-4 py-3 font-mono text-xs font-semibold text-slate-800">${escHtml(cs.nik)}</td>
        <td class="px-4 py-3 font-semibold text-slate-900">${escHtml(cs.name)}</td>
        <td class="px-4 py-3 text-xs text-slate-600">${escHtml(cs.role)}</td>
        <td class="px-4 py-3 text-sm text-slate-700">${escHtml(cs.unitName)}</td>
        <td class="px-4 py-3 text-right">
          <button type="button" data-delete-cs="${escHtml(cs.id || cs.nik)}" class="text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer">Hapus</button>
        </td>
      </tr>
    `
      )
      .join('');
  }

  function renderMembersTable() {
    if (!el.membersAdminSection || !el.membersTableBody) return;
    if (!ctx.isAdmin) {
      el.membersAdminSection.classList.add('hidden');
      return;
    }
    el.membersAdminSection.classList.remove('hidden');

    if (membersList.length === 0) {
      el.membersTableBody.innerHTML = `<tr><td colspan="5" class="px-4 py-6 text-center text-sm text-slate-400">Belum ada anggota terdaftar.</td></tr>`;
      return;
    }

    el.membersTableBody.innerHTML = membersList
      .map((m) => {
        const isSelf = m.uid === ctx.user.uid;
        return `
        <tr class="border-t border-slate-100 hover:bg-slate-50/70">
          <td class="px-4 py-3">
            <div class="font-semibold text-slate-900">${escHtml(m.displayName)}</div>
            <div class="text-xs text-slate-500">${escHtml(m.email)}</div>
          </td>
          <td class="px-4 py-3">
            <select data-member-unit="${escHtml(m.uid)}" class="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white text-slate-800">
              <option value="">-- Belum Pilih Unit --</option>
              ${unitList
                .map(
                  (u) => `<option value="${escHtml(u)}" ${m.unitName === u ? 'selected' : ''}>${escHtml(u)}</option>`
                )
                .join('')}
            </select>
          </td>
          <td class="px-4 py-3">
            <select data-member-role="${escHtml(m.uid)}" ${isSelf ? 'disabled' : ''} class="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white text-slate-800">
              <option value="member" ${m.role === 'member' ? 'selected' : ''}>Member (Per GraPARI)</option>
              <option value="admin" ${m.role === 'admin' ? 'selected' : ''}>Branch Admin</option>
            </select>
          </td>
          <td class="px-4 py-3 text-right space-x-2 whitespace-nowrap">
            <button type="button" data-save-member="${escHtml(m.uid)}" class="text-xs font-semibold text-emerald-600 hover:text-emerald-800 cursor-pointer">Simpan</button>
            ${
              !isSelf
                ? `<button type="button" data-remove-member="${escHtml(m.uid)}" class="text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer">Hapus</button>`
                : ''
            }
          </td>
        </tr>
      `;
      })
      .join('');
  }

  function renderUnitList() {
    if (!el.unitListContainer) return;
    if (!ctx.isAdmin) {
      el.unitsAdminNote?.classList.remove('hidden');
      el.unitForm?.classList.add('hidden');
    }

    el.unitListContainer.innerHTML = unitList
      .map(
        (u) => `
      <div class="flex items-center justify-between px-4 py-2.5 rounded-xl border border-slate-200 bg-white">
        <span class="text-sm font-semibold text-slate-800">${escHtml(u)}</span>
        ${
          ctx.isAdmin && unitList.length > 1
            ? `<button type="button" data-remove-unit="${escHtml(u)}" class="text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer">Hapus</button>`
            : ''
        }
      </div>
    `
      )
      .join('');
  }

  // Event handlers: Direktori CS
  el.csForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nik = el.csNikInput.value.trim();
    const name = el.csNameInput.value.trim().toUpperCase();
    const role = el.csRoleSelect.value;
    const unitName = ctx.isAdmin ? el.csUnitSelect.value : ctx.member.unitName;

    if (!nik || !name) {
      showToast('NIK dan Nama CS wajib diisi.', 'warning');
      return;
    }
    try {
      await upsertCsDirectoryEntry({ nik, name, role, unitName }, ctx.user.uid);
      csList = await fetchCsDirectory(ctx.unitScope);
      el.csNikInput.value = '';
      el.csNameInput.value = '';
      renderCsTable();
      showToast(`CS ${name} (${nik}) tersimpan.`, 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal menyimpan CS.', 'error');
    }
  });

  el.csTableBody?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-delete-cs]');
    if (!btn) return;
    const ok = await showConfirmModal({
      title: 'Hapus Petugas CS?',
      message: 'Data NIK CS ini akan dihapus dari direktori Firestore.',
      confirmText: 'Hapus',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteCsDirectoryEntry(btn.dataset.deleteCs);
      csList = await fetchCsDirectory(ctx.unitScope);
      renderCsTable();
      showToast('Data CS dihapus.', 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal menghapus CS.', 'error');
    }
  });

  // Event handlers: Invite Link & Members
  el.inviteUnitSelect?.addEventListener('change', updateInviteLink);
  el.copyInviteBtn?.addEventListener('click', async () => {
    if (!el.inviteUrlOutput?.value) return;
    try {
      await navigator.clipboard.writeText(el.inviteUrlOutput.value);
      showToast('Link undangan GraPARI berhasil disalin!', 'success');
    } catch {
      el.inviteUrlOutput.select();
      document.execCommand('copy');
      showToast('Link berhasil disalin.', 'success');
    }
  });

  el.membersTableBody?.addEventListener('click', async (e) => {
    const saveBtn = e.target.closest('[data-save-member]');
    if (saveBtn) {
      const uid = saveBtn.dataset.saveMember;
      const unitVal = el.membersTableBody.querySelector(`[data-member-unit="${CSS.escape(uid)}"]`)?.value || '';
      const roleVal = el.membersTableBody.querySelector(`[data-member-role="${CSS.escape(uid)}"]`)?.value || 'member';
      try {
        await updateBranchMemberAccess(uid, roleVal, unitVal);
        membersList = await fetchBranchMembers();
        renderMembersTable();
        showToast('Akses anggota berhasil diperbarui.', 'success');
      } catch (err) {
        showToast(err?.message || 'Gagal memperbarui anggota.', 'error');
      }
      return;
    }

    const rmBtn = e.target.closest('[data-remove-member]');
    if (rmBtn) {
      const ok = await showConfirmModal({
        title: 'Cabut Akses Akun?',
        message: 'Akun ini akan dicabut aksesnya dari Branch Padang.',
        confirmText: 'Cabut Akses',
        danger: true,
      });
      if (!ok) return;
      try {
        await removeBranchMember(rmBtn.dataset.removeMember);
        membersList = await fetchBranchMembers();
        renderMembersTable();
        showToast('Akses anggota dicabut.', 'success');
      } catch (err) {
        showToast(err?.message || 'Gagal menghapus anggota.', 'error');
      }
    }
  });

  // Event handlers: Unit GraPARI
  el.unitForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!ctx.isAdmin) return;
    const newUnit = el.newUnitInput.value.trim();
    if (!newUnit) return;
    if (unitList.includes(newUnit)) {
      showToast('Nama GraPARI sudah ada di daftar.', 'warning');
      return;
    }
    const nextUnits = [...unitList, newUnit];
    try {
      await saveBranchSettings(ctx.branch.branchName, nextUnits, gasUrl);
      unitList = nextUnits;
      el.newUnitInput.value = '';
      renderSelects();
      renderUnitList();
      renderMembersTable();
      showToast(`${newUnit} ditambahkan ke Branch Padang.`, 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal menambahkan unit.', 'error');
    }
  });

  el.unitListContainer?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-remove-unit]');
    if (!btn || !ctx.isAdmin) return;
    const targetUnit = btn.dataset.removeUnit;
    const nextUnits = unitList.filter((u) => u !== targetUnit);
    try {
      await saveBranchSettings(ctx.branch.branchName, nextUnits, gasUrl);
      unitList = nextUnits;
      renderSelects();
      renderUnitList();
      renderMembersTable();
      showToast(`${targetUnit} dihapus dari daftar unit.`, 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal menghapus unit.', 'error');
    }
  });

  // Event handlers: GAS Opsional
  if (el.gasUrlInput) {
    el.gasUrlInput.value = gasUrl;
    if (!ctx.isAdmin) {
      el.gasUrlInput.disabled = true;
      el.gasSaveBtn?.classList.add('hidden');
    }
  }
  el.gasForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!ctx.isAdmin) return;
    try {
      const nextUrl = el.gasUrlInput.value.trim();
      await saveBranchSettings(ctx.branch.branchName, unitList, nextUrl);
      gasUrl = nextUrl;
      showToast('URL GAS opsional berhasil disimpan.', 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal menyimpan URL GAS.', 'error');
    }
  });

  // Initial load
  if (ctx.isAdmin) {
    membersList = await fetchBranchMembers();
  }
  renderSelects();
  renderCsTable();
  renderMembersTable();
  renderUnitList();
  switchTab('tab-cs');
});
