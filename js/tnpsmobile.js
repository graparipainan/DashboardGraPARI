import {
  batchUploadTnpsRecords,
  fetchTnpsCollection,
  saveBranchSettings,
} from './firebase.js';
import {
  BULAN_NAMES_ID,
  computeTnpsAnalytics,
  createSampleBranchMobileRows,
  downloadCsv,
  escHtml,
  extractAvailableDates,
  findCanonicalUnitName,
  getLacciDisplayName,
  getRowUniqueKey,
  matchUnitName,
  normalizeRawRow,
  parseCsvFile,
} from './engine.js';
import { initPageShell, showToast } from './sidebar.js';

const COLLECTION = 'tnps_mobile';

initPageShell('tnpsmobile', async (ctx) => {
  let rowsMap = new Map();
  let lastAnalytics = null;
  const openLacciSet = new Set();

  // State untuk preview & pilih GraPARI dari file CSV (khusus Branch Admin)
  let pendingCsv = null; // { fileName, totalRows, unitBuckets: Map<unitName, { unitName, registered, rows: [] }>, selectedUnits: Set<string> }

  const filters = {
    unitFilter: ctx.getActiveUnitFilter(),
    unitKeyword: '',
    unitType: 'ALL',
    tahun: 'ALL',
    bulan: 'ALL',
    scoreSource: 'avg',
    groupScope: 'ALL',
    kategoriNilai: 'ALL',
    searchQuery: '',
  };

  const el = {
    dropZone: document.getElementById('drop-zone'),
    uploadZoneLabel: document.getElementById('upload-zone-label'),
    csvInput: document.getElementById('csv-file-input'),
    csvPreviewPanel: document.getElementById('csv-preview-panel'),
    csvPreviewSummary: document.getElementById('csv-preview-summary'),
    csvUnitSearch: document.getElementById('csv-unit-search'),
    csvUnitChecklist: document.getElementById('csv-unit-checklist'),
    csvSelectRegisteredBtn: document.getElementById('csv-select-registered-btn'),
    csvSelectAllBtn: document.getElementById('csv-select-all-btn'),
    csvClearAllBtn: document.getElementById('csv-clear-all-btn'),
    csvAutoRegisterCheckbox: document.getElementById('csv-autoregister-units'),
    csvCancelUploadBtn: document.getElementById('csv-cancel-upload-btn'),
    csvConfirmUploadBtn: document.getElementById('csv-confirm-upload-btn'),
    sampleBtn: document.getElementById('load-sample-btn'),
    exportBtn: document.getElementById('export-csv-btn'),
    refreshBtn: document.getElementById('refresh-data-btn'),
    tahunSelect: document.getElementById('filter-tahun'),
    bulanSelect: document.getElementById('filter-bulan'),
    unitTypeSelect: document.getElementById('filter-unit-type'),
    scoreSourceSelect: document.getElementById('filter-score-source'),
    scopeSelect: document.getElementById('filter-scope'),
    kategoriSelect: document.getElementById('filter-kategori'),
    searchInput: document.getElementById('filter-search'),
    cardHeroAll: document.getElementById('card-hero-all'),
    cardHeroPeople: document.getElementById('card-hero-people'),
    badgeHeroAll: document.getElementById('badge-hero-all'),
    badgeHeroPeople: document.getElementById('badge-hero-people'),
    heroAllScore: document.getElementById('hero-all-score'),
    heroAllMeta: document.getElementById('hero-all-meta'),
    heroPeopleScore: document.getElementById('hero-people-score'),
    heroPeopleMeta: document.getElementById('hero-people-meta'),
    statScopeLabel: document.getElementById('stat-scope-label'),
    statTotal: document.getElementById('stat-total'),
    statPromotor: document.getElementById('stat-promotor'),
    statPromotorPct: document.getElementById('stat-promotor-pct'),
    statPassiver: document.getElementById('stat-passiver'),
    statPassiverPct: document.getElementById('stat-passiver-pct'),
    statDetractor: document.getElementById('stat-detractor'),
    statDetractorPct: document.getElementById('stat-detractor-pct'),
    barPromo: document.getElementById('bar-promo'),
    barPass: document.getElementById('bar-pass'),
    barDetr: document.getElementById('bar-detr'),
    unitComparisonSection: document.getElementById('unit-comparison-section'),
    unitComparisonBody: document.getElementById('unit-comparison-body'),
    categoryBreakdownBody: document.getElementById('category-breakdown-body'),
    lacciList: document.getElementById('lacci-accordion-list'),
    lacciCountBadge: document.getElementById('lacci-count-badge'),
    uploadStatus: document.getElementById('upload-status-text'),
  };

  // Sinkronkan pilihan dropdown Filter Unit di topbar agar selalu memuat semua unit terdaftar + unit yang ada di Firestore
  function syncTopbarUnitOptions() {
    if (!ctx.isAdmin) return;
    const topSelect = document.getElementById('topbar-unit-filter');
    if (!topSelect) return;

    const unitSet = new Set(ctx.branch.unitList || []);
    rowsMap.forEach((row) => {
      if (row.unit_name) unitSet.add(row.unit_name);
    });
    const sortedUnits = Array.from(unitSet).sort((a, b) => a.localeCompare(b));
    const current = filters.unitFilter || 'ALL';

    topSelect.innerHTML = `
      <option value="ALL">Semua GraPARI (${sortedUnits.length} Unit)</option>
      ${sortedUnits.map((u) => `<option value="${escHtml(u)}">${escHtml(u)}</option>`).join('')}
    `;
    topSelect.value = current === 'ALL' || sortedUnits.includes(current) ? current : 'ALL';
  }

  function setAdminUnitFilter(unitValue) {
    filters.unitFilter = unitValue;
    const topSelect = document.getElementById('topbar-unit-filter');
    if (topSelect) topSelect.value = unitValue;
    try {
      localStorage.setItem('grapari_admin_selected_unit_v1', unitValue);
    } catch {
      // Abaikan
    }
    renderAll();
  }

  async function loadData(forceRefresh = false) {
    if (el.uploadStatus) {
      el.uploadStatus.textContent = forceRefresh
        ? 'Menyegarkan data terbaru dari Firestore...'
        : 'Memuat data tNPS Mobile...';
    }
    try {
      rowsMap = await fetchTnpsCollection(COLLECTION, ctx.unitScope, { forceRefresh });
      syncTopbarUnitOptions();
      populateDateFilters();
      renderAll();
      if (el.uploadStatus) {
        const meta = rowsMap._meta || {};
        const scopeLabel = ctx.isAdmin
          ? filters.unitFilter === 'ALL'
            ? 'Semua GraPARI'
            : filters.unitFilter
          : ctx.member.unitName;
        const syncTime = meta.savedAt
          ? new Date(meta.savedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
          : '';
        const sourceNote = meta.fromCache
          ? `Cache lokal (sinkron ${syncTime})`
          : `${meta.bucketCount || 0} arsip bulanan Firestore`;
        el.uploadStatus.textContent = `${rowsMap.size.toLocaleString('id-ID')} transaksi • ${sourceNote} • ${scopeLabel}`;
      }
    } catch (err) {
      if (el.uploadStatus) el.uploadStatus.textContent = 'Gagal memuat data dari Firestore.';
      showToast(err?.message || 'Gagal memuat data tNPS Mobile.', 'error');
    }
  }

  function populateDateFilters() {
    const avail = extractAvailableDates(rowsMap);
    if (el.tahunSelect) {
      const current = filters.tahun;
      el.tahunSelect.innerHTML = `
        <option value="ALL">Semua Tahun</option>
        <option value="LAST_12M">1 Tahun Terakhir (12 Bulan)</option>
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

  function syncHeroActiveState() {
    const isAll = filters.groupScope === 'ALL';
    const isPeople = filters.groupScope === 'PEOPLE';
    if (el.cardHeroAll) {
      el.cardHeroAll.classList.toggle('border-amber-400', isAll);
      el.cardHeroAll.classList.toggle('border-transparent', !isAll);
    }
    if (el.cardHeroPeople) {
      el.cardHeroPeople.classList.toggle('border-amber-400', isPeople);
      el.cardHeroPeople.classList.toggle('border-transparent', !isPeople);
    }
    if (el.badgeHeroAll) el.badgeHeroAll.classList.toggle('hidden', !isAll);
    if (el.badgeHeroPeople) el.badgeHeroPeople.classList.toggle('hidden', !isPeople);
    if (el.scopeSelect && el.scopeSelect.value !== filters.groupScope) {
      el.scopeSelect.value = filters.groupScope;
    }
  }

  function renderAll() {
    syncHeroActiveState();
    const result = computeTnpsAnalytics(rowsMap, filters, ctx.branch.csList);
    lastAnalytics = result;

    if (el.heroAllScore) el.heroAllScore.textContent = result.allStats.tnpsFormatted;
    if (el.heroAllMeta) {
      el.heroAllMeta.textContent = `${result.allStats.total.toLocaleString('id-ID')} Responden (P: ${result.allStats.promotor} | Pa: ${result.allStats.passiver} | D: ${result.allStats.detractor})`;
    }

    if (el.heroPeopleScore) el.heroPeopleScore.textContent = result.peopleStats.tnpsFormatted;
    if (el.heroPeopleMeta) {
      el.heroPeopleMeta.textContent = `${result.peopleStats.total.toLocaleString('id-ID')} Responden (Customer Service & Pelayanan Pelanggan)`;
    }

    if (el.statScopeLabel) {
      el.statScopeLabel.textContent =
        filters.groupScope === 'PEOPLE'
          ? 'Responden (People)'
          : filters.groupScope === 'NON_PEOPLE'
            ? 'Responden (Non-People)'
            : 'Responden (All)';
    }

    if (el.statTotal) el.statTotal.textContent = result.activeStats.total.toLocaleString('id-ID');
    if (el.statPromotor) el.statPromotor.textContent = result.activeStats.promotor.toLocaleString('id-ID');
    if (el.statPromotorPct) el.statPromotorPct.textContent = `${result.pctPromotor}%`;
    if (el.statPassiver) el.statPassiver.textContent = result.activeStats.passiver.toLocaleString('id-ID');
    if (el.statPassiverPct) el.statPassiverPct.textContent = `${result.pctPassiver}%`;
    if (el.statDetractor) el.statDetractor.textContent = result.activeStats.detractor.toLocaleString('id-ID');
    if (el.statDetractorPct) el.statDetractorPct.textContent = `${result.pctDetractor}%`;

    if (el.barPromo) el.barPromo.style.width = `${result.pctPromotor}%`;
    if (el.barPass) el.barPass.style.width = `${result.pctPassiver}%`;
    if (el.barDetr) el.barDetr.style.width = `${result.pctDetractor}%`;

    // Tabel perbandingan per GraPARI (selalu muncul untuk Branch Admin; klik baris untuk fokus unit)
    if (el.unitComparisonSection && el.unitComparisonBody) {
      if (ctx.isAdmin && result.unitComparison.length > 0) {
        el.unitComparisonSection.classList.remove('hidden');
        el.unitComparisonBody.innerHTML = result.unitComparison
          .map(
            (u) => `
          <tr data-pick-unit="${escHtml(u.unitName)}" class="border-t border-slate-100 hover:bg-red-50/40 cursor-pointer transition-colors">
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
        const detailRowsHtml = result.categoryBreakdown
          .map(
            (c) => `
          <tr class="border-t border-slate-100 ${c.isPeople ? 'bg-amber-50/90 font-semibold' : 'hover:bg-slate-50/70'}">
            <td class="px-4 py-2.5 text-slate-900">
              <span>${escHtml(c.name)}</span>
              ${
                c.isPeople
                  ? '<span class="ml-2 inline-block px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider">People</span>'
                  : ''
              }
            </td>
            <td class="px-4 py-2.5 text-right tabular-nums text-emerald-700">${c.p}</td>
            <td class="px-4 py-2.5 text-right tabular-nums text-amber-700">${c.pa}</td>
            <td class="px-4 py-2.5 text-right tabular-nums text-rose-700">${c.d}</td>
            <td class="px-4 py-2.5 text-right tabular-nums font-semibold text-slate-800">${c.total}</td>
            <td class="px-4 py-2.5 text-right tabular-nums font-bold text-slate-900">${escHtml(c.tnpsFormatted)}</td>
          </tr>
        `
          )
          .join('');

        const summaryRowsHtml = `
          <tr class="border-t-2 border-emerald-200 bg-emerald-50 font-bold text-emerald-950">
            <td class="px-4 py-3">People &amp; Process (CS + Pelayanan Pelanggan)</td>
            <td class="px-4 py-3 text-right tabular-nums">${result.peopleStats.promotor}</td>
            <td class="px-4 py-3 text-right tabular-nums">${result.peopleStats.passiver}</td>
            <td class="px-4 py-3 text-right tabular-nums">${result.peopleStats.detractor}</td>
            <td class="px-4 py-3 text-right tabular-nums">${result.peopleStats.total}</td>
            <td class="px-4 py-3 text-right tabular-nums">${escHtml(result.peopleStats.tnpsFormatted)}</td>
          </tr>
          <tr class="border-t border-slate-300 bg-slate-100 font-extrabold text-slate-900">
            <td class="px-4 py-3">Grand Total (All Category)</td>
            <td class="px-4 py-3 text-right tabular-nums">${result.allStats.promotor}</td>
            <td class="px-4 py-3 text-right tabular-nums">${result.allStats.passiver}</td>
            <td class="px-4 py-3 text-right tabular-nums">${result.allStats.detractor}</td>
            <td class="px-4 py-3 text-right tabular-nums">${result.allStats.total}</td>
            <td class="px-4 py-3 text-right tabular-nums">${escHtml(result.allStats.tnpsFormatted)}</td>
          </tr>
        `;

        el.categoryBreakdownBody.innerHTML = detailRowsHtml + summaryRowsHtml;
      }
    }

    // Rekap per Area LACCI / Petugas CS
    if (el.lacciCountBadge) {
      el.lacciCountBadge.textContent = `${result.lacciGroups.length} Area LACCI (${result.filteredRespondentCount.toLocaleString('id-ID')} responden)`;
    }
    if (el.lacciList) {
      if (result.lacciGroups.length === 0) {
        el.lacciList.innerHTML = `<div class="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-400">Tidak ada data responden yang cocok dengan filter aktif.</div>`;
      } else {
        el.lacciList.innerHTML = result.lacciGroups
          .map((g) => {
            const isOpen = openLacciSet.has(g.area_lacci);
            const typesLabel = g.unitTypes.filter(Boolean).join(', ') || '-';
            const unitsLabel = g.unitNames.filter(Boolean).join(', ');
            return `
            <div class="border border-slate-200 rounded-xl overflow-hidden bg-white transition-shadow hover:shadow-sm">
              <button type="button" data-toggle-lacci="${escHtml(g.area_lacci)}" class="w-full px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/80 text-left cursor-pointer">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                    CS
                  </div>
                  <div class="min-w-0">
                    <div class="font-bold text-sm text-slate-900 truncate">${escHtml(g.displayName)}</div>
                    <div class="text-xs text-slate-500 mt-0.5 truncate">
                      LACCI: <span class="font-mono font-semibold text-slate-700">${escHtml(g.area_lacci)}</span>
                      &bull; Channel: ${escHtml(typesLabel)}
                      ${unitsLabel ? `&bull; ${escHtml(unitsLabel)}` : ''}
                    </div>
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                  <span class="px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-bold">${g.total} Resp</span>
                  <span class="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 font-bold">P: ${g.promotor}</span>
                  <span class="px-2 py-1 rounded-md bg-amber-50 text-amber-700 font-bold">Pa: ${g.passiver}</span>
                  <span class="px-2 py-1 rounded-md bg-rose-50 text-rose-700 font-bold">D: ${g.detractor}</span>
                  <span class="px-2.5 py-1 rounded-md bg-slate-900 text-white font-extrabold">tNPS ${escHtml(g.tnpsFormatted)}</span>
                  <span class="text-slate-400 ml-1">${isOpen ? '▲' : '▼'}</span>
                </div>
              </button>
              ${
                isOpen
                  ? `
                <div class="border-t border-slate-100 bg-slate-50/70 p-3 sm:p-4 space-y-2.5">
                  ${g.items
                    .slice(0, 120)
                    .map((item) => {
                      const scoreBadgeClass =
                        item.kategori_tnps === 'Promotor'
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.kategori_tnps === 'Passiver'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800';
                      const groupBadgeHtml =
                        item.kelompok_tnps === 'PEOPLE'
                          ? '<span class="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider">PEOPLE</span>'
                          : `<span class="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">${escHtml(item.kategori_utama)}</span>`;
                      return `
                      <div class="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div class="flex flex-wrap items-center gap-1.5 text-xs">
                            <span class="font-mono font-bold text-sm text-slate-900">${escHtml(item.msisdn || '-')}</span>
                            <span class="font-semibold text-slate-700">&bull; ${escHtml(getLacciDisplayName(item.area_lacci, ctx.branch.csList))}</span>
                            <span class="text-slate-400">(${escHtml(item.unit_type || '-')})</span>
                          </div>
                          <div class="flex flex-wrap items-center gap-1.5">
                            ${groupBadgeHtml}
                            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${scoreBadgeClass}">
                              ${escHtml(item.kategori_tnps)} &bull; Skor ${escHtml(item.skor_hitung)}
                            </span>
                          </div>
                        </div>
                        <div class="text-xs text-slate-600 leading-relaxed">
                          <span class="font-semibold text-slate-800">Tanggal:</span> <span class="font-mono">${escHtml(item.survey_date || '-')}</span>
                          <span class="mx-1.5 text-slate-300">|</span>
                          <span class="font-semibold text-slate-800">ID Trx:</span> <span class="font-mono">${escHtml(item.id_trx || '-')}</span>
                          <span class="mx-1.5 text-slate-300">|</span>
                          <span class="font-semibold text-slate-800">Unit:</span> ${escHtml(item.unit_name || '-')}
                          <br />
                          <span class="font-semibold text-slate-800">Layanan:</span> ${escHtml(item.service || '-')} — ${escHtml(item.sub_category || item.category || '-')}
                        </div>
                        <div class="flex flex-wrap gap-1.5">
                          <span class="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-slate-600 font-mono">Q1: <strong class="text-slate-900">${escHtml(item.q1_ans || '-')}</strong></span>
                          <span class="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-slate-600 font-mono">Q2: <strong class="text-slate-900">${escHtml(item.q2_ans || '-')}</strong></span>
                          <span class="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-slate-600 font-mono">Q3: <strong class="text-slate-900">${escHtml(item.q3_ans || '-')}</strong></span>
                          <span class="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-slate-600 font-mono">Q4: <strong class="text-slate-900">${escHtml(item.q4_ans || '-')}</strong></span>
                          <span class="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-slate-600 font-mono">Q5: <strong class="text-slate-900">${escHtml(item.q5_ans || '-')}</strong></span>
                        </div>
                        ${
                          item.q6_ans
                            ? `<div class="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 italic">"${escHtml(item.q6_ans)}"</div>`
                            : ''
                        }
                      </div>
                    `;
                    })
                    .join('')}
                  ${
                    g.items.length > 120
                      ? `<div class="text-center text-xs text-slate-500 pt-1">Menampilkan 120 dari ${g.items.length} responden. Gunakan filter atau Unduh CSV untuk melihat semua baris.</div>`
                      : ''
                  }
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

  // Render daftar checkbox unit yang terdeteksi di CSV (khusus Branch Admin)
  function renderCsvPreviewChecklist() {
    if (!pendingCsv || !el.csvPreviewPanel || !el.csvUnitChecklist) return;
    const query = String(el.csvUnitSearch?.value || '').trim().toLowerCase();

    const allEntries = Array.from(pendingCsv.unitBuckets.values()).sort((a, b) => {
      const selDiff = Number(pendingCsv.selectedUnits.has(b.unitName)) - Number(pendingCsv.selectedUnits.has(a.unitName));
      if (selDiff !== 0) return selDiff;
      if (a.registered !== b.registered) return a.registered ? -1 : 1;
      return b.rows.length - a.rows.length || a.unitName.localeCompare(b.unitName);
    });

    const visibleEntries = query
      ? allEntries.filter((u) => u.unitName.toLowerCase().includes(query))
      : allEntries;

    let selectedRowsCount = 0;
    pendingCsv.selectedUnits.forEach((uName) => {
      const bucket = pendingCsv.unitBuckets.get(uName);
      if (bucket) selectedRowsCount += bucket.rows.length;
    });

    if (el.csvPreviewSummary) {
      el.csvPreviewSummary.textContent = `${pendingCsv.fileName} • ${pendingCsv.totalRows.toLocaleString('id-ID')} baris dari ${allEntries.length.toLocaleString('id-ID')} GraPARI terdeteksi • Dipilih: ${pendingCsv.selectedUnits.size} GraPARI (${selectedRowsCount.toLocaleString('id-ID')} baris)`;
    }

    if (el.csvConfirmUploadBtn) {
      el.csvConfirmUploadBtn.disabled = pendingCsv.selectedUnits.size === 0;
      el.csvConfirmUploadBtn.textContent =
        pendingCsv.selectedUnits.size > 0
          ? `Simpan ${selectedRowsCount.toLocaleString('id-ID')} Baris (${pendingCsv.selectedUnits.size} GraPARI)`
          : 'Pilih Minimal 1 GraPARI';
    }

    if (visibleEntries.length === 0) {
      el.csvUnitChecklist.innerHTML = `<div class="col-span-full text-center text-xs text-slate-400 py-4">Tidak ada GraPARI di CSV yang cocok dengan "${escHtml(query)}".</div>`;
      return;
    }

    el.csvUnitChecklist.innerHTML = visibleEntries
      .slice(0, 150)
      .map((u) => {
        const checked = pendingCsv.selectedUnits.has(u.unitName);
        return `
          <label class="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
            checked ? 'border-[#E60012] bg-red-50/50 text-slate-900' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }">
            <span class="flex items-center gap-2 min-w-0">
              <input type="checkbox" data-csv-unit="${escHtml(u.unitName)}" ${checked ? 'checked' : ''} class="rounded border-slate-300 accent-[#E60012] shrink-0" />
              <span class="truncate font-semibold">${escHtml(u.unitName)}</span>
            </span>
            <span class="flex items-center gap-1.5 shrink-0">
              ${
                u.registered
                  ? '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">Terdaftar</span>'
                  : ''
              }
              <span class="font-mono text-[11px] font-bold text-slate-500">${u.rows.length}</span>
            </span>
          </label>
        `;
      })
      .join('');

    if (visibleEntries.length > 150) {
      el.csvUnitChecklist.innerHTML += `<div class="col-span-full text-center text-[11px] text-slate-500 py-1">Menampilkan 150 dari ${visibleEntries.length} GraPARI. Gunakan kotak pencarian di atas untuk menemukan GraPARI lain.</div>`;
    }
  }

  function closeCsvPreview() {
    pendingCsv = null;
    if (el.csvPreviewPanel) el.csvPreviewPanel.classList.add('hidden');
    if (el.csvUnitSearch) el.csvUnitSearch.value = '';
  }

  // Handler baca CSV (click + drag & drop)
  async function processCsvFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      showToast('Harap pilih file berformat .csv', 'warning');
      return;
    }

    if (el.uploadZoneLabel) {
      el.uploadZoneLabel.textContent = `Membaca ${file.name} secara lokal...`;
    }

    try {
      const rawRows = await parseCsvFile(file);
      if (!rawRows || rawRows.length === 0) {
        if (el.uploadZoneLabel) el.uploadZoneLabel.textContent = 'File CSV kosong atau header tidak valid.';
        showToast('File CSV tidak berisi data yang dapat dibaca.', 'warning');
        return;
      }

      // MEMBER BIASA: langsung saring ke unit GraPARI miliknya & unggah
      if (!ctx.isAdmin) {
        const validRows = [];
        let skippedOtherUnit = 0;
        const sampleUnitsInCsv = new Set();

        rawRows.forEach((raw) => {
          const clean = normalizeRawRow(raw);
          if (!getRowUniqueKey(clean)) return;
          if (clean.unit_name && sampleUnitsInCsv.size < 5) sampleUnitsInCsv.add(clean.unit_name);
          if (!matchUnitName(clean.unit_name, ctx.member.unitName)) {
            skippedOtherUnit++;
            return;
          }
          clean.unit_name = ctx.member.unitName;
          validRows.push(clean);
        });

        if (validRows.length === 0) {
          const sampleList = Array.from(sampleUnitsInCsv).join(', ');
          if (el.uploadZoneLabel) {
            el.uploadZoneLabel.textContent = `Tidak ada baris untuk ${ctx.member.unitName} di ${file.name}`;
          }
          showToast(
            `Tidak ditemukan baris untuk ${ctx.member.unitName}. Contoh unit di CSV: ${sampleList || '-'}`,
            'warning'
          );
          return;
        }

        if (el.uploadZoneLabel) {
          el.uploadZoneLabel.textContent = `Menyimpan ${validRows.length.toLocaleString('id-ID')} baris untuk ${ctx.member.unitName}...`;
        }
        const { uploaded, skipped, bucketsWritten } = await batchUploadTnpsRecords(
          COLLECTION,
          validRows,
          ctx.user.uid
        );
        await loadData(bucketsWritten > 0);
        if (el.uploadZoneLabel) {
          el.uploadZoneLabel.textContent = `${file.name} (+${uploaded.toLocaleString('id-ID')} baru, ${skipped.toLocaleString('id-ID')} duplikat dilewati)`;
        }
        const unitNote = skippedOtherUnit > 0 ? ` • ${skippedOtherUnit.toLocaleString('id-ID')} baris unit lain diabaikan` : '';
        showToast(
          uploaded > 0
            ? `Tersimpan +${uploaded.toLocaleString('id-ID')} data baru ke ${bucketsWritten} arsip bulanan (${skipped} duplikat${unitNote}).`
            : `Semua ${skipped} baris sudah tersimpan sebelumnya${unitNote}.`,
          uploaded > 0 ? 'success' : 'info'
        );
        return;
      }

      // BRANCH ADMIN: scan semua GraPARI di CSV dulu (0 kuota Firestore) lalu tampilkan pemilih unit!
      const unitBuckets = new Map();
      let totalValidRows = 0;

      rawRows.forEach((raw) => {
        const clean = normalizeRawRow(raw);
        if (!getRowUniqueKey(clean)) return;
        totalValidRows++;

        const canonical = findCanonicalUnitName(clean.unit_name, ctx.branch.unitList);
        const finalUnitName = canonical || clean.unit_name;
        const registered = Boolean(canonical);
        clean.unit_name = finalUnitName;

        let bucket = unitBuckets.get(finalUnitName);
        if (!bucket) {
          bucket = { unitName: finalUnitName, registered, rows: [] };
          unitBuckets.set(finalUnitName, bucket);
        }
        bucket.rows.push(clean);
      });

      if (totalValidRows === 0) {
        if (el.uploadZoneLabel) el.uploadZoneLabel.textContent = 'Tidak ada baris valid di file CSV.';
        showToast('Tidak ada baris valid di file CSV (periksa kolom id_trx / msisdn / survey_date).', 'warning');
        return;
      }

      // Otomatis centang semua GraPARI yang terdaftar di Branch; jika file berisi <= 15 unit & belum ada yang cocok, centang semua
      const selectedUnits = new Set();
      unitBuckets.forEach((b) => {
        if (b.registered) selectedUnits.add(b.unitName);
      });
      if (selectedUnits.size === 0 && unitBuckets.size <= 15) {
        unitBuckets.forEach((b) => selectedUnits.add(b.unitName));
      }

      pendingCsv = {
        fileName: file.name,
        totalRows: totalValidRows,
        unitBuckets,
        selectedUnits,
      };

      if (el.uploadZoneLabel) {
        el.uploadZoneLabel.textContent = `${file.name} siap — pilih GraPARI di bawah lalu klik Simpan ke Firestore`;
      }
      if (el.csvPreviewPanel) el.csvPreviewPanel.classList.remove('hidden');
      renderCsvPreviewChecklist();
      showToast(
        `Terbaca ${totalValidRows.toLocaleString('id-ID')} baris dari ${unitBuckets.size} GraPARI. Centang unit yang ingin disimpan.`,
        'info'
      );
    } catch (err) {
      if (el.uploadZoneLabel) {
        el.uploadZoneLabel.textContent = 'Gagal membaca CSV. Klik atau tarik file untuk coba lagi.';
      }
      showToast(err?.message || 'Gagal membaca file CSV tNPS Mobile.', 'error');
    } finally {
      if (el.csvInput) el.csvInput.value = '';
    }
  }

  // Konfirmasi simpan GraPARI terpilih dari CSV Preview ke Firestore (Monthly Buckets)
  async function confirmAdminCsvUpload() {
    if (!pendingCsv || pendingCsv.selectedUnits.size === 0) {
      showToast('Pilih minimal 1 GraPARI dari daftar.', 'warning');
      return;
    }

    const chosenUnits = Array.from(pendingCsv.selectedUnits);
    const rowsToUpload = [];
    chosenUnits.forEach((uName) => {
      const bucket = pendingCsv.unitBuckets.get(uName);
      if (bucket) rowsToUpload.push(...bucket.rows);
    });

    if (el.csvConfirmUploadBtn) {
      el.csvConfirmUploadBtn.disabled = true;
      el.csvConfirmUploadBtn.textContent = 'Menyimpan ke Firestore...';
    }
    if (el.uploadZoneLabel) {
      el.uploadZoneLabel.textContent = `Menyimpan ${rowsToUpload.length.toLocaleString('id-ID')} baris (${chosenUnits.length} GraPARI) ke Firestore...`;
    }

    try {
      // Otomatis daftarkan GraPARI baru ke daftar Unit Branch (maks 30 unit per aturan)
      const autoRegister = el.csvAutoRegisterCheckbox?.checked;
      if (autoRegister) {
        const currentUnits = new Set(ctx.branch.unitList || []);
        let addedAny = false;
        chosenUnits.forEach((u) => {
          if (!currentUnits.has(u) && currentUnits.size < 30) {
            currentUnits.add(u);
            addedAny = true;
          }
        });
        if (addedAny) {
          const nextUnits = Array.from(currentUnits);
          await saveBranchSettings(ctx.branch.branchName, nextUnits, ctx.branch.gasUrl);
          ctx.branch.unitList = nextUnits;
        }
      }

      const { uploaded, skipped, bucketsWritten } = await batchUploadTnpsRecords(
        COLLECTION,
        rowsToUpload,
        ctx.user.uid
      );

      const fileName = pendingCsv.fileName;
      closeCsvPreview();

      // Jika Admin baru mengunggah >1 GraPARI atau mengunggah unit selain filter aktif, tampilkan "Semua GraPARI" agar langsung terlihat semua
      if (chosenUnits.length > 1 || (filters.unitFilter !== 'ALL' && !chosenUnits.includes(filters.unitFilter))) {
        filters.unitFilter = 'ALL';
        try {
          localStorage.setItem('grapari_admin_selected_unit_v1', 'ALL');
        } catch {
          // Abaikan
        }
      }

      await loadData(bucketsWritten > 0);

      if (el.uploadZoneLabel) {
        el.uploadZoneLabel.textContent = `${fileName} (+${uploaded.toLocaleString('id-ID')} baru dari ${chosenUnits.length} GraPARI, ${skipped.toLocaleString('id-ID')} duplikat dilewati)`;
      }
      showToast(
        uploaded > 0
          ? `Berhasil simpan +${uploaded.toLocaleString('id-ID')} baris (${chosenUnits.length} GraPARI) ke ${bucketsWritten} arsip bulanan Firestore!`
          : `Semua ${skipped.toLocaleString('id-ID')} baris dari ${chosenUnits.length} GraPARI sudah ada di Firestore.`,
        uploaded > 0 ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err?.message || 'Gagal menyimpan CSV ke Firestore.', 'error');
      renderCsvPreviewChecklist();
    }
  }

  // Event listeners CSV Preview Panel
  el.csvUnitSearch?.addEventListener('input', renderCsvPreviewChecklist);
  el.csvUnitChecklist?.addEventListener('change', (e) => {
    const cb = e.target.closest('input[data-csv-unit]');
    if (!cb || !pendingCsv) return;
    const uName = cb.dataset.csvUnit;
    if (cb.checked) pendingCsv.selectedUnits.add(uName);
    else pendingCsv.selectedUnits.delete(uName);
    renderCsvPreviewChecklist();
  });
  el.csvSelectRegisteredBtn?.addEventListener('click', () => {
    if (!pendingCsv) return;
    pendingCsv.selectedUnits.clear();
    pendingCsv.unitBuckets.forEach((b) => {
      if (b.registered) pendingCsv.selectedUnits.add(b.unitName);
    });
    renderCsvPreviewChecklist();
  });
  el.csvSelectAllBtn?.addEventListener('click', () => {
    if (!pendingCsv) return;
    const query = String(el.csvUnitSearch?.value || '').trim().toLowerCase();
    pendingCsv.unitBuckets.forEach((b) => {
      if (!query || b.unitName.toLowerCase().includes(query)) {
        pendingCsv.selectedUnits.add(b.unitName);
      }
    });
    renderCsvPreviewChecklist();
  });
  el.csvClearAllBtn?.addEventListener('click', () => {
    if (!pendingCsv) return;
    pendingCsv.selectedUnits.clear();
    renderCsvPreviewChecklist();
  });
  el.csvCancelUploadBtn?.addEventListener('click', () => {
    closeCsvPreview();
    if (el.uploadZoneLabel) el.uploadZoneLabel.textContent = 'Klik atau tarik file CSV tNPS Mobile ke sini';
  });
  el.csvConfirmUploadBtn?.addEventListener('click', confirmAdminCsvUpload);

  // Klik baris di tabel Perbandingan per GraPARI -> fokus langsung ke unit tsb
  el.unitComparisonBody?.addEventListener('click', (e) => {
    const row = e.target.closest('[data-pick-unit]');
    if (!row || !ctx.isAdmin) return;
    const unit = row.dataset.pickUnit;
    const next = filters.unitFilter === unit ? 'ALL' : unit;
    setAdminUnitFilter(next);
    showToast(next === 'ALL' ? 'Menampilkan semua GraPARI.' : `Filter fokus ke ${next}.`, 'info');
  });

  // Event listeners Drag & Drop + Input File
  el.dropZone?.addEventListener('click', () => el.csvInput?.click());
  el.dropZone?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      el.csvInput?.click();
    }
  });
  el.dropZone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.dropZone.classList.add('border-[#E60012]', 'bg-red-50/50');
  });
  el.dropZone?.addEventListener('dragleave', () => {
    el.dropZone.classList.remove('border-[#E60012]', 'bg-red-50/50');
  });
  el.dropZone?.addEventListener('drop', (e) => {
    e.preventDefault();
    el.dropZone.classList.remove('border-[#E60012]', 'bg-red-50/50');
    const file = e.dataTransfer?.files?.[0];
    if (file) processCsvFile(file);
  });
  el.csvInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) processCsvFile(file);
  });

  // Event listeners Dual Hero Cards
  el.cardHeroAll?.addEventListener('click', () => {
    filters.groupScope = 'ALL';
    renderAll();
  });
  el.cardHeroPeople?.addEventListener('click', () => {
    filters.groupScope = 'PEOPLE';
    renderAll();
  });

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

  // Muat data contoh
  el.sampleBtn?.addEventListener('click', async () => {
    const targetUnit = ctx.isAdmin
      ? filters.unitFilter === 'ALL'
        ? 'GraPARI Painan'
        : filters.unitFilter
      : ctx.member.unitName;
    try {
      const sample = createSampleBranchMobileRows(targetUnit);
      const { uploaded, skipped, bucketsWritten } = await batchUploadTnpsRecords(
        COLLECTION,
        sample,
        ctx.user.uid
      );
      await loadData(bucketsWritten > 0);
      showToast(
        uploaded > 0
          ? `Data contoh tNPS Mobile untuk ${targetUnit} berhasil ditambahkan (+${uploaded} baru).`
          : `Data contoh untuk ${targetUnit} sudah ada di Firestore (${skipped} dilewati).`,
        uploaded > 0 ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err?.message || 'Gagal memuat data contoh.', 'error');
    }
  });

  // Unduh CSV Terfilter
  el.exportBtn?.addEventListener('click', () => {
    if (!lastAnalytics || lastAnalytics.processedRows.length === 0) {
      showToast('Belum ada data untuk diunduh.', 'warning');
      return;
    }
    const exportRows = lastAnalytics.processedRows.map((r) => ({
      id_trx: r.id_trx,
      msisdn: r.msisdn,
      survey_date: r.survey_date,
      unit_name: r.unit_name,
      unit_type: r.unit_type,
      area_lacci: r.area_lacci,
      nama_cs_terminal: getLacciDisplayName(r.area_lacci, ctx.branch.csList),
      service: r.service,
      category: r.category,
      sub_category: r.sub_category,
      q1_ans: r.q1_ans,
      q2_ans: r.q2_ans,
      q3_ans: r.q3_ans,
      q4_ans: r.q4_ans,
      q5_ans: r.q5_ans,
      skor_hitung: r.skor_hitung,
      sumber_nilai: r.sumber_nilai,
      kategori_tnps: r.kategori_tnps,
      kategori_utama: r.kategori_utama,
      kelompok_tnps: r.kelompok_tnps,
      q6_ans: r.q6_ans,
    }));
    const safeUnit = String(filters.unitFilter || 'Branch_Padang').replace(/\s+/g, '_');
    downloadCsv(`tNPS_Mobile_${safeUnit}.csv`, exportRows);
    showToast('File CSV terfilter berhasil diunduh.', 'success');
  });

  el.refreshBtn?.addEventListener('click', () => loadData(true));

  ctx.onUnitFilterChange((newUnit) => {
    filters.unitFilter = newUnit;
    renderAll();
  });

  await loadData();
});
