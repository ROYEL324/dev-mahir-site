/**
 * Security Rule Verification Matrix for DEVELOPER MAHIR
 * Verifies the "Dirty Dozen" adversarial payloads defined in security_spec.md
 * against the Eight Pillars in firestore.rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcingRule: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow field injection on /users/{uid}',
    targetPath: '/users/attackerUid',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'isValidUserProfile -> data.keys().hasOnly([...])',
  },
  {
    id: 2,
    name: 'Unverified admin email spoof on /products/{id}',
    targetPath: '/products/prod_1',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'isAdmin() -> isVerifiedUser() && email_verified == true',
  },
  {
    id: 3,
    name: 'Cross-user PII read on /users/{victim}/private/info',
    targetPath: '/users/victimUid/private/info',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'isOwner(userId) || isAdmin()',
  },
  {
    id: 4,
    name: 'Non-admin list query on /users',
    targetPath: '/users',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'allow list: if isAdmin()',
  },
  {
    id: 5,
    name: 'Privilege escalation into /admins/{uid}',
    targetPath: '/admins/attackerUid',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'allow create: if isAdmin()',
  },
  {
    id: 6,
    name: 'Oversized 2KB document ID poisoning',
    targetPath: '/reviews/oversized',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'isValidId(id) -> id.size() <= 128',
  },
  {
    id: 7,
    name: 'Backdated timestamp forgery on create',
    targetPath: '/reviews/rev_1',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'incoming().createdAt == request.time',
  },
  {
    id: 8,
    name: 'Non-admin price tampering on /products/{id}',
    targetPath: '/products/prod_1',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'allow update: if isAdmin()',
  },
  {
    id: 9,
    name: 'Review userId spoofing',
    targetPath: '/reviews/rev_spoof',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'isValidReview -> data.userId == request.auth.uid',
  },
  {
    id: 10,
    name: 'Out-of-bounds rating / comment value poisoning',
    targetPath: '/reviews/rev_1',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'isValidReview -> rating >= 1 && rating <= 5 && comment.size() <= 800',
  },
  {
    id: 11,
    name: 'Notification message tampering by recipient',
    targetPath: '/notifications/notif_1',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: "affectedKeys().hasOnly(['isRead'])",
  },
  {
    id: 12,
    name: 'Unbounded galleryImages array injection',
    targetPath: '/products/prod_1',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'isValidProduct -> data.galleryImages.size() <= 8',
  },
];
