import {
  batchUploadTnpsRecords,
  fetchTnpsCollection,
} from './firebase.js';
import {
  BULAN_NAMES_ID,
  computeTnpsAnalytics,
  createSampleBranchMobileRows,
  downloadCsv,
  escHtml,
  extractAvailableDates,
  getRowUniqueKey,
  matchUnitName,
  normalizeRawRow,
  parseCsvFile,
  syncToGasSheet,
} from './engine.js';
import { initPageShell, showToast } from './sidebar.js';

const COLLECTION = 'tnps_mobile';

initPageShell('tnpsmobile', async (ctx) => {
  let rowsMap = new Map();
  let lastAnalytics = null;
  const openLacciSet = new Set();

  const filters = {
    unitFilter: ctx.getActiveUnitFilter(),
    unitKeyword: '',
    unitType: 'ALL',
    tahun: 'ALL',
    bulan: 'ALL',
    scoreSource: 'q1_ans',
    groupScope: 'ALL',
    kategoriNilai: 'ALL',
    searchQuery: '',
  };

  const el = {
    csvInput: document.getElementById('csv-file-input'),
    sampleBtn: document.getElementById('load-sample-btn'),
    exportBtn: document.getElementById('export-csv-btn'),
    gasSyncBtn: document.getElementById('sync-gas-btn'),
    refreshBtn: document.getElementById('refresh-data-btn'),
    tahunSelect: document.getElementById('filter-tahun'),
    bulanSelect: document.getElementById('filter-bulan'),
    unitTypeSelect: document.getElementById('filter-unit-type'),
    scoreSourceSelect: document.getElementById('filter-score-source'),
    scopeSelect: document.getElementById('filter-scope'),
    kategoriSelect: document.getElementById('filter-kategori'),
    searchInput: document.getElementById('filter-search'),
    heroAllScore: document.getElementById('hero-all-score'),
    heroAllMeta: document.getElementById('hero-all-meta'),
    heroPeopleScore: document.getElementById('hero-people-score'),
    heroPeopleMeta: document.getElementById('hero-people-meta'),
    statTotal: document.getElementById('stat-total'),
    statPromotor: document.getElementById('stat-promotor'),
    statPromotorPct: document.getElementById('stat-promotor-pct'),
    statPassiver: document.getElementById('stat-passiver'),
    statPassiverPct: document.getElementById('stat-passiver-pct'),
    statDetractor: document.getElementById('stat-detractor'),
    statDetractorPct: document.getElementById('stat-detractor-pct'),
    unitComparisonSection: document.getElementById('unit-comparison-section'),
    unitComparisonBody: document.getElementById('unit-comparison-body'),
    categoryBreakdownBody: document.getElementById('category-breakdown-body'),
    lacciList: document.getElementById('lacci-accordion-list'),
    lacciCountBadge: document.getElementById('lacci-count-badge'),
    uploadStatus: document.getElementById('upload-status-text'),
  };

  async function loadData() {
    if (el.uploadStatus) el.uploadStatus.textContent = 'Memuat data dari Firestore...';
    rowsMap = await fetchTnpsCollection(COLLECTION, ctx.unitScope);
    populateDateFilters();
    renderAll();
    if (el.uploadStatus) {
      el.uploadStatus.textContent = `${rowsMap.size.toLocaleString('id-ID')} transaksi tersimpan di Firestore`;
    }
  }

  function populateDateFilters() {
    const avail = extractAvailableDates(rowsMap);
    if (el.tahunSelect) {
      const current = filters.tahun;
      el.tahunSelect.innerHTML = `
        <option value="ALL">Semua Tahun</option>
        <option value="LAST_12M">12 Bulan Terakhir</option>
        ${avail.years.map((y) => `<option value="${escHtml(y)}">${escHtml(y)}</option>`).join('')}
      `;
      el.tahunSelect.value = avail.years.includes(current) || current === 'LAST_12M' ? current : 'ALL';
      filters.tahun = el.tahunSelect.value;
    }

    if (el.bulanSelect) {
      const current = filters.bulan;
      el.bulanSelect.innerHTML = `
        <option value="ALL">Semua Bulan</option>
        ${avail.months
          .map((m) => `<option value="${m}">${escHtml(BULAN_NAMES_ID[m] || m)}</option>`)
          .join('')}
      `;
      el.bulanSelect.value = avail.months.map(String).includes(current) ? current : 'ALL';
      filters.bulan = el.bulanSelect.value;
    }
  }

  function tnpsColorClass(val) {
    if (val >= 75) return 'text-emerald-600';
    if (val >= 50) return 'text-amber-600';
    return 'text-rose-600';
  }

  function renderAll() {
    const result = computeTnpsAnalytics(rowsMap, filters, ctx.branch.csList);
    lastAnalytics = result;

    if (el.heroAllScore) {
      el.heroAllScore.textContent = result.allStats.tnpsFormatted;
      el.heroAllScore.className = `text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight ${tnpsColorClass(result.allStats.tnpsPercent)}`;
    }
    if (el.heroAllMeta) {
      el.heroAllMeta.textContent = `Total ${result.allStats.total.toLocaleString('id-ID')} responden • Promotor ${result.allStats.promotor} • Passiver ${result.allStats.passiver} • Detractor ${result.allStats.detractor}`;
    }

    if (el.heroPeopleScore) {
      el.heroPeopleScore.textContent = result.peopleStats.tnpsFormatted;
      el.heroPeopleScore.className = `text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight ${tnpsColorClass(result.peopleStats.tnpsPercent)}`;
    }
    if (el.heroPeopleMeta) {
      el.heroPeopleMeta.textContent = `Customer Service & Pelayanan Pelanggan • ${result.peopleStats.total.toLocaleString('id-ID')} responden`;
    }

    if (el.statTotal) el.statTotal.textContent = result.activeStats.total.toLocaleString('id-ID');
    if (el.statPromotor) el.statPromotor.textContent = result.activeStats.promotor.toLocaleString('id-ID');
    if (el.statPromotorPct) el.statPromotorPct.textContent = `${result.pctPromotor}%`;
    if (el.statPassiver) el.statPassiver.textContent = result.activeStats.passiver.toLocaleString('id-ID');
    if (el.statPassiverPct) el.statPassiverPct.textContent = `${result.pctPassiver}%`;
    if (el.statDetractor) el.statDetractor.textContent = result.activeStats.detractor.toLocaleString('id-ID');
    if (el.statDetractorPct) el.statDetractorPct.textContent = `${result.pctDetractor}%`;

    // Tabel perbandingan per GraPARI (tampil jika Admin atau >1 unit)
    if (el.unitComparisonSection && el.unitComparisonBody) {
      if (ctx.isAdmin && result.unitComparison.length > 0) {
        el.unitComparisonSection.classList.remove('hidden');
        el.unitComparisonBody.innerHTML = result.unitComparison
          .map(
            (u) => `
          <tr class="border-t border-slate-100 hover:bg-slate-50/70">
            <td class="px-4 py-3 font-semibold text-slate-900">${escHtml(u.unitName)}</td>
            <td class="px-4 py-3 text-right tabular-nums font-medium text-slate-700">${u.allTotal.toLocaleString('id-ID')}</td>
            <td class="px-4 py-3 text-right tabular-nums text-emerald-600 font-semibold">${u.allPromotor}</td>
            <td class="px-4 py-3 text-right tabular-nums text-amber-600 font-semibold">${u.allPassiver}</td>
            <td class="px-4 py-3 text-right tabular-nums text-rose-600 font-semibold">${u.allDetractor}</td>
            <td class="px-4 py-3 text-right tabular-nums font-bold ${tnpsColorClass(u.allTnpsNum)}">${escHtml(u.allTnps)}</td>
            <td class="px-4 py-3 text-right tabular-nums font-bold ${tnpsColorClass(u.peopleTnpsNum)}">${escHtml(u.peopleTnps)} <span class="text-[11px] font-normal text-slate-400">(${u.peopleTotal})</span></td>
          </tr>
        `
          )
          .join('');
      } else {
        el.unitComparisonSection.classList.add('hidden');
      }
    }

    // Breakdown Kategori q6_ans
    if (el.categoryBreakdownBody) {
      if (result.categoryBreakdown.length === 0) {
        el.categoryBreakdownBody.innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-center text-sm text-slate-400">Belum ada data tNPS Mobile pada filter ini. Upload file CSV atau muat data contoh.</td></tr>`;
      } else {
        el.categoryBreakdownBody.innerHTML = result.categoryBreakdown
          .map(
            (c) => `
          <tr class="border-t border-slate-100 hover:bg-slate-50/70">
            <td class="px-4 py-2.5">
              <div class="font-semibold text-slate-800">${escHtml(c.name)}</div>
              <div class="text-[11px] text-slate-400">${c.isPeople ? 'People & Process' : 'Non-People'}</div>
            </td>
            <td class="px-4 py-2.5 text-right tabular-nums font-semibold text-slate-700">${c.total}</td>
            <td class="px-4 py-2.5 text-right tabular-nums text-emerald-600 font-medium">${c.p}</td>
            <td class="px-4 py-2.5 text-right tabular-nums text-amber-600 font-medium">${c.pa}</td>
            <td class="px-4 py-2.5 text-right tabular-nums text-rose-600 font-medium">${c.d}</td>
            <td class="px-4 py-2.5 text-right tabular-nums font-bold text-slate-900">${escHtml(c.tnpsFormatted)}</td>
          </tr>
        `
          )
          .join('');
      }
    }

    // Rekap per Area LACCI / CS
    if (el.lacciCountBadge) {
      el.lacciCountBadge.textContent = `${result.lacciGroups.length} Petugas/LACCI • ${result.filteredRespondentCount} responden`;
    }
    if (el.lacciList) {
      if (result.lacciGroups.length === 0) {
        el.lacciList.innerHTML = `<div class="p-8 text-center text-sm text-slate-400">Tidak ada responden yang cocok dengan filter pencarian.</div>`;
      } else {
        el.lacciList.innerHTML = result.lacciGroups
          .map((g) => {
            const isOpen = openLacciSet.has(g.area_lacci);
            return `
            <div class="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <button type="button" data-toggle-lacci="${escHtml(g.area_lacci)}" class="w-full px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 text-left cursor-pointer">
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="font-bold text-sm text-slate-900">${escHtml(g.displayName)}</span>
                    <span class="font-mono text-xs text-slate-400">${escHtml(g.area_lacci)}</span>
                  </div>
                  <div class="text-xs text-slate-500 mt-0.5">${escHtml(g.unitNames.join(', '))}</div>
                </div>
                <div class="flex items-center gap-4 text-xs tabular-nums">
                  <span class="text-emerald-600 font-semibold">P: ${g.promotor}</span>
                  <span class="text-amber-600 font-semibold">Pa: ${g.passiver}</span>
                  <span class="text-rose-600 font-semibold">D: ${g.detractor}</span>
                  <span class="font-bold text-slate-900 text-sm">${escHtml(g.tnpsFormatted)}</span>
                  <span class="text-slate-400">${isOpen ? '▲' : '▼'}</span>
                </div>
              </button>
              ${
                isOpen
                  ? `
                <div class="border-t border-slate-100 overflow-x-auto">
                  <table class="w-full text-xs text-left">
                    <thead class="bg-slate-50 text-slate-500 uppercase text-[11px]">
                      <tr>
                        <th class="px-4 py-2">Tanggal</th>
                        <th class="px-4 py-2">MSISDN / Trx</th>
                        <th class="px-4 py-2">Unit &amp; Layanan</th>
                        <th class="px-4 py-2 text-center">Skor</th>
                        <th class="px-4 py-2">Komentar (q6_ans)</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                      ${g.items
                        .slice(0, 100)
                        .map((item) => {
                          const scoreTone =
                            item.kategori_tnps === 'Promotor'
                              ? 'text-emerald-700 bg-emerald-50'
                              : item.kategori_tnps === 'Passiver'
                                ? 'text-amber-700 bg-amber-50'
                                : 'text-rose-700 bg-rose-50';
                          return `
                          <tr>
                            <td class="px-4 py-2.5 whitespace-nowrap font-mono text-slate-600">${escHtml(item.survey_date)}</td>
                            <td class="px-4 py-2.5 whitespace-nowrap">
                              <div class="font-mono font-semibold text-slate-800">${escHtml(item.msisdn)}</div>
                              <div class="font-mono text-[10px] text-slate-400">${escHtml(item.id_trx)}</div>
                            </td>
                            <td class="px-4 py-2.5">
                              <div class="font-medium text-slate-800">${escHtml(item.service || item.category || '-')}</div>
                              <div class="text-[11px] text-slate-400">${escHtml(item.unit_name)}</div>
                            </td>
                            <td class="px-4 py-2.5 text-center">
                              <span class="inline-block px-2 py-0.5 rounded font-bold tabular-nums ${scoreTone}">${escHtml(item.skor_hitung)}</span>
                            </td>
                            <td class="px-4 py-2.5 text-slate-600 max-w-md">${escHtml(item.q6_ans || '-')}</td>
                          </tr>
                        `;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>
              `
                  : ''
              }
            </div>
          `;
          })
          .join('');
      }
    }
  }

  // Event listeners filter
  el.tahunSelect?.addEventListener('change', (e) => {
    filters.tahun = e.target.value;
    renderAll();
  });
  el.bulanSelect?.addEventListener('change', (e) => {
    filters.bulan = e.target.value;
    renderAll();
  });
  el.unitTypeSelect?.addEventListener('change', (e) => {
    filters.unitType = e.target.value;
    renderAll();
  });
  el.scoreSourceSelect?.addEventListener('change', (e) => {
    filters.scoreSource = e.target.value;
    renderAll();
  });
  el.scopeSelect?.addEventListener('change', (e) => {
    filters.groupScope = e.target.value;
    renderAll();
  });
  el.kategoriSelect?.addEventListener('change', (e) => {
    filters.kategoriNilai = e.target.value;
    renderAll();
  });
  el.searchInput?.addEventListener('input', (e) => {
    filters.searchQuery = e.target.value;
    renderAll();
  });

  // Accordion LACCI
  el.lacciList?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-toggle-lacci]');
    if (!btn) return;
    const key = btn.dataset.toggleLacci;
    if (openLacciSet.has(key)) openLacciSet.delete(key);
    else openLacciSet.add(key);
    renderAll();
  });

  // Upload CSV
  el.csvInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      showToast('Membaca file CSV tNPS Mobile...', 'info');
      const rawRows = await parseCsvFile(file);
      const validRows = [];
      let skippedOtherUnit = 0;

      rawRows.forEach((raw) => {
        const clean = normalizeRawRow(raw);
        if (!getRowUniqueKey(clean)) return;

        // Jika bukan Admin, otomatis filter & kunci unit_name ke GraPARI user
        if (!ctx.isAdmin) {
          if (!matchUnitName(clean.unit_name, ctx.member.unitName)) {
            skippedOtherUnit++;
            return;
          }
          clean.unit_name = ctx.member.unitName;
        }
        validRows.push(clean);
      });

      if (validRows.length === 0) {
        showToast(
          ctx.isAdmin
            ? 'Tidak ada baris valid di file CSV.'
            : `Tidak ada baris CSV yang cocok untuk ${ctx.member.unitName}.`,
          'warning'
        );
        return;
      }

      const { uploaded } = await batchUploadTnpsRecords(COLLECTION, validRows, ctx.user.uid);
      await loadData();
      const extraNote = skippedOtherUnit > 0 ? ` (${skippedOtherUnit} baris unit lain diabaikan)` : '';
      showToast(`Berhasil mengunggah ${uploaded} transaksi tNPS Mobile ke Firestore${extraNote}.`, 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal mengunggah CSV tNPS Mobile.', 'error');
    } finally {
      e.target.value = '';
    }
  });

  // Muat data contoh
  el.sampleBtn?.addEventListener('click', async () => {
    const targetUnit = ctx.isAdmin
      ? filters.unitFilter === 'ALL'
        ? 'GraPARI Painan'
        : filters.unitFilter
      : ctx.member.unitName;
    try {
      const sample = createSampleBranchMobileRows(targetUnit);
      await batchUploadTnpsRecords(COLLECTION, sample, ctx.user.uid);
      await loadData();
      showToast(`Data contoh tNPS Mobile untuk ${targetUnit} berhasil ditambahkan.`, 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal memuat data contoh.', 'error');
    }
  });

  // Ekspor CSV
  el.exportBtn?.addEventListener('click', () => {
    if (!lastAnalytics || lastAnalytics.processedRows.length === 0) {
      showToast('Belum ada data untuk diekspor.', 'warning');
      return;
    }
    downloadCsv(`tNPS_Mobile_${filters.unitFilter}.csv`, lastAnalytics.processedRows);
    showToast('File CSV tNPS Mobile berhasil diunduh.', 'success');
  });

  // Sinkron GAS opsional
  el.gasSyncBtn?.addEventListener('click', async () => {
    if (!lastAnalytics || lastAnalytics.processedRows.length === 0) {
      showToast('Belum ada data untuk dikirim ke Google Sheet.', 'warning');
      return;
    }
    try {
      showToast('Mengirim rekap ke Google Apps Script...', 'info');
      await syncToGasSheet(ctx.branch.gasUrl, lastAnalytics.summaryPayload, lastAnalytics.processedRows);
      showToast('Sinkronisasi ke Google Sheet GAS berhasil.', 'success');
    } catch (err) {
      showToast(err?.message || 'Gagal sinkronisasi ke GAS.', 'error');
    }
  });

  el.refreshBtn?.addEventListener('click', loadData);

  ctx.onUnitFilterChange((newUnit) => {
    filters.unitFilter = newUnit;
    renderAll();
  });

  await loadData();
});
