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
  getRowUniqueKey,
  normalizeRawRow,
  sanitizeDocId,
} from './engine.js';

export const BRANCH_ID = 'branch_padang';
export const BOOTSTRAPPED_ADMIN_EMAILS = ['sepryandayon810@gmail.com', 'graparipainan@gmail.com'];

const firebaseConfig = {
  apiKey: 'AIzaSyAYGf91QSPQHJGEdZn_FRsjQPHiE5cG5BA',
  authDomain: 'dashboardgrapari.firebaseapp.com',
  projectId: 'dashboardgrapari',
  storageBucket: 'dashboardgrapari.firebasestorage.app',
  messagingSenderId: '935194978291',
  appId: '1:935194978291:web:b996983ffe0a005ed15486',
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

export async function fetchTnpsCollection(collectionName, unitScope) {
  const path = `branches/${BRANCH_ID}/${collectionName}`;
  try {
    const constraints = unitScope
      ? [where('branchId', '==', BRANCH_ID), where('unit_name', '==', unitScope), limit(2500)]
      : [where('branchId', '==', BRANCH_ID), limit(2500)];
    const q = query(collection(db, 'branches', BRANCH_ID, collectionName), ...constraints);
    const snap = await getDocs(q);
    const map = new Map();
    snap.docs.forEach((d) => {
      map.set(d.id, normalizeRawRow(d.data()));
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, 'list', path);
  }
}

export async function batchUploadTnpsRecords(collectionName, rows, uid, existingIds = null) {
  if (!rows || rows.length === 0) return { uploaded: 0, skipped: 0 };
  const path = `branches/${BRANCH_ID}/${collectionName}`;
  const CHUNK_SIZE = 350;

  // Deduplikasi berdasarkan docId (id_trx) terhadap data yang sudah ada dan dalam CSV yang sama
  const seen = new Set(existingIds ? Array.from(existingIds) : []);
  const uniqueRows = [];
  let skipped = 0;

  rows.forEach((rawRow) => {
    const clean = normalizeRawRow(rawRow);
    const docId = getRowUniqueKey(clean);
    if (!docId) return;
    if (seen.has(docId)) {
      skipped++;
      return;
    }
    seen.add(docId);
    uniqueRows.push({ docId, clean });
  });

  if (uniqueRows.length === 0) return { uploaded: 0, skipped };

  let uploaded = 0;
  try {
    for (let i = 0; i < uniqueRows.length; i += CHUNK_SIZE) {
      const chunk = uniqueRows.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      chunk.forEach(({ docId, clean }) => {
        const ref = doc(db, 'branches', BRANCH_ID, collectionName, docId);
        batch.set(ref, {
          branchId: BRANCH_ID,
          id_trx: clean.id_trx,
          msisdn: clean.msisdn,
          survey_date: clean.survey_date,
          unit_name: clean.unit_name,
          unit_type: clean.unit_type,
          area_lacci: clean.area_lacci,
          service: clean.service,
          category: clean.category,
          sub_category: clean.sub_category,
          q1_ans: String(clean.q1_ans),
          q2_ans: String(clean.q2_ans),
          q3_ans: String(clean.q3_ans),
          q4_ans: String(clean.q4_ans),
          q5_ans: String(clean.q5_ans),
          q6_ans: clean.q6_ans,
          uploadedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        uploaded++;
      });
      await batch.commit();
    }
    return { uploaded, skipped };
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
