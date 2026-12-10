import {
  fetchOperationalMetrics,
  fetchSetoranEntries,
  fetchTnpsCollection,
} from './firebase.js';
import {
  computeTnpsAnalytics,
  downloadCsv,
  escHtml,
  formatRupiah,
  matchUnitName,
  todayISO,
} from './engine.js';
import { initPageShell, showToast } from './sidebar.js';

initPageShell('dailyreport', async (ctx) => {
  let mobileMap = new Map();
  let fixedMap = new Map();
  let metrics = [];
  let setoran = [];
  let activeUnit = ctx.getActiveUnitFilter();
  let selectedDate = todayISO();
  let latestMatrix = [];

  const el = {
    dateInput: document.getElementById('report-date-input'),
    allDatesToggle: document.getElementById('report-all-dates'),
    copyWaBtn: document.getElementById('copy-wa-btn'),
    exportCsvBtn: document.getElementById('export-csv-btn'),
    refreshBtn: document.getElementById('refresh-report-btn'),
    kpiTnpsMobile: document.getElementById('kpi-tnps-mobile'),
    kpiTnpsFixed: document.getElementById('kpi-tnps-fixed'),
    kpiVisit: document.getElementById('kpi-visit'),
    kpiFcr: document.getElementById('kpi-fcr'),
    kpiSelfcare: document.getElementById('kpi-selfcare'),
    kpiInsla: document.getElementById('kpi-insla'),
    kpiSetoran: document.getElementById('kpi-setoran'),
    matrixBody: document.getElementById('matrix-table-body'),
    waPreview: document.getElementById('wa-preview-box'),
  };

  if (el.dateInput) el.dateInput.value = selectedDate;

  async function loadAllData() {
    const [mMap, fMap, metList, setList] = await Promise.all([
      fetchTnpsCollection('tnps_mobile', ctx.unitScope),
      fetchTnpsCollection('tnps_fixed', ctx.unitScope),
      fetchOperationalMetrics(ctx.unitScope),
      fetchSetoranEntries(ctx.unitScope),
    ]);
    mobileMap = mMap;
    fixedMap = fMap;
    metrics = metList;
    setoran = setList;
    render();
  }

  function sumMetric(list, type, unitFilter) {
    const filtered = list.filter((m) => {
      if (m.metricType !== type) return false;
      if (unitFilter !== 'ALL' && !matchUnitName(m.unitName, unitFilter)) return false;
      if (!el.allDatesToggle?.checked && m.recordDate !== selectedDate) return false;
      return true;
    });
    const total = filtered.reduce((a, b) => a + b.totalCount, 0);
    const achieved = filtered.reduce((a, b) => a + b.achievedCount, 0);
    const pct = total > 0 ? ((achieved / total) * 100).toFixed(1) : '0.0';
    return { total, achieved, pct };
  }

  function sumSetoran(list, unitFilter) {
    const filtered = list.filter((s) => {
      if (unitFilter !== 'ALL' && !matchUnitName(s.unitName, unitFilter)) return false;
      if (!el.allDatesToggle?.checked && s.tanggal !== selectedDate) return false;
      return true;
    });
    return {
      total: filtered.reduce((a, b) => a + b.nominal, 0),
      verified: filtered.filter((s) => s.status === 'VERIFIED').reduce((a, b) => a + b.nominal, 0),
      count: filtered.length,
    };
  }

  function buildTnpsStats(rowsMap, unitFilter) {
    const filteredMap = new Map();
    rowsMap.forEach((row, key) => {
      if (unitFilter !== 'ALL' && !matchUnitName(row.unit_name, unitFilter)) return;
      if (!el.allDatesToggle?.checked && !String(row.survey_date || '').startsWith(selectedDate)) return;
      filteredMap.set(key, row);
    });
    return computeTnpsAnalytics(
      filteredMap,
      {
        unitFilter: 'ALL',
        unitKeyword: '',
        unitType: 'ALL',
        tahun: 'ALL',
        bulan: 'ALL',
        scoreSource: 'q1_ans',
        groupScope: 'ALL',
        kategoriNilai: 'ALL',
        searchQuery: '',
      },
      ctx.branch.csList
    );
  }

  function render() {
    const mob = buildTnpsStats(mobileMap, activeUnit);
    const fix = buildTnpsStats(fixedMap, activeUnit);
    const visit = sumMetric(metrics, 'VISIT', activeUnit);
    const fcr = sumMetric(metrics, 'FCR', activeUnit);
    const selfcare = sumMetric(metrics, 'SELFCARE', activeUnit);
    const insla = sumMetric(metrics, 'INSLA', activeUnit);
    const set = sumSetoran(setoran, activeUnit);

    if (el.kpiTnpsMobile) el.kpiTnpsMobile.textContent = `${mob.allStats.tnpsFormatted} (${mob.allStats.total})`;
    if (el.kpiTnpsFixed) el.kpiTnpsFixed.textContent = `${fix.allStats.tnpsFormatted} (${fix.allStats.total})`;
    if (el.kpiVisit) el.kpiVisit.textContent = `${visit.total.toLocaleString('id-ID')} (${visit.pct}%)`;
    if (el.kpiFcr) el.kpiFcr.textContent = `${fcr.pct}%`;
    if (el.kpiSelfcare) el.kpiSelfcare.textContent = `${selfcare.pct}%`;
    if (el.kpiInsla) el.kpiInsla.textContent = `${insla.pct}%`;
    if (el.kpiSetoran) el.kpiSetoran.textContent = formatRupiah(set.total);

    const unitsToShow = ctx.isAdmin
      ? activeUnit === 'ALL'
        ? ctx.branch.unitList
        : [activeUnit]
      : [ctx.member.unitName];

    latestMatrix = unitsToShow.map((unitName) => {
      const uMob = buildTnpsStats(mobileMap, unitName);
      const uFix = buildTnpsStats(fixedMap, unitName);
      const uVis = sumMetric(metrics, 'VISIT', unitName);
      const uFcr = sumMetric(metrics, 'FCR', unitName);
      const uSc = sumMetric(metrics, 'SELFCARE', unitName);
      const uSla = sumMetric(metrics, 'INSLA', unitName);
      const uSet = sumSetoran(setoran, unitName);
      return {
        unitName,
        tnpsMobile: uMob.allStats.tnpsFormatted,
        tnpsMobileResp: uMob.allStats.total,
        tnpsFixed: uFix.allStats.tnpsFormatted,
        tnpsFixedResp: uFix.allStats.total,
        visitTotal: uVis.total,
        fcrPct: `${uFcr.pct}%`,
        selfcarePct: `${uSc.pct}%`,
        inslaPct: `${uSla.pct}%`,
        setoranTotal: uSet.total,
      };
    });

    if (el.matrixBody) {
      el.matrixBody.innerHTML = latestMatrix
        .map(
          (row) => `
        <tr class="border-t border-slate-100 hover:bg-slate-50/70">
          <td class="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">${escHtml(row.unitName)}</td>
          <td class="px-4 py-3 text-right tabular-nums font-semibold text-slate-800">${escHtml(row.tnpsMobile)} <span class="text-[11px] font-normal text-slate-400">(${row.tnpsMobileResp})</span></td>
          <td class="px-4 py-3 text-right tabular-nums font-semibold text-slate-800">${escHtml(row.tnpsFixed)} <span class="text-[11px] font-normal text-slate-400">(${row.tnpsFixedResp})</span></td>
          <td class="px-4 py-3 text-right tabular-nums text-slate-700">${row.visitTotal.toLocaleString('id-ID')}</td>
          <td class="px-4 py-3 text-right tabular-nums text-slate-700">${escHtml(row.fcrPct)}</td>
          <td class="px-4 py-3 text-right tabular-nums text-slate-700">${escHtml(row.selfcarePct)}</td>
          <td class="px-4 py-3 text-right tabular-nums text-slate-700">${escHtml(row.inslaPct)}</td>
          <td class="px-4 py-3 text-right tabular-nums font-semibold text-slate-900 whitespace-nowrap">${formatRupiah(row.setoranTotal)}</td>
        </tr>
      `
        )
        .join('');
    }

    const periodLabel = el.allDatesToggle?.checked ? 'Kumulatif (Semua Tanggal)' : selectedDate;
    const scopeLabel = activeUnit === 'ALL' ? ctx.branch.branchName : activeUnit;

    const waText = [
      `*DAILY REPORT OPERASIONAL*`,
      `Unit: *${scopeLabel}*`,
      `Periode: ${periodLabel}`,
      `────────────────────`,
      `• tNPS Mobile: *${mob.allStats.tnpsFormatted}* (${mob.allStats.total} resp | People: ${mob.peopleStats.tnpsFormatted})`,
      `• tNPS Fixed: *${fix.allStats.tnpsFormatted}* (${fix.allStats.total} resp)`,
      `• Visit Monitor: *${visit.total}* kunjungan (Terlayani ${visit.achieved} / ${visit.pct}%)`,
      `• FCR Mobile: *${fcr.pct}%* (${fcr.achieved}/${fcr.total})`,
      `• Shift Self-Care: *${selfcare.pct}%* (${selfcare.achieved}/${selfcare.total})`,
      `• InSLA Mobile: *${insla.pct}%* (${insla.achieved}/${insla.total})`,
      `• Setoran: *${formatRupiah(set.total)}* (Verified: ${formatRupiah(set.verified)})`,
      `────────────────────`,
      `_Dilaporkan via Dashboard GraPARI Branch Padang_`,
    ].join('\n');

    if (el.waPreview) el.waPreview.value = waText;
  }

  el.dateInput?.addEventListener('change', (e) => {
    selectedDate = e.target.value || todayISO();
    render();
  });

  el.allDatesToggle?.addEventListener('change', render);

  el.copyWaBtn?.addEventListener('click', async () => {
    if (!el.waPreview?.value) return;
    try {
      await navigator.clipboard.writeText(el.waPreview.value);
      showToast('Laporan harian siap tempel di WhatsApp!', 'success');
    } catch {
      el.waPreview.select();
      document.execCommand('copy');
      showToast('Laporan berhasil disalin.', 'success');
    }
  });

  el.exportCsvBtn?.addEventListener('click', () => {
    if (latestMatrix.length === 0) return;
    downloadCsv(`Daily_Report_${activeUnit}_${selectedDate}.csv`, latestMatrix);
    showToast('CSV Daily Report berhasil diunduh.', 'success');
  });

  el.refreshBtn?.addEventListener('click', loadAllData);

  ctx.onUnitFilterChange((newUnit) => {
    activeUnit = newUnit;
    render();
  });

  await loadAllData();
});
