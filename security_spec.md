# Security Specification — Health Rider Center

## 1. Data Invariants
1. **Gmail-Only Verified Access**: Every read/write on `/users/{userId}`, `/quotations/{quotationId}`, and `/hospitals/{hospitalId}` requires `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.token.email` matching `@gmail.com` (case-insensitive).
2. **Owner & Admin Isolation (PII Protection)**: Only the document owner (`userId == request.auth.uid` / `createdByUid == request.auth.uid` / `ownerUid == request.auth.uid`) or a verified Central Admin (`isAdmin()`) may read, list, update, or delete records.
3. **Immutable Identity & Timestamps**: `uid`, `email`, `createdByUid`, `createdByEmail`, `ownerUid`, `ownerEmail`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Central-Only Quotation Approval**: Non-admin users MUST create quotations with `status == 'pending_approval'` and CANNOT transition `status` to `'approved'` or `'revision_requested'`. Once a quotation is `'approved'`, non-admin owners are locked from modifying it.
5. **No Shadow Fields & Bounded Arrays**: Strict `hasAll`, `hasOnly`, `affectedKeys().hasOnly(...)`, `.size()` string limits, and bounded list `.size()` + element type guards prevent shadow field injection and resource exhaustion across all collections.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/uid123`, `/quotations/qt123`, or `/hospitals/hosp123`.
2. Non-Gmail user (`user@company.com`) attempting to create `/users/uid123`, `/quotations/qt123`, or `/hospitals/hosp123`.
3. Unverified Gmail user (`email_verified: false`) attempting any write.
4. Spoofed `uid`, `createdByUid`, or `ownerUid` on create.
5. Regional AM attempting to create `/quotations/qt123` directly with `status: 'approved'`.
6. Regional AM attempting to update `/quotations/qt123` to `status: 'approved'` or modify `centralApproverName`.
7. Regional AM attempting to edit an already `'approved'` quotation.
8. Shadow field injection (`{ ..., isAdmin: true }`) during create or update on any collection including `/hospitals`.
9. Invalid `regionScope` or `region` outside Thai region allowlist.
10. Client-forged `createdAt` or `updatedAt` not equal to `request.time`.
11. Cross-user PII read (`get /users/otherUid`, `get /quotations/otherQt`, or `get /hospitals/otherHosp`) by a non-admin user.
12. Unbounded `list /users`, `list /quotations`, or `list /hospitals` by a non-admin user without an owner filter, or deleting `/hospitals/{hospitalId}` by a non-owner/non-admin.
