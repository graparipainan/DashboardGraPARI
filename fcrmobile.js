<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>FCR Mobile — GraPARI Branch Padang</title>
    <meta name="description" content="Tracking First Contact Resolution (FCR Mobile) GraPARI Branch Padang terhadap target 90%." />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="./css/style.css" />
  </head>
  <body class="bg-slate-50 text-slate-900">
    <div class="min-h-screen flex">
      <div id="sidebar-root"></div>

      <div class="flex-1 min-w-0 flex flex-col">
        <div id="topbar-root"></div>

        <main class="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          <!-- KPI Ringkasan FCR -->
          <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-white rounded-xl border border-slate-200 p-4">
              <div class="text-xs font-semibold text-slate-500">Total Kasus Mobile</div>
              <div id="kpi-total" class="text-2xl font-extrabold tabular-nums text-slate-900 mt-1">0</div>
            </div>
            <div class="bg-white rounded-xl border border-slate-200 p-4">
              <div class="text-xs font-semibold text-slate-500">Selesai Sekali Kontak</div>
              <div id="kpi-solved" class="text-2xl font-extrabold tabular-nums text-emerald-600 mt-1">0</div>
            </div>
            <div class="bg-white rounded-xl border border-slate-200 p-4">
              <div class="text-xs font-semibold text-slate-500">Capaian FCR</div>
              <div id="kpi-rate" class="text-2xl font-extrabold tabular-nums text-slate-900 mt-1">0.0%</div>
            </div>
            <div class="bg-white rounded-xl border border-slate-200 p-4">
              <div class="text-xs font-semibold text-slate-500">Status Target (90%)</div>
              <div id="kpi-status" class="text-sm font-bold text-slate-700 mt-2">Target &gt;= 90%</div>
            </div>
          </section>

          <!-- Form Input FCR -->
          <section class="bg-white rounded-2xl border border-slate-200 p-5">
            <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 class="text-sm font-bold text-slate-900">Input FCR Mobile</h2>
              <div class="flex items-center gap-2">
                <label class="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                  Impor CSV
                  <input id="csv-import-input" type="file" accept=".csv" class="hidden" />
                </label>
                <button id="export-csv-btn" type="button" class="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                  Ekspor CSV
                </button>
              </div>
            </div>

            <form id="fcr-form" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Tanggal</label>
                <input id="input-date" type="date" required class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Unit GraPARI</label>
                <select id="input-unit" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"></select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Petugas CS</label>
                <select id="input-cs" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"></select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Channel</label>
                <select id="input-channel" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white">
                  <option value="GraPARI">GraPARI</option>
                  <option value="MyGraPARI">MyGraPARI</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Total Kasus</label>
                <input id="input-total" type="number" min="0" required placeholder="Contoh: 35" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Solved FCR</label>
                <input id="input-achieved" type="number" min="0" required placeholder="Contoh: 33" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Avg Durasi (Menit)</label>
                <input id="input-duration" type="number" step="0.1" min="0" placeholder="Contoh: 6.5" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Catatan Eskalasi</label>
                <input id="input-notes" type="text" placeholder="Contoh: 2 eskalasi jaringan" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div class="sm:col-span-2 lg:col-span-4 flex justify-end">
                <button type="submit" class="px-5 py-2.5 rounded-lg bg-[#E60012] hover:bg-red-700 text-white text-xs font-semibold cursor-pointer">
                  Simpan Data FCR
                </button>
              </div>
            </form>
          </section>

          <!-- Tabel FCR -->
          <section class="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-100">
              <h3 class="text-sm font-bold text-slate-900">Riwayat FCR Mobile</h3>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-sm text-left">
                <thead class="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th class="px-4 py-3">Tanggal</th>
                    <th class="px-4 py-3">Unit &amp; Channel</th>
                    <th class="px-4 py-3">Petugas</th>
                    <th class="px-4 py-3 text-right">Total Kasus</th>
                    <th class="px-4 py-3 text-right">Solved FCR</th>
                    <th class="px-4 py-3 text-right">FCR %</th>
                    <th class="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody id="records-table-body"></tbody>
              </table>
            </div>
          </section>
        </main>
      </div>
    </div>

    <script type="module" src="./js/fcrmobile.js"></script>
  </body>
</html>
