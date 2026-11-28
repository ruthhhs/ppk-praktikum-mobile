import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const projectId =
  process.env.FIREBASE_PROJECT_ID ??
  process.env.GOOGLE_CLOUD_PROJECT;
const aslabUid = process.env.ASLAB_UID;
const apply = process.argv.includes('--apply');

if (projectId !== 'sip-sprint-2-kelompok-6') {
  throw new Error('Project ID tidak cocok dengan proyek Firebase SIP.');
}

if (!aslabUid) {
  throw new Error('ASLAB_UID belum diset di PowerShell.');
}

if (
  apply &&
  process.env.CONFIRM_FIRESTORE_MIGRATION !== 'YES'
) {
  throw new Error(
    'Untuk menulis perubahan, set CONFIRM_FIRESTORE_MIGRATION=YES.',
  );
}

const app = initializeApp({
  credential: applicationDefault(),
  projectId,
});

try {
  const db = getFirestore(app);
  const users = await db
    .collection('users')
    .where('role', '==', 'asisten')
    .get();
  const praktikum = await db.collection('praktikum').get();

  const timestamp = new Date().toISOString().replaceAll(':', '-');
  const backupDir = resolve(process.cwd(), 'tmp');
  const backupPath = resolve(
    backupDir,
    `role-data-backup-${timestamp}.json`,
  );

  await mkdir(backupDir, { recursive: true });
  await writeFile(
    backupPath,
    JSON.stringify(
      {
        projectId,
        createdAt: new Date().toISOString(),
        users: users.docs.map((doc) => ({
          id: doc.id,
          data: doc.data(),
        })),
        praktikum: praktikum.docs.map((doc) => ({
          id: doc.id,
          data: doc.data(),
        })),
      },
      null,
      2,
    ),
    'utf8',
  );

  const perubahanPraktikum = praktikum.docs.flatMap((doc) => {
    const data = doc.data();
    const patch = {};

    const aslabUids = Array.isArray(data.aslabUids)
      ? data.aslabUids
      : [];

    if (!aslabUids.includes(aslabUid)) {
      patch.aslabUids = [...aslabUids, aslabUid];
    }
    if (typeof data.graceMenit !== 'number') {
      patch.graceMenit = 15;
    }
    if (typeof data.dendaNominal !== 'number') {
      patch.dendaNominal = 5000;
    }

    return Object.keys(patch).length > 0
      ? [{ ref: doc.ref, patch }]
      : [];
  });

  console.log(`Proyek: ${projectId}`);
  console.log(`Akun role asisten tersisa: ${users.size}`);
  console.log(`Dokumen praktikum diperiksa: ${praktikum.size}`);
  console.log(
    `Dokumen praktikum yang perlu diisi: ${perubahanPraktikum.length}`,
  );
  console.log(`Backup dibuat: ${backupPath}`);

  if (!apply) {
    console.log('Dry run: belum ada dokumen yang diubah.');
  } else {
    const writes = [
      ...users.docs.map((doc) => ({
        ref: doc.ref,
        patch: { role: 'asprak' },
      })),
      ...perubahanPraktikum,
    ];

    for (let i = 0; i < writes.length; i += 400) {
      const batch = db.batch();

      for (const write of writes.slice(i, i + 400)) {
        batch.update(write.ref, write.patch);
      }

      await batch.commit();
    }

    console.log(`Migrasi selesai. Dokumen diperbarui: ${writes.length}`);
  }
} finally {
  await app.delete();
}