import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import {
  DEFAULT_BRANCH_UNITS,
  DEFAULT_CS_LIST,
  DEFAULT_GAS_EXEC_URL,
  detectDateOrder,
  getRowUniqueKey,
  normalizeRawRow,
  parseSurveyDateInfo,
  sanitizeDocId,
} from './engine.js';

export const BRANCH_ID = 'branch_padang';
export const BOOTSTRAPPED_ADMIN_EMAILS = ['sepryandayon810@gmail.com', 'graparipainan@gmail.com'];

const firebaseConfig = {
  apiKey: 'AIzaSyCtCHMx-VhVByryP9txu_1cNdgX9zojtDY',
  authDomain: 'gen-lang-client-0367457370.firebaseapp.com',
  projectId: 'gen-lang-client-0367457370',
  storageBucket: 'gen-lang-client-0367457370.firebasestorage.app',
  messagingSenderId: '1053866493569',
  appId: '1:1053866493569:web:5add605cb153efa3ddaf80',
};

export let auth = null;
export let db = null;
export let googleProvider = null;
export let firebaseInitError = null;

try {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  // Validasi koneksi ke Firestore saat boot
  getDocFromServer(doc(db, 'branches', BRANCH_ID)).catch((error) => {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  });
} catch (err) {
  firebaseInitError = err instanceof Error ? err.message : String(err);
  console.error('Firebase Init Error:', firebaseInitError);
}

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo:
        auth?.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function signInWithGoogle() {
  if (!auth || !googleProvider) {
    return Promise.reject(new Error(firebaseInitError || 'Firebase belum terinisialisasi.'));
  }
  return signInWithPopup(auth, googleProvider);
}

export function signOutUser() {
  if (!auth) return Promise.resolve();
  return signOut(auth);
}

export function onUserAuthChange(callback) {
  if (!auth) return () => {};
  return onAuthStateChanged(auth, callback);
}

export async function bootstrapUserSession(user, invitedUnit = '') {
  const userEmail = String(user.email || '').toLowerCase();
  const isBootstrappedAdmin =
    user.emailVerified && BOOTSTRAPPED_ADMIN_EMAILS.includes(userEmail);

  const branchRef = doc(db, 'branches', BRANCH_ID);
  const memberRef = doc(db, 'branches', BRANCH_ID, 'members', user.uid);

  let branchData = null;
  try {
    const snap = await getDoc(branchRef);
    if (snap.exists()) {
      branchData = snap.data();
    } else if (isBootstrappedAdmin) {
      await setDoc(branchRef, {
        name: 'Branch Padang',
        ownerId: user.uid,
        unitList: DEFAULT_BRANCH_UNITS,
        gasUrl: DEFAULT_GAS_EXEC_URL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      branchData = {
        name: 'Branch Padang',
        unitList: DEFAULT_BRANCH_UNITS,
        gasUrl: DEFAULT_GAS_EXEC_URL,
      };
    }
  } catch (error) {
    if (isBootstrappedAdmin) {
      handleFirestoreError(error, 'get', `branches/${BRANCH_ID}`);
    }
  }

  let member = null;
  try {
    const memberSnap = await getDoc(memberRef);
    if (memberSnap.exists()) {
      const m = memberSnap.data();
      member = {
        uid: String(m.uid || user.uid),
        email: String(m.email || user.email || ''),
        displayName: String(m.displayName || user.displayName || 'Petugas GraPARI'),
        role: isBootstrappedAdmin ? 'admin' : m.role === 'admin' ? 'admin' : 'member',
        unitName: String(m.unitName || ''),
      };
    } else {
      const role = isBootstrappedAdmin ? 'admin' : 'member';
      const initialUnit = isBootstrappedAdmin
        ? 'GraPARI Painan'
        : String(invitedUnit || '').trim().slice(0, 100);
      const payload = {
        uid: user.uid,
        branchId: BRANCH_ID,
        email: String(user.email || 'user@grapari.id').slice(0, 150),
        displayName: String(user.displayName || user.email?.split('@')[0] || 'Petugas GraPARI').slice(0, 100),
        role,
        unitName: initialUnit,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(memberRef, payload);
      member = {
        uid: payload.uid,
        email: payload.email,
        displayName: payload.displayName,
        role: payload.role,
        unitName: payload.unitName,
      };
    }
  } catch (error) {
    handleFirestoreError(error, 'write', `branches/${BRANCH_ID}/members/${user.uid}`);
  }

  if (!branchData) {
    try {
      const snap = await getDoc(branchRef);
      if (snap.exists()) branchData = snap.data();
    } catch (error) {
      handleFirestoreError(error, 'get', `branches/${BRANCH_ID}`);
    }
  }

  const unitList =
    Array.isArray(branchData?.unitList) && branchData.unitList.length > 0
      ? branchData.unitList
      : [...DEFAULT_BRANCH_UNITS];

  const isAdmin = member.role === 'admin';
  const unitScope = isAdmin ? null : member.unitName || null;

  let csList = [];
  if (isAdmin || unitScope) {
    csList = await fetchCsDirectory(unitScope, user.uid, isBootstrappedAdmin);
  }

  return {
    branch: {
      branchName: branchData?.name || 'Branch Padang',
      unitList,
      gasUrl: branchData?.gasUrl ?? DEFAULT_GAS_EXEC_URL,
      csList: csList.length > 0 ? csList : isAdmin ? DEFAULT_CS_LIST : [],
    },
    member,
    isAdmin,
    unitScope,
  };
}

export async function updateOwnMemberUnit(uid, unitName) {
  const path = `branches/${BRANCH_ID}/members/${uid}`;
  try {
    await updateDoc(doc(db, 'branches', BRANCH_ID, 'members', uid), {
      unitName: String(unitName || '').trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
  }
}

export async function fetchBranchMembers() {
  const path = `branches/${BRANCH_ID}/members`;
  try {
    const q = query(
      collection(db, 'branches', BRANCH_ID, 'members'),
      where('branchId', '==', BRANCH_ID),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const m = d.data();
        return {
          uid: String(m.uid || d.id),
          email: String(m.email || ''),
          displayName: String(m.displayName || 'Petugas'),
          role: m.role === 'admin' ? 'admin' : 'member',
          unitName: String(m.unitName || ''),
        };
      })
      .sort((a, b) => a.unitName.localeCompare(b.unitName) || a.displayName.localeCompare(b.displayName));
  } catch (error) {
    handleFirestoreError(error, 'list', path);
  }
}

export async function updateBranchMemberAccess(memberUid, role, unitName) {
  const path = `branches/${BRANCH_ID}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'branches', BRANCH_ID, 'members', memberUid), {
      role: role === 'admin' ? 'admin' : 'member',
      unitName: String(unitName || '').trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
  }
}

export async function removeBranchMember(memberUid) {
  const path = `branches/${BRANCH_ID}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'branches', BRANCH_ID, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, 'delete', path);
  }
}

export async function saveBranchSettings(branchName, unitList, gasUrl) {
  const path = `branches/${BRANCH_ID}`;
  const cleanUnits = (unitList || [])
    .map((u) => String(u || '').trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 30);
  if (cleanUnits.length === 0) cleanUnits.push('GraPARI Padang');

  try {
    await updateDoc(doc(db, 'branches', BRANCH_ID), {
      name: (String(branchName || '').trim() || 'Branch Padang').slice(0, 100),
      unitList: cleanUnits,
      gasUrl: String(gasUrl || '').trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
  }
}

export async function fetchCsDirectory(unitScope, uid = '', seedDefaultsIfEmpty = false) {
  const path = `branches/${BRANCH_ID}/cs_directory`;
  try {
    const constraints = unitScope
      ? [where('branchId', '==', BRANCH_ID), where('unitName', '==', unitScope), limit(300)]
      : [where('branchId', '==', BRANCH_ID), limit(300)];
    const q = query(collection(db, 'branches', BRANCH_ID, 'cs_directory'), ...constraints);
    const snap = await getDocs(q);

    if (snap.empty && seedDefaultsIfEmpty && !unitScope && uid) {
      const batch = writeBatch(db);
      DEFAULT_CS_LIST.forEach((cs) => {
        const docId = sanitizeDocId(cs.nik);
        batch.set(doc(db, 'branches', BRANCH_ID, 'cs_directory', docId), {
          branchId: BRANCH_ID,
          nik: sanitizeDocId(cs.nik).slice(0, 64),
          name: cs.name.slice(0, 100),
          role: cs.role,
          unitName: cs.unitName.slice(0, 100),
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      return DEFAULT_CS_LIST.map((c) => ({ ...c, id: sanitizeDocId(c.nik) }));
    }

    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          nik: String(data.nik || d.id),
          name: String(data.name || ''),
          role: data.role || 'CS_ACTIVE',
          unitName: String(data.unitName || 'GraPARI Padang'),
        };
      })
      .sort((a, b) => a.unitName.localeCompare(b.unitName) || a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, 'list', path);
  }
}

export async function upsertCsDirectoryEntry(entry, uid) {
  const cleanNik = sanitizeDocId(entry.nik).slice(0, 64);
  const docId = entry.id ? sanitizeDocId(entry.id) : cleanNik;
  const path = `branches/${BRANCH_ID}/cs_directory/${docId}`;
  const ref = doc(db, 'branches', BRANCH_ID, 'cs_directory', docId);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        nik: cleanNik,
        name: String(entry.name || '').trim().slice(0, 100),
        role: entry.role || 'CS_ACTIVE',
        unitName: String(entry.unitName || '').trim().slice(0, 100),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        branchId: BRANCH_ID,
        nik: cleanNik,
        name: String(entry.name || '').trim().slice(0, 100),
        role: entry.role || 'CS_ACTIVE',
        unitName: String(entry.unitName || '').trim().slice(0, 100),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: docId,
      nik: cleanNik,
      name: String(entry.name || '').trim().slice(0, 100),
      role: entry.role || 'CS_ACTIVE',
      unitName: String(entry.unitName || '').trim().slice(0, 100),
    };
  } catch (error) {
    handleFirestoreError(error, 'write', path);
  }
}

export async function deleteCsDirectoryEntry(docId) {
  const cleanId = sanitizeDocId(docId);
  const path = `branches/${BRANCH_ID}/cs_directory/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'branches', BRANCH_ID, 'cs_directory', cleanId));
  } catch (error) {
    handleFirestoreError(error, 'delete', path);
  }
}

// ============================================================================
// IndexedDB Cache Lokal + Monthly Sharded Buckets untuk tNPS (Hemat 99% Kuota)
// ============================================================================
const IDB_NAME = `grapari_branch_padang_cache_${firebaseConfig.projectId}_v1`;
const IDB_STORE = 'tnps_cache';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 jam (0 Firestore read selama cache aktif)
const MAX_BUCKET_ROWS = 2000;
const MAX_BUCKET_BYTES = 620000; // Aman jauh di bawah batas 1 MiB Firestore & 750KB rules

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function measurePayloadSize(str) {
  const byteLen = utf8Encoder ? utf8Encoder.encode(str).length : str.length * 2;
  return Math.max(str.length, byteLen);
}

function openCacheDb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const idb = req.result;
        if (!idb.objectStoreNames.contains(IDB_STORE)) {
          idb.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readLocalTnpsCache(cacheKey) {
  const idb = await openCacheDb();
  if (!idb) return null;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(cacheKey);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeLocalTnpsCache(cacheKey, payload) {
  const idb = await openCacheDb();
  if (!idb) return;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ key: cacheKey, ...payload });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearLocalTnpsCache(collectionName = '') {
  const idb = await openCacheDb();
  if (!idb) return;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = req.result || [];
        keys.forEach((k) => {
          if (!collectionName || String(k).startsWith(`${collectionName}::`)) {
            store.delete(k);
          }
        });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function packTnpsRow(r) {
  return [
    r.id_trx || '',
    r.msisdn || '',
    r.survey_date || '',
    r.unit_name || '',
    r.unit_type || '',
    r.area_lacci || 'TANPA_LACCI',
    r.service || '',
    r.category || '',
    r.sub_category || '',
    String(r.q1_ans ?? ''),
    String(r.q2_ans ?? ''),
    String(r.q3_ans ?? ''),
    String(r.q4_ans ?? ''),
    String(r.q5_ans ?? ''),
    r.q6_ans || '',
  ];
}

function unpackTnpsRow(tuple) {
  if (!Array.isArray(tuple)) return normalizeRawRow(tuple);
  return {
    id_trx: String(tuple[0] ?? ''),
    msisdn: String(tuple[1] ?? ''),
    survey_date: String(tuple[2] ?? ''),
    unit_name: String(tuple[3] ?? '') || 'GraPARI Padang',
    unit_type: String(tuple[4] ?? ''),
    area_lacci: String(tuple[5] ?? '') || 'TANPA_LACCI',
    service: String(tuple[6] ?? ''),
    category: String(tuple[7] ?? ''),
    sub_category: String(tuple[8] ?? ''),
    q1_ans: String(tuple[9] ?? ''),
    q2_ans: String(tuple[10] ?? ''),
    q3_ans: String(tuple[11] ?? ''),
    q4_ans: String(tuple[12] ?? ''),
    q5_ans: String(tuple[13] ?? ''),
    q6_ans: String(tuple[14] ?? ''),
  };
}

function getBucketMonthInfo(surveyDate, dateOrder = 'DMY') {
  const info = parseSurveyDateInfo(surveyDate, dateOrder);
  if (info.year && info.monthNum >= 1 && info.monthNum <= 12) {
    const yearKey = String(info.year).slice(0, 4);
    const monthKey = `${yearKey}${String(info.monthNum).padStart(2, '0')}`;
    if (/^[0-9]{6}$/.test(monthKey)) {
      return { yearKey, monthKey };
    }
  }
  return { yearKey: '0000', monthKey: '000000' };
}

function splitRowsIntoBucketChunks(rows) {
  const chunks = [];
  let currentTuples = [];
  let currentBytes = 2; // "[]"

  for (const row of rows) {
    const tuple = packTnpsRow(row);
    const tupleBytes = measurePayloadSize(JSON.stringify(tuple)) + 1;

    if (
      currentTuples.length > 0 &&
      (currentTuples.length >= MAX_BUCKET_ROWS || currentBytes + tupleBytes > MAX_BUCKET_BYTES)
    ) {
      chunks.push(currentTuples);
      currentTuples = [];
      currentBytes = 2;
    }

    currentTuples.push(tuple);
    currentBytes += tupleBytes;
  }

  if (currentTuples.length > 0) {
    chunks.push(currentTuples);
  }
  return chunks;
}

export async function fetchTnpsCollection(collectionName, unitScope, options = {}) {
  const { forceRefresh = false } = options || {};
  const bucketCol = `${collectionName}_buckets`;
  const path = `branches/${BRANCH_ID}/${bucketCol}`;
  const cacheKey = `${collectionName}::${unitScope || 'ALL'}`;

  // 1. Cek cache IndexedDB terlebih dahulu (0 Firestore read!)
  if (!forceRefresh) {
    const cached = await readLocalTnpsCache(cacheKey);
    if (cached && Array.isArray(cached.tuples) && Date.now() - Number(cached.savedAt || 0) < CACHE_TTL_MS) {
      const map = new Map();
      cached.tuples.forEach((tuple) => {
        const row = unpackTnpsRow(tuple);
        const key = getRowUniqueKey(row);
        if (key) map.set(key, row);
      });
      map._meta = {
        fromCache: true,
        savedAt: cached.savedAt,
        bucketCount: cached.bucketCount || 0,
        readOps: 0,
      };
      return map;
    }
  }

  // 2. Ambil dokumen bulanan (1 dokumen = 1 unit per bulan) dari Firestore
  try {
    const constraints = unitScope
      ? [where('branchId', '==', BRANCH_ID), where('unit_name', '==', unitScope), limit(250)]
      : [where('branchId', '==', BRANCH_ID), limit(250)];
    const q = query(collection(db, 'branches', BRANCH_ID, bucketCol), ...constraints);
    const snap = await getDocs(q);

    const map = new Map();
    const allTuples = [];

    snap.docs.forEach((d) => {
      const data = d.data();
      if (!data || typeof data.rowsJson !== 'string') return;
      try {
        const parsed = JSON.parse(data.rowsJson);
        if (!Array.isArray(parsed)) return;
        parsed.forEach((item) => {
          const row = unpackTnpsRow(item);
          const key = getRowUniqueKey(row);
          if (key && !map.has(key)) {
            map.set(key, row);
            allTuples.push(packTnpsRow(row));
          }
        });
      } catch (parseErr) {
        console.warn(`Gagal parse bucket ${d.id}:`, parseErr);
      }
    });

    const savedAt = Date.now();
    await writeLocalTnpsCache(cacheKey, {
      savedAt,
      bucketCount: snap.size,
      tuples: allTuples,
    });

    map._meta = {
      fromCache: false,
      savedAt,
      bucketCount: snap.size,
      readOps: snap.size,
    };
    return map;
  } catch (error) {
    handleFirestoreError(error, 'list', path);
  }
}

export async function batchUploadTnpsRecords(collectionName, rows, uid) {
  if (!rows || rows.length === 0) return { uploaded: 0, skipped: 0, bucketsWritten: 0 };
  const bucketCol = `${collectionName}_buckets`;
  const path = `branches/${BRANCH_ID}/${bucketCol}`;

  // 1. Kelompokkan baris CSV yang masuk berdasarkan (unit_name, YYYYMM)
  const normalizedRows = rows.map((rawRow) => normalizeRawRow(rawRow));
  const dateOrder = detectDateOrder(normalizedRows);
  const grouped = new Map();
  let duplicateInFile = 0;

  normalizedRows.forEach((clean) => {
    const rowKey = getRowUniqueKey(clean);
    if (!rowKey) return;

    const { yearKey, monthKey } = getBucketMonthInfo(clean.survey_date, dateOrder);
    const groupKey = `${clean.unit_name}||${monthKey}`;

    let group = grouped.get(groupKey);
    if (!group) {
      group = {
        unitName: clean.unit_name,
        yearKey,
        monthKey,
        incomingMap: new Map(),
      };
      grouped.set(groupKey, group);
    }

    if (group.incomingMap.has(rowKey)) {
      duplicateInFile++;
    } else {
      group.incomingMap.set(rowKey, clean);
    }
  });

  if (grouped.size === 0) return { uploaded: 0, skipped: duplicateInFile, bucketsWritten: 0 };

  let totalUploaded = 0;
  let totalSkipped = duplicateInFile;
  let bucketsWritten = 0;

  try {
    for (const group of grouped.values()) {
      const unitSlug = sanitizeDocId(group.unitName).slice(0, 80);
      const existingRowsMap = new Map();
      const existingPartJson = new Map();

      // 2. Cek dokumen bucket yang sudah ada untuk (unit_name, YYYYMM) ini saja (1 read per part)
      for (let part = 1; part <= 50; part++) {
        const bucketId = `${unitSlug}_${group.monthKey}_p${part}`;
        const bucketRef = doc(db, 'branches', BRANCH_ID, bucketCol, bucketId);
        const snap = await getDoc(bucketRef);
        if (!snap.exists()) break;

        const data = snap.data();
        const rawJson = typeof data.rowsJson === 'string' ? data.rowsJson : '[]';
        existingPartJson.set(bucketId, rawJson);

        try {
          const parsed = JSON.parse(rawJson);
          if (Array.isArray(parsed)) {
            parsed.forEach((item) => {
              const r = unpackTnpsRow(item);
              const k = getRowUniqueKey(r);
              if (k) existingRowsMap.set(k, r);
            });
          }
        } catch {
          // Abaikan part rusak
        }

        // Jika part ini masih jauh dari penuh, tidak perlu baca part berikutnya (hemat read)
        const count = Number(data.rowCount || 0);
        if (count < MAX_BUCKET_ROWS - 200 && rawJson.length < MAX_BUCKET_BYTES - 80000) {
          break;
        }
      }

      // 3. Gabungkan data baru + deduplikasi berdasarkan id_trx
      let groupAdded = 0;
      group.incomingMap.forEach((clean, rowKey) => {
        if (existingRowsMap.has(rowKey)) {
          totalSkipped++;
        } else {
          existingRowsMap.set(rowKey, clean);
          groupAdded++;
          totalUploaded++;
        }
      });

      // Jika semua baris sudah ada di Firestore -> 0 write!
      if (groupAdded === 0) continue;

      // 4. Pecah ke part bucket yang aman (<620KB & <=2000 baris per dokumen)
      const allMergedRows = Array.from(existingRowsMap.values());
      const chunks = splitRowsIntoBucketChunks(allMergedRows);

      for (let idx = 0; idx < chunks.length; idx++) {
        const part = idx + 1;
        const bucketId = `${unitSlug}_${group.monthKey}_p${part}`;
        const bucketRef = doc(db, 'branches', BRANCH_ID, bucketCol, bucketId);
        const rowsJson = JSON.stringify(chunks[idx]);

        if (existingPartJson.has(bucketId)) {
          // Jangan tulis ulang part lama yang isinya tidak berubah!
          if (existingPartJson.get(bucketId) === rowsJson) continue;
          await updateDoc(bucketRef, {
            rowCount: chunks[idx].length,
            rowsJson,
            uploadedBy: uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(bucketRef, {
            branchId: BRANCH_ID,
            unit_name: group.unitName.slice(0, 120),
            monthKey: group.monthKey,
            yearKey: group.yearKey,
            part,
            rowCount: chunks[idx].length,
            rowsJson,
            uploadedBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        bucketsWritten++;
      }
    }

    // 5. Invalidate cache lokal agar reload berikutnya memuat hasil terbaru
    if (bucketsWritten > 0) {
      await clearLocalTnpsCache(collectionName);
    }

    return { uploaded: totalUploaded, skipped: totalSkipped, bucketsWritten };
  } catch (error) {
    handleFirestoreError(error, 'write', path);
  }
}

export async function fetchOperationalMetrics(unitScope, metricType = null) {
  const path = `branches/${BRANCH_ID}/operational_metrics`;
  try {
    const constraints = unitScope
      ? [where('branchId', '==', BRANCH_ID), where('unitName', '==', unitScope), limit(1500)]
      : [where('branchId', '==', BRANCH_ID), limit(1500)];
    const q = query(collection(db, 'branches', BRANCH_ID, 'operational_metrics'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          metricType: String(data.metricType || ''),
          recordDate: String(data.recordDate || ''),
          unitName: String(data.unitName || 'GraPARI Padang'),
          csNik: String(data.csNik || ''),
          csName: String(data.csName || ''),
          channel: String(data.channel || 'GraPARI'),
          totalCount: Number(data.totalCount || 0),
          achievedCount: Number(data.achievedCount || 0),
          avgDurationMin: Number(data.avgDurationMin || 0),
          notes: String(data.notes || ''),
          createdBy: String(data.createdBy || ''),
        };
      })
      .filter((r) => (!metricType ? true : r.metricType === metricType))
      .sort((a, b) => b.recordDate.localeCompare(a.recordDate));
  } catch (error) {
    handleFirestoreError(error, 'list', path);
  }
}

export async function createOperationalMetric(record, uid) {
  const docId = sanitizeDocId(
    `${record.metricType}_${record.recordDate}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `branches/${BRANCH_ID}/operational_metrics/${docId}`;

  const payload = {
    branchId: BRANCH_ID,
    metricType: record.metricType,
    recordDate: String(record.recordDate || '').trim().slice(0, 32),
    unitName: String(record.unitName || 'GraPARI Padang').trim().slice(0, 120),
    csNik: String(record.csNik || '').trim().slice(0, 64),
    csName: String(record.csName || '').trim().slice(0, 100),
    channel: String(record.channel || 'GraPARI').trim().slice(0, 60),
    totalCount: Math.max(0, Math.min(1000000, Number(record.totalCount) || 0)),
    achievedCount: Math.max(0, Math.min(1000000, Number(record.achievedCount) || 0)),
    avgDurationMin: Math.max(0, Math.min(1440, Number(record.avgDurationMin) || 0)),
    notes: String(record.notes || '').trim().slice(0, 500),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'branches', BRANCH_ID, 'operational_metrics', docId), payload);
    return { id: docId, ...payload };
  } catch (error) {
    handleFirestoreError(error, 'create', path);
  }
}

export async function deleteOperationalMetric(docId) {
  const cleanId = sanitizeDocId(docId);
  const path = `branches/${BRANCH_ID}/operational_metrics/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'branches', BRANCH_ID, 'operational_metrics', cleanId));
  } catch (error) {
    handleFirestoreError(error, 'delete', path);
  }
}

export async function fetchSetoranEntries(unitScope) {
  const path = `branches/${BRANCH_ID}/setoran`;
  try {
    const constraints = unitScope
      ? [where('branchId', '==', BRANCH_ID), where('unitName', '==', unitScope), limit(1500)]
      : [where('branchId', '==', BRANCH_ID), limit(1500)];
    const q = query(collection(db, 'branches', BRANCH_ID, 'setoran'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          tanggal: String(data.tanggal || ''),
          unitName: String(data.unitName || 'GraPARI Padang'),
          csNik: String(data.csNik || ''),
          csName: String(data.csName || ''),
          metode: data.metode || 'TUNAI',
          kategori: String(data.kategori || 'Tagihan'),
          nominal: Number(data.nominal || 0),
          noReferensi: String(data.noReferensi || ''),
          status: data.status || 'PENDING',
          catatan: String(data.catatan || ''),
          createdBy: String(data.createdBy || ''),
        };
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  } catch (error) {
    handleFirestoreError(error, 'list', path);
  }
}

export async function createSetoranEntry(record, uid) {
  const docId = sanitizeDocId(
    `STR_${record.tanggal}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `branches/${BRANCH_ID}/setoran/${docId}`;

  const payload = {
    branchId: BRANCH_ID,
    tanggal: String(record.tanggal || '').trim().slice(0, 32),
    unitName: String(record.unitName || 'GraPARI Padang').trim().slice(0, 120),
    csNik: String(record.csNik || '').trim().slice(0, 64),
    csName: String(record.csName || 'Petugas').trim().slice(0, 100),
    metode: record.metode || 'TUNAI',
    kategori: String(record.kategori || 'Tagihan').trim().slice(0, 100),
    nominal: Math.max(1, Math.min(100000000000, Number(record.nominal) || 1)),
    noReferensi: String(record.noReferensi || '').trim().slice(0, 100),
    status: 'PENDING',
    catatan: String(record.catatan || '').trim().slice(0, 300),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'branches', BRANCH_ID, 'setoran', docId), payload);
    return { id: docId, ...payload };
  } catch (error) {
    handleFirestoreError(error, 'create', path);
  }
}

export async function updateSetoranStatus(docId, status) {
  const cleanId = sanitizeDocId(docId);
  const path = `branches/${BRANCH_ID}/setoran/${cleanId}`;
  try {
    await updateDoc(doc(db, 'branches', BRANCH_ID, 'setoran', cleanId), {
      status: status === 'VERIFIED' ? 'VERIFIED' : 'PENDING',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
  }
}

export async function deleteSetoranEntry(docId) {
  const cleanId = sanitizeDocId(docId);
  const path = `branches/${BRANCH_ID}/setoran/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'branches', BRANCH_ID, 'setoran', cleanId));
  } catch (error) {
    handleFirestoreError(error, 'delete', path);
  }
}
