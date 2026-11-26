import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  MapPin,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import { CAMPUS_LOCATIONS } from '../../data/seedData';
import type { MatchFilter } from '../../types/campus';
import {
  evaluateOutletForBreak,
  rankEvaluations,
} from '../../utils/matchingEngine';
import { ImageWithFallback } from '../common/ImageWithFallback';
import {
  BreakFitIndicator,
  QueueConditionIndicator,
} from '../common/StatusIndicators';
import { CampusMapPanel } from '../maps/CampusMapPanel';

const BREAK_PRESETS = [10, 15, 20, 30];

const MATCH_FILTERS: { id: MatchFilter; label: string }[] = [
  { id: 'best_match', label: 'Best overall match' },
  { id: 'lowest_price', label: 'Lowest price' },
  { id: 'fastest_prep', label: 'Fastest preparation' },
  { id: 'nearest', label: 'Nearest outlet' },
  { id: 'least_crowded', label: 'Least crowded' },
];

const FOOD_CATEGORIES = ['All', 'Snacks', 'Meals', 'Beverages', 'Quick Noodles'] as const;

export function StudentHome() {
  const {
    session,
    outlets,
    menuItems,
    orders,
    updateStudentContext,
    openOutletMenu,
    setStudentTab,
  } = useCampusBite();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [matchFilter, setMatchFilter] = useState<MatchFilter>('best_match');
  const [customBreakInput, setCustomBreakInput] = useState(
    String(session.breakMinutes)
  );

  const handleBreakChange = (minutes: number) => {
    const safe = Math.max(5, Math.min(90, minutes));
    updateStudentContext({ breakMinutes: safe });
    setCustomBreakInput(String(safe));
  };

  const evaluations = useMemo(() => {
    const base = outlets.map((outlet) =>
      evaluateOutletForBreak(
        outlet,
        menuItems,
        orders,
        session.locationId,
        session.breakMinutes
      )
    );
    return rankEvaluations(base, matchFilter);
  }, [outlets, menuItems, orders, session.locationId, session.breakMinutes, matchFilter]);

  const filteredEvaluations = useMemo(() => {
    return evaluations.filter((ev) => {
      const outletMenu = menuItems.filter((m) => m.outletId === ev.outlet.id);
      const matchesCategory =
        selectedCategory === 'All' ||
        outletMenu.some((m) => m.category === selectedCategory && m.available);

      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        ev.outlet.name.toLowerCase().includes(q) ||
        ev.outlet.cuisineSummary.toLowerCase().includes(q) ||
        outletMenu.some((m) => m.name.toLowerCase().includes(q));

      return matchesCategory && matchesSearch;
    });
  }, [evaluations, menuItems, selectedCategory, searchQuery]);

  const topRecommendations = filteredEvaluations.slice(0, 3);
  const fittingCount = evaluations.filter((e) => e.fitStatus === 'fits').length;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Hero / Break Context Control Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-slate-500">
              Student Break Planner · Illustrative Demo Data
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Welcome, {session.name}
            </h1>
            <p className="text-sm text-slate-600">
              Set your current campus location and break window. Estimates combine
              walking time, live counter workload, and a 2-minute pickup buffer.
            </p>
          </div>

          <div className="flex items-center gap-6 text-sm border-t lg:border-t-0 pt-4 lg:pt-0 border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Options fitting break</p>
              <p className="text-lg font-bold text-emerald-700 tabular-nums">
                {fittingCount} of {outlets.length} outlets
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <p className="text-xs text-slate-500">Active break window</p>
              <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">
                {session.breakMinutes} min
              </p>
            </div>
          </div>
        </div>

        {/* Interactive Break, Location & Search Controls */}
        <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          {/* Break duration */}
          <div className="md:col-span-5 space-y-2">
            <label
              htmlFor="break-duration-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Remaining Break Time (minutes)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {BREAK_PRESETS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => handleBreakChange(min)}
                    aria-pressed={session.breakMinutes === min}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      session.breakMinutes === min
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {min}m
                  </button>
                ))}
              </div>
              <div className="relative w-24">
                <input
                  id="break-duration-input"
                  type="number"
                  min={5}
                  max={90}
                  value={customBreakInput}
                  onChange={(e) => {
                    setCustomBreakInput(e.target.value);
                    const val = parseInt(e.target.value, 10);
                    if (!Number.isNaN(val) && val >= 5 && val <= 90) {
                      updateStudentContext({ breakMinutes: val });
                    }
                  }}
                  aria-label="Custom break minutes"
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* Campus Location Selector */}
          <div className="md:col-span-4 space-y-2">
            <label
              htmlFor="campus-location-select"
              className="block text-xs font-semibold text-slate-700"
            >
              Current Campus Location
            </label>
            <div className="relative">
              <MapPin
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <select
                id="campus-location-select"
                value={session.locationId}
                onChange={(e) =>
                  updateStudentContext({ locationId: e.target.value })
                }
                className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {CAMPUS_LOCATIONS.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.zone})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Search food & outlets */}
          <div className="md:col-span-3 space-y-2">
            <label
              htmlFor="home-food-search"
              className="block text-xs font-semibold text-slate-700"
            >
              Search Food or Outlets
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="home-food-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Samosa, dosa, juice..."
                className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Smart Food Matching Engine */}
      <section aria-labelledby="smart-match-heading" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2
              id="smart-match-heading"
              className="text-xl font-bold text-slate-900 tracking-tight"
            >
              Best food options for your break
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Ranked using estimated walking time, counter workload, and price. Times
              are live estimates, not guarantees.
            </p>
          </div>

          {/* 5 Requested Ranking Filters */}
          <div
            role="group"
            aria-label="Sort food recommendations"
            className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg"
          >
            <SlidersHorizontal
              className="w-3.5 h-3.5 text-slate-500 ml-2 mr-1 hidden sm:block"
              aria-hidden="true"
            />
            {MATCH_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setMatchFilter(f.id)}
                aria-pressed={matchFilter === f.id}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  matchFilter === f.id
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {topRecommendations.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              No outlets match your current search or category filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
              }}
              className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {topRecommendations.map((ev, index) => (
              <article
                key={ev.outlet.id}
                className={`bg-white border rounded-xl p-5 flex flex-col justify-between gap-4 transition-shadow hover:shadow-sm ${
                  index === 0 && ev.fitStatus === 'fits'
                    ? 'border-emerald-300'
                    : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500 font-medium">
                        {index === 0 ? 'Top match' : `Option ${index + 1}`} ·{' '}
                        {ev.outlet.priceRangeLabel}
                      </p>
                      <h3 className="mt-0.5 text-base font-bold text-slate-900">
                        {ev.outlet.name}
                      </h3>
                    </div>
                    <BreakFitIndicator
                      status={ev.fitStatus}
                      label={ev.fitLabel}
                    />
                  </div>

                  {/* Time breakdown math */}
                  <div className="grid grid-cols-4 gap-2 py-3 border-y border-slate-100 text-center">
                    <div>
                      <p className="text-xs text-slate-500">Walk</p>
                      <p className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                        {ev.walkingMinutes}m
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Est. Prep</p>
                      <p className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                        {ev.prepWaitMinutes}m
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Buffer</p>
                      <p className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                        {ev.collectionBufferMinutes}m
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Total</p>
                      <p
                        className={`text-sm font-bold font-mono tabular-nums ${
                          ev.fitStatus === 'fits'
                            ? 'text-emerald-700'
                            : ev.fitStatus === 'tight'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {ev.totalEstimatedMinutes}m
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {ev.reason}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <QueueConditionIndicator
                    condition={ev.capacity.queueCondition}
                    label={ev.capacity.queueLabel}
                  />
                  <button
                    type="button"
                    onClick={() => openOutletMenu(ev.outlet.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>View Menu</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Food Categories & All Campus Outlets */}
      <section aria-labelledby="outlets-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2
              id="outlets-heading"
              className="text-xl font-bold text-slate-900 tracking-tight"
            >
              Campus Food Outlets
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Live availability and queue indicators updated directly by outlet
              counters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {FOOD_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                aria-pressed={selectedCategory === cat}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredEvaluations.map((ev) => (
            <article
              key={ev.outlet.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col sm:flex-row transition-shadow hover:shadow-sm"
            >
              <div className="sm:w-52 aspect-[4/3] sm:aspect-auto shrink-0 bg-slate-100">
                <ImageWithFallback
                  src={ev.outlet.image}
                  alt={ev.outlet.name}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {ev.outlet.name}
                    </h3>
                    <BreakFitIndicator
                      status={ev.fitStatus}
                      label={ev.fitLabel}
                    />
                  </div>
                  <p className="text-xs text-slate-600">
                    {ev.outlet.cuisineSummary}
                  </p>

                  <div className="pt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                    <span>{ev.distanceMeters}m</span>
                    <span aria-hidden="true">·</span>
                    <span>{ev.walkingMinutes} min walk</span>
                    <span aria-hidden="true">·</span>
                    <span>~{ev.prepWaitMinutes} min prep</span>
                    <span aria-hidden="true">·</span>
                    <span>{ev.outlet.priceRangeLabel}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <QueueConditionIndicator
                      condition={ev.capacity.queueCondition}
                      label={ev.capacity.queueLabel}
                    />
                    <p className="text-xs text-slate-500 tabular-nums">
                      {ev.outlet.pausedNewOrders
                        ? 'Temporarily paused'
                        : `${ev.availableItemsCount} ${ev.availableItemsCount === 1 ? 'item' : 'items'} · ${ev.capacity.safeOnlineOrdersRemaining} online ${ev.capacity.safeOnlineOrdersRemaining === 1 ? 'slot' : 'slots'} left`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openOutletMenu(ev.outlet.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>View Menu</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="pt-2 flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Wait times reflect vendor-entered walk-in estimates plus active online
              pre-orders.
            </span>
          </span>
          <button
            type="button"
            onClick={() => setStudentTab('explore')}
            className="font-semibold text-slate-800 hover:underline cursor-pointer"
          >
            Browse all dishes
          </button>
        </div>
      </section>

      <CampusMapPanel evaluations={evaluations} />
    </main>
  );
}
