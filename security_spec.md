# Vantara ERP — Security Specification

## 1. Data Invariants
1. **Verified Identity**: All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
2. **RBAC Enforcement**: Only `saurav7766894194@gmail.com` (verified) or a user whose server-stored `/users/{uid}` document has `role == 'super_admin'` and `status == 'active'` may approve/reject transactions, manage employees, change company settings, view audit logs, or manage Tally integration.
3. **No Self-Approval / No Role Escalation**: Employees cannot modify their own `role` or `permissions` in `/users/{uid}`. Employees cannot create or update any Sales Bill, Purchase Bill, Money Receipt, or Delivery Challan to `status == 'approved'` or `status == 'rejected'`.
4. **Terminal State Locking**: Once a financial document reaches `approved` or `cancelled`, employees cannot modify or delete it. Only Super Admin may execute controlled updates (e.g., recording paid amount allocations or Tally sync status updates).
5. **Immutable Logs**: `/auditLogs` and `/approvalHistory` are append-only; `update` and `delete` are denied for all client SDK calls.
6. **Temporal & Size Bounds**: Every `createdAt` / `updatedAt` uses `request.time`. Every string field has an explicit `.size()` bound. Every line-item array has a strict upper bound (`<= 50` for bills/challans, `<= 25` for receipt allocations).
7. **PII Isolation**: `/users/{uid}` restricts `get` to owner or Super Admin, and `list` to Super Admin only.
8. **Query-Level Enforcement**: Employee `list` queries on transaction collections evaluate `resource.data.createdBy == request.auth.uid`, blocking unauthorized scraping even if the client is bypassed.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unverified Admin Spoof**: Sign in with email `saurav7766894194@gmail.com`, `email_verified: false` attempting `/settings/default` write -> `PERMISSION_DENIED`.
2. **Role Self-Escalation**: Employee creating `/users/{uid}` with `role: 'super_admin'` -> `PERMISSION_DENIED`.
3. **Self-Approval Attack**: Employee updating `/salesBills/{id}` from `pending_approval` to `approved` -> `PERMISSION_DENIED`.
4. **Post-Approval Tampering**: Employee modifying `grandTotal` of an `approved` `/salesBills/{id}` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: Creating `/customers/{id}` with extra field `isVerified: true` -> `PERMISSION_DENIED`.
6. **Audit Log Deletion**: Calling `delete` on `/auditLogs/{id}` -> `PERMISSION_DENIED`.
7. **Audit Log Spoofing**: Creating `/auditLogs/{id}` with `actorUid` set to another user's UID -> `PERMISSION_DENIED`.
8. **Oversized Document ID**: Writing `/products/{200-char-id}` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating `/salesBills/{id}` with backdated client `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **PII Blanket Read**: Employee calling `list` on `/users` or `get` on another user's `/users/{otherUid}` -> `PERMISSION_DENIED`.
11. **Unscoped List Query**: Employee calling `list` on `/salesBills` without scoping `createdBy == uid` -> `PERMISSION_DENIED`.
12. **Array Overflow**: Creating `/salesBills/{id}` with `items` length `> 50` -> `PERMISSION_DENIED`.
