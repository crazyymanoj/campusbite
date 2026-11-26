import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authorizeAdminAction,
  authorizeOutletAction,
  canAccessAdminFeatures,
  canAccessStudentFeatures,
  canAccessVendorWorkspace,
  canManageOutlet,
  createPendingVendorApplication,
  formatTelHref,
  generateUniqueOutletId,
  getVendorAccountStatusLabel,
  isOutletAssignedToAnotherApprovedVendor,
  validateStudentRegistration,
  validateVendorApplicationInput,
} from './authz';
import type { VendorApplication } from '../types/campus';

test('students cannot access vendor or admin management features', () => {
  const student = {
    role: 'student' as const,
    vendorStatus: 'none' as const,
    vendorOutletId: 'unassigned',
  };

  assert.equal(canAccessStudentFeatures(student), true);
  assert.equal(canAccessVendorWorkspace(student), false);
  assert.equal(canAccessAdminFeatures(student), false);
  assert.equal(canManageOutlet(student, 'outlet-snacks'), false);
  assert.equal(
    authorizeOutletAction(student, 'outlet-snacks', 'update capacity').allowed,
    false
  );
  assert.equal(authorizeAdminAction(student, 'approve vendors').allowed, false);
});

test('pending, rejected, and suspended vendors are denied outlet access', () => {
  for (const status of ['pending', 'rejected', 'suspended'] as const) {
    const vendor = {
      role: 'vendor' as const,
      vendorStatus: status,
      vendorOutletId: status === 'pending' ? 'unassigned' : 'outlet-snacks',
    };
    assert.equal(canAccessVendorWorkspace(vendor), false);
    assert.equal(canManageOutlet(vendor, 'outlet-snacks'), false);
    const decision = authorizeOutletAction(vendor, 'outlet-snacks', 'edit menu');
    assert.equal(decision.allowed, false);
    assert.ok(decision.reason?.includes(getVendorAccountStatusLabel(status)));
  }
});

test('approved vendor can manage only their own assigned unique outlet ID', () => {
  const approvedVendor = {
    role: 'vendor' as const,
    vendorStatus: 'approved' as const,
    vendorOutletId: 'outlet-snacks',
  };

  assert.equal(canAccessVendorWorkspace(approvedVendor), true);
  assert.equal(canManageOutlet(approvedVendor, 'outlet-snacks'), true);
  assert.equal(canManageOutlet(approvedVendor, 'outlet-juice'), false);
  assert.equal(
    authorizeOutletAction(approvedVendor, 'outlet-juice', 'update prices').allowed,
    false
  );
});

test('new vendor applications always default to pending status and unassigned outlet', () => {
  const valid = validateVendorApplicationInput({
    applicantName: 'Vikramjit Singh',
    contactNumber: '9876543210',
    outletName: 'Block 34 Wrap Point',
    outletLocation: 'Block 34 Courtyard · LPU',
    businessDetails: 'Fresh paneer wraps and lemonades · 20 orders/hr',
  });
  assert.equal(valid.ok, true);

  const app = createPendingVendorApplication({
    id: 'app-test-1',
    applicantUid: 'uid-test',
    applicantName: 'Vikramjit Singh',
    contactNumber: '9876543210',
    outletName: 'Block 34 Wrap Point',
    outletLocation: 'Block 34 Courtyard · LPU',
    businessDetails: 'Fresh paneer wraps and lemonades · 20 orders/hr',
  });

  assert.equal(app.status, 'pending');
  assert.equal(app.assignedOutletId, 'unassigned');
  assert.equal(app.contactNumber, '+919876543210');
});

test('unique outlet ID enforcement prevents assigning two active approved vendors to the same outlet', () => {
  const apps: VendorApplication[] = [
    {
      id: 'app-1',
      applicantUid: 'u1',
      applicantName: 'Rajesh Verma',
      contactNumber: '+919815422109',
      outletName: 'Chai & Samosa Adda',
      outletLocation: 'UniMall',
      businessDetails: 'Snacks counter',
      status: 'approved',
      assignedOutletId: 'outlet-snacks',
      createdAt: 'today',
      updatedAt: 'today',
    },
    {
      id: 'app-2',
      applicantUid: 'u2',
      applicantName: 'Vikramjit Singh',
      contactNumber: '+919876543211',
      outletName: 'Wrap Point',
      outletLocation: 'Block 34',
      businessDetails: 'Wraps counter',
      status: 'pending',
      assignedOutletId: 'unassigned',
      createdAt: 'today',
      updatedAt: 'today',
    },
  ];

  const conflict = isOutletAssignedToAnotherApprovedVendor(
    'outlet-snacks',
    apps,
    'app-2'
  );
  assert.equal(conflict?.id, 'app-1');

  const noSelfConflict = isOutletAssignedToAnotherApprovedVendor(
    'outlet-snacks',
    apps,
    'app-1'
  );
  assert.equal(noSelfConflict, undefined);

  const slug = generateUniqueOutletId('Chai & Samosa Adda', [
    'outlet-snacks',
    'outlet-chai-samosa-adda',
  ]);
  assert.equal(slug, 'outlet-chai-samosa-adda-2');
});

test('student contact registration validates name and builds tel call link', () => {
  const invalid = validateStudentRegistration({ name: 'A', phone: '123' });
  assert.equal(invalid.ok, false);

  const valid = validateStudentRegistration({
    name: 'Aarav Sharma',
    phone: '98765 43210',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.normalizedPhone, '+919876543210');
  assert.equal(formatTelHref(valid.normalizedPhone), 'tel:+919876543210');
});
