import {
  createOperationalMetric,
  deleteOperationalMetric,
  fetchOperationalMetrics,
} from './firebase.js';
import {
  downloadCsv,
  escHtml,
  matchUnitName,
  parseCsvFile,
  todayISO,
} from './engine.js';
import { initPageShell, showConfirmModal, showToast } from './sidebar.js';

const METRIC_TYPE = 'SELFCARE';
const TARGET_PCT = 60;

initPageShell('shifting', async (ctx) => {
  let records = [];
  let activeUnit = ctx.getActiveUnitFilter();

  const el = {
    form: document.getElementById('shifting-form'),
    dateInput: document.getElementById('input-date'),
    unitSelect: document.getElementById('input-unit'),
    csSelect: document.getElementById('input-cs'),
    channelSelect: document.getElementById('input-channel'),
    totalInput: document.getElementById('input-total'),
    achievedInput: document.getElementById('input-achieved'),
    durationInput: document.getElementById('input-duration'),
    notesInput: document.getElementById('input-notes'),
    csvInput: document.getElementById('csv-import-input'),
    exportBtn: document.getElementById('export-csv-btn'),
    kpiTotal: document.getElementById('kpi-total'),
    kpiShifted: document.getElementById('kpi-shifted'),
    kpiRate: document.getElementById('kpi-rate'),
    kpiStatus: document.getElementById('kpi-status'),
    tableBody: document.getElementById('records-table-body'),
  };

  if (el.dateInput) el.dateInput.value = todayISO();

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
        <option value="">-- Umum / Semua CS --</option>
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
    if (activeUnit === 'ALL') return records;
    return records.filter((r) => matchUnitName(r.unitName, activeUnit));
  }

  function render() {
    const list = getFiltered();
    const totalEligible = list.reduce((acc, r) => acc + r.totalCount, 0);
    const totalShifted = list.reduce((acc, r) => acc + r.achievedCount, 0);
    const rateNum = totalEligible > 0 ? (totalShifted / totalEligible) * 100 : 0;

    if (el.kpiTotal) el.kpiTotal.textContent = totalEligible.toLocaleString('id-ID');
    if (el.kpiShifted) el.kpiShifted.textContent = totalShifted.toLocaleString('id-ID');
    if (el.kpiRate) {
      el.kpiRate.textContent = `${rateNum.toFixed(1)}%`;
      el.kpiRate.className = `text-2xl font-extrabold tabular-nums mt-1 ${
        rateNum >= TARGET_PCT ? 'text-emerald-600' : 'text-amber-600'
      }`;
    }
    if (el.kpiStatus) {
      el.kpiStatus.textContent =
        totalEligible === 0
          ? `Target >= ${TARGET_PCT}%`
          : rateNum >= TARGET_PCT
            ? `Tercapai (>= ${TARGET_PCT}%)`
            : `Perlu dorong edukasi (< ${TARGET_PCT}%)`;
    }

    if (el.tableBody) {
      if (list.length === 0) {
        el.tableBody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-sm text-slate-400">Belum ada catatan Shift to Self-Care.</td></tr>`;
      } else {
        el.tableBody.innerHTML = list
          .map((r) => {
            const pct = r.totalCount > 0 ? (r.achievedCount / r.totalCount) * 100 : 0;
            const canDelete = ctx.isAdmin || r.createdBy === ctx.user.uid;
            return `
            <tr class="border-t border-slate-100 hover:bg-slate-50/70">
              <td class="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">${escHtml(r.recordDate)}</td>
              <td class="px-4 py-3">
                <div class="font-semibold text-slate-900">${escHtml(r.unitName)}</div>
                <div class="text-xs text-slate-500">${escHtml(r.channel)}</div>
              </td>
              <td class="px-4 py-3 text-slate-700">${escHtml(r.csName || '-')}</td>
              <td class="px-4 py-3 text-right tabular-nums text-slate-900 font-semibold">${r.totalCount.toLocaleString('id-ID')}</td>
              <td class="px-4 py-3 text-right tabular-nums text-slate-700">${r.achievedCount.toLocaleString('id-ID')}</td>
              <td class="px-4 py-3 text-right tabular-nums font-bold ${pct >= TARGET_PCT ? 'text-emerald-600' : 'text-amber-600'}">${pct.toFixed(1)}%</td>
              <td class="px-4 py-3 text-right">
                ${
                  canDelete
                    ? `<button type="button" data-delete-id="${escHtml(r.id)}" class="text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer">Hapus</button>`
                    : `<span class="text-xs text-slate-300">-</span>`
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
    records = await fetchOperationalMetrics(ctx.unitScope, METRIC_TYPE);
    render();
  }

  el.form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const [csNik = '', csName = ''] = String(el.csSelect?.value || '').split('|');
    const unitName = ctx.isAdmin ? el.unitSelect.value : ctx.member.unitName;

    try {
      await createOperationalMetric(
        {
          metricType: METRIC_TYPE,
          recordDate: el.dateInput.value || todayISO(),
          unitName,
          csNik,
          csName: csName || 'Tim GraPARI',
          channel: el.channelSelect.value || 'MyGraPARI',
          totalCount: Number(el.totalInput.value) || 0,
          achievedCount: Number(el.achievedInput.value) || 0,
          avgDurationMin: Number(el.durationInput.value) || 0,
          notes: el.notesInput.value || '',
        },
        ctx.user.uid
      );
      el.totalInput.value = '';
      el.achievedInput.value = '';
      el.durationInput.value = '';
      el.notesInput.value = '';
      await loadData();
      showToast('Data Shift to Self-Care tersimpan.', 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal menyimpan data.', 'error');
    }
  });

  el.tableBody?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-delete-id]');
    if (!btn) return;
    const ok = await showConfirmModal({
      title: 'Hapus Catatan Self-Care?',
      message: 'Data migrasi self-care ini akan dihapus permanen.',
      confirmText: 'Hapus',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteOperationalMetric(btn.dataset.deleteId);
      await loadData();
      showToast('Catatan Self-Care dihapus.', 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal menghapus data.', 'error');
    }
  });

  el.csvInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseCsvFile(file);
      let count = 0;
      for (const row of rows) {
        const unitName = ctx.isAdmin
          ? String(row.unitName || row.unit_name || 'GraPARI Painan').trim()
          : ctx.member.unitName;
        await createOperationalMetric(
          {
            metricType: METRIC_TYPE,
            recordDate: String(row.recordDate || row.tanggal || todayISO()).trim(),
            unitName,
            csNik: String(row.csNik || row.nik || '').trim(),
            csName: String(row.csName || row.cs || 'Tim GraPARI').trim(),
            channel: String(row.channel || 'MyGraPARI').trim(),
            totalCount: Number(row.totalCount || row.total || 0),
            achievedCount: Number(row.achievedCount || row.shifted || 0),
            avgDurationMin: Number(row.avgDurationMin || row.durasi || 0),
            notes: String(row.notes || row.catatan || '').trim(),
          },
          ctx.user.uid
        );
        count++;
      }
      await loadData();
      showToast(`Berhasil mengimpor ${count} baris Shift to Self-Care.`, 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal impor CSV Self-Care.', 'error');
    } finally {
      e.target.value = '';
    }
  });

  el.exportBtn?.addEventListener('click', () => {
    const list = getFiltered();
    if (list.length === 0) {
      showToast('Belum ada data Self-Care untuk diekspor.', 'warning');
      return;
    }
    downloadCsv(`Shift_SelfCare_${activeUnit}.csv`, list);
    showToast('CSV Shift to Self-Care berhasil diunduh.', 'success');
  });

  ctx.onUnitFilterChange((newUnit) => {
    activeUnit = newUnit;
    render();
  });

  populateFormSelects();
  await loadData();
});
