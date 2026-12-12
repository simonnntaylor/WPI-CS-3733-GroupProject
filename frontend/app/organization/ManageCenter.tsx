"use client";
// Pop-up on the organization dashboard for managing ONE donation center,
// opened with the "Manage" button on a center in the Donation Centers list.
// The organization doesn't have the centers' logins, so this lets it:
//   - see the center's inventory and remove items from it
//   - add items to the center's inventory
//   - remove the whole donation center
//
// Backend endpoints used (all organization-only):
//   GET  /organization/listCenterInventory   { center, page, pageSize }
//   POST /organization/addCenterItem         { center, category, name, price, quantity }
//   POST /organization/removeCenterItem      { center, id }
//   POST /organization/removeDonationCenter  { center }

import { useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/api";

// One row of the center's inventory, as listCenterInventory sends it back.
type InventoryItem = {
  id: string;
  category: string;
  name: string;
  price: number;
  quantity: number;
};
type InventoryPage = {
  inventory: InventoryItem[];
  page: number;
  pageSize: number;
  total: number;
};

// The categories from the organization dashboard, used for the Add form's
// dropdowns and to show each item's allowed price range.
type Category = {
  name: string;
  items: { name: string; lowPrice: number; highPrice: number }[];
};

// How many inventory items to show per page.
const PAGE_SIZE = 8;

// Shared look for the small buttons and boxes in this pop-up.
const smallButton =
  "h-[36px] px-3 rounded-[7px] bg-TERTIARY text-white text-base font-semibold hover:brightness-110 disabled:opacity-40 cursor-pointer";
const smallBox = "h-[36px] px-2 rounded-[7px] bg-white text-black text-base";

export default function ManageCenter({
  center,
  categories,
  onClose,
  onChanged,
}: Readonly<{
  center: string; // the donation center's name
  categories: Category[];
  onClose: () => void; // close the pop-up
  onChanged: () => void; // tell the dashboard to reload (totals / center list)
}>) {
  // The page of inventory being shown, and how many items there are in total.
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // What's picked/typed in the Add form.
  const [category, setCategory] = useState("");
  const [itemName, setItemName] = useState("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("1");

  // A success (green) or error (red) message, and `busy` to disable the
  // buttons while a request is running.
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // The items in the picked category, and the item picked (for its price range).
  const categoryItems = categories.find((c) => c.name === category)?.items ?? [];
  const pickedItem = categoryItems.find((i) => i.name === itemName);

  // Ask the backend for one page of this center's inventory.
  function fetchInventory(forPage: number) {
    return apiGet<InventoryPage>("organization/listCenterInventory", {
      center,
      page: String(forPage),
      pageSize: String(PAGE_SIZE),
    })
      .then((res) => {
        setItems(res.inventory);
        setTotal(res.total);
      })
      .catch((err: Error) => setMessage({ ok: false, text: err.message }));
  }

  // Load page 1 when the pop-up opens.
  useEffect(() => {
    fetchInventory(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Previous / Next buttons.
  function goToPage(newPage: number) {
    setPage(newPage);
    fetchInventory(newPage);
  }

  // ✕ next to an item: remove it from the center's inventory.
  async function removeItem(item: InventoryItem) {
    if (!confirm(`Remove ${item.quantity} × ${item.name} (${item.category}) from ${center}?`)) return;
    setBusy(true);
    try {
      const res = await apiPost<{ message: string }>("organization/removeCenterItem", { center, id: item.id });
      setMessage({ ok: true, text: res.message });
      // If that was the last item on this page, go back a page.
      const newPage = items.length === 1 && page > 1 ? page - 1 : page;
      setPage(newPage);
      await fetchInventory(newPage);
      onChanged();
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  // Add form submitted: add the item to the center's inventory.
  async function addItem(e: React.SyntheticEvent) {
    e.preventDefault(); // stop the form from reloading the page
    setBusy(true);
    try {
      const res = await apiPost<{ message: string }>("organization/addCenterItem", {
        center,
        category,
        name: itemName,
        // The boxes hold text, so turn them into numbers. Empty = null, so
        // the backend says what's wrong.
        price: price.trim() === "" ? null : Number(price),
        quantity: Number(quantity),
      });
      setMessage({ ok: true, text: res.message });
      setPrice("");
      setQuantity("1");
      await fetchInventory(page);
      onChanged();
    } catch (err) {
      // e.g. "Price must be between $5 and $10"
      setMessage({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  // Remove Donation Center button: delete the whole center (and its login).
  async function removeCenter() {
    if (!confirm(`Remove the donation center "${center}"? This deletes its inventory, wish list and login.`)) return;
    setBusy(true);
    try {
      await apiPost("organization/removeDonationCenter", { center });
      onChanged();
      onClose();
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message });
      setBusy(false);
    }
  }

  return (
    // Dark see-through background over the whole dashboard. z-[1200] keeps
    // it above the navigation bar (z-[1100]).
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/60 p-10 font-sf">
      <div className="w-full max-w-3xl max-h-full overflow-y-auto rounded-[20px] bg-SECONDARY p-8 flex flex-col gap-5 text-NAVY">
        {/* Title and close button */}
        <div className="flex items-center justify-between">
          <h2 className="text-3xl font-bold">Manage {center}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-3xl px-2 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>

        {/* The center's inventory, with a ✕ to remove each item */}
        <section className="flex flex-col gap-2">
          <h3 className="text-xl font-semibold">Inventory ({total} items)</h3>
          {items.length === 0 ? (
            <p className="italic">No items in this center&apos;s inventory</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 rounded-[7px] bg-white/60 px-3 py-1 text-lg">
                  <span className="flex-1">
                    {item.name} <span className="text-TERTIARY">({item.category})</span>
                  </span>
                  <span>
                    {item.quantity} × ${item.price.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item)}
                    disabled={busy}
                    aria-label={`Remove ${item.name}`}
                    className="px-2 text-red-700 hover:text-red-500 disabled:opacity-40 cursor-pointer"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          {/* Previous / Page x of y / Next */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-4">
              <button type="button" disabled={page <= 1} onClick={() => goToPage(page - 1)} className={smallButton}>
                ‹ Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button type="button" disabled={page >= totalPages} onClick={() => goToPage(page + 1)} className={smallButton}>
                Next ›
              </button>
            </div>
          )}
        </section>

        {/* Add an item to the center's inventory */}
        <form onSubmit={addItem} className="flex flex-col gap-2">
          <h3 className="text-xl font-semibold">Add Item</h3>
          <div className="flex flex-wrap gap-2">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setItemName(""); // the old item isn't in the new category
              }}
              className={smallBox}
            >
              <option value="">Category</option>
              {categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              disabled={category === ""}
              className={smallBox}
            >
              <option value="">Item</option>
              {categoryItems.map((i) => (
                <option key={i.name} value={i.name}>
                  {i.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Price $"
              className={`${smallBox} w-[100px]`}
            />
            <input
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              aria-label="Quantity"
              className={`${smallBox} w-[70px]`}
            />
            <button type="submit" disabled={busy || itemName === ""} className={smallButton}>
              Add
            </button>
          </div>
          {/* The picked item's allowed price range, like on the donor page */}
          {pickedItem && (
            <p className="text-sm">
              Allowed price: ${pickedItem.lowPrice.toFixed(2)} - ${pickedItem.highPrice.toFixed(2)}
            </p>
          )}
        </form>

        {/* Result of the last action: green for success, red for errors */}
        {message && (
          <p className={`font-semibold ${message.ok ? "text-green-800" : "text-red-700"}`}>{message.text}</p>
        )}

        {/* Remove the whole donation center */}
        <button
          type="button"
          onClick={removeCenter}
          disabled={busy}
          className="self-start h-[42px] px-5 rounded-[10px] bg-red-700 text-white text-lg font-semibold hover:bg-red-600 disabled:opacity-40 cursor-pointer"
        >
          Remove Donation Center
        </button>
      </div>
    </div>
  );
}
