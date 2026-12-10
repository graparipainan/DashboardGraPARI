export const DEFAULT_GAS_EXEC_URL = '';

export const DEFAULT_BRANCH_UNITS = [
  'GraPARI Padang',
  'GraPARI Painan',
  'GraPARI Lubuk Alung',
  'GraPARI Solok',
  'GraPARI Sungai Rumbai',
  'GraPARI Solok Selatan',
  'GraPARI Kuranji',
];

export const BULAN_NAMES_ID = [
  '',
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const DEFAULT_CS_LIST = [
  { nik: '18011353', name: 'SEPRYANDA YON', role: 'CS_ACTIVE', unitName: 'GraPARI Painan' },
  { nik: '24281602', name: 'MUHAMMAD ARI RAFLI', role: 'CS_ACTIVE', unitName: 'GraPARI Painan' },
  { nik: '25286808', name: 'PUTRI RAHAYU', role: 'CS_ACTIVE', unitName: 'GraPARI Painan' },
  { nik: '25288220', name: 'HAURA PUTRI AZIZI', role: 'CS_ACTIVE', unitName: 'GraPARI Painan' },
  { nik: 'T0000284', name: 'GRAPARI EXPRESS PAINAN', role: 'MACHINE', unitName: 'GraPARI Painan' },
];

export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeDocId(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);
  if (cleaned.length > 0) return cleaned;
  return `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

function normalizeUnitTokens(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function stripGrapariPrefix(normStr) {
  return normStr
    .replace(/^(my\s*)?grapari\s+(telkomsel\s+|express\s+|telkomgroup\s+)?/i, '')
    .replace(/^plasa\s+telkom\s+/i, '')
    .trim();
}

export function matchUnitName(rowUnit, targetUnit) {
  const normA = normalizeUnitTokens(rowUnit);
  const normB = normalizeUnitTokens(targetUnit);
  if (!normB || normB === 'all') return true;
  if (!normA) return false;
  if (normA === normB) return true;

  const coreA = stripGrapariPrefix(normA);
  const coreB = stripGrapariPrefix(normB);
  if (!coreA || !coreB) return false;
  if (coreA === coreB) return true;

  // Cocokkan seluruh frase coreB sebagai kata utuh di akhir/awal coreA hanya jika tidak bentrok kota lain
  // Contoh: "painan" cocok dengan "grapari painan", tapi "padang" tidak cocok dengan "padang sidempuan"
  const escapedB = coreB.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactWordRegex = new RegExp(`(^|\\s)${escapedB}($|\\s)`);
  if (coreB.split(' ').length >= 2 && exactWordRegex.test(coreA)) return true;

  return false;
}

export function findCanonicalUnitName(rowUnit, unitList = DEFAULT_BRANCH_UNITS) {
  const sorted = [...(unitList || [])].sort((a, b) => String(b).length - String(a).length);
  for (const unit of sorted) {
    if (matchUnitName(rowUnit, unit)) return unit;
  }
  return null;
}

export function getRowUniqueKey(row) {
  const trxId = String(row?.id_trx || '').trim();
  if (trxId) return sanitizeDocId(trxId);
  const msisdn = String(row?.msisdn || '').replace(/\.0$/, '').trim();
  const surveyDate = String(row?.survey_date || '').trim();
  if (!msisdn && !surveyDate) return '';
  return sanitizeDocId(`${msisdn}_${surveyDate}`);
}

export function normalizeRawRow(row = {}) {
  const lowerMap = {};
  Object.keys(row || {}).forEach((k) => {
    lowerMap[String(k).trim().toLowerCase()] = row[k];
  });
  const pick = (key) => lowerMap[key] ?? '';

  const areaClean = String(pick('area_lacci'))
    .replace(/\.0$/, '')
    .trim();

  return {
    id_trx: String(pick('id_trx')).trim().slice(0, 128),
    msisdn: String(pick('msisdn'))
      .replace(/\.0$/, '')
      .trim()
      .slice(0, 32),
    survey_date: String(pick('survey_date')).trim().slice(0, 32),
    unit_name: String(pick('unit_name')).trim().slice(0, 120) || 'GraPARI Padang',
    unit_type: String(pick('unit_type')).trim().slice(0, 40),
    area_lacci: (areaClean || 'TANPA_LACCI').slice(0, 64),
    service: String(pick('service')).trim().slice(0, 120),
    category: String(pick('category')).trim().slice(0, 120),
    sub_category: String(pick('sub_category')).trim().slice(0, 160),
    q1_ans: String(pick('q1_ans')).trim().slice(0, 10),
    q2_ans: String(pick('q2_ans')).trim().slice(0, 10),
    q3_ans: String(pick('q3_ans')).trim().slice(0, 10),
    q4_ans: String(pick('q4_ans')).trim().slice(0, 10),
    q5_ans: String(pick('q5_ans')).trim().slice(0, 10),
    q6_ans: String(pick('q6_ans')).trim().slice(0, 1000),
  };
}

export function getLacciDisplayName(code, csList = []) {
  const clean = String(code || '')
    .replace(/\.0$/, '')
    .trim()
    .toUpperCase();
  if (!clean || clean === 'NULL') return 'TANPA_LACCI';

  for (const cs of csList) {
    const nikClean = String(cs.nik || '').trim().toUpperCase();
    if (nikClean && (clean === nikClean || clean.includes(nikClean))) {
      return cs.name;
    }
  }
  return clean;
}

export function extractMainCategory(q6Str) {
  const raw = String(q6Str || '').trim();
  if (!raw) return 'Lainnya / Tanpa Kategori';
  const parts = raw.split('~');
  const mainCat = parts[0].trim();
  return mainCat || 'Lainnya / Tanpa Kategori';
}

export function isPeopleCategory(mainCat) {
  const norm = String(mainCat || '').trim().toLowerCase();
  return norm === 'customer service' || norm === 'pelayanan pelanggan';
}

const MONTH_NAME_MAP = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, nop: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

function normalizeTwoDigitYear(yrStr) {
  const s = String(yrStr || '').trim();
  if (s.length === 4) return s;
  if (s.length === 2) {
    const n = parseInt(s, 10);
    if (!Number.isNaN(n)) return String(n >= 70 ? 1900 + n : 2000 + n);
  }
  return '';
}

function buildDateInfo(yr, mo, dy) {
  const yNum = parseInt(yr, 10);
  if (!yNum || mo < 1 || mo > 12 || dy < 1 || dy > 31) {
    return { year: '', monthNum: 0, monthName: '', ts: 0 };
  }
  return {
    year: String(yNum),
    monthNum: mo,
    monthName: BULAN_NAMES_ID[mo] || '',
    ts: new Date(yNum, mo - 1, dy).getTime(),
  };
}

/**
 * Deteksi otomatis apakah kumpulan data CSV menggunakan format DD/MM/YYYY (DMY)
 * atau MM/DD/YYYY (MDY) berdasarkan nilai angka > 12 pada posisi pertama vs kedua.
 */
export function detectDateOrder(rowsIterable) {
  let dmyVotes = 0;
  let mdyVotes = 0;
  if (!rowsIterable) return 'DMY';

  for (const row of rowsIterable) {
    const s = String(row?.survey_date || '').trim();
    if (!s) continue;
    // Cek pola angka/angka/tahun (baik 2 digit maupun 4 digit)
    const m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\s|T|$)/);
    if (!m) continue;
    const first = parseInt(m[1], 10);
    const second = parseInt(m[2], 10);
    if (first > 12 && second >= 1 && second <= 12) dmyVotes++;
    else if (second > 12 && first >= 1 && first <= 12) mdyVotes++;
  }

  return mdyVotes > dmyVotes ? 'MDY' : 'DMY';
}

export function parseSurveyDateInfo(dateStr, preferredOrder = 'DMY') {
  const s = String(dateStr || '').trim();
  if (!s) return { year: '', monthNum: 0, monthName: '', ts: 0 };

  // 1. Format YYYYMMDD (misal: 20251112)
  const m1 = s.match(/^(20\d{2})(\d{2})(\d{2})(?:\D|$)/);
  if (m1) {
    return buildDateInfo(m1[1], parseInt(m1[2], 10), parseInt(m1[3], 10));
  }

  // 2. Format ISO YYYY-MM-DD atau YYYY/MM/DD (misal: 2025-11-12 atau 2025-11-12 08:30:00)
  const m2 = s.match(/^(20\d{2})[-/](\d{1,2})[-/](\d{1,2})(?:\s|T|$)/);
  if (m2) {
    let mo = parseInt(m2[2], 10);
    let dy = parseInt(m2[3], 10);
    if (mo > 12 && dy >= 1 && dy <= 12) {
      const tmp = mo;
      mo = dy;
      dy = tmp;
    }
    return buildDateInfo(m2[1], mo, dy);
  }

  // 3. Format nama bulan teks: "12 Nov 2025", "12-Nov-25", "12 Desember 2025"
  const mTextDmy = s.match(/^(\d{1,2})[\s/-]+([a-zA-Z]+)[\s,/-]+(\d{2,4})(?:\s|T|$)/);
  if (mTextDmy) {
    const mo = MONTH_NAME_MAP[mTextDmy[2].toLowerCase()];
    const yr = normalizeTwoDigitYear(mTextDmy[3]);
    if (mo && yr) return buildDateInfo(yr, mo, parseInt(mTextDmy[1], 10));
  }

  // 4. Format nama bulan teks US: "Nov 12, 2025", "Dec 1 2025"
  const mTextMdy = s.match(/^([a-zA-Z]+)[\s/-]+(\d{1,2})[\s,/-]+(\d{2,4})(?:\s|T|$)/);
  if (mTextMdy) {
    const mo = MONTH_NAME_MAP[mTextMdy[1].toLowerCase()];
    const yr = normalizeTwoDigitYear(mTextMdy[3]);
    if (mo && yr) return buildDateInfo(yr, mo, parseInt(mTextMdy[2], 10));
  }

  // 5. Format D/M/Y atau M/D/Y (termasuk tahun 2 digit seperti 12/11/25 maupun 4 digit 12/11/2025)
  const m3 = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\s|T|$)/);
  if (m3) {
    const first = parseInt(m3[1], 10);
    const second = parseInt(m3[2], 10);
    const yr = normalizeTwoDigitYear(m3[3]);
    if (yr) {
      let dy;
      let mo;
      if (first > 12 && second <= 12) {
        dy = first;
        mo = second;
      } else if (second > 12 && first <= 12) {
        mo = first;
        dy = second;
      } else if (preferredOrder === 'MDY') {
        mo = first;
        dy = second;
      } else {
        dy = first;
        mo = second;
      }
      return buildDateInfo(yr, mo, dy);
    }
  }

  // 6. Fallback aman (hanya jika format benar-benar berbeda)
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return buildDateInfo(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
  }

  return { year: '', monthNum: 0, monthName: '', ts: 0 };
}

export function extractAvailableDates(rowsMap) {
  const yearSet = new Set();
  const monthSet = new Set();
  const unitSet = new Set();
  const dateOrder = detectDateOrder(rowsMap.values());

  rowsMap.forEach((row) => {
    const info = parseSurveyDateInfo(row.survey_date, dateOrder);
    if (info.year) yearSet.add(info.year);
    if (info.monthNum >= 1 && info.monthNum <= 12) monthSet.add(info.monthNum);
    if (row.unit_name) unitSet.add(row.unit_name);
  });

  return {
    years: Array.from(yearSet).sort((a, b) => b.localeCompare(a)),
    months: Array.from(monthSet).sort((a, b) => a - b),
    units: Array.from(unitSet).sort((a, b) => a.localeCompare(b)),
    dateOrder,
  };
}

export function classifyScore(score) {
  if (score === null || Number.isNaN(score)) return null;
  if (score >= 9) return 'Promotor';
  if (score >= 7) return 'Passiver';
  if (score >= 1) return 'Detractor';
  return null;
}

export function getRowScore(row, source = 'q1_ans') {
  const cols = ['q1_ans', 'q2_ans', 'q3_ans', 'q4_ans', 'q5_ans'];
  if (source === 'avg') {
    let sum = 0;
    let count = 0;
    cols.forEach((col) => {
      const val = parseFloat(String(row[col]));
      if (!Number.isNaN(val) && val >= 1 && val <= 10) {
        sum += val;
        count++;
      }
    });
    return count > 0 ? +(sum / count).toFixed(2) : null;
  }

  const val = parseFloat(String(row[source]));
  return !Number.isNaN(val) && val >= 1 && val <= 10 ? val : null;
}

export function calcTnpsNumber(p, d, total) {
  if (total <= 0) return 0;
  return +(((p - d) / total) * 100).toFixed(2);
}

export function calcTnpsString(p, d, total) {
  if (total <= 0) return '0.00%';
  return `${(((p - d) / total) * 100).toFixed(2)}%`;
}

function buildAggregate(p, pa, d) {
  const total = p + pa + d;
  return {
    promotor: p,
    passiver: pa,
    detractor: d,
    total,
    tnpsPercent: calcTnpsNumber(p, d, total),
    tnpsFormatted: calcTnpsString(p, d, total),
  };
}

export function computeTnpsAnalytics(rowsMap, filters, csList = []) {
  const unitKeyword = String(filters.unitKeyword || '').trim().toLowerCase();
  const unitFilter = String(filters.unitFilter || 'ALL');
  const oneYearAgoTs = Date.now() - 365 * 24 * 60 * 60 * 1000;
  const dateOrder = detectDateOrder(rowsMap.values());

  let allP = 0;
  let allPa = 0;
  let allD = 0;
  let pplP = 0;
  let pplPa = 0;
  let pplD = 0;

  const katMap = new Map();
  const unitMap = new Map();
  const baseRows = [];

  rowsMap.forEach((row) => {
    if (unitFilter !== 'ALL' && !matchUnitName(row.unit_name, unitFilter)) return;
    if (unitKeyword && !row.unit_name.toLowerCase().includes(unitKeyword)) return;
    if (filters.unitType !== 'ALL' && row.unit_type.toLowerCase() !== filters.unitType.toLowerCase()) return;

    const dInfo = parseSurveyDateInfo(row.survey_date, dateOrder);
    if (filters.tahun === 'LAST_12M') {
      if (!dInfo.ts || dInfo.ts < oneYearAgoTs) return;
    } else if (filters.tahun !== 'ALL') {
      if (dInfo.year !== filters.tahun) return;
    }

    if (filters.bulan !== 'ALL') {
      if (dInfo.monthNum !== parseInt(filters.bulan, 10)) return;
    }

    const score = getRowScore(row, filters.scoreSource);
    const kategori = classifyScore(score);
    if (!kategori || score === null) return;

    const mainCat = extractMainCategory(row.q6_ans);
    const isPeople = isPeopleCategory(mainCat);
    const groupLabel = isPeople ? 'PEOPLE' : 'NON_PEOPLE';

    if (kategori === 'Promotor') allP++;
    else if (kategori === 'Passiver') allPa++;
    else allD++;

    if (isPeople) {
      if (kategori === 'Promotor') pplP++;
      else if (kategori === 'Passiver') pplPa++;
      else pplD++;
    }

    const existingKat = katMap.get(mainCat) || { name: mainCat, isPeople, p: 0, pa: 0, d: 0 };
    if (kategori === 'Promotor') existingKat.p++;
    else if (kategori === 'Passiver') existingKat.pa++;
    else existingKat.d++;
    katMap.set(mainCat, existingKat);

    const uKey = row.unit_name || 'Tanpa Unit';
    const existingUnit = unitMap.get(uKey) || {
      unitName: uKey,
      allP: 0,
      allPa: 0,
      allD: 0,
      pplP: 0,
      pplPa: 0,
      pplD: 0,
    };
    if (kategori === 'Promotor') existingUnit.allP++;
    else if (kategori === 'Passiver') existingUnit.allPa++;
    else existingUnit.allD++;
    if (isPeople) {
      if (kategori === 'Promotor') existingUnit.pplP++;
      else if (kategori === 'Passiver') existingUnit.pplPa++;
      else existingUnit.pplD++;
    }
    unitMap.set(uKey, existingUnit);

    baseRows.push({
      ...row,
      skor_hitung: score,
      sumber_nilai: filters.scoreSource,
      kategori_tnps: kategori,
      kategori_utama: mainCat,
      kelompok_tnps: groupLabel,
    });
  });

  const allStats = buildAggregate(allP, allPa, allD);
  const peopleStats = buildAggregate(pplP, pplPa, pplD);

  const categoryBreakdown = Array.from(katMap.values())
    .sort((a, b) => (a.isPeople !== b.isPeople ? (a.isPeople ? -1 : 1) : a.name.localeCompare(b.name)))
    .map((item) => {
      const total = item.p + item.pa + item.d;
      return { ...item, total, tnpsFormatted: calcTnpsString(item.p, item.d, total) };
    });

  const unitComparison = Array.from(unitMap.values())
    .map((u) => {
      const allTot = u.allP + u.allPa + u.allD;
      const pplTot = u.pplP + u.pplPa + u.pplD;
      return {
        unitName: u.unitName,
        allTotal: allTot,
        allPromotor: u.allP,
        allPassiver: u.allPa,
        allDetractor: u.allD,
        allTnps: calcTnpsString(u.allP, u.allD, allTot),
        allTnpsNum: calcTnpsNumber(u.allP, u.allD, allTot),
        peopleTotal: pplTot,
        peopleTnps: calcTnpsString(u.pplP, u.pplD, pplTot),
        peopleTnpsNum: calcTnpsNumber(u.pplP, u.pplD, pplTot),
      };
    })
    .sort((a, b) => b.allTotal - a.allTotal);

  const processedRows = baseRows
    .filter((r) => {
      if (filters.groupScope === 'PEOPLE') return r.kelompok_tnps === 'PEOPLE';
      if (filters.groupScope === 'NON_PEOPLE') return r.kelompok_tnps === 'NON_PEOPLE';
      return true;
    })
    .sort((a, b) => {
      const tsDiff =
        parseSurveyDateInfo(b.survey_date, dateOrder).ts -
        parseSurveyDateInfo(a.survey_date, dateOrder).ts;
      if (tsDiff !== 0) return tsDiff;
      return (b.survey_date || '').localeCompare(a.survey_date || '');
    });

  let activeP = 0;
  let activePa = 0;
  let activeD = 0;
  processedRows.forEach((r) => {
    if (r.kategori_tnps === 'Promotor') activeP++;
    else if (r.kategori_tnps === 'Passiver') activePa++;
    else activeD++;
  });

  const activeStats = buildAggregate(activeP, activePa, activeD);
  const pctPromotor = activeStats.total > 0 ? ((activeStats.promotor / activeStats.total) * 100).toFixed(1) : '0.0';
  const pctPassiver = activeStats.total > 0 ? ((activeStats.passiver / activeStats.total) * 100).toFixed(1) : '0.0';
  const pctDetractor = activeStats.total > 0 ? ((activeStats.detractor / activeStats.total) * 100).toFixed(1) : '0.0';

  const searchNorm = String(filters.searchQuery || '').trim().toLowerCase();
  const displayRows = processedRows.filter((r) => {
    if (filters.kategoriNilai !== 'ALL' && r.kategori_tnps !== filters.kategoriNilai) return false;
    if (searchNorm) {
      const displayName = getLacciDisplayName(r.area_lacci, csList).toLowerCase();
      const haystack = `${r.msisdn} ${r.id_trx} ${r.area_lacci} ${displayName} ${r.unit_name} ${r.service} ${r.sub_category} ${r.q6_ans}`.toLowerCase();
      return haystack.includes(searchNorm);
    }
    return true;
  });

  const lacciMap = new Map();
  displayRows.forEach((r) => {
    const lacci = r.area_lacci || 'TANPA_LACCI';
    let entry = lacciMap.get(lacci);
    if (!entry) {
      entry = {
        area_lacci: lacci,
        unitNamesSet: new Set(),
        unitTypesSet: new Set(),
        promotor: 0,
        passiver: 0,
        detractor: 0,
        items: [],
      };
      lacciMap.set(lacci, entry);
    }
    if (r.unit_name) entry.unitNamesSet.add(r.unit_name);
    if (r.unit_type) entry.unitTypesSet.add(r.unit_type);
    if (r.kategori_tnps === 'Promotor') entry.promotor++;
    else if (r.kategori_tnps === 'Passiver') entry.passiver++;
    else entry.detractor++;
    entry.items.push(r);
  });

  const lacciGroups = Array.from(lacciMap.values())
    .sort((a, b) => b.items.length - a.items.length)
    .map((g) => {
      const total = g.items.length;
      return {
        area_lacci: g.area_lacci,
        displayName: getLacciDisplayName(g.area_lacci, csList),
        unitNames: Array.from(g.unitNamesSet),
        unitTypes: Array.from(g.unitTypesSet),
        promotor: g.promotor,
        passiver: g.passiver,
        detractor: g.detractor,
        total,
        tnpsFormatted: calcTnpsString(g.promotor, g.detractor, total),
        items: g.items,
      };
    });

  return {
    allStats,
    peopleStats,
    activeStats,
    pctPromotor,
    pctPassiver,
    pctDetractor,
    categoryBreakdown,
    unitComparison,
    processedRows,
    lacciGroups,
    filteredRespondentCount: displayRows.length,
    summaryPayload: {
      unit: unitFilter === 'ALL' ? 'Branch Padang' : unitFilter,
      scope: filters.groupScope,
      sumberNilai: filters.scoreSource,
      responden: activeStats.total,
      promotor: activeStats.promotor,
      passiver: activeStats.passiver,
      detractor: activeStats.detractor,
      tnpsPercent: activeStats.tnpsPercent,
    },
  };
}

/**
 * Parser CSV native (zero dependency, langsung jalan di browser & GitHub Pages).
 * Mendukung delimiter koma (,) maupun titik koma (;) khas Excel Indonesia.
 */
export function parseCsvText(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/)[0] || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const matrix = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      matrix.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      matrix.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    matrix.push(row);
  }

  const nonEmpty = matrix.filter((r) => r.some((cell) => String(cell).trim() !== ''));
  if (nonEmpty.length < 2) return [];

  const headers = nonEmpty[0].map((h) => String(h || '').trim());
  const objects = [];
  for (let i = 1; i < nonEmpty.length; i++) {
    const values = nonEmpty[i];
    const obj = {};
    headers.forEach((key, idx) => {
      if (key) obj[key] = values[idx] !== undefined ? values[idx] : '';
    });
    objects.push(obj);
  }
  return objects;
}

export function parseCsvFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(parseCsvText(reader.result));
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file CSV.'));
    reader.readAsText(file, 'UTF-8');
  });
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function syncToGasSheet(gasUrl, summaryPayload, processedRows) {
  const url = String(gasUrl || '').trim();
  if (!url) {
    throw new Error('URL GAS belum diisi di halaman Pengaturan CS.');
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'saveTnpsData',
      summary: summaryPayload,
      rows: processedRows,
    }),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} saat menghubungi Google Apps Script.`);
  }
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { success: true, message: 'Terkirim ke Google Sheet GAS.' };
  }
}

export function createSampleBranchMobileRows(unitName = 'GraPARI Painan') {
  const today = todayISO();
  return [
    {
      id_trx: `MOB-${sanitizeDocId(unitName)}-01`,
      msisdn: '628116610291',
      survey_date: today,
      unit_name: unitName,
      unit_type: 'grapari',
      area_lacci: '18011353',
      service: 'Ganti Kartu 4G/5G',
      category: 'SIM Card',
      sub_category: 'Penggantian Kartu Hilang/Rusak',
      q1_ans: '10',
      q2_ans: '10',
      q3_ans: '9',
      q4_ans: '10',
      q5_ans: '10',
      q6_ans: 'Customer Service~Petugas ramah dan proses ganti kartu sangat cepat.',
    },
    {
      id_trx: `MOB-${sanitizeDocId(unitName)}-02`,
      msisdn: '628127541082',
      survey_date: today,
      unit_name: unitName,
      unit_type: 'grapari',
      area_lacci: '24281602',
      service: 'Migrasi Halo',
      category: 'Halo',
      sub_category: 'Aktivasi Pascabayar',
      q1_ans: '9',
      q2_ans: '10',
      q3_ans: '9',
      q4_ans: '9',
      q5_ans: '10',
      q6_ans: 'Pelayanan Pelanggan~Penjelasan lengkap dan langsung aktif.',
    },
    {
      id_trx: `MOB-${sanitizeDocId(unitName)}-03`,
      msisdn: '628228419305',
      survey_date: today,
      unit_name: unitName,
      unit_type: 'MyGrapari',
      area_lacci: 'T0000284',
      service: 'Cetak SIM Mandiri',
      category: 'Self Service',
      sub_category: 'MyGraPARI Ganti Kartu',
      q1_ans: '8',
      q2_ans: '8',
      q3_ans: '7',
      q4_ans: '8',
      q5_ans: '8',
      q6_ans: 'Pelayanan Pelanggan~Mesin mudah dipakai dan bebas antre.',
    },
    {
      id_trx: `MOB-${sanitizeDocId(unitName)}-04`,
      msisdn: '628526311904',
      survey_date: today,
      unit_name: unitName,
      unit_type: 'grapari',
      area_lacci: '25286808',
      service: 'Komplain Jaringan',
      category: 'Network',
      sub_category: 'Sinyal 4G Tidak Stabil',
      q1_ans: '5',
      q2_ans: '6',
      q3_ans: '5',
      q4_ans: '6',
      q5_ans: '6',
      q6_ans: 'Jaringan~Sinyal sering melemah saat malam hari di area pinggiran.',
    },
  ];
}

export function createSampleBranchFixedRows(unitName = 'GraPARI Painan') {
  const today = todayISO();
  return [
    {
      id_trx: `FIX-${sanitizeDocId(unitName)}-01`,
      msisdn: '131144209182',
      survey_date: today,
      unit_name: unitName,
      unit_type: 'grapari',
      area_lacci: '18011353',
      service: 'IndiHome Upgrade Speed',
      category: 'Fixed Broadband',
      sub_category: 'Upgrade 50 Mbps ke 100 Mbps',
      q1_ans: '10',
      q2_ans: '9',
      q3_ans: '10',
      q4_ans: '10',
      q5_ans: '9',
      q6_ans: 'Customer Service~Proses upgrade IndiHome cepat langsung aktif hari ini.',
    },
    {
      id_trx: `FIX-${sanitizeDocId(unitName)}-02`,
      msisdn: '131188204190',
      survey_date: today,
      unit_name: unitName,
      unit_type: 'grapari',
      area_lacci: '25286808',
      service: 'Gangguan Modem ONT',
      category: 'Fixed Broadband',
      sub_category: 'Lampu LOS Merah',
      q1_ans: '6',
      q2_ans: '6',
      q3_ans: '5',
      q4_ans: '6',
      q5_ans: '6',
      q6_ans: 'Jaringan~Menunggu kunjungan teknisi agak lama saat hujan.',
    },
    {
      id_trx: `FIX-${sanitizeDocId(unitName)}-03`,
      msisdn: '131155019283',
      survey_date: today,
      unit_name: unitName,
      unit_type: 'grapari',
      area_lacci: '24281602',
      service: 'Pembayaran & Isolir',
      category: 'Billing Fixed',
      sub_category: 'Buka Isolir IndiHome',
      q1_ans: '9',
      q2_ans: '10',
      q3_ans: '9',
      q4_ans: '9',
      q5_ans: '10',
      q6_ans: 'Pelayanan Pelanggan~Dibantu buka isolir dengan cepat dan jelas.',
    },
  ];
}
