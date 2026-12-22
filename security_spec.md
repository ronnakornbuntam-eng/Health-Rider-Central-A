# Security Specification — Health Rider WebApp (RBAC)

## 1. Data Invariants
1. **Verified Super Admin Bootstrap + Active RBAC Accounts**:
   - Every access to `/users/{userId}`, `/activity_logs/{logId}`, `/quotations/{quotationId}`, and `/hospitals/{hospitalId}` requires `request.auth != null`.
   - Bootstrapped Super Admin (`ronnakorn2558@gmail.com` or `ronnakornbuntam@gmail.com`) requires `request.auth.token.email_verified == true` to prevent email-spoofing attacks.
   - Standard employee accounts created by Super Admin require a `/users/{request.auth.uid}` document with `status == 'active'`. Suspended (`status == 'inactive'`) accounts are denied all reads/writes immediately at the Firestore Security Rules layer.
2. **Role & Region Isolation**:
   - `super_admin`: full access across all 4 teams (`central`, `north`, `isan`, `south`) and all 6 Thai hospital regions.
   - `regional_admin`: read/create/update/delete hospitals & manage regional data ONLY within their assigned region (`central` -> ภาคกลาง/ตะวันออก/ตะวันตก, `north` -> ภาคเหนือ, `isan` -> ภาคตะวันออกเฉียงเหนือ, `south` -> ภาคใต้). Cannot manage users or assign `super_admin`.
   - `regional_user`: read/create/update hospitals & quotations within their assigned region. Cannot delete critical records or manage users.
   - `viewer`: read-only (`get`, `list`) within their assigned region. Cannot create, update, or delete any domain record.
3. **Zero Privilege Escalation**:
   - Non-`super_admin` users CANNOT create `/users/{uid}` documents, CANNOT change their own `role`, `region`, or `status`, and can only update `lastLoginAt` & `updatedAt` on their own active profile.
4. **Immutable Audit Trail**:
   - `/activity_logs/{logId}` is append-only (`allow update, delete: if false;`). Users may only create logs with `userId == request.auth.uid` and `timestamp == request.time`. Only `super_admin` can view all regions; regional roles can only read/list logs in their assigned region.
5. **No Shadow Fields, Bounded Arrays, Strict Timestamps**:
   - All collections enforce `isValidId()`, `hasAll`, `hasOnly`, `affectedKeys().hasOnly(...)`, `.size()` string limits, bounded arrays (allowing empty arrays cleanly), and `request.time` server timestamp equality.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/{uid}`, `/activity_logs/{id}`, `/hospitals/{id}`, or `/quotations/{id}`.
2. Unverified Email/Password account using `ronnakorn2558@gmail.com` (`email_verified: false`) trying to gain Super Admin access.
3. Suspended user (`status: 'inactive'`) attempting to read/list `/hospitals` or update a record.
4. `regional_user` or `viewer` attempting to update their own `/users/{uid}` to `role: 'super_admin'` or `status: 'active'`.
5. `regional_admin` attempting to create or modify another user in `/users/{otherUid}`.
6. `north` team user attempting to `get` or `update` a hospital with `region: 'ภาคใต้'`.
7. `viewer` attempting to `create`, `update`, or `delete` `/hospitals/{id}` or `/quotations/{id}`.
8. `regional_user` attempting to `delete` `/hospitals/{id}`.
9. Any user attempting to spoof `userId` in `/activity_logs/{logId}` or modify/delete an existing log entry.
10. Shadow field injection (`{ ..., isAdmin: true, password: 'secret' }`) on `/users/{uid}`, `/hospitals/{id}`, or `/activity_logs/{id}`.
11. Client-forged `createdAt`, `updatedAt`, or `timestamp` not equal to `request.time`.
12. Regional staff attempting to approve a quotation (`status: 'approved'`) or edit an already approved quotation.

## 3. First-Time Registration Invariants (`/registration_requests/{requestId}`)
- `requestId` MUST equal `request.auth.uid` (prevents duplicate submissions per Firebase Auth account).
- On `create`: `status == 'pending'`, `role == null`, `approvedRegion == null`, `rejectionReason == null`, `reviewedAt == null`, `reviewedBy == null`, `createdAt == request.time`. Email MUST match `request.auth.token.email`.
- On `update`: **ONLY** `isSuperAdmin()` may approve/reject/change region/assign role. Applicants CANNOT modify their own request after submission.
- Pending/Rejected applicants have NO `users/{uid}` active profile, so Firestore rules block every read/write on `/hospitals`, `/quotations`, and `/activity_logs`.
- Passwords are NEVER stored in Firestore.
