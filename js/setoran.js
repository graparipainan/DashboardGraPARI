import {
  createSetoranEntry,
  deleteSetoranEntry,
  fetchSetoranEntries,
  updateSetoranStatus,
} from './firebase.js';
import {
  downloadCsv,
  escHtml,
  formatRupiah,
  matchUnitName,
  todayISO,
} from './engine.js';
import { initPageShell, showConfirmModal, showToast } from './sidebar.js';

initPageShell('setoran', async (ctx) => {
  let entries = [];
  let activeUnit = ctx.getActiveUnitFilter();
  let statusFilter = 'ALL';

  const el = {
    form: document.getElementById('setoran-form'),
    tanggalInput: document.getElementById('input-tanggal'),
    unitSelect: document.getElementById('input-unit'),
    csSelect: document.getElementById('input-cs'),
    metodeSelect: document.getElementById('input-metode'),
    kategoriInput: document.getElementById('input-kategori'),
    nominalInput: document.getElementById('input-nominal'),
    refInput: document.getElementById('input-ref'),
    catatanInput: document.getElementById('input-catatan'),
    statusFilterSelect: document.getElementById('filter-status'),
    exportBtn: document.getElementById('export-csv-btn'),
    kpiTotal: document.getElementById('kpi-total'),
    kpiVerified: document.getElementById('kpi-verified'),
    kpiPending: document.getElementById('kpi-pending'),
    kpiCount: document.getElementById('kpi-count'),
    tableBody: document.getElementById('setoran-table-body'),
  };

  if (el.tanggalInput) el.tanggalInput.value = todayISO();

  function populateFormSelects() {
    if (el.unitSelect) {
      const units = ctx.isAdmin ? ctx.branch.unitList : [ctx.member.unitName];
      el.unitSelect.innerHTML = units
        .map((u) => `<option value="${escHtml(u)}">${escHtml(u)}</option>`)
        .join('');
      if (!ctx.isAdmin) el.unitSelect.disabled = true;
    }

    if (el.csSelect) {
      el.csSelect.innerHTML = `
        <option value="|${escHtml(ctx.member.displayName)}">${escHtml(ctx.member.displayName)} (Akun Aktif)</option>
        ${ctx.branch.csList
          .map(
            (cs) =>
              `<option value="${escHtml(cs.nik)}|${escHtml(cs.name)}">${escHtml(cs.name)} (${escHtml(cs.nik)})</option>`
          )
          .join('')}
      `;
    }
  }

  function getFiltered() {
    return entries.filter((e) => {
      if (activeUnit !== 'ALL' && !matchUnitName(e.unitName, activeUnit)) return false;
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      return true;
    });
  }

  function render() {
    const list = getFiltered();
    const totalSum = list.reduce((acc, e) => acc + e.nominal, 0);
    const verifiedSum = list.filter((e) => e.status === 'VERIFIED').reduce((acc, e) => acc + e.nominal, 0);
    const pendingSum = list.filter((e) => e.status === 'PENDING').reduce((acc, e) => acc + e.nominal, 0);

    if (el.kpiTotal) el.kpiTotal.textContent = formatRupiah(totalSum);
    if (el.kpiVerified) el.kpiVerified.textContent = formatRupiah(verifiedSum);
    if (el.kpiPending) el.kpiPending.textContent = formatRupiah(pendingSum);
    if (el.kpiCount) el.kpiCount.textContent = `${list.length} transaksi`;

    if (el.tableBody) {
      if (list.length === 0) {
        el.tableBody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-sm text-slate-400">Belum ada catatan setoran pada filter ini.</td></tr>`;
      } else {
        el.tableBody.innerHTML = list
          .map((item) => {
            const isVerified = item.status === 'VERIFIED';
            const canDelete = ctx.isAdmin || (!isVerified && item.createdBy === ctx.user.uid);
            return `
            <tr class="border-t border-slate-100 hover:bg-slate-50/70">
              <td class="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">${escHtml(item.tanggal)}</td>
              <td class="px-4 py-3">
                <div class="font-semibold text-slate-900">${escHtml(item.unitName)}</div>
                <div class="text-xs text-slate-500">${escHtml(item.csName)}</div>
              </td>
              <td class="px-4 py-3">
                <div class="font-medium text-slate-800">${escHtml(item.kategori)}</div>
                <div class="text-xs text-slate-400 font-mono">${escHtml(item.metode)}${item.noReferensi ? ` • ${escHtml(item.noReferensi)}` : ''}</div>
              </td>
              <td class="px-4 py-3 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">${formatRupiah(item.nominal)}</td>
              <td class="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">${escHtml(item.catatan || '-')}</td>
              <td class="px-4 py-3 text-center whitespace-nowrap">
                <span class="inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                  isVerified
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }">${isVerified ? 'VERIFIED' : 'PENDING'}</span>
              </td>
              <td class="px-4 py-3 text-right whitespace-nowrap space-x-2">
                ${
                  ctx.isAdmin
                    ? `<button type="button" data-toggle-verify="${escHtml(item.id)}" data-next-status="${isVerified ? 'PENDING' : 'VERIFIED'}" class="text-xs font-semibold ${isVerified ? 'text-amber-600 hover:text-amber-800' : 'text-emerald-600 hover:text-emerald-800'} cursor-pointer">${isVerified ? 'Batal Verif' : 'Verifikasi'}</button>`
                    : ''
                }
                ${
                  canDelete
                    ? `<button type="button" data-delete-id="${escHtml(item.id)}" class="text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer">Hapus</button>`
                    : `<span class="text-[11px] text-slate-400">Terkunci</span>`
                }
              </td>
            </tr>
          `;
          })
          .join('');
      }
    }
  }

  async function loadData() {
    entries = await fetchSetoranEntries(ctx.unitScope);
    render();
  }

  el.form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nominal = Number(el.nominalInput.value);
    if (!nominal || nominal <= 0) {
      showToast('Nominal setoran harus lebih dari 0.', 'warning');
      return;
    }

    const [csNik = '', csName = ''] = String(el.csSelect?.value || '').split('|');
    const unitName = ctx.isAdmin ? el.unitSelect.value : ctx.member.unitName;

    try {
      await createSetoranEntry(
        {
          tanggal: el.tanggalInput.value || todayISO(),
          unitName,
          csNik,
          csName: csName || ctx.member.displayName,
          metode: el.metodeSelect.value || 'TUNAI',
          kategori: el.kategoriInput.value.trim() || 'Tagihan Halo & IndiHome',
          nominal,
          noReferensi: el.refInput.value.trim(),
          catatan: el.catatanInput.value.trim(),
        },
        ctx.user.uid
      );
      el.nominalInput.value = '';
      el.refInput.value = '';
      el.catatanInput.value = '';
      await loadData();
      showToast('Setoran berhasil dicatat dengan status PENDING.', 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal mencatat setoran.', 'error');
    }
  });

  el.tableBody?.addEventListener('click', async (e) => {
    const verifyBtn = e.target.closest('[data-toggle-verify]');
    if (verifyBtn) {
      const id = verifyBtn.dataset.toggleVerify;
      const nextStatus = verifyBtn.dataset.nextStatus;
      try {
        await updateSetoranStatus(id, nextStatus);
        await loadData();
        showToast(
          nextStatus === 'VERIFIED'
            ? 'Setoran berhasil diverifikasi & dikunci.'
            : 'Status setoran dikembalikan ke PENDING.',
          'success'
        );
      } catch (err) {
        showToast(err?.message || 'Gagal memperbarui status setoran.', 'error');
      }
      return;
    }

    const delBtn = e.target.closest('[data-delete-id]');
    if (delBtn) {
      const ok = await showConfirmModal({
        title: 'Hapus Catatan Setoran?',
        message: 'Transaksi setoran ini akan dihapus permanen dari Firestore.',
        confirmText: 'Hapus',
        danger: true,
      });
      if (!ok) return;
      try {
        await deleteSetoranEntry(delBtn.dataset.deleteId);
        await loadData();
        showToast('Catatan setoran dihapus.', 'success');
      } catch (err) {
        showToast(err?.message || 'Gagal menghapus setoran.', 'error');
      }
    }
  });

  el.statusFilterSelect?.addEventListener('change', (e) => {
    statusFilter = e.target.value;
    render();
  });

  el.exportBtn?.addEventListener('click', () => {
    const list = getFiltered();
    if (list.length === 0) {
      showToast('Belum ada data setoran untuk diekspor.', 'warning');
      return;
    }
    downloadCsv(`Setoran_${activeUnit}.csv`, list);
    showToast('CSV Setoran berhasil diunduh.', 'success');
  });

  ctx.onUnitFilterChange((newUnit) => {
    activeUnit = newUnit;
    render();
  });

  populateFormSelects();
  await loadData();
});
