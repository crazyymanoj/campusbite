export type UserRole = 'student' | 'vendor' | 'admin';

export type VendorAccountStatus =
  | 'none'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended';

export type VendorApplicationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended';

export type QueueCondition = 'low' | 'moderate' | 'high' | 'critical';

export type BreakFitStatus = 'fits' | 'tight' | 'not_recommended';

export type MatchFilter =
  | 'best_match'
  | 'lowest_price'
  | 'fastest_prep'
  | 'nearest'
  | 'least_crowded';

export type OrderStatus =
  | 'Pending Vendor Confirmation'
  | 'Vendor Confirmed'
  | 'Preparing'
  | 'Ready for Pickup'
  | 'Collected'
  | 'Rejected';

export type PaymentMethod = 'pay_at_pickup' | 'demo_upi';

export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export interface CampusLocation {
  id: string;
  name: string;
  zone: string;
  coordinates: LatLngLiteral;
  searchQuery: string;
}

export interface LocationDistance {
  distanceMeters: number;
  walkingMinutes: number;
}

export interface MenuItem {
  id: string;
  outletId: string;
  name: string;
  category: 'Snacks' | 'Meals' | 'Beverages' | 'Quick Noodles';
  description: string;
  priceInr: number;
  prepMinutes: number;
  image: string;
  available: boolean;
  estimatedStock: number;
  isSignature?: boolean;
}

export interface PickupSlot {
  id: string;
  label: string;
  offsetMinutes: number;
  enabledByVendor: boolean;
}

export interface Outlet {
  id: string;
  name: string;
  cuisineSummary: string;
  zoneLabel: string;
  coordinates: LatLngLiteral;
  image: string;
  priceRangeLabel: string;
  basePrepMinutes: number;
  collectionBufferMinutes: number;
  maxCapacityPerHour: number;
  offlineWalkInWorkload: number;
  manualPrepOverrideMinutes: number | null;
  pausedNewOrders: boolean;
  operatingHours: string;
  distancesByLocation: Record<string, LocationDistance>;
  pickupSlots: PickupSlot[];
  lastWalkInUpdatedAt: string;
}

export interface CapacitySummary {
  maxCapacityPerHour: number;
  onlineWorkload: number;
  offlineWalkInWorkload: number;
  totalWorkload: number;
  remainingCapacity: number;
  safeOnlineOrdersRemaining: number;
  utilizationPercent: number;
  queueCondition: QueueCondition;
  queueLabel: string;
  estimatedWaitMinutes: number;
  isHighDemand: boolean;
  isAtCapacity: boolean;
  acceptingOrders: boolean;
}

export interface BreakEvaluation {
  outlet: Outlet;
  capacity: CapacitySummary;
  distanceMeters: number;
  walkingMinutes: number;
  prepWaitMinutes: number;
  collectionBufferMinutes: number;
  totalEstimatedMinutes: number;
  marginMinutes: number;
  fitStatus: BreakFitStatus;
  fitLabel: string;
  reason: string;
  minAvailablePrice: number;
  availableItemsCount: number;
}

export interface CartItem {
  menuItemId: string;
  name: string;
  priceInr: number;
  prepMinutes: number;
  quantity: number;
  image: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  quantity: number;
  priceInr: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  outletId: string;
  outletName: string;
  studentUid?: string;
  studentName: string;
  studentPhone?: string;
  studentRegNo?: string;
  items: OrderItem[];
  totalAmountInr: number;
  requestedPickupSlot: string;
  estimatedPickupMinutes: number;
  estimatedPickupLabel: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  vendorNote?: string;
  delayReason?: string;
  delayedByMinutes?: number;
  suggestedAlternateSlot?: string;
}

export interface VendorApplication {
  id: string;
  applicantUid: string;
  applicantName: string;
  contactNumber: string;
  outletName: string;
  outletLocation: string;
  businessDetails: string;
  status: VendorApplicationStatus;
  assignedOutletId: string;
  reviewNote?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DemoAccountPreset {
  accountId: string;
  label: string;
  badgeLabel: string;
  name: string;
  phone: string;
  studentRegNo?: string;
  role: UserRole;
  vendorStatus: VendorAccountStatus;
  vendorOutletId: string;
  vendorApplicationId?: string;
  description: string;
}

export interface UserSession {
  accountId: string;
  name: string;
  phone: string;
  studentRegNo: string;
  role: UserRole;
  locationId: string;
  breakMinutes: number;
  vendorStatus: VendorAccountStatus;
  vendorOutletId: string;
  vendorApplicationId?: string;
}

export type StudentTab = 'home' | 'explore' | 'orders' | 'profile';
export type VendorTab = 'dashboard' | 'orders' | 'rush' | 'menu' | 'settings';
export type AdminTab = 'applications' | 'vendors' | 'orders';
