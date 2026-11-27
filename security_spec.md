# Security Specification — Health Rider Center

## 1. Data Invariants
1. **Gmail-Only Verified Access**: Every read/write on `/users/{userId}` and `/quotations/{quotationId}` requires `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.token.email` matching `@gmail.com` (case-insensitive).
2. **Owner & Admin Isolation (PII Protection)**: Only the document owner (`userId == request.auth.uid` / `createdByUid == request.auth.uid`) or a verified Central Admin (`isAdmin()`) may read or list PII documents.
3. **Immutable Identity & Timestamps**: `uid`, `email`, `createdByUid`, `createdByEmail`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Central-Only Quotation Approval**: Non-admin users MUST create quotations with `status == 'pending_approval'` and CANNOT transition `status` to `'approved'` or `'revision_requested'`. Once a quotation is `'approved'`, non-admin owners are locked from modifying it.
5. **No Shadow Fields**: Strict `hasAll`, `hasOnly`, and `affectedKeys().hasOnly(...)` guards prevent shadow field injection across all collections.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/uid123` or `/quotations/qt123`.
2. Non-Gmail user (`user@company.com`) attempting to create `/users/uid123` or `/quotations/qt123`.
3. Unverified Gmail user (`email_verified: false`) attempting any write.
4. Spoofed `uid` or `createdByUid` on create.
5. Regional AM attempting to create `/quotations/qt123` directly with `status: 'approved'`.
6. Regional AM attempting to update `/quotations/qt123` to `status: 'approved'` or modify `centralApproverName`.
7. Regional AM attempting to edit an already `'approved'` quotation.
8. Shadow field injection (`{ ..., isAdmin: true }`) during create or update.
9. Invalid `regionScope` or `region` outside allowlist.
10. Client-forged `createdAt` or `updatedAt` not equal to `request.time`.
11. Cross-user PII read (`get /users/otherUid` or `get /quotations/otherQt`) by a non-admin user.
12. Unbounded `list /users` or `list /quotations` by a non-admin user without `where` owner filter.
