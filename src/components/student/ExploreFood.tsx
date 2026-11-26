import { useMemo, useState } from 'react';
import { Plus, Search, ShoppingBag } from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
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

const CATEGORIES = ['All', 'Snacks', 'Meals', 'Beverages', 'Quick Noodles'];

export function ExploreFood() {
  const {
    session,
    outlets,
    menuItems,
    orders,
    cart,
    addToCart,
    openOutletMenu,
  } = useCampusBite();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [sortBy, setSortBy] = useState<MatchFilter>('best_match');
  const [onlyFitsBreak, setOnlyFitsBreak] = useState(false);

  const outletEvaluations = useMemo(() => {
    const evals = outlets.map((o) =>
      evaluateOutletForBreak(
        o,
        menuItems,
        orders,
        session.locationId,
        session.breakMinutes
      )
    );
    return rankEvaluations(evals, sortBy);
  }, [outlets, menuItems, orders, session.locationId, session.breakMinutes, sortBy]);

  const evalMap = useMemo(() => {
    const map = new Map<string, (typeof outletEvaluations)[number]>();
    for (const ev of outletEvaluations) {
      map.set(ev.outlet.id, ev);
    }
    return map;
  }, [outletEvaluations]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return menuItems
      .filter((item) => {
        if (category !== 'All' && item.category !== category) return false;
        const ev = evalMap.get(item.outletId);
        if (onlyFitsBreak && ev?.fitStatus === 'not_recommended') return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          (ev?.outlet.name.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'lowest_price') return a.priceInr - b.priceInr;
        if (sortBy === 'fastest_prep') return a.prepMinutes - b.prepMinutes;
        const idxA = outletEvaluations.findIndex((e) => e.outlet.id === a.outletId);
        const idxB = outletEvaluations.findIndex((e) => e.outlet.id === b.outletId);
        return idxA - idxB;
      });
  }, [menuItems, category, query, onlyFitsBreak, sortBy, evalMap, outletEvaluations]);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Explore Campus Food
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare dishes across outlets against your {session.breakMinutes}-minute
            break window.
          </p>
        </div>

        {cartCount > 0 && cart[0] && (
          <button
            type="button"
            onClick={() => {
              const firstItem = menuItems.find((m) => m.id === cart[0].menuItemId);
              if (firstItem) openOutletMenu(firstItem.outletId);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer shrink-0"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Open Cart ({cartCount})</span>
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search food items"
              placeholder="Search dosa, samosa, sandwich, juice..."
              className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="md:col-span-4">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MatchFilter)}
              aria-label="Sort food items"
              className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="best_match">Sort: Best overall match</option>
              <option value="lowest_price">Sort: Lowest price</option>
              <option value="fastest_prep">Sort: Fastest preparation</option>
              <option value="nearest">Sort: Nearest outlet</option>
              <option value="least_crowded">Sort: Least crowded</option>
            </select>
          </div>

          <label className="md:col-span-3 inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyFitsBreak}
              onChange={(e) => setOnlyFitsBreak(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            <span>Hide outlets exceeding my break</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Dish Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            No dishes match your active filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('All');
              setOnlyFitsBreak(false);
            }}
            className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const ev = evalMap.get(item.outletId);
            if (!ev) return null;
            const canAdd =
              item.available &&
              item.estimatedStock > 0 &&
              ev.capacity.acceptingOrders;

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[4/3] bg-slate-100">
                    <ImageWithFallback
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate font-medium">
                        {ev.outlet.name} · {item.category}
                      </span>
                      <BreakFitIndicator
                        status={ev.fitStatus}
                        label={ev.fitLabel}
                      />
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        {item.name}
                      </h2>
                      <span className="text-base font-bold text-slate-900 font-mono tabular-nums shrink-0">
                        ₹{item.priceInr}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2">
                      {item.description}
                    </p>

                    <div className="pt-1 flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono tabular-nums">
                        {ev.walkingMinutes}m walk · ~{ev.prepWaitMinutes}m wait
                      </span>
                      <QueueConditionIndicator
                        condition={ev.capacity.queueCondition}
                        label={ev.capacity.queueLabel}
                      />
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openOutletMenu(item.outletId)}
                    className="text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
                  >
                    Open Outlet Menu
                  </button>

                  <button
                    type="button"
                    disabled={!canAdd}
                    onClick={() => {
                      addToCart(item);
                      openOutletMenu(item.outletId);
                    }}
                    className={`inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      canAdd
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
                        : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {!item.available || item.estimatedStock === 0
                        ? 'Sold Out'
                        : !ev.capacity.acceptingOrders
                          ? 'Counter Full'
                          : 'Add & Order'}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
