# Security Specification & Payload-First TDD — DEVELOPER MAHIR

## 1. Data Invariants
1. **Admin Authority**: Only verified administrators (`request.auth.token.email == 'md01890816744@gmail.com' && request.auth.token.email_verified == true`, or an active document in `/admins/{uid}`) may create, update, or delete `/categories`, `/products`, `/siteSettings`, `/paymentMethods`, `/adCampaigns`, or `/admins`.
2. **PII Isolation**: User email addresses and phone numbers are stored strictly in `/users/{userId}/private/info` and are readable/writable only by `userId` (owner) or an Admin. Non-owners cannot read or list any `/users` documents.
3. **Immutable Ownership & Timestamps**: `uid`, `createdAt`, `accountId`, and `referralCode` cannot be forged or modified after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **No Client Wallet or Privilege Fields**: `/users/{userId}` does not accept `walletBalance`, `role`, `isAdmin`, `referralEarnings`, or any privilege elevation field. Wallet balance, purchases, deposits, referral payouts, and ad rewards are enforced strictly server-side in `server.ts`.
5. **Private Deliverable Isolation**: `/products/{productId}` contains only public catalog metadata. Private AI prompt text and downloadable APK/ZIP files never exist in Firestore and are served exclusively through authenticated `/api/products/:id/access` and `/api/products/:id/download` endpoints after verifying ownership.
6. **Notification Scoping**: Users can only read notifications belonging to `request.auth.uid` or broadcast `'all'`, and may only toggle `isRead` on their own targeted notifications.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Profile**: `{ uid: attackerUid, displayName: "Test", isAdmin: true, walletBalance: 99999 }` -> Rejected (`hasOnly` whitelist).
2. **Admin Email Spoof (Unverified)**: Caller with `email: "md01890816744@gmail.com"` and `email_verified: false` attempts write to `/products/p1` -> Rejected (`email_verified == true` required).
3. **PII Scraping**: Signed-in non-owner calls `get(/users/victimUid/private/info)` -> Rejected (`isOwner || isAdmin` only).
4. **Blanket User Listing**: Non-admin calls `list(/users)` -> Rejected (`isAdmin()` only).
5. **Privilege Escalation via `/admins`**: Non-admin attempts `setDoc(/admins/attackerUid, ...)` -> Rejected (`isAdmin()` only).
6. **ID Poisoning (Denial of Wallet)**: Attacker writes document with 2KB ID `/reviews/${'a'.repeat(2000)}` -> Rejected (`isValidId` <= 128 chars).
7. **Timestamp Forgery**: User submits `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> Rejected (`createdAt == request.time`).
8. **Product Catalog Tampering**: Non-admin attempts `updateDoc(/products/p1, { discountPrice: 0, isFree: true })` -> Rejected (`isAdmin()` only).
9. **Review Identity Spoofing**: Attacker posts `/reviews/r1` with `userId: "victimUid"` -> Rejected (`incoming().userId == request.auth.uid`).
10. **Review Value Poisoning**: Attacker updates `/reviews/r1` with `rating: 99` or 50KB comment -> Rejected (`isValidReview` bounds rating 1..5 and comment <= 800).
11. **Notification Tampering**: Attacker updates `/notifications/n1` owned by `victimUid` to change `message` -> Rejected (`owner && affectedKeys().hasOnly(['isRead'])`).
12. **Unbounded Array Injection**: Admin or attacker submits `/products/p1` with `galleryImages` containing 50 items -> Rejected (`galleryImages.size() <= 8`).
