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
    uploadUnitTarget: document.getElementById('upload-unit-target'),
    csvInput: document.getElementById('csv-file-input'),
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

  function setupUploadUnitSelector() {
    if (!el.uploadUnitTarget) return;
    if (ctx.isAdmin) {
      el.uploadUnitTarget.innerHTML = `
        <option value="BRANCH_ALL">Semua GraPARI Branch Padang (${ctx.branch.unitList.length} unit)</option>
        ${ctx.branch.unitList.map((u) => `<option value="${escHtml(u)}">${escHtml(u)}</option>`).join('')}
      `;
      el.uploadUnitTarget.value =
        filters.unitFilter && filters.unitFilter !== 'ALL' ? filters.unitFilter : 'BRANCH_ALL';
      el.uploadUnitTarget.disabled = false;
    } else {
      const unit = ctx.member.unitName || 'GraPARI Painan';
      el.uploadUnitTarget.innerHTML = `<option value="${escHtml(unit)}">${escHtml(unit)} (Terkunci)</option>`;
      el.uploadUnitTarget.value = unit;
      el.uploadUnitTarget.disabled = true;
    }
  }

  async function loadData() {
    if (el.uploadStatus) el.uploadStatus.textContent = 'Memuat data dari Firestore...';
    try {
      rowsMap = await fetchTnpsCollection(COLLECTION, ctx.unitScope);
      populateDateFilters();
      renderAll();
      if (el.uploadStatus) {
        const scopeLabel = ctx.isAdmin
          ? filters.unitFilter === 'ALL'
            ? 'Semua GraPARI Branch Padang'
            : filters.unitFilter
          : ctx.member.unitName;
        el.uploadStatus.textContent = `${rowsMap.size.toLocaleString('id-ID')} transaksi tersimpan di Firestore • Akses: ${scopeLabel}`;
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

    // Tabel perbandingan per GraPARI (untuk Branch Admin saat melihat lintas unit)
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

    // Breakdown Kategori q6_ans (dengan highlight kuning untuk People + baris summary People & Grand Total)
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

    // Rekap per Area LACCI / Petugas CS (card accordion bergaya GAS dengan Q1-Q5 & VoC)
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

  // Handler upload CSV (click + drag & drop)
  async function processCsvFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      showToast('Harap pilih file berformat .csv', 'warning');
      return;
    }

    if (el.uploadZoneLabel) {
      el.uploadZoneLabel.textContent = `Memproses ${file.name}...`;
    }

    try {
      showToast('Membaca & menyaring file CSV tNPS Mobile...', 'info');
      const rawRows = await parseCsvFile(file);
      const validRows = [];
      let skippedOtherUnit = 0;

      const selectedUploadTarget = el.uploadUnitTarget ? el.uploadUnitTarget.value : 'BRANCH_ALL';

      rawRows.forEach((raw) => {
        const clean = normalizeRawRow(raw);
        if (!getRowUniqueKey(clean)) return;

        if (!ctx.isAdmin) {
          // Member biasa: wajib cocok dengan GraPARI miliknya
          if (!matchUnitName(clean.unit_name, ctx.member.unitName)) {
            skippedOtherUnit++;
            return;
          }
          clean.unit_name = ctx.member.unitName;
        } else if (selectedUploadTarget && selectedUploadTarget !== 'BRANCH_ALL') {
          // Branch Admin memilih 1 GraPARI spesifik saat upload
          if (!matchUnitName(clean.unit_name, selectedUploadTarget)) {
            skippedOtherUnit++;
            return;
          }
          clean.unit_name = selectedUploadTarget;
        } else {
          // Branch Admin mode Semua GraPARI Branch Padang: saring hanya unit Branch Padang
          const canonical = findCanonicalUnitName(clean.unit_name, ctx.branch.unitList);
          if (!canonical) {
            skippedOtherUnit++;
            return;
          }
          clean.unit_name = canonical;
        }

        validRows.push(clean);
      });

      if (validRows.length === 0) {
        const targetLabel = !ctx.isAdmin
          ? ctx.member.unitName
          : selectedUploadTarget === 'BRANCH_ALL'
            ? 'daftar GraPARI Branch Padang'
            : selectedUploadTarget;
        if (el.uploadZoneLabel) {
          el.uploadZoneLabel.textContent = `Tidak ada baris untuk ${targetLabel} di ${file.name}`;
        }
        showToast(
          `Tidak ditemukan baris CSV yang cocok untuk ${targetLabel}. Periksa kolom unit_name di CSV.`,
          'warning'
        );
        return;
      }

      if (el.uploadZoneLabel) {
        el.uploadZoneLabel.textContent = `Menyimpan ${validRows.length.toLocaleString('id-ID')} baris ke Firestore...`;
      }

      const { uploaded, skipped } = await batchUploadTnpsRecords(
        COLLECTION,
        validRows,
        ctx.user.uid,
        rowsMap.keys()
      );
      await loadData();

      const summaryText = `${file.name} (+${uploaded.toLocaleString('id-ID')} baru, ${skipped.toLocaleString('id-ID')} duplikat dilewati)`;
      if (el.uploadZoneLabel) el.uploadZoneLabel.textContent = summaryText;

      const unitNote =
        skippedOtherUnit > 0 ? ` • ${skippedOtherUnit.toLocaleString('id-ID')} baris unit luar diabaikan` : '';
      showToast(
        uploaded > 0
          ? `Berhasil menyimpan ${uploaded.toLocaleString('id-ID')} data baru (${skipped} duplikat dilewati${unitNote}).`
          : `Semua ${skipped} baris sudah tersimpan sebelumnya di Firestore${unitNote}.`,
        uploaded > 0 ? 'success' : 'info'
      );
    } catch (err) {
      if (el.uploadZoneLabel) {
        el.uploadZoneLabel.textContent = 'Upload gagal. Klik atau tarik file CSV untuk coba lagi.';
      }
      showToast(err?.message || 'Gagal mengunggah CSV tNPS Mobile.', 'error');
    } finally {
      if (el.csvInput) el.csvInput.value = '';
    }
  }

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

  // Muat data contoh (pakai deduplikasi existingIds juga agar aman diklik berulang)
  el.sampleBtn?.addEventListener('click', async () => {
    const targetUnit = ctx.isAdmin
      ? filters.unitFilter === 'ALL'
        ? 'GraPARI Painan'
        : filters.unitFilter
      : ctx.member.unitName;
    try {
      const sample = createSampleBranchMobileRows(targetUnit);
      const { uploaded, skipped } = await batchUploadTnpsRecords(
        COLLECTION,
        sample,
        ctx.user.uid,
        rowsMap.keys()
      );
      await loadData();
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

  // Unduh CSV Terfilter (termasuk nama_cs_terminal)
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

  el.refreshBtn?.addEventListener('click', loadData);

  ctx.onUnitFilterChange((newUnit) => {
    filters.unitFilter = newUnit;
    if (ctx.isAdmin && el.uploadUnitTarget) {
      el.uploadUnitTarget.value = newUnit === 'ALL' ? 'BRANCH_ALL' : newUnit;
    }
    renderAll();
  });

  setupUploadUnitSelector();
  await loadData();
});
