import React, { useState } from 'react';
import { Building2, Plus } from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import type { MenuItem } from '../../types/campus';
import { canAccessVendorWorkspace } from '../../utils/authz';
import { ImageWithFallback } from '../common/ImageWithFallback';
import { VendorAccountStatusIndicator } from '../common/StatusIndicators';
import { VendorStatusGate } from './VendorStatusGate';

export function VendorMenuManager() {
  const {
    session,
    actor,
    outlets,
    menuItems,
    addMenuItem,
    updateMenuItem,
    updateOutletCapacity,
  } = useCampusBite();

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] =
    useState<MenuItem['category']>('Snacks');
  const [newPrice, setNewPrice] = useState('35');
  const [newPrep, setNewPrep] = useState('5');
  const [newStock, setNewStock] = useState('20');
  const [newDesc, setNewDesc] = useState('');
  const [formError, setFormError] = useState('');

  const outlet = outlets.find((o) => o.id === session.vendorOutletId);
  if (!canAccessVendorWorkspace(actor) || !outlet) {
    return <VendorStatusGate />;
  }

  const outletItems = menuItems.filter((m) => m.outletId === outlet.id);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseInt(newPrice, 10);
    const prep = parseInt(newPrep, 10);
    const stock = parseInt(newStock, 10);

    if (!newName.trim()) {
      setFormError('Item name is required.');
      return;
    }
    if (Number.isNaN(price) || price <= 0) {
      setFormError('Enter a valid price in ₹.');
      return;
    }
    if (Number.isNaN(prep) || prep <= 0) {
      setFormError('Enter a valid preparation time in minutes.');
      return;
    }

    setFormError('');
    addMenuItem({
      outletId: outlet.id,
      name: newName.trim(),
      category: newCategory,
      description:
        newDesc.trim() || 'Freshly prepared at the campus counter.',
      priceInr: price,
      prepMinutes: prep,
      available: (stock || 1) > 0,
      estimatedStock: Number.isNaN(stock) ? 15 : Math.max(0, stock),
    });

    setNewName('');
    setNewDesc('');
    setShowAddForm(false);
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <VendorAccountStatusIndicator status={session.vendorStatus} compact />
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 rounded border border-slate-200">
              <Building2 className="w-3 h-3 text-slate-500" aria-hidden="true" />
              <span>Assigned Outlet ID: {outlet.id}</span>
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 tracking-tight">
            Menu &amp; Availability — {outlet.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Adjust item prices, preparation times, and food availability for your
            assigned outlet only.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              updateOutletCapacity(outlet.id, {
                pausedNewOrders: !outlet.pausedNewOrders,
              })
            }
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
              outlet.pausedNewOrders
                ? 'bg-red-600 text-white border-red-600'
                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {outlet.pausedNewOrders
              ? 'Outlet Paused (Click to Resume)'
              : 'Pause New Orders'}
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Food Item</span>
          </button>
        </div>
      </div>

      {/* Add New Item Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddItem}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Add New Menu Item to {outlet.name}
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-2">
              <label
                htmlFor="new-item-name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Item Name
              </label>
              <input
                id="new-item-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Cheese Corn Sandwich"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="new-item-cat"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Category
              </label>
              <select
                id="new-item-cat"
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(e.target.value as MenuItem['category'])
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="Snacks">Snacks</option>
                <option value="Meals">Meals</option>
                <option value="Beverages">Beverages</option>
                <option value="Quick Noodles">Quick Noodles</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="new-item-price"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Price (₹)
              </label>
              <input
                id="new-item-price"
                type="number"
                min={5}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="new-item-prep"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Prep (m)
                </label>
                <input
                  id="new-item-prep"
                  type="number"
                  min={1}
                  value={newPrep}
                  onChange={(e) => setNewPrep(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="new-item-stock"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Stock
                </label>
                <input
                  id="new-item-stock"
                  type="number"
                  min={0}
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="new-item-desc"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Short Description (optional)
            </label>
            <input
              id="new-item-desc"
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Ingredients or counter notes"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {formError}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              Save Food Item
            </button>
          </div>
        </form>
      )}

      {/* Editable Menu Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Item</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Price (₹)</th>
                <th className="py-3 px-4">Prep Time (min)</th>
                <th className="py-3 px-4">Est. Stock</th>
                <th className="py-3 px-4">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {outletItems.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-10 rounded-md overflow-hidden shrink-0 bg-slate-100">
                        <ImageWithFallback
                          src={item.image}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="font-semibold text-slate-900">
                        {item.name}
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {item.category}
                  </td>

                  <td className="py-3.5 px-4">
                    <input
                      type="number"
                      min={5}
                      aria-label={`Price for ${item.name}`}
                      value={item.priceInr}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (!Number.isNaN(v) && v > 0) {
                          updateMenuItem(item.id, { priceInr: v });
                        }
                      }}
                      className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </td>

                  <td className="py-3.5 px-4">
                    <input
                      type="number"
                      min={1}
                      aria-label={`Prep time for ${item.name}`}
                      value={item.prepMinutes}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (!Number.isNaN(v) && v > 0) {
                          updateMenuItem(item.id, { prepMinutes: v });
                        }
                      }}
                      className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </td>

                  <td className="py-3.5 px-4">
                    <input
                      type="number"
                      min={0}
                      aria-label={`Remaining stock for ${item.name}`}
                      value={item.estimatedStock}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (!Number.isNaN(v) && v >= 0) {
                          updateMenuItem(item.id, {
                            estimatedStock: v,
                            available: v > 0 ? item.available : false,
                          });
                        }
                      }}
                      className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </td>

                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() =>
                        updateMenuItem(item.id, { available: !item.available })
                      }
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap ${
                        item.available
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                      }`}
                    >
                      {item.available ? 'Available' : 'Unavailable'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
