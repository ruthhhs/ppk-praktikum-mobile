import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from "jose";

const PROJECT_ID = Deno.env.get("FIREBASE_PROJECT_ID");
const SERVICE_ACCOUNT_RAW = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");

const FIREBASE_KEYS = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);

const FIRESTORE_BASE = PROJECT_ID
  ? `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`
  : "";

type ServiceAccount = {
  project_id: string;
  client_email: string;
  private_key: string;
};

type FirestoreValue = Record<string, unknown>;

export class BackendError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let cachedAccessToken: {
  value: string;
  expiresAt: number;
} | null = null;

function getConfig(): {
  projectId: string;
  serviceAccount: ServiceAccount;
} {
  if (!PROJECT_ID || !SERVICE_ACCOUNT_RAW) {
    throw new BackendError(500, "Konfigurasi Firebase belum lengkap.");
  }

  let serviceAccount: ServiceAccount;

  try {
    serviceAccount = JSON.parse(SERVICE_ACCOUNT_RAW) as ServiceAccount;
  } catch {
    throw new BackendError(500, "Service account tidak dapat dibaca.");
  }

  if (
    serviceAccount.project_id !== PROJECT_ID ||
    !serviceAccount.client_email ||
    !serviceAccount.private_key
  ) {
    throw new BackendError(500, "Service account tidak cocok dengan proyek.");
  }

  return { projectId: PROJECT_ID, serviceAccount };
}

export async function verifikasiToken(req: Request): Promise<string> {
  const { projectId } = getConfig();
  const token = req.headers
    .get("Authorization")
    ?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    throw new BackendError(401, "Firebase ID token wajib dikirim.");
  }

  try {
    const { payload } = await jwtVerify(token, FIREBASE_KEYS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });

    if (typeof payload.sub !== "string" || !payload.sub) {
      throw new BackendError(401, "UID token tidak valid.");
    }

    return payload.sub;
  } catch (error) {
    if (error instanceof BackendError) throw error;
    throw new BackendError(401, "Firebase ID token tidak valid.");
  }
}

export async function aksesTokenFirebase(): Promise<string> {
  const { serviceAccount } = getConfig();

  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) {
    return cachedAccessToken.value;
  }

  try {
    const privateKey = await importPKCS8(serviceAccount.private_key, "RS256");
    const now = Math.floor(Date.now() / 1000);

    const assertion = await new SignJWT({
      scope: [
        "https://www.googleapis.com/auth/datastore",
        "https://www.googleapis.com/auth/firebase.messaging",
      ].join(" "),
    })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer(serviceAccount.client_email)
      .setSubject(serviceAccount.client_email)
      .setAudience("https://oauth2.googleapis.com/token")
      .setIssuedAt(now)
      .setExpirationTime(now + 3600)
      .sign(privateKey);

    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    });

    if (!response.ok) {
      throw new BackendError(502, "Google menolak token service account.");
    }

    const result = await response.json() as {
      access_token?: string;
      expires_in?: number;
    };

    if (!result.access_token) {
      throw new BackendError(502, "Google tidak mengembalikan access token.");
    }

    cachedAccessToken = {
      value: result.access_token,
      expiresAt: Date.now() + (result.expires_in ?? 3600) * 1000,
    };

    return result.access_token;
  } catch (error) {
    if (error instanceof BackendError) throw error;
    throw new BackendError(502, "Gagal memperoleh access token Firebase.");
  }
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function dariValue(value: FirestoreValue): unknown {
  if ("nullValue" in value) return null;
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) {
    return new Date(String(value.timestampValue));
  }

  if ("arrayValue" in value) {
    const arrayValue = value.arrayValue as { values?: FirestoreValue[] };
    return (arrayValue.values ?? []).map(dariValue);
  }

  if ("mapValue" in value) {
    const mapValue = value.mapValue as {
      fields?: Record<string, FirestoreValue>;
    };
    return Object.fromEntries(
      Object.entries(mapValue.fields ?? {}).map(([key, item]) => [
        key,
        dariValue(item),
      ]),
    );
  }

  return undefined;
}

function keValue(value: unknown): FirestoreValue {
  if (value === null) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };

  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }

  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map(keValue),
      },
    };
  }

  if (typeof value === "object") {
    const fields = Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, keValue(item)]),
    );

    return { mapValue: { fields } };
  }

  throw new BackendError(400, "Tipe data Firestore tidak didukung.");
}

export async function ambilDok(
  path: string,
): Promise<Record<string, unknown> | null> {
  const accessToken = await aksesTokenFirebase();

  const response = await fetch(
    `${FIRESTORE_BASE}/${encodePath(path)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (response.status === 404) return null;

  if (!response.ok) {
    throw new BackendError(
      502,
      `Pembacaan Firestore gagal (${response.status}).`,
    );
  }

  const document = await response.json() as {
    name?: string;
    fields?: Record<string, FirestoreValue>;
  };

  const fields = Object.fromEntries(
    Object.entries(document.fields ?? {}).map(([key, value]) => [
      key,
      dariValue(value),
    ]),
  );

  const id = document.name?.split("/").pop();
  return id ? { id, ...fields } : fields;
}

export async function ambilDokDenganVersi(
  path: string,
): Promise<
  {
    data: Record<string, unknown>;
    updateTime: string;
  } | null
> {
  const accessToken = await aksesTokenFirebase();
  const response = await fetch(
    `${FIRESTORE_BASE}/${encodePath(path)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new BackendError(
      502,
      `Pembacaan Firestore gagal (${response.status}).`,
    );
  }

  const document = await response.json() as {
    name?: string;
    updateTime?: string;
    fields?: Record<string, FirestoreValue>;
  };

  if (!document.updateTime) {
    throw new BackendError(502, "Versi dokumen Firestore tidak tersedia.");
  }

  const fields = Object.fromEntries(
    Object.entries(document.fields ?? {}).map(([key, value]) => [
      key,
      dariValue(value),
    ]),
  );
  const id = document.name?.split("/").pop();

  return {
    data: id ? { id, ...fields } : fields,
    updateTime: document.updateTime,
  };
}

export async function perbaruiDokumenSejakVersi(
  path: string,
  data: Record<string, unknown>,
  updateTime: string,
): Promise<boolean> {
  const { projectId } = getConfig();
  const accessToken = await aksesTokenFirebase();
  const fields = Object.fromEntries(
    Object.entries(data)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, keValue(value)]),
  );
  const fieldPaths = Object.keys(fields);

  if (!fieldPaths.length) {
    throw new BackendError(400, "Tidak ada field untuk diperbarui.");
  }

  const response = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      writes: [{
        update: {
          name: `projects/${projectId}/databases/(default)/documents/${path}`,
          fields,
        },
        updateMask: { fieldPaths },
        currentDocument: { updateTime },
      }],
    }),
  });

  if (response.ok) return true;

  let result: { error?: { status?: string } } = {};
  try {
    result = await response.json();
  } catch {
    // Respons error bisa saja bukan JSON.
  }

  if (
    response.status === 409 ||
    result.error?.status === "ABORTED" ||
    result.error?.status === "FAILED_PRECONDITION"
  ) {
    return false;
  }

  throw new BackendError(
    502,
    `Pembaruan Firestore gagal (${response.status}).`,
  );
}

export async function cariDokumenDenganField(
  collectionPath: string,
  fieldPath: string,
  value: unknown,
): Promise<Array<Record<string, unknown>>> {
  const accessToken = await aksesTokenFirebase();
  const response = await fetch(`${FIRESTORE_BASE}:runQuery`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collectionPath }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: "EQUAL",
            value: keValue(value),
          },
        },
      },
    }),
  });

  if (!response.ok) {
    throw new BackendError(
      502,
      `Pencarian Firestore gagal (${response.status}).`,
    );
  }

  const rows = await response.json() as Array<{
    document?: {
      name?: string;
      fields?: Record<string, FirestoreValue>;
    };
  }>;

  return rows.flatMap(({ document }) => {
    if (!document) return [];
    const fields = Object.fromEntries(
      Object.entries(document.fields ?? {}).map(([key, item]) => [
        key,
        dariValue(item),
      ]),
    );
    const id = document.name?.split("/").pop();
    return [id ? { id, ...fields } : fields];
  });
}

export async function perbaruiDokumen(
  path: string,
  data: Record<string, unknown>,
): Promise<void> {
  const { projectId } = getConfig();
  const accessToken = await aksesTokenFirebase();
  const fields = Object.fromEntries(
    Object.entries(data)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, keValue(value)]),
  );
  const fieldPaths = Object.keys(fields);

  if (fieldPaths.length === 0) {
    throw new BackendError(400, "Tidak ada field untuk diperbarui.");
  }

  const response = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: `projects/${projectId}/databases/(default)/documents/${path}`,
            fields,
          },
          updateMask: { fieldPaths },
          currentDocument: { exists: true },
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new BackendError(
      502,
      `Pembaruan Firestore gagal (${response.status}).`,
    );
  }
}

export async function ambilKoleksi(
  path: string,
): Promise<Array<Record<string, unknown>>> {
  const accessToken = await aksesTokenFirebase();
  const documents: Array<Record<string, unknown>> = [];
  let pageToken: string | undefined;

  do {
    const url = new URL(`${FIRESTORE_BASE}/${encodePath(path)}`);
    url.searchParams.set("pageSize", "1000");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      throw new BackendError(
        502,
        `Daftar Firestore gagal (${response.status}).`,
      );
    }

    const result = await response.json() as {
      documents?: Array<{
        name?: string;
        fields?: Record<string, FirestoreValue>;
      }>;
      nextPageToken?: string;
    };

    for (const document of result.documents ?? []) {
      const fields = Object.fromEntries(
        Object.entries(document.fields ?? {}).map(([key, value]) => [
          key,
          dariValue(value),
        ]),
      );
      const id = document.name?.split("/").pop();
      documents.push(id ? { id, ...fields } : fields);
    }

    pageToken = result.nextPageToken;
  } while (pageToken);

  return documents;
}

export async function buatDokumenBaru(
  path: string,
  data: Record<string, unknown>,
): Promise<boolean> {
  const { projectId } = getConfig();
  const accessToken = await aksesTokenFirebase();
  const documentName =
    `projects/${projectId}/databases/(default)/documents/${path}`;

  const fields = Object.fromEntries(
    Object.entries(data)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, keValue(value)]),
  );

  const response = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      writes: [
        {
          update: { name: documentName, fields },
          currentDocument: { exists: false },
        },
      ],
    }),
  });

  if (response.ok) return true;

  let result: { error?: { status?: string } } = {};
  try {
    result = await response.json();
  } catch {
    // Respons error bisa saja bukan JSON.
  }

  if (
    response.status === 409 ||
    result.error?.status === "ALREADY_EXISTS" ||
    (response.status === 400 &&
      result.error?.status === "FAILED_PRECONDITION")
  ) {
    return false;
  }

  throw new BackendError(
    502,
    `Penulisan Firestore gagal (${response.status}).`,
  );
}

export async function kirimFcm(
  tokenFcm: string,
  judul: string,
  isi: string,
  data: Record<string, string>,
): Promise<void> {
  const { projectId } = getConfig();
  const accessToken = await aksesTokenFirebase();

  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; UTF-8",
      },
      body: JSON.stringify({
        message: {
          token: tokenFcm,
          notification: { title: judul, body: isi },
          data,
        },
      }),
    },
  );

  if (!response.ok) {
    throw new BackendError(502, `Pengiriman FCM gagal (${response.status}).`);
  }
}

export function json(
  body: unknown,
  status = 200,
): Response {
  return Response.json(body, {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
