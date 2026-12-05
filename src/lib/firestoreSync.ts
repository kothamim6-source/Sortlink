import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { LinkProCustomDomain, LinkProLink } from '../linkpro/types';
import { auth, db } from './firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || `doc_${Date.now()}`;
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, maxLen);
}

function clampNonEmpty(val: unknown, maxLen: number, fallback: string): string {
  const s = clampString(val, maxLen, fallback);
  return s.length > 0 ? s : fallback.slice(0, maxLen);
}

function buildLinkPayloadFields(link: LinkProLink) {
  const rawPool =
    Array.isArray(link.urlPool) && link.urlPool.length > 0
      ? link.urlPool
      : [link.destinationUrl || 'https://example.com'];
  const boundedPool = rawPool
    .map((u) => clampString(u, 2048))
    .filter(Boolean)
    .slice(0, 100);
  if (!boundedPool.length) {
    boundedPool.push('https://example.com');
  }

  return {
    shortKey: clampNonEmpty(link.shortKey, 64, 'link'),
    shortUrl: clampNonEmpty(link.shortUrl, 512, 'https://search.app/?link='),
    destinationUrl: clampNonEmpty(link.destinationUrl, 2048, boundedPool[0]),
    customDomain: clampString(link.customDomain || '', 253),
    campaignTag: clampString(link.campaignTag || 'general', 80),
    note: clampString(link.note || '', 200),
    routeMode:
      link.routeMode === 'live_redirect_tag'
        ? ('live_redirect_tag' as const)
        : ('live_redirect' as const),
    rotateItem: link.rotateItem !== false,
    urlPool: boundedPool,
    clicks: Math.max(0, Math.round(Number(link.clicks) || 0)),
  };
}

export async function ensureUserCloudProfile(
  firebaseUser: User,
  linkProEmail: string
): Promise<void> {
  if (!firebaseUser.emailVerified) {
    throw new Error('Google account email must be verified to use Cloud Sync.');
  }
  const uid = sanitizeDocId(firebaseUser.uid);
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const email = clampNonEmpty(firebaseUser.email, 160, linkProEmail || 'user@linkpro.local');
  const displayName = clampNonEmpty(firebaseUser.displayName, 120, 'LinkPro User');
  const lpEmail = clampNonEmpty(linkProEmail, 160, email);

  let existsSnap = false;
  try {
    const snap = await getDoc(userRef);
    existsSnap = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  try {
    if (existsSnap) {
      await updateDoc(userRef, {
        email,
        displayName,
        linkProEmail: lpEmail,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid,
        email,
        displayName,
        linkProEmail: lpEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existsSnap ? OperationType.UPDATE : OperationType.CREATE, userPath);
  }
}

export async function syncLinkToFirestore(firebaseUser: User, link: LinkProLink): Promise<void> {
  if (!firebaseUser.emailVerified) return;
  const uid = sanitizeDocId(firebaseUser.uid);
  const linkId = sanitizeDocId(link.id);
  const linkPath = `users/${uid}/links/${linkId}`;
  const linkRef = doc(db, 'users', uid, 'links', linkId);
  const fields = buildLinkPayloadFields(link);

  let existsSnap = false;
  try {
    const snap = await getDoc(linkRef);
    existsSnap = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, linkPath);
  }

  try {
    if (existsSnap) {
      await updateDoc(linkRef, {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(linkRef, {
        id: linkId,
        ownerUid: uid,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existsSnap ? OperationType.UPDATE : OperationType.CREATE, linkPath);
  }
}

export async function deleteLinkFromFirestore(firebaseUser: User, linkIdRaw: string): Promise<void> {
  if (!firebaseUser.emailVerified) return;
  const uid = sanitizeDocId(firebaseUser.uid);
  const linkId = sanitizeDocId(linkIdRaw);
  const linkPath = `users/${uid}/links/${linkId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'links', linkId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, linkPath);
  }
}

export async function syncDomainToFirestore(
  firebaseUser: User,
  domainItem: LinkProCustomDomain
): Promise<void> {
  if (!firebaseUser.emailVerified) return;
  const uid = sanitizeDocId(firebaseUser.uid);
  const domainId = sanitizeDocId(domainItem.id);
  const domainPath = `users/${uid}/domains/${domainId}`;
  const domainRef = doc(db, 'users', uid, 'domains', domainId);
  const dnsStatus =
    domainItem.dnsStatus === 'verified' || domainItem.dnsStatus === 'error'
      ? domainItem.dnsStatus
      : 'pending';

  let existsSnap = false;
  try {
    const snap = await getDoc(domainRef);
    existsSnap = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, domainPath);
  }

  try {
    if (existsSnap) {
      await updateDoc(domainRef, {
        domain: clampNonEmpty(domainItem.domain, 253, 'example.com'),
        isDefault: Boolean(domainItem.isDefault),
        dnsStatus,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(domainRef, {
        id: domainId,
        ownerUid: uid,
        domain: clampNonEmpty(domainItem.domain, 253, 'example.com'),
        isDefault: Boolean(domainItem.isDefault),
        dnsStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      existsSnap ? OperationType.UPDATE : OperationType.CREATE,
      domainPath
    );
  }
}

export async function deleteDomainFromFirestore(
  firebaseUser: User,
  domainIdRaw: string
): Promise<void> {
  if (!firebaseUser.emailVerified) return;
  const uid = sanitizeDocId(firebaseUser.uid);
  const domainId = sanitizeDocId(domainIdRaw);
  const domainPath = `users/${uid}/domains/${domainId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'domains', domainId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, domainPath);
  }
}

export async function syncWorkspaceBatchToFirestore(
  firebaseUser: User,
  linkProEmail: string,
  links: LinkProLink[],
  domains: LinkProCustomDomain[]
): Promise<{ syncedLinks: number; syncedDomains: number }> {
  await ensureUserCloudProfile(firebaseUser, linkProEmail);
  const uid = sanitizeDocId(firebaseUser.uid);

  const boundedLinks = links.slice(0, 60);
  const boundedDomains = domains.slice(0, 30);

  let existingLinkIds = new Set<string>();
  let existingDomainIds = new Set<string>();
  try {
    const [linksSnap, domainsSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'users', uid, 'links'), where('ownerUid', '==', uid), limit(100))
      ),
      getDocs(
        query(collection(db, 'users', uid, 'domains'), where('ownerUid', '==', uid), limit(50))
      ),
    ]);
    existingLinkIds = new Set(linksSnap.docs.map((d) => d.id));
    existingDomainIds = new Set(domainsSnap.docs.map((d) => d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/links`);
  }

  const batch = writeBatch(db);
  for (const link of boundedLinks) {
    const linkId = sanitizeDocId(link.id);
    const linkRef = doc(db, 'users', uid, 'links', linkId);
    const fields = buildLinkPayloadFields(link);
    if (existingLinkIds.has(linkId)) {
      batch.update(linkRef, {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(linkRef, {
        id: linkId,
        ownerUid: uid,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  for (const dom of boundedDomains) {
    const domId = sanitizeDocId(dom.id);
    const domRef = doc(db, 'users', uid, 'domains', domId);
    const dnsStatus =
      dom.dnsStatus === 'verified' || dom.dnsStatus === 'error' ? dom.dnsStatus : 'pending';
    if (existingDomainIds.has(domId)) {
      batch.update(domRef, {
        domain: clampNonEmpty(dom.domain, 253, 'example.com'),
        isDefault: Boolean(dom.isDefault),
        dnsStatus,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(domRef, {
        id: domId,
        ownerUid: uid,
        domain: clampNonEmpty(dom.domain, 253, 'example.com'),
        isDefault: Boolean(dom.isDefault),
        dnsStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  return {
    syncedLinks: boundedLinks.length,
    syncedDomains: boundedDomains.length,
  };
}

export interface FirestoreRestoredLink {
  id: string;
  shortKey: string;
  destinationUrl: string;
  customDomain: string;
  campaignTag: string;
  note: string;
  routeMode: 'live_redirect' | 'live_redirect_tag';
  rotateItem: boolean;
  urlPool: string[];
}

export async function loadCloudBackupFromFirestore(firebaseUser: User): Promise<{
  links: FirestoreRestoredLink[];
  domains: string[];
}> {
  if (!firebaseUser.emailVerified) {
    return { links: [], domains: [] };
  }
  const uid = sanitizeDocId(firebaseUser.uid);

  let links: FirestoreRestoredLink[] = [];
  let domains: string[] = [];

  try {
    const linksSnap = await getDocs(
      query(collection(db, 'users', uid, 'links'), where('ownerUid', '==', uid), limit(100))
    );
    links = linksSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        shortKey: String(data.shortKey || ''),
        destinationUrl: String(data.destinationUrl || ''),
        customDomain: String(data.customDomain || ''),
        campaignTag: String(data.campaignTag || 'general'),
        note: String(data.note || ''),
        routeMode:
          data.routeMode === 'live_redirect_tag' ? 'live_redirect_tag' : 'live_redirect',
        rotateItem: data.rotateItem !== false,
        urlPool: Array.isArray(data.urlPool) ? data.urlPool.map(String) : [],
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/links`);
  }

  try {
    const domainsSnap = await getDocs(
      query(collection(db, 'users', uid, 'domains'), where('ownerUid', '==', uid), limit(50))
    );
    domains = domainsSnap.docs
      .map((d) => String(d.data().domain || ''))
      .filter(Boolean);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/domains`);
  }

  return { links, domains };
}
