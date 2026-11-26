import type {
  UserRole,
  VendorAccountStatus,
  VendorApplication,
} from '../types/campus';

export interface AuthzActor {
  role: UserRole;
  vendorStatus: VendorAccountStatus;
  vendorOutletId: string;
}

export interface AuthzDecision {
  allowed: boolean;
  reason?: string;
}

export interface VendorApplicationInput {
  id?: string;
  applicantUid: string;
  applicantName: string;
  contactNumber: string;
  outletName: string;
  outletLocation: string;
  businessDetails: string;
  timestampLabel?: string;
}

export function getVendorAccountStatusLabel(
  status: VendorAccountStatus
): string {
  switch (status) {
    case 'pending':
      return 'Pending Verification';
    case 'approved':
      return 'Verified';
    case 'rejected':
      return 'Rejected';
    case 'suspended':
      return 'Suspended';
    default:
      return 'Not Applicable';
  }
}

export function canAccessStudentFeatures(actor: AuthzActor): boolean {
  return actor.role === 'student';
}

export function canAccessVendorWorkspace(actor: AuthzActor): boolean {
  return (
    actor.role === 'vendor' &&
    actor.vendorStatus === 'approved' &&
    Boolean(actor.vendorOutletId) &&
    actor.vendorOutletId !== 'unassigned'
  );
}

export function canManageOutlet(
  actor: AuthzActor,
  targetOutletId: string
): boolean {
  return (
    canAccessVendorWorkspace(actor) &&
    Boolean(targetOutletId) &&
    actor.vendorOutletId === targetOutletId
  );
}

export function canAccessAdminFeatures(actor: AuthzActor): boolean {
  return actor.role === 'admin';
}

export function authorizeOutletAction(
  actor: AuthzActor,
  targetOutletId: string,
  actionLabel = 'modify outlet data'
): AuthzDecision {
  if (actor.role === 'student') {
    return {
      allowed: false,
      reason: `Unauthorized: Student accounts cannot ${actionLabel}.`,
    };
  }
  if (actor.role === 'admin') {
    return {
      allowed: false,
      reason: `Unauthorized: Use vendor workspace or admin approval controls rather than counter operations.`,
    };
  }
  if (actor.vendorStatus !== 'approved') {
    return {
      allowed: false,
      reason: `Unauthorized: Vendor account status is "${getVendorAccountStatusLabel(actor.vendorStatus)}". Only Verified vendors can ${actionLabel}.`,
    };
  }
  if (!actor.vendorOutletId || actor.vendorOutletId === 'unassigned') {
    return {
      allowed: false,
      reason: `Unauthorized: No verified outlet ID is assigned to this vendor account.`,
    };
  }
  if (actor.vendorOutletId !== targetOutletId) {
    return {
      allowed: false,
      reason: `Unauthorized: Vendors can only ${actionLabel} for their own assigned outlet (${actor.vendorOutletId}).`,
    };
  }
  return { allowed: true };
}

export function authorizeAdminAction(
  actor: AuthzActor,
  actionLabel = 'perform admin actions'
): AuthzDecision {
  if (actor.role !== 'admin') {
    return {
      allowed: false,
      reason: `Unauthorized: Administrator privileges are required to ${actionLabel}.`,
    };
  }
  return { allowed: true };
}

export function isOutletAssignedToAnotherApprovedVendor(
  outletId: string,
  applications: VendorApplication[],
  excludeApplicationId?: string
): VendorApplication | undefined {
  if (!outletId || outletId === 'unassigned') return undefined;
  return applications.find(
    (app) =>
      app.id !== excludeApplicationId &&
      app.status === 'approved' &&
      app.assignedOutletId === outletId
  );
}

export function generateUniqueOutletId(
  outletName: string,
  existingOutletIds: string[]
): string {
  const slugBase = outletName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const prefix = `outlet-${slugBase || 'stall'}`;
  const used = new Set(existingOutletIds);
  if (!used.has(prefix)) return prefix;

  let suffix = 2;
  while (used.has(`${prefix}-${suffix}`)) {
    suffix += 1;
  }
  return `${prefix}-${suffix}`;
}

export function normalizeContactPhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-()]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return `+${digits}`;
  }
  return cleaned;
}

export function isValidContactPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function formatTelHref(phone?: string): string | null {
  if (!phone) return null;
  const normalized = normalizeContactPhone(phone);
  const digits = normalized.replace(/\D/g, '');
  if (digits.length < 7) return null;
  return `tel:${normalized.startsWith('+') ? normalized : `+${digits}`}`;
}

export function validateStudentRegistration(input: {
  name: string;
  phone: string;
}): { ok: boolean; error?: string; normalizedPhone: string } {
  const cleanName = input.name.trim();
  if (cleanName.length < 2) {
    return {
      ok: false,
      error: 'Enter the student full name (at least 2 characters).',
      normalizedPhone: '',
    };
  }
  if (!isValidContactPhone(input.phone)) {
    return {
      ok: false,
      error: 'Enter a valid 10-digit student contact number so vendors can call if needed.',
      normalizedPhone: '',
    };
  }
  return {
    ok: true,
    normalizedPhone: normalizeContactPhone(input.phone),
  };
}

export function validateVendorApplicationInput(input: {
  applicantName: string;
  contactNumber: string;
  outletName: string;
  outletLocation: string;
  businessDetails: string;
}): { ok: boolean; error?: string } {
  if (input.applicantName.trim().length < 2) {
    return { ok: false, error: 'Enter applicant full name.' };
  }
  if (!isValidContactPhone(input.contactNumber)) {
    return { ok: false, error: 'Enter a valid 10-digit contact number.' };
  }
  if (input.outletName.trim().length < 2) {
    return { ok: false, error: 'Enter the proposed outlet name.' };
  }
  if (input.outletLocation.trim().length < 2) {
    return { ok: false, error: 'Enter the campus outlet location.' };
  }
  if (input.businessDetails.trim().length < 5) {
    return {
      ok: false,
      error: 'Provide brief business details (cuisine, stall info, or capacity).',
    };
  }
  return { ok: true };
}

export function createPendingVendorApplication(
  input: VendorApplicationInput
): VendorApplication {
  const ts = input.timestampLabel || new Date().toISOString().slice(0, 50);
  const id = input.id || `app-${Date.now()}`;
  return {
    id,
    applicantUid: input.applicantUid,
    applicantName: input.applicantName.trim().slice(0, 80),
    contactNumber: normalizeContactPhone(input.contactNumber).slice(0, 24),
    outletName: input.outletName.trim().slice(0, 100),
    outletLocation: input.outletLocation.trim().slice(0, 120),
    businessDetails: input.businessDetails.trim().slice(0, 400),
    // New vendor applications MUST always start as PENDING & unassigned
    status: 'pending',
    assignedOutletId: 'unassigned',
    createdAt: ts,
    updatedAt: ts,
  };
}
