# Security Specification — 19-20 LinkPro Firestore Sync

## 1. Data Invariants
1. Every document in `/users/{userId}` belongs strictly to the verified Google account whose `request.auth.uid == userId`.
2. Every link document in `/users/{userId}/links/{linkId}` must reference an existing or atomically created parent `/users/{userId}` profile (`exists(...) || existsAfter(...)`) and set `ownerUid == request.auth.uid`.
3. Every custom domain document in `/users/{userId}/domains/{domainId}` must belong to the parent user (`ownerUid == request.auth.uid`) and have a valid domain length (`<= 253`).
4. Server timestamps (`createdAt == request.time` on create; `updatedAt == request.time` on update) are strictly enforced; `createdAt` and `ownerUid`/`uid` are immutable after creation.
5. No client may read or list another user's `/users/{userId}` document or subcollections unless verified as Admin (`email_verified == true` and bootstrapped admin email or `/admins/{uid}` marker).

## 2. Adversarial "Dirty Dozen" Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: Read `/users/u1/links/l1` with `auth == null`.
2. **Unverified email write**: Create `/users/u1` with `email_verified: false`.
3. **Cross-user PII read**: User `u2` calls `get` on `/users/u1` (contains email).
4. **Cross-user subcollection list**: User `u2` lists `/users/u1/links`.
5. **Identity spoofing**: User `u2` creates `/users/u1/links/l1` with `ownerUid: "u1"`.
6. **Shadow/Ghost field injection**: User `u1` creates `/users/u1` with extra key `isAdmin: true`.
7. **ID poisoning**: User `u1` creates `/users/u1/links/bad$id/..` or `>128` char ID.
8. **Type / size poisoning**: User `u1` sets `shortKey` to a 5000-char string or non-string.
9. **Empty or oversized `urlPool` array**: User `u1` sets `urlPool: []` or `urlPool: [123]`.
10. **Client-forged timestamp**: User `u1` creates link with `createdAt` in the past instead of `request.time`.
11. **Mutating immutable `createdAt` or `ownerUid`**: User `u1` updates `/users/u1/links/l1` changing `ownerUid` or `createdAt`.
12. **Privilege escalation**: Non-admin user writes to `/admins/u2`.
