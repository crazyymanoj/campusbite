# CampusBite Firestore Security Specification

## Core Security Invariants
1. **Default Deny**: All unmatched Firestore paths deny read and write access.
2. **Authentication Required**: Every collection (`users`, `vendorApplications`, `outlets`, `menuItems`, `orders`) requires `request.auth != null`.
3. **Privilege Escalation Guard on `/users/{userId}`**:
   - Users can read/create/update their own `/users/{userId}` profile, EXCEPT non-admins cannot set `role == 'admin'`, `vendorStatus == 'approved'`, or assign an active `vendorOutletId` (new vendor registrations start with `vendorStatus == 'pending'` and `vendorOutletId == 'unassigned'`).
   - Only admins can promote a vendor to `vendorStatus == 'approved'` or `'suspended'`/`'rejected'`, or change `vendorOutletId`.
4. **Vendor Application Workflow (`/vendorApplications/{applicationId}`)**:
   - Any authenticated user can create an application only with `applicantUid == request.auth.uid`, `status == 'pending'`, and `assignedOutletId == 'unassigned'`.
   - Only the owning applicant or an admin can read an application (isolating contact phone PII).
   - Only admins can approve, reject, suspend, or assign a unique `assignedOutletId`.
5. **Approved & Outlet-Scoped Vendor Access**:
   - `isApprovedVendorForOutlet(outletId)` requires `users/{uid}` to have `role == 'vendor'`, `vendorStatus == 'approved'`, and `vendorOutletId == outletId`.
   - Approved vendors can ONLY mutate their own outlet's `/outlets/{outletId}`, `/menuItems/{itemId}`, and `/orders/{orderId}`.
   - Students, pending vendors, rejected vendors, and suspended vendors are denied all outlet, menu, capacity, pickup slot, and order-status writes.
6. **Order Integrity & Contact Privacy**:
   - Students create orders only with `studentUid == request.auth.uid` and initial `status == 'Pending Vendor Confirmation'`.
   - Reading orders is scoped to the owning student (`studentUid == request.auth.uid`), the approved vendor for `resource.data.outletId`, or an admin.

## Dirty Dozen Verification Cases
1. Unauthenticated read/write on any collection -> `PERMISSION_DENIED`.
2. Student self-updating `/users/{uid}` to `role: 'admin'` -> `PERMISSION_DENIED`.
3. Student or pending vendor self-updating `/users/{uid}` to `vendorStatus: 'approved'` or `vendorOutletId: 'outlet-snacks'` -> `PERMISSION_DENIED`.
4. Applicant submitting `/vendorApplications/{id}` with pre-set `status: 'approved'` -> `PERMISSION_DENIED`.
5. User A reading User B's `/vendorApplications/{id}` (PII leak of contact number) -> `PERMISSION_DENIED`.
6. Non-admin approving or rejecting `/vendorApplications/{id}` -> `PERMISSION_DENIED`.
7. Pending / rejected / suspended vendor mutating `/outlets/outlet-snacks` capacity or pickup slots -> `PERMISSION_DENIED`.
8. Approved vendor for `outlet-snacks` attempting to modify `/outlets/outlet-juice` -> `PERMISSION_DENIED`.
9. Approved vendor for `outlet-snacks` attempting to create/edit menu item with `outletId: 'outlet-juice'` -> `PERMISSION_DENIED`.
10. Approved vendor for `outlet-snacks` attempting to accept/reject order belonging to `outlet-juice` -> `PERMISSION_DENIED`.
11. Student forging an order with `studentUid != request.auth.uid` or pre-set `status: 'Vendor Confirmed'` -> `PERMISSION_DENIED`.
12. Ghost-field shadow update (e.g., `isAdmin: true`) on `/users/*` or `/orders/*` -> `PERMISSION_DENIED`.
