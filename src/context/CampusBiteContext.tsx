import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CAMPUS_LOCATIONS,
  DEFAULT_SESSION,
  DEMO_ACCOUNTS,
  IMAGES,
  INITIAL_MENU_ITEMS,
  INITIAL_ORDERS,
  INITIAL_OUTLETS,
  INITIAL_VENDOR_APPLICATIONS,
  LPU_CAMPUS_CENTER,
} from '../data/seedData';
import {
  appleProvider,
  auth,
  db,
  googleProvider,
  testConnection,
} from '../firebase';
import type {
  AdminTab,
  CartItem,
  LatLngLiteral,
  LocationDistance,
  MenuItem,
  Order,
  OrderStatus,
  Outlet,
  PaymentMethod,
  StudentTab,
  UserRole,
  UserSession,
  VendorApplication,
  VendorApplicationStatus,
  VendorTab,
} from '../types/campus';
import {
  authorizeAdminAction,
  authorizeOutletAction,
  canAccessAdminFeatures,
  canAccessVendorWorkspace,
  createPendingVendorApplication,
  generateUniqueOutletId,
  isOutletAssignedToAnotherApprovedVendor,
  normalizeContactPhone,
  validateStudentRegistration,
  validateVendorApplicationInput,
  type AuthzActor,
} from '../utils/authz';
import {
  canAcceptOrder,
  computeCapacitySummary,
  countActiveOnlineOrders,
} from '../utils/capacityEngine';
import {
  buildReorderCart,
  type FavoriteOrderItemSummary,
  type ReorderBuildResult,
} from '../utils/orderHistory';
import {
  detectStatusChangeToasts,
  type OrderStatusToast,
} from '../utils/orderNotifications';

const STORAGE_KEY = 'campusbite_demo_state_v3';
const LEGACY_STORAGE_KEY_V2 = 'campusbite_demo_state_v2';

interface PersistedState {
  isLoggedIn: boolean;
  session: UserSession;
  outlets: Outlet[];
  menuItems: MenuItem[];
  orders: Order[];
  vendorApplications: VendorApplication[];
}

function hydrateOutlets(rawOutlets: Outlet[]): Outlet[] {
  return rawOutlets.map((o) => {
    const seedMatch = INITIAL_OUTLETS.find((s) => s.id === o.id);
    return {
      ...o,
      coordinates: o.coordinates ?? seedMatch?.coordinates ?? LPU_CAMPUS_CENTER,
      distancesByLocation:
        o.distancesByLocation && o.distancesByLocation['loc-unimall']
          ? o.distancesByLocation
          : seedMatch?.distancesByLocation ?? o.distancesByLocation ?? {},
    };
  });
}

function loadInitialState(): PersistedState {
  const params =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const autostart = params?.get('autostart') === '1';

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedState;
        if (parsed && Array.isArray(parsed.outlets) && Array.isArray(parsed.orders)) {
          const validLoc = CAMPUS_LOCATIONS.some(
            (l) => l.id === parsed.session?.locationId
          );
          const mergedApps =
            Array.isArray(parsed.vendorApplications) &&
            parsed.vendorApplications.length > 0
              ? parsed.vendorApplications
              : INITIAL_VENDOR_APPLICATIONS;
          return {
            ...parsed,
            session: {
              ...DEFAULT_SESSION,
              ...parsed.session,
              locationId: validLoc
                ? parsed.session.locationId
                : DEFAULT_SESSION.locationId,
            },
            outlets: hydrateOutlets(parsed.outlets),
            menuItems: Array.isArray(parsed.menuItems)
              ? parsed.menuItems
              : INITIAL_MENU_ITEMS,
            orders: parsed.orders,
            vendorApplications: mergedApps,
            isLoggedIn: autostart ? true : Boolean(parsed.isLoggedIn),
          };
        }
      }

      const legacyV2Raw = window.localStorage.getItem(LEGACY_STORAGE_KEY_V2);
      if (legacyV2Raw) {
        const legacy = JSON.parse(legacyV2Raw) as Partial<PersistedState>;
        const seedOrderIds = new Set(INITIAL_ORDERS.map((o) => o.id));
        const customOrders = Array.isArray(legacy?.orders)
          ? legacy.orders.filter((o) => !seedOrderIds.has(o.id))
          : [];
        return {
          isLoggedIn: autostart ? true : false,
          session: DEFAULT_SESSION,
          outlets: INITIAL_OUTLETS,
          menuItems: INITIAL_MENU_ITEMS,
          orders: [...customOrders, ...INITIAL_ORDERS],
          vendorApplications: INITIAL_VENDOR_APPLICATIONS,
        };
      }
    } catch {
      // Fallback to fresh seed data
    }
  }

  return {
    isLoggedIn: autostart,
    session: DEFAULT_SESSION,
    outlets: INITIAL_OUTLETS,
    menuItems: INITIAL_MENU_ITEMS,
    orders: INITIAL_ORDERS,
    vendorApplications: INITIAL_VENDOR_APPLICATIONS,
  };
}

interface SubmitOrderPayload {
  outletId: string;
  pickupSlotLabel: string;
  estimatedPickupMinutes: number;
  paymentMethod: PaymentMethod;
  studentPhone?: string;
  studentRegNo?: string;
}

interface AcceptOrderResult {
  ok: boolean;
  reason?: string;
  suggestedSlot?: string;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  assignedOutletId?: string;
  application?: VendorApplication;
}

export interface ReorderBanner {
  type: 'success' | 'error';
  text: string;
}

export interface PendingAuthVerification {
  method: 'google' | 'apple' | 'phone';
  identifier: string;
  displayName: string;
  phoneNumber?: string;
  isDemoPhone?: boolean;
}

export interface VerifiedStudentCompletion {
  role: 'student';
  name: string;
  phone: string;
  studentRegNo?: string;
  locationId?: string;
}

export interface VerifiedVendorCompletion {
  role: 'vendor';
  applicantName: string;
  contactNumber: string;
  outletName: string;
  outletLocation: string;
  businessDetails: string;
}

export type CompleteVerifiedPayload =
  | VerifiedStudentCompletion
  | VerifiedVendorCompletion;

interface CampusBiteContextValue {
  isLoggedIn: boolean;
  authUser: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  authzError: string | null;
  session: UserSession;
  actor: AuthzActor;
  outlets: Outlet[];
  menuItems: MenuItem[];
  orders: Order[];
  vendorApplications: VendorApplication[];
  cart: CartItem[];
  cartOutletId: string | null;
  studentTab: StudentTab;
  vendorTab: VendorTab;
  adminTab: AdminTab;
  selectedOutletId: string | null;
  reorderBanner: ReorderBanner | null;
  statusToasts: OrderStatusToast[];
  pendingVerification: PendingAuthVerification | null;
  setStudentTab: (tab: StudentTab) => void;
  setVendorTab: (tab: VendorTab) => void;
  setAdminTab: (tab: AdminTab) => void;
  openOutletMenu: (outletId: string) => void;
  closeOutletMenu: () => void;
  clearReorderBanner: () => void;
  dismissStatusToast: (toastId: string) => void;
  dismissAuthzError: () => void;
  applyResolvedOutletDistances: (
    outletCoordinates: Record<string, LatLngLiteral>,
    distancesByOutlet: Record<string, Record<string, LocationDistance>>
  ) => void;
  signInWithGoogle: (role?: UserRole) => Promise<void>;
  signInWithApple: () => Promise<void>;
  setPhoneVerifiedPending: (phoneLabel: string, isDemoPhone?: boolean) => void;
  cancelPendingVerification: () => void;
  completeVerifiedLogin: (payload: CompleteVerifiedPayload) => Promise<ActionResult>;
  markAwaitingRoleSelection: (awaiting: boolean) => void;
  switchDemoAccount: (accountId: string) => void;
  loginAsApplicationAccount: (applicationId: string) => void;
  logout: () => void;
  resetDemoData: () => void;
  updateStudentContext: (patch: {
    name?: string;
    phone?: string;
    studentRegNo?: string;
    locationId?: string;
    breakMinutes?: number;
  }) => void;
  submitVendorApplication: (
    input: {
      applicantName: string;
      contactNumber: string;
      outletName: string;
      outletLocation: string;
      businessDetails: string;
    },
    options?: { switchToPendingView?: boolean }
  ) => ActionResult;
  approveVendorApplication: (
    applicationId: string,
    options?: { outletId?: string; reviewNote?: string }
  ) => ActionResult;
  rejectVendorApplication: (
    applicationId: string,
    reviewNote: string
  ) => ActionResult;
  setVendorAccountStatus: (
    applicationId: string,
    nextStatus: VendorApplicationStatus,
    reviewNote?: string,
    outletId?: string
  ) => ActionResult;
  assignVendorOutlet: (
    applicationId: string,
    outletId: string
  ) => ActionResult;
  addToCart: (item: MenuItem) => void;
  updateCartQuantity: (menuItemId: string, delta: number) => void;
  clearCart: () => void;
  submitOrder: (payload: SubmitOrderPayload) => Order | null;
  reorderOrder: (order: Order) => ReorderBuildResult;
  reorderFavoriteItem: (fav: FavoriteOrderItemSummary) => ReorderBuildResult;
  updateOrderStatus: (
    orderId: string,
    newStatus: OrderStatus,
    note?: string,
    suggestedAlternateSlot?: string
  ) => AcceptOrderResult;
  updateOrderDelay: (
    orderId: string,
    addedMinutes: number,
    delayReason: string,
    suggestedAlternateSlot?: string
  ) => ActionResult;
  updateOutletCapacity: (
    outletId: string,
    patch: Partial<
      Pick<
        Outlet,
        | 'maxCapacityPerHour'
        | 'offlineWalkInWorkload'
        | 'manualPrepOverrideMinutes'
        | 'pausedNewOrders'
        | 'lastWalkInUpdatedAt'
        | 'operatingHours'
      >
    >
  ) => ActionResult;
  togglePickupSlot: (outletId: string, slotId: string) => ActionResult;
  addMenuItem: (
    item: Omit<MenuItem, 'id' | 'image'> & { image?: string }
  ) => ActionResult;
  updateMenuItem: (itemId: string, patch: Partial<MenuItem>) => ActionResult;
}

const CampusBiteContext = createContext<CampusBiteContextValue | null>(null);

function formatClockTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function buildValidatedUserPayload(uid: string, s: UserSession) {
  return {
    uid,
    displayName: (s.name || 'CampusBite User').trim().slice(0, 80) || 'CampusBite User',
    role: s.role,
    phone: (s.phone || '').trim().slice(0, 24),
    studentRegNo: (s.studentRegNo || '').trim().slice(0, 40),
    locationId: s.locationId.slice(0, 60),
    breakMinutes: Math.max(5, Math.min(90, Math.round(s.breakMinutes || 15))),
    vendorStatus: s.role === 'vendor' ? s.vendorStatus : 'none',
    vendorOutletId: (s.vendorOutletId || 'unassigned').slice(0, 60),
    vendorApplicationId: (s.vendorApplicationId || '').slice(0, 128),
    updatedAt: new Date().toISOString().slice(0, 50),
  };
}

function buildProvisionedOutletFromApplication(
  outletId: string,
  app: VendorApplication
): Outlet {
  const locLower = app.outletLocation.toLowerCase();
  const baseLoc = locLower.includes('34')
    ? CAMPUS_LOCATIONS[1]
    : locLower.includes('library') || locLower.includes('37')
      ? CAMPUS_LOCATIONS[2]
      : locLower.includes('32')
        ? CAMPUS_LOCATIONS[3]
        : CAMPUS_LOCATIONS[0];

  return {
    id: outletId,
    name: app.outletName,
    cuisineSummary: app.businessDetails.slice(0, 120),
    zoneLabel: app.outletLocation,
    coordinates: {
      lat: Number((baseLoc.coordinates.lat + 0.0002).toFixed(6)),
      lng: Number((baseLoc.coordinates.lng - 0.0002).toFixed(6)),
    },
    image: IMAGES.burgerSandwich,
    priceRangeLabel: '₹30 – ₹80',
    basePrepMinutes: 6,
    collectionBufferMinutes: 2,
    maxCapacityPerHour: 20,
    offlineWalkInWorkload: 4,
    manualPrepOverrideMinutes: null,
    pausedNewOrders: false,
    operatingHours: '8:30 AM – 8:30 PM',
    lastWalkInUpdatedAt: 'Just now',
    distancesByLocation: {
      'loc-unimall': { distanceMeters: 160, walkingMinutes: 2 },
      'loc-block34': { distanceMeters: 140, walkingMinutes: 2 },
      'loc-library': { distanceMeters: 210, walkingMinutes: 3 },
      'loc-block32': { distanceMeters: 240, walkingMinutes: 3 },
    },
    pickupSlots: [
      { id: 'slot-now', label: 'Immediate (Next 8–12 min)', offsetMinutes: 10, enabledByVendor: true },
      { id: 'slot-15', label: 'In 15 min', offsetMinutes: 15, enabledByVendor: true },
      { id: 'slot-25', label: 'In 25 min', offsetMinutes: 25, enabledByVendor: true },
      { id: 'slot-40', label: 'Next Break (+40 min)', offsetMinutes: 40, enabledByVendor: true },
    ],
  };
}

export function CampusBiteProvider({ children }: { children: React.ReactNode }) {
  const [initial] = useState<PersistedState>(() => loadInitialState());
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(initial.isLoggedIn);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authzError, setAuthzError] = useState<string | null>(null);

  const [session, setSession] = useState<UserSession>(initial.session);
  const [outlets, setOutlets] = useState<Outlet[]>(initial.outlets);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(initial.menuItems);
  const [orders, setOrders] = useState<Order[]>(initial.orders);
  const [vendorApplications, setVendorApplications] = useState<VendorApplication[]>(
    initial.vendorApplications
  );

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOutletId, setCartOutletId] = useState<string | null>(null);
  const [studentTab, setStudentTabState] = useState<StudentTab>('home');
  const [vendorTab, setVendorTabState] = useState<VendorTab>('dashboard');
  const [adminTab, setAdminTabState] = useState<AdminTab>('applications');
  const [selectedOutletId, setSelectedOutletId] = useState<string | null>(null);
  const [reorderBanner, setReorderBanner] = useState<ReorderBanner | null>(null);
  const [statusToasts, setStatusToasts] = useState<OrderStatusToast[]>([]);
  const [pendingVerification, setPendingVerification] =
    useState<PendingAuthVerification | null>(null);
  const awaitingRoleSelectionRef = useRef<boolean>(false);

  // Dynamically derive live vendor status & unique outlet assignment from vendorApplications
  const effectiveSession = useMemo<UserSession>(() => {
    if (session.role !== 'vendor') {
      return session;
    }
    const matchedApp = vendorApplications.find(
      (app) =>
        (session.vendorApplicationId && app.id === session.vendorApplicationId) ||
        (session.accountId && app.applicantUid === session.accountId)
    );
    if (!matchedApp) {
      return {
        ...session,
        vendorStatus: session.vendorStatus === 'approved' && session.vendorOutletId !== 'unassigned'
          ? 'approved'
          : session.vendorStatus || 'pending',
      };
    }
    return {
      ...session,
      name: matchedApp.applicantName,
      phone: matchedApp.contactNumber,
      vendorStatus: matchedApp.status,
      vendorOutletId: matchedApp.assignedOutletId,
      vendorApplicationId: matchedApp.id,
    };
  }, [session, vendorApplications]);

  const actor = useMemo<AuthzActor>(
    () => ({
      role: effectiveSession.role,
      vendorStatus: effectiveSession.vendorStatus,
      vendorOutletId: effectiveSession.vendorOutletId,
    }),
    [effectiveSession.role, effectiveSession.vendorStatus, effectiveSession.vendorOutletId]
  );

  const prevOrderStatusesRef = useRef<Map<string, OrderStatus>>(
    new Map(initial.orders.map((o) => [o.id, o.status]))
  );

  useEffect(() => {
    const detected = detectStatusChangeToasts(
      prevOrderStatusesRef.current,
      orders,
      effectiveSession.name
    );

    const nextMap = new Map<string, OrderStatus>();
    for (const o of orders) {
      nextMap.set(o.id, o.status);
    }
    prevOrderStatusesRef.current = nextMap;

    if (detected.length > 0) {
      setStatusToasts((prev) => {
        const existingKeys = new Set(
          prev.map((t) => `${t.orderId}:${t.newStatus}`)
        );
        const uniqueNew = detected.filter(
          (t) => !existingKeys.has(`${t.orderId}:${t.newStatus}`)
        );
        return uniqueNew.length > 0 ? [...uniqueNew, ...prev].slice(0, 4) : prev;
      });
    }
  }, [orders, effectiveSession.name]);

  useEffect(() => {
    if (effectiveSession.role !== 'student' || statusToasts.length === 0) return;
    const timer = window.setTimeout(() => {
      setStatusToasts((prev) => prev.slice(0, -1));
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [effectiveSession.role, statusToasts]);

  const dismissStatusToast = useCallback((toastId: string) => {
    setStatusToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);

  const dismissAuthzError = useCallback(() => {
    setAuthzError(null);
  }, []);

  useEffect(() => {
    void testConnection();
  }, []);

  // Listen to Firebase Auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);

      if (!user) return;

      const path = `users/${user.uid}`;
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
          const data = snap.data() as {
            displayName?: string;
            role?: UserRole;
            phone?: string;
            studentRegNo?: string;
            locationId?: string;
            breakMinutes?: number;
            vendorStatus?: UserSession['vendorStatus'];
            vendorOutletId?: string;
            vendorApplicationId?: string;
          };
          const validLoc = CAMPUS_LOCATIONS.some((l) => l.id === data.locationId);
          setSession((prev) => ({
            ...prev,
            accountId: user.uid,
            name:
              data.displayName ||
              user.displayName ||
              user.phoneNumber ||
              prev.name,
            phone: data.phone || user.phoneNumber || prev.phone,
            studentRegNo: data.studentRegNo || prev.studentRegNo,
            role:
              data.role === 'admin'
                ? 'admin'
                : data.role === 'vendor'
                  ? 'vendor'
                  : 'student',
            locationId: validLoc && data.locationId ? data.locationId : prev.locationId,
            breakMinutes:
              typeof data.breakMinutes === 'number'
                ? data.breakMinutes
                : prev.breakMinutes,
            vendorStatus: data.vendorStatus ?? 'none',
            vendorOutletId: data.vendorOutletId || 'unassigned',
            vendorApplicationId: data.vendorApplicationId || prev.vendorApplicationId,
          }));
        } else {
          const nextName = (
            user.displayName ||
            user.phoneNumber ||
            session.name ||
            'Campus User'
          )
            .trim()
            .slice(0, 80);
          const nextSession: UserSession = {
            ...DEFAULT_SESSION,
            accountId: user.uid,
            name: nextName,
            phone: user.phoneNumber || '',
            studentRegNo: '',
            role: 'student',
            vendorStatus: 'none',
            vendorOutletId: 'unassigned',
          };
          if (!awaitingRoleSelectionRef.current) {
            setSession(nextSession);
            await setDoc(
              doc(db, 'users', user.uid),
              buildValidatedUserPayload(user.uid, nextSession)
            );
          }
        }
        if (!awaitingRoleSelectionRef.current) {
          setIsLoggedIn(true);
        }
      } catch (err) {
        console.error('Failed loading Firebase user profile:', err, path);
      }
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to Firestore collections strictly scoped by verified role
  useEffect(() => {
    if (!authReady || !authUser) return;

    const ordersQuery =
      effectiveSession.role === 'admin'
        ? collection(db, 'orders')
        : canAccessVendorWorkspace(actor)
          ? query(
              collection(db, 'orders'),
              where('outletId', '==', effectiveSession.vendorOutletId)
            )
          : query(collection(db, 'orders'), where('studentUid', '==', authUser.uid));

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteOrders = snapshot.docs.map((d) => d.data() as Order);
        setOrders((prev) => {
          const merged = new Map<string, Order>();
          for (const o of prev) merged.set(o.id, o);
          for (const r of remoteOrders) merged.set(r.id, r);
          return Array.from(merged.values());
        });
      },
      (err) => {
        console.warn('Firestore orders listener warning:', err.message);
      }
    );

    const unsubOutlets = onSnapshot(
      collection(db, 'outlets'),
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteMap = new Map<string, Partial<Outlet>>();
        snapshot.docs.forEach((d) => remoteMap.set(d.id, d.data() as Partial<Outlet>));
        setOutlets((prev) =>
          prev.map((o) => {
            const patch = remoteMap.get(o.id);
            return patch ? { ...o, ...patch } : o;
          })
        );
      },
      (err) => {
        console.warn('Firestore outlets listener warning:', err.message);
      }
    );

    const appsQuery =
      effectiveSession.role === 'admin'
        ? collection(db, 'vendorApplications')
        : query(
            collection(db, 'vendorApplications'),
            where('applicantUid', '==', authUser.uid)
          );

    const unsubApps = onSnapshot(
      appsQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const remoteApps = snapshot.docs.map((d) => d.data() as VendorApplication);
        setVendorApplications((prev) => {
          const merged = new Map<string, VendorApplication>();
          for (const a of prev) merged.set(a.id, a);
          for (const r of remoteApps) merged.set(r.id, r);
          return Array.from(merged.values());
        });
      },
      (err) => {
        console.warn('Firestore vendorApplications listener warning:', err.message);
      }
    );

    return () => {
      unsubOrders();
      unsubOutlets();
      unsubApps();
    };
  }, [authReady, authUser, effectiveSession.role, effectiveSession.vendorOutletId, actor]);

  // Persist demo state
  useEffect(() => {
    try {
      const payload: PersistedState = {
        isLoggedIn,
        session: effectiveSession,
        outlets,
        menuItems,
        orders,
        vendorApplications,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [isLoggedIn, effectiveSession, outlets, menuItems, orders, vendorApplications]);

  const syncUserProfile = (nextSession: UserSession) => {
    if (!authUser) return;
    setDoc(
      doc(db, 'users', authUser.uid),
      buildValidatedUserPayload(authUser.uid, nextSession),
      { merge: true }
    ).catch((err) => {
      console.warn('Firestore profile sync warning:', err);
    });
  };

  // Protected route/tab guards (do not rely only on hiding nav links)
  const setStudentTab = useCallback(
    (tab: StudentTab) => {
      if (effectiveSession.role !== 'student') {
        setAuthzError('Unauthorized: Switch to a Student account to access student pages.');
        return;
      }
      setAuthzError(null);
      setStudentTabState(tab);
    },
    [effectiveSession.role]
  );

  const setVendorTab = useCallback(
    (tab: VendorTab) => {
      if (!canAccessVendorWorkspace(actor)) {
        setAuthzError(
          'Unauthorized: Only Verified vendors with an assigned outlet ID may access counter management routes.'
        );
        return;
      }
      setAuthzError(null);
      setVendorTabState(tab);
    },
    [actor]
  );

  const setAdminTab = useCallback(
    (tab: AdminTab) => {
      if (!canAccessAdminFeatures(actor)) {
        setAuthzError('Unauthorized: Administrator privileges are required for the Admin Dashboard.');
        return;
      }
      setAuthzError(null);
      setAdminTabState(tab);
    },
    [actor]
  );

  const applyResolvedOutletDistances = useCallback(
    (
      outletCoordinates: Record<string, LatLngLiteral>,
      distancesByOutlet: Record<string, Record<string, LocationDistance>>
    ) => {
      setOutlets((prev) =>
        prev.map((o) => ({
          ...o,
          coordinates: outletCoordinates[o.id] ?? o.coordinates,
          distancesByLocation: distancesByOutlet[o.id]
            ? { ...o.distancesByLocation, ...distancesByOutlet[o.id] }
            : o.distancesByLocation,
        }))
      );
    },
    []
  );

  const markAwaitingRoleSelection = useCallback((awaiting: boolean) => {
    awaitingRoleSelectionRef.current = awaiting;
  }, []);

  const signInWithGoogle = async (role?: UserRole) => {
    setAuthBusy(true);
    setAuthError(null);
    const shouldPromptRole = !isLoggedIn && !role;
    if (shouldPromptRole) {
      awaitingRoleSelectionRef.current = true;
    }

    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const displayName = (
        user.displayName ||
        user.email?.split('@')[0] ||
        'Campus User'
      )
        .trim()
        .slice(0, 80);

      if (shouldPromptRole) {
        setPendingVerification({
          method: 'google',
          identifier: user.email || displayName,
          displayName,
          phoneNumber: user.phoneNumber || '',
        });
        return;
      }

      const nextSession: UserSession = {
        ...effectiveSession,
        accountId: user.uid,
        name: displayName,
        role: 'student',
        vendorStatus: 'none',
        vendorOutletId: 'unassigned',
      };
      setSession(nextSession);
      setIsLoggedIn(true);
      setSelectedOutletId(null);

      await setDoc(
        doc(db, 'users', user.uid),
        buildValidatedUserPayload(user.uid, nextSession),
        { merge: true }
      );
      setStudentTabState('home');
    } catch (err) {
      awaitingRoleSelectionRef.current = false;
      const msg =
        err instanceof Error ? err.message : 'Unable to complete Google Sign-In.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const signInWithApple = async () => {
    setAuthBusy(true);
    setAuthError(null);
    awaitingRoleSelectionRef.current = true;

    try {
      const cred = await signInWithPopup(auth, appleProvider);
      const user = cred.user;
      const displayName = (
        user.displayName ||
        user.email?.split('@')[0] ||
        'Campus User'
      )
        .trim()
        .slice(0, 80);

      setPendingVerification({
        method: 'apple',
        identifier: user.email || displayName,
        displayName,
        phoneNumber: user.phoneNumber || '',
      });
    } catch (err) {
      awaitingRoleSelectionRef.current = false;
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      const msg =
        err instanceof Error ? err.message : 'Unable to complete Apple Sign-In.';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Apple Sign-In requires enabling Apple under Authentication → Sign-in method in the Firebase Console.'
        );
      } else if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const setPhoneVerifiedPending = (phoneLabel: string, isDemoPhone = false) => {
    awaitingRoleSelectionRef.current = true;
    setAuthError(null);
    setPendingVerification({
      method: 'phone',
      identifier: phoneLabel,
      displayName: '',
      phoneNumber: phoneLabel,
      isDemoPhone,
    });
  };

  const cancelPendingVerification = () => {
    awaitingRoleSelectionRef.current = false;
    setPendingVerification(null);
    setAuthError(null);
    if (auth.currentUser) {
      void signOut(auth);
    }
  };

  const submitVendorApplication = (
    input: {
      applicantName: string;
      contactNumber: string;
      outletName: string;
      outletLocation: string;
      businessDetails: string;
    },
    options?: { switchToPendingView?: boolean }
  ): ActionResult => {
    const valid = validateVendorApplicationInput(input);
    if (!valid.ok) {
      return { ok: false, error: valid.error };
    }

    const activeUser = auth.currentUser ?? authUser;
    const applicantUid =
      activeUser?.uid || `demo-applicant-${Date.now()}`;
    const appId = `app-${Date.now()}`;
    const application = createPendingVendorApplication({
      id: appId,
      applicantUid,
      applicantName: input.applicantName,
      contactNumber: input.contactNumber,
      outletName: input.outletName,
      outletLocation: input.outletLocation,
      businessDetails: input.businessDetails,
      timestampLabel: formatClockTime(),
    });

    setVendorApplications((prev) => [application, ...prev]);

    if (activeUser) {
      setDoc(doc(db, 'vendorApplications', appId), application).catch((err) => {
        console.warn('Firestore vendorApplication write warning:', err);
      });
    }

    if (options?.switchToPendingView !== false) {
      const nextSession: UserSession = {
        ...effectiveSession,
        accountId: applicantUid,
        name: application.applicantName,
        phone: application.contactNumber,
        studentRegNo: '',
        role: 'vendor',
        vendorStatus: 'pending',
        vendorOutletId: 'unassigned',
        vendorApplicationId: application.id,
      };
      setSession(nextSession);
      setIsLoggedIn(true);
      setSelectedOutletId(null);
      setVendorTabState('dashboard');

      if (activeUser) {
        setDoc(
          doc(db, 'users', activeUser.uid),
          buildValidatedUserPayload(activeUser.uid, nextSession),
          { merge: true }
        ).catch((err) => {
          console.warn('Firestore user pending vendor sync warning:', err);
        });
      }
    }

    return { ok: true, application };
  };

  const completeVerifiedLogin = async (
    payload: CompleteVerifiedPayload
  ): Promise<ActionResult> => {
    const activeUser = auth.currentUser ?? authUser;

    if (payload.role === 'student') {
      const check = validateStudentRegistration({
        name: payload.name,
        phone: payload.phone,
      });
      if (!check.ok) {
        return { ok: false, error: check.error };
      }

      const nextSession: UserSession = {
        ...DEFAULT_SESSION,
        accountId: activeUser?.uid || `student-${Date.now()}`,
        name: payload.name.trim().slice(0, 80),
        phone: check.normalizedPhone,
        studentRegNo: (payload.studentRegNo || '').trim().slice(0, 40),
        role: 'student',
        locationId: payload.locationId || DEFAULT_SESSION.locationId,
        breakMinutes: session.breakMinutes || 15,
        vendorStatus: 'none',
        vendorOutletId: 'unassigned',
      };

      awaitingRoleSelectionRef.current = false;
      setPendingVerification(null);
      setAuthzError(null);
      setSession(nextSession);
      setIsLoggedIn(true);
      setSelectedOutletId(null);
      setStudentTabState('home');

      if (activeUser) {
        try {
          await setDoc(
            doc(db, 'users', activeUser.uid),
            buildValidatedUserPayload(activeUser.uid, nextSession),
            { merge: true }
          );
        } catch (err) {
          console.warn('Firestore student profile sync warning:', err);
        }
      }
      return { ok: true };
    }

    // Vendor application submission -> ALWAYS starts as PENDING verification
    const appRes = submitVendorApplication(
      {
        applicantName: payload.applicantName,
        contactNumber: payload.contactNumber,
        outletName: payload.outletName,
        outletLocation: payload.outletLocation,
        businessDetails: payload.businessDetails,
      },
      { switchToPendingView: true }
    );
    if (!appRes.ok) {
      return appRes;
    }
    awaitingRoleSelectionRef.current = false;
    setPendingVerification(null);
    setAuthzError(null);
    return appRes;
  };

  const switchDemoAccount = (accountId: string) => {
    const preset = DEMO_ACCOUNTS.find((d) => d.accountId === accountId);
    if (!preset) return;

    awaitingRoleSelectionRef.current = false;
    setPendingVerification(null);
    setAuthError(null);
    setAuthzError(null);
    setSelectedOutletId(null);
    setCart([]);
    setCartOutletId(null);

    // Pull live status for vendor demo presets from vendorApplications
    const matchingApp = preset.vendorApplicationId
      ? vendorApplications.find((a) => a.id === preset.vendorApplicationId)
      : undefined;

    const nextSession: UserSession = {
      accountId: preset.accountId,
      name: matchingApp?.applicantName || preset.name,
      phone: matchingApp?.contactNumber || preset.phone,
      studentRegNo: preset.studentRegNo || '',
      role: preset.role,
      locationId: session.locationId || DEFAULT_SESSION.locationId,
      breakMinutes: session.breakMinutes || 15,
      vendorStatus: matchingApp?.status ?? preset.vendorStatus,
      vendorOutletId: matchingApp?.assignedOutletId ?? preset.vendorOutletId,
      vendorApplicationId: matchingApp?.id ?? preset.vendorApplicationId,
    };

    setSession(nextSession);
    setIsLoggedIn(true);

    if (nextSession.role === 'student') {
      setStudentTabState('home');
    } else if (nextSession.role === 'vendor') {
      setVendorTabState('dashboard');
    } else {
      setAdminTabState('applications');
    }
  };

  const loginAsApplicationAccount = (applicationId: string) => {
    const app = vendorApplications.find((a) => a.id === applicationId);
    if (!app) return;

    awaitingRoleSelectionRef.current = false;
    setPendingVerification(null);
    setAuthError(null);
    setAuthzError(null);
    setSelectedOutletId(null);

    const nextSession: UserSession = {
      ...DEFAULT_SESSION,
      accountId: app.applicantUid,
      name: app.applicantName,
      phone: app.contactNumber,
      studentRegNo: '',
      role: 'vendor',
      vendorStatus: app.status,
      vendorOutletId: app.assignedOutletId,
      vendorApplicationId: app.id,
    };

    setSession(nextSession);
    setIsLoggedIn(true);
    setVendorTabState('dashboard');
  };

  const logout = () => {
    awaitingRoleSelectionRef.current = false;
    setPendingVerification(null);
    setAuthzError(null);
    setIsLoggedIn(false);
    setSelectedOutletId(null);
    if (authUser) {
      void signOut(auth);
    }
  };

  const resetDemoData = () => {
    prevOrderStatusesRef.current = new Map(
      INITIAL_ORDERS.map((o) => [o.id, o.status])
    );
    setStatusToasts([]);
    setAuthzError(null);
    setOutlets(INITIAL_OUTLETS);
    setMenuItems(INITIAL_MENU_ITEMS);
    setOrders(INITIAL_ORDERS);
    setVendorApplications(INITIAL_VENDOR_APPLICATIONS);
    setCart([]);
    setCartOutletId(null);
    setSession(DEFAULT_SESSION);
    setSelectedOutletId(null);
    setReorderBanner(null);
  };

  const updateStudentContext = (patch: {
    name?: string;
    phone?: string;
    studentRegNo?: string;
    locationId?: string;
    breakMinutes?: number;
  }) => {
    setSession((prev) => {
      const next: UserSession = {
        ...prev,
        ...(patch.name !== undefined
          ? { name: patch.name.trim().slice(0, 80) || prev.name }
          : {}),
        ...(patch.phone !== undefined
          ? { phone: normalizeContactPhone(patch.phone).slice(0, 24) }
          : {}),
        ...(patch.studentRegNo !== undefined
          ? { studentRegNo: patch.studentRegNo.trim().slice(0, 40) }
          : {}),
        ...(patch.locationId !== undefined ? { locationId: patch.locationId } : {}),
        ...(patch.breakMinutes !== undefined ? { breakMinutes: patch.breakMinutes } : {}),
      };
      syncUserProfile(next);
      return next;
    });
  };

  // ===============================================================
  // Admin Actions (Strictly guarded by authorizeAdminAction)
  // ===============================================================

  const approveVendorApplication = (
    applicationId: string,
    options?: { outletId?: string; reviewNote?: string }
  ): ActionResult => {
    const authCheck = authorizeAdminAction(actor, 'approve vendor applications');
    if (!authCheck.allowed) {
      setAuthzError(authCheck.reason || 'Unauthorized');
      return { ok: false, error: authCheck.reason };
    }

    const app = vendorApplications.find((a) => a.id === applicationId);
    if (!app) {
      return { ok: false, error: 'Application not found.' };
    }

    const requestedOutletId = options?.outletId?.trim();
    const assignedOutletId =
      requestedOutletId && requestedOutletId !== '__new__' && requestedOutletId !== 'unassigned'
        ? requestedOutletId
        : app.assignedOutletId && app.assignedOutletId !== 'unassigned'
          ? app.assignedOutletId
          : generateUniqueOutletId(
              app.outletName,
              outlets.map((o) => o.id)
            );

    const conflict = isOutletAssignedToAnotherApprovedVendor(
      assignedOutletId,
      vendorApplications,
      applicationId
    );
    if (conflict) {
      return {
        ok: false,
        error: `Outlet ID "${assignedOutletId}" is already assigned to verified vendor ${conflict.applicantName} (${conflict.outletName}). Select or generate a unique outlet ID.`,
      };
    }

    const existsInOutlets = outlets.some((o) => o.id === assignedOutletId);
    if (!existsInOutlets) {
      const newOutlet = buildProvisionedOutletFromApplication(assignedOutletId, app);
      setOutlets((prev) => [...prev, newOutlet]);
      const starterItem: MenuItem = {
        id: `item-${Date.now()}`,
        outletId: assignedOutletId,
        name: `${app.outletName} Signature Combo`,
        category: 'Meals',
        description: app.businessDetails.slice(0, 140),
        priceInr: 60,
        prepMinutes: 6,
        image: IMAGES.burgerSandwich,
        available: true,
        estimatedStock: 20,
        isSignature: true,
      };
      setMenuItems((prev) => [...prev, starterItem]);
    }

    const nowLabel = formatClockTime();
    const note =
      options?.reviewNote?.trim() ||
      `Approved and assigned unique outlet ID ${assignedOutletId}.`;

    setVendorApplications((prev) =>
      prev.map((a) =>
        a.id === applicationId
          ? {
              ...a,
              status: 'approved',
              assignedOutletId,
              reviewNote: note,
              reviewedBy: effectiveSession.name,
              updatedAt: nowLabel,
            }
          : a
      )
    );

    if (authUser) {
      updateDoc(doc(db, 'vendorApplications', applicationId), {
        status: 'approved',
        assignedOutletId,
        reviewNote: note.slice(0, 300),
        reviewedBy: effectiveSession.name.slice(0, 80),
        updatedAt: nowLabel,
      }).catch((err) => {
        console.warn('Firestore vendorApplication approval sync warning:', err);
      });
    }

    return { ok: true, assignedOutletId };
  };

  const rejectVendorApplication = (
    applicationId: string,
    reviewNote: string
  ): ActionResult => {
    const authCheck = authorizeAdminAction(actor, 'reject vendor applications');
    if (!authCheck.allowed) {
      setAuthzError(authCheck.reason || 'Unauthorized');
      return { ok: false, error: authCheck.reason };
    }

    const cleanNote =
      reviewNote.trim() || 'Application declined during campus compliance review.';
    const nowLabel = formatClockTime();

    setVendorApplications((prev) =>
      prev.map((a) =>
        a.id === applicationId
          ? {
              ...a,
              status: 'rejected',
              assignedOutletId: 'unassigned',
              reviewNote: cleanNote,
              reviewedBy: effectiveSession.name,
              updatedAt: nowLabel,
            }
          : a
      )
    );

    if (authUser) {
      updateDoc(doc(db, 'vendorApplications', applicationId), {
        status: 'rejected',
        assignedOutletId: 'unassigned',
        reviewNote: cleanNote.slice(0, 300),
        reviewedBy: effectiveSession.name.slice(0, 80),
        updatedAt: nowLabel,
      }).catch((err) => {
        console.warn('Firestore vendorApplication reject sync warning:', err);
      });
    }

    return { ok: true };
  };

  const setVendorAccountStatus = (
    applicationId: string,
    nextStatus: VendorApplicationStatus,
    reviewNote?: string,
    outletId?: string
  ): ActionResult => {
    const authCheck = authorizeAdminAction(actor, 'update vendor verification status');
    if (!authCheck.allowed) {
      setAuthzError(authCheck.reason || 'Unauthorized');
      return { ok: false, error: authCheck.reason };
    }

    if (nextStatus === 'approved') {
      return approveVendorApplication(applicationId, { outletId, reviewNote });
    }

    const app = vendorApplications.find((a) => a.id === applicationId);
    if (!app) {
      return { ok: false, error: 'Vendor application not found.' };
    }

    const nowLabel = formatClockTime();
    const defaultNote =
      nextStatus === 'suspended'
        ? 'Account suspended by administrator — vendor management access revoked.'
        : nextStatus === 'rejected'
          ? 'Application rejected by administrator.'
          : 'Returned to pending verification queue.';

    setVendorApplications((prev) =>
      prev.map((a) =>
        a.id === applicationId
          ? {
              ...a,
              status: nextStatus,
              assignedOutletId:
                nextStatus === 'rejected' ? 'unassigned' : a.assignedOutletId,
              reviewNote: reviewNote?.trim() || defaultNote,
              reviewedBy: effectiveSession.name,
              updatedAt: nowLabel,
            }
          : a
      )
    );

    if (authUser) {
      updateDoc(doc(db, 'vendorApplications', applicationId), {
        status: nextStatus,
        ...(nextStatus === 'rejected' ? { assignedOutletId: 'unassigned' } : {}),
        reviewNote: (reviewNote?.trim() || defaultNote).slice(0, 300),
        reviewedBy: effectiveSession.name.slice(0, 80),
        updatedAt: nowLabel,
      }).catch((err) => {
        console.warn('Firestore vendor status update warning:', err);
      });
    }

    return { ok: true };
  };

  const assignVendorOutlet = (
    applicationId: string,
    outletId: string
  ): ActionResult => {
    const authCheck = authorizeAdminAction(actor, 'assign vendor outlet IDs');
    if (!authCheck.allowed) {
      setAuthzError(authCheck.reason || 'Unauthorized');
      return { ok: false, error: authCheck.reason };
    }

    const app = vendorApplications.find((a) => a.id === applicationId);
    if (!app) return { ok: false, error: 'Vendor application not found.' };

    const conflict = isOutletAssignedToAnotherApprovedVendor(
      outletId,
      vendorApplications,
      applicationId
    );
    if (conflict) {
      return {
        ok: false,
        error: `Outlet ID "${outletId}" is already assigned to verified vendor ${conflict.applicantName}. Each approved vendor must have a unique outlet ID.`,
      };
    }

    const nowLabel = formatClockTime();
    setVendorApplications((prev) =>
      prev.map((a) =>
        a.id === applicationId
          ? {
              ...a,
              assignedOutletId: outletId,
              updatedAt: nowLabel,
            }
          : a
      )
    );

    return { ok: true, assignedOutletId: outletId };
  };

  // ===============================================================
  // Student Ordering & Cart Actions
  // ===============================================================

  const openOutletMenu = (outletId: string) => {
    setSelectedOutletId(outletId);
  };

  const closeOutletMenu = () => {
    setSelectedOutletId(null);
    setReorderBanner(null);
  };

  const clearReorderBanner = () => {
    setReorderBanner(null);
  };

  const addToCart = (item: MenuItem) => {
    if (!item.available || item.estimatedStock <= 0) return;

    if (cartOutletId && cartOutletId !== item.outletId) {
      setCart([
        {
          menuItemId: item.id,
          name: item.name,
          priceInr: item.priceInr,
          prepMinutes: item.prepMinutes,
          quantity: 1,
          image: item.image,
        },
      ]);
      setCartOutletId(item.outletId);
      return;
    }

    setCartOutletId(item.outletId);
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItemId === item.id);
      if (existing) {
        return prev.map((c) =>
          c.menuItemId === item.id
            ? { ...c, quantity: Math.min(item.estimatedStock, c.quantity + 1) }
            : c
        );
      }
      return [
        ...prev,
        {
          menuItemId: item.id,
          name: item.name,
          priceInr: item.priceInr,
          prepMinutes: item.prepMinutes,
          quantity: 1,
          image: item.image,
        },
      ];
    });
  };

  const updateCartQuantity = (menuItemId: string, delta: number) => {
    setCart((prev) => {
      const next = prev
        .map((c) =>
          c.menuItemId === menuItemId ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0);
      if (next.length === 0) {
        setCartOutletId(null);
      }
      return next;
    });
  };

  const clearCart = () => {
    setCart([]);
    setCartOutletId(null);
  };

  const submitOrder = ({
    outletId,
    pickupSlotLabel,
    estimatedPickupMinutes,
    paymentMethod,
    studentPhone,
    studentRegNo,
  }: SubmitOrderPayload): Order | null => {
    if (effectiveSession.role !== 'student') {
      setAuthzError('Switch to a Student account to submit student orders.');
      return null;
    }
    const outlet = outlets.find((o) => o.id === outletId);
    if (!outlet || cart.length === 0) return null;

    const resolvedPhone = normalizeContactPhone(
      studentPhone ?? effectiveSession.phone
    );
    const resolvedReg = (studentRegNo ?? effectiveSession.studentRegNo ?? '').trim();

    if (resolvedPhone && resolvedPhone !== effectiveSession.phone) {
      updateStudentContext({
        phone: resolvedPhone,
        ...(resolvedReg ? { studentRegNo: resolvedReg } : {}),
      });
    }

    const totalAmountInr = cart.reduce(
      (sum, item) => sum + item.priceInr * item.quantity,
      0
    );
    const nextNumber = 413 + orders.length;
    const nowLabel = formatClockTime();
    const orderId = `ord-${Date.now()}`;

    const newOrder: Order = {
      id: orderId,
      orderNumber: `CB-${nextNumber}`,
      outletId: outlet.id,
      outletName: outlet.name,
      ...(authUser ? { studentUid: authUser.uid } : {}),
      studentName: effectiveSession.name,
      ...(resolvedPhone ? { studentPhone: resolvedPhone } : {}),
      ...(resolvedReg ? { studentRegNo: resolvedReg } : {}),
      items: cart.map((c) => ({
        menuItemId: c.menuItemId,
        name: c.name,
        quantity: c.quantity,
        priceInr: c.priceInr,
      })),
      totalAmountInr,
      requestedPickupSlot: pickupSlotLabel,
      estimatedPickupMinutes,
      estimatedPickupLabel: `Est. ~${estimatedPickupMinutes} min`,
      paymentMethod,
      status: 'Pending Vendor Confirmation',
      createdAt: nowLabel,
      updatedAt: nowLabel,
    };

    setOrders((prev) => [newOrder, ...prev]);

    if (authUser) {
      setDoc(doc(db, 'orders', orderId), {
        id: newOrder.id,
        orderNumber: newOrder.orderNumber,
        outletId: newOrder.outletId,
        outletName: newOrder.outletName,
        studentUid: authUser.uid,
        studentName: newOrder.studentName.slice(0, 80),
        studentPhone: (newOrder.studentPhone || '').slice(0, 24),
        studentRegNo: (newOrder.studentRegNo || '').slice(0, 40),
        items: newOrder.items.slice(0, 30),
        totalAmountInr: newOrder.totalAmountInr,
        requestedPickupSlot: newOrder.requestedPickupSlot.slice(0, 80),
        estimatedPickupMinutes: newOrder.estimatedPickupMinutes,
        estimatedPickupLabel: newOrder.estimatedPickupLabel.slice(0, 80),
        paymentMethod: newOrder.paymentMethod,
        status: newOrder.status,
        createdAt: newOrder.createdAt.slice(0, 50),
        updatedAt: newOrder.updatedAt.slice(0, 50),
      }).catch((err) => {
        console.warn('Firestore order write warning:', err);
      });
    }

    setMenuItems((prev) =>
      prev.map((m) => {
        const ordered = cart.find((c) => c.menuItemId === m.id);
        if (!ordered) return m;
        const nextStock = Math.max(0, m.estimatedStock - ordered.quantity);
        return {
          ...m,
          estimatedStock: nextStock,
          available: nextStock > 0 ? m.available : false,
        };
      })
    );

    setCart([]);
    setCartOutletId(null);
    setSelectedOutletId(null);
    setReorderBanner(null);
    setStudentTabState('orders');
    return newOrder;
  };

  const reorderOrder = (order: Order): ReorderBuildResult => {
    const result = buildReorderCart(order, outlets, menuItems, orders);
    if (!result.ok) {
      setReorderBanner({ type: 'error', text: result.message });
      return result;
    }

    setCart(result.cartItems);
    setCartOutletId(result.outletId);
    setReorderBanner({ type: 'success', text: result.message });
    setSelectedOutletId(result.outletId);
    return result;
  };

  const reorderFavoriteItem = (
    fav: FavoriteOrderItemSummary
  ): ReorderBuildResult => {
    const syntheticOrder: Order = {
      id: `fav-${fav.menuItemId}`,
      orderNumber: 'Favorite',
      outletId: fav.outletId,
      outletName: fav.outletName,
      studentName: effectiveSession.name,
      items: [
        {
          menuItemId: fav.menuItemId,
          name: fav.name,
          quantity: 1,
          priceInr: fav.lastPriceInr,
        },
      ],
      totalAmountInr: fav.lastPriceInr,
      requestedPickupSlot: 'Immediate',
      estimatedPickupMinutes: 10,
      estimatedPickupLabel: 'Est. ~10 min',
      paymentMethod: 'pay_at_pickup',
      status: 'Collected',
      createdAt: '',
      updatedAt: '',
    };
    return reorderOrder(syntheticOrder);
  };

  // ===============================================================
  // Approved & Scoped Vendor Actions
  // ===============================================================

  const updateOrderStatus = (
    orderId: string,
    newStatus: OrderStatus,
    note?: string,
    suggestedAlternateSlot?: string
  ): AcceptOrderResult => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return { ok: false, reason: 'Order not found.' };

    const authCheck = authorizeOutletAction(
      actor,
      targetOrder.outletId,
      'manage orders'
    );
    if (!authCheck.allowed) {
      setAuthzError(authCheck.reason || 'Unauthorized');
      return { ok: false, reason: authCheck.reason };
    }

    const outlet = outlets.find((o) => o.id === targetOrder.outletId);
    if (!outlet) return { ok: false, reason: 'Outlet not found.' };

    if (
      targetOrder.status === 'Pending Vendor Confirmation' &&
      newStatus === 'Vendor Confirmed'
    ) {
      const activeCount = countActiveOnlineOrders(orders, outlet.id);
      const check = canAcceptOrder(outlet, activeCount, 1);
      if (!check.allowed) {
        return {
          ok: false,
          reason: check.reason,
          suggestedSlot: check.suggestedSlot,
        };
      }
    }

    const nowLabel = formatClockTime();
    const summary = computeCapacitySummary(
      outlet,
      countActiveOnlineOrders(orders, outlet.id)
    );
    const nextPickupLabel =
      newStatus === 'Ready for Pickup'
        ? 'Ready at counter now'
        : newStatus === 'Collected'
          ? `Collected at ${nowLabel}`
          : newStatus === 'Rejected'
            ? 'Request declined'
            : `Est. ~${Math.max(targetOrder.estimatedPickupMinutes, summary.estimatedWaitMinutes)} min`;

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        return {
          ...order,
          status: newStatus,
          updatedAt: nowLabel,
          vendorNote: note !== undefined ? note : order.vendorNote,
          suggestedAlternateSlot:
            suggestedAlternateSlot ?? order.suggestedAlternateSlot,
          estimatedPickupLabel: nextPickupLabel,
        };
      })
    );

    if (authUser && targetOrder.studentUid) {
      updateDoc(doc(db, 'orders', orderId), {
        status: newStatus,
        updatedAt: nowLabel,
        estimatedPickupLabel: nextPickupLabel,
        ...(note !== undefined ? { vendorNote: note.slice(0, 200) } : {}),
      }).catch((err) => {
        console.warn('Firestore order status update warning:', err);
      });
    }

    return { ok: true };
  };

  const updateOrderDelay = (
    orderId: string,
    addedMinutes: number,
    delayReason: string,
    suggestedAlternateSlot?: string
  ): ActionResult => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return { ok: false, error: 'Order not found.' };

    const authCheck = authorizeOutletAction(
      actor,
      targetOrder.outletId,
      'send pickup delay updates'
    );
    if (!authCheck.allowed) {
      setAuthzError(authCheck.reason || 'Unauthorized');
      return { ok: false, error: authCheck.reason };
    }

    const nowLabel = formatClockTime();
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const nextEst = Math.max(2, order.estimatedPickupMinutes + addedMinutes);
        return {
          ...order,
          estimatedPickupMinutes: nextEst,
          estimatedPickupLabel: `Updated: ~${nextEst} min`,
          delayedByMinutes: (order.delayedByMinutes ?? 0) + addedMinutes,
          delayReason: delayReason.trim() || 'Counter rush delay',
          suggestedAlternateSlot:
            suggestedAlternateSlot || order.suggestedAlternateSlot,
          updatedAt: nowLabel,
        };
      })
    );
    return { ok: true };
  };

  const updateOutletCapacity = (
    outletId: string,
    patch: Partial<
      Pick<
        Outlet,
        | 'maxCapacityPerHour'
        | 'offlineWalkInWorkload'
        | 'manualPrepOverrideMinutes'
        | 'pausedNewOrders'
        | 'lastWalkInUpdatedAt'
        | 'operatingHours'
      >
    >
  ): ActionResult => {
    const authCheck = authorizeOutletAction(
      actor,
      outletId,
      'update preparation capacity and counter settings'
    );
    if (!authCheck.allowed) {
      setAuthzError(authCheck.reason || 'Unauthorized');
      return { ok: false, error: authCheck.reason };
    }

    const nowLabel = formatClockTime();
    setOutlets((prev) =>
      prev.map((o) => {
        if (o.id !== outletId) return o;
        const nextOutlet: Outlet = {
          ...o,
          ...patch,
          lastWalkInUpdatedAt:
            patch.offlineWalkInWorkload !== undefined
              ? nowLabel
              : o.lastWalkInUpdatedAt,
        };
        if (authUser && canAccessVendorWorkspace(actor)) {
          setDoc(
            doc(db, 'outlets', outletId),
            {
              id: nextOutlet.id,
              name: nextOutlet.name,
              maxCapacityPerHour: Math.round(nextOutlet.maxCapacityPerHour),
              offlineWalkInWorkload: Math.round(nextOutlet.offlineWalkInWorkload),
              pausedNewOrders: nextOutlet.pausedNewOrders,
              manualPrepOverrideMinutes: nextOutlet.manualPrepOverrideMinutes,
              operatingHours: nextOutlet.operatingHours,
              lastWalkInUpdatedAt: nextOutlet.lastWalkInUpdatedAt,
            },
            { merge: true }
          ).catch((err) => {
            console.warn('Firestore outlet sync warning:', err);
          });
        }
        return nextOutlet;
      })
    );
    return { ok: true };
  };

  const togglePickupSlot = (outletId: string, slotId: string): ActionResult => {
    const authCheck = authorizeOutletAction(
      actor,
      outletId,
      'toggle pickup slots'
    );
    if (!authCheck.allowed) {
      setAuthzError(authCheck.reason || 'Unauthorized');
      return { ok: false, error: authCheck.reason };
    }

    setOutlets((prev) =>
      prev.map((o) => {
        if (o.id !== outletId) return o;
        return {
          ...o,
          pickupSlots: o.pickupSlots.map((slot) =>
            slot.id === slotId
              ? { ...slot, enabledByVendor: !slot.enabledByVendor }
              : slot
          ),
        };
      })
    );
    return { ok: true };
  };

  const addMenuItem = (
    item: Omit<MenuItem, 'id' | 'image'> & { image?: string }
  ): ActionResult => {
    const authCheck = authorizeOutletAction(
      actor,
      item.outletId,
      'add menu items'
    );
    if (!authCheck.allowed) {
      setAuthzError(authCheck.reason || 'Unauthorized');
      return { ok: false, error: authCheck.reason };
    }

    const defaultImg =
      item.category === 'Beverages'
        ? IMAGES.juice
        : item.category === 'Quick Noodles'
          ? IMAGES.maggi
          : item.outletId === 'outlet-south'
            ? IMAGES.dosa
            : item.outletId === 'outlet-cafe'
              ? IMAGES.burgerSandwich
              : IMAGES.samosaChai;

    const newItem: MenuItem = {
      ...item,
      id: `item-${Date.now()}`,
      image: item.image || defaultImg,
    };
    setMenuItems((prev) => [newItem, ...prev]);
    return { ok: true };
  };

  const updateMenuItem = (
    itemId: string,
    patch: Partial<MenuItem>
  ): ActionResult => {
    const targetItem = menuItems.find((m) => m.id === itemId);
    if (!targetItem) return { ok: false, error: 'Menu item not found.' };

    const authCheck = authorizeOutletAction(
      actor,
      targetItem.outletId,
      'modify menu prices or availability'
    );
    if (!authCheck.allowed) {
      setAuthzError(authCheck.reason || 'Unauthorized');
      return { ok: false, error: authCheck.reason };
    }

    setMenuItems((prev) =>
      prev.map((m) =>
        m.id === itemId ? { ...m, ...patch, outletId: m.outletId } : m
      )
    );
    return { ok: true };
  };

  return (
    <CampusBiteContext.Provider
      value={{
        isLoggedIn,
        authUser,
        authReady,
        authBusy,
        authError,
        authzError,
        session: effectiveSession,
        actor,
        outlets,
        menuItems,
        orders,
        vendorApplications,
        cart,
        cartOutletId,
        studentTab,
        vendorTab,
        adminTab,
        selectedOutletId,
        reorderBanner,
        statusToasts,
        pendingVerification,
        setStudentTab,
        setVendorTab,
        setAdminTab,
        openOutletMenu,
        closeOutletMenu,
        clearReorderBanner,
        dismissStatusToast,
        dismissAuthzError,
        applyResolvedOutletDistances,
        signInWithGoogle,
        signInWithApple,
        setPhoneVerifiedPending,
        cancelPendingVerification,
        completeVerifiedLogin,
        markAwaitingRoleSelection,
        switchDemoAccount,
        loginAsApplicationAccount,
        logout,
        resetDemoData,
        updateStudentContext,
        submitVendorApplication,
        approveVendorApplication,
        rejectVendorApplication,
        setVendorAccountStatus,
        assignVendorOutlet,
        addToCart,
        updateCartQuantity,
        clearCart,
        submitOrder,
        reorderOrder,
        reorderFavoriteItem,
        updateOrderStatus,
        updateOrderDelay,
        updateOutletCapacity,
        togglePickupSlot,
        addMenuItem,
        updateMenuItem,
      }}
    >
      {children}
    </CampusBiteContext.Provider>
  );
}

export function useCampusBite() {
  const ctx = useContext(CampusBiteContext);
  if (!ctx) {
    throw new Error('useCampusBite must be used within CampusBiteProvider');
  }
  return ctx;
}
