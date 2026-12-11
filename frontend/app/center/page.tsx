"use client";
// Runs in the browser, so it can fetch data after the page loads.
// (The tab title / metadata lives in ./layout.tsx, since Next.js doesn't allow
// metadata in "use client" files.)

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "aws-amplify/auth";
import { apiGet, apiPost } from "@/lib/api";

// What GET /donationCenter/showDashboard sends back. Must match the ok({...})
// in backend/lambda/donationCenter/showDashboard/index.ts.
type InventoryItem = {
  id: string;
  category: string;
  name: string;
  price: number; // per unit, set by the donor
  quantity: number;
};
type Dashboard = {
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  wishList: WishListItem[];
  inventory: InventoryItem[];
  totalItems: number;
  totalValue: number;
};

// One thing on the wish list: a category item, e.g. X7 in CS3733Swag.
type WishListItem = {
  category: string;
  name: string;
};

type InventoryPage = {
  inventory: InventoryItem[];
  page: number;
  pageSize: number;
  total: number;
};

const PAGE_SIZE = 10;

// Formats a number as dollars, e.g. 176 -> "$176.00", 1234.5 -> "$1,234.50".
function money(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

// Full-screen navy background with a message in the middle. Used while the
// dashboard is loading, and if loading fails.
function StatusScreen({ message }: Readonly<{ message: string }>) {
  return (
    <div className="h-screen w-full flex items-center justify-center bg-NAVY font-sf text-SECONDARY text-3xl font-semibold">
      {message}
    </div>
  );
}

export default function Center() {
  const router = useRouter();
  // The dashboard from the backend (null until it arrives), and an error
  // message if the request failed.
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [isRemoving, setIsRemoving] = useState(false);
  // Paginated inventory from GET /donationCenter/listInventory.
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState("");

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Add Wishlist Item: every category (for the first dropdown), the items in
  // the picked category (for the second dropdown), what's picked, and a
  // success/error message to show under the wish list.
  const [categories, setCategories] = useState<string[]>([]);
  const [categoryItems, setCategoryItems] = useState<string[]>([]);
  const [wishCategory, setWishCategory] = useState("");
  const [wishItem, setWishItem] = useState("");
  const [wishMessage, setWishMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Re-fetch the dashboard after a wish list change, so the list updates.
  async function reloadDashboard() {
    setData(await apiGet<Dashboard>("donationCenter/showDashboard"));
  }

  // First dropdown changed: remember the category and load its items
  // into the second dropdown (GET /donor/listCategoryItems?categoryName=...).
  async function pickWishCategory(category: string) {
    setWishCategory(category);
    setWishItem("");
    setCategoryItems([]);
    if (category === "") return;
    const res = await apiGet<{ items: { item_name: string }[] }>("donor/listCategoryItems", {
      categoryName: category,
    });
    setCategoryItems(res.items.map((item) => item.item_name));
  }

  // Add Wishlist Item: POST /donationCenter/addWishlistItem { category, name }
  async function addWishlistItem(e: React.SyntheticEvent) {
    e.preventDefault(); // stop the form from reloading the page
    try {
      const res = await apiPost<{ message: string }>("donationCenter/addWishlistItem", {
        category: wishCategory,
        name: wishItem,
      });
      setWishMessage({ ok: true, text: res.message });
      setWishItem("");
      await reloadDashboard();
    } catch (err) {
      // e.g. "Item is already on the wish list"
      setWishMessage({ ok: false, text: (err as Error).message });
    }
  }

  // Remove Wishlist Item: POST /donationCenter/removeWishlistItem { category, name }
  async function removeWishlistItem(item: WishListItem) {
    try {
      const res = await apiPost<{ message: string }>("donationCenter/removeWishlistItem", {
        category: item.category,
        name: item.name,
      });
      setWishMessage({ ok: true, text: res.message });
      await reloadDashboard();
    } catch (err) {
      setWishMessage({ ok: false, text: (err as Error).message });
    }
  }

  function fetchInventory(forPage: number) {
    return apiGet<InventoryPage>("donationCenter/listInventory", {
      page: String(forPage),
      pageSize: String(PAGE_SIZE),
    })
      .then((res) => {
        setInventory(res.inventory);
        setTotal(res.total);
      })
      .catch((e: Error) => {
        setInventoryError(e.message);
        setInventory([]);
        setTotal(0);
      })
      .finally(() => setInventoryLoading(false));
  }

  function loadInventory(newPage: number) {
    setPage(newPage);
    setInventoryLoading(true);
    setInventoryError("");
    fetchInventory(newPage);
  }

  async function removeCenter() {
    if (isRemoving) return;
    if (!window.confirm("Are you sure you want to remove this donation center from the Organization?")) {
      return;
    }

    setIsRemoving(true);
    try {
      await apiPost("donationCenter/remove", { confirm: true });
      try {
        await signOut();
      } catch {
        // The database removal succeeded; do not leave the user stuck here.
      }
      router.replace("/");
    } catch (e) {
      alert((e as Error).message);
      setIsRemoving(false);
    }
  }

  // Fetch the dashboard once when the page first loads. The empty [] at the
  // end means "run once", not on every re-render.
  // apiGet attaches the login token, so the backend knows which center this is.
  useEffect(() => {
    apiGet<Dashboard>("donationCenter/showDashboard")
      .then(setData)
      .catch((e: Error) => setError(e.message));
    fetchInventory(1);
    // Every category, for the Add Wishlist Item dropdown.
    apiGet<{ categories: string[] }>("donor/listCategories")
      .then((res) => setCategories(res.categories))
      .catch((e: Error) => setWishMessage({ ok: false, text: e.message }));
  }, []);

  // e.g. "Donation center not found", or "Unauthorized" if nobody is logged in.
  if (error) return <StatusScreen message={error} />;
  if (!data) return <StatusScreen message="Loading..." />;

  return (
    <div className="h-screen min-h-[600px] w-full p-[50px] flex bg-NAVY font-sf text-white">
      {/* Main light panel */}
      <div className="flex-1 min-h-0 flex flex-col items-center gap-2.5 rounded-[32px] bg-SECONDARY">
        {/* Header */}
        <header className="w-full p-5 grid grid-cols-2 gap-2.5">
          <div className="flex items-center">
            <div className="flex flex-col">
              <p className="text-[55px] leading-[45px] font-black italic whitespace-nowrap">
                Donazion
              </p>
              <p className="text-[15px] font-light tracking-[6px] text-center [font-stretch:132%]">
                one box at a time
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-5">
            {/* Which center is logged in, and its address */}
            <div className="text-right">
              <p className="text-2xl font-bold">{data.name}</p>
              <p className="text-base">{data.address}</p>
            </div>
            <button
              type="button"
              onClick={removeCenter}
              disabled={isRemoving}
              className="h-full px-5 py-[7px] rounded-[32px] bg-[#eb4c46] text-xl leading-tight font-semibold whitespace-nowrap hover:brightness-95 disabled:opacity-60 disabled:cursor-not-allowed transition"
            >
              {isRemoving ? "Removing..." : "Remove from Organization"}
            </button>
          </div>
        </header>

        {/* Line under the header */}
        <div className="self-stretch mx-[50px] h-px bg-black" />

        {/* Main content: wish list on the left, inventory on the right */}
        <main className="flex-1 min-h-0 w-full p-5 flex gap-[30px]">
          {/* Wish list panel */}
          <section className="w-[400px] shrink-0 flex flex-col gap-2.5 rounded-[32px] overflow-hidden">
            <div className="p-2.5 bg-TERTIARY">
              <h2 className="text-5xl leading-tight font-bold whitespace-nowrap">Wish list items</h2>
            </div>
            <ul className="flex-1 min-h-0 flex flex-col gap-[5px] overflow-y-auto">
              {/* The category items this center wants donated */}
              {data.wishList.length === 0 && (
                <li className="p-2.5 text-2xl italic">Nothing on the wish list yet</li>
              )}
              {data.wishList.map((item) => (
                <li
                  key={item.category + "/" + item.name}
                  className="p-2.5 rounded-lg flex items-center justify-between gap-3"
                >
                  <span className="min-w-0 truncate text-[32px] leading-tight font-semibold">
                    {item.name} <span className="text-xl font-normal">({item.category})</span>
                  </span>
                  {/* BUTTON (✕): Remove Wishlist Item use case. */}
                  <button
                    type="button"
                    onClick={() => removeWishlistItem(item)}
                    aria-label={`Remove ${item.name} from the wish list`}
                    className="shrink-0 h-9 w-9 rounded-full bg-TERTIARY text-NAVY text-xl font-bold hover:brightness-95"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            {/* Result of the last add/remove: green for success, red for errors */}
            {wishMessage && (
              <p className={`px-2.5 text-base font-semibold ${wishMessage.ok ? "text-green-800" : "text-red-700"}`}>
                {wishMessage.text}
              </p>
            )}
            {/* Add Wishlist Item use case: pick a category, then one of its
                items, then press Add. */}
            <form onSubmit={addWishlistItem} className="p-4 flex flex-col gap-2 bg-TERTIARY">
              <label htmlFor="wish-category" className="sr-only">
                Category
              </label>
              <select
                id="wish-category"
                value={wishCategory}
                onChange={(e) => pickWishCategory(e.target.value)}
                className="h-10 px-2 rounded-xl bg-SECONDARY text-NAVY text-[17px]"
              >
                <option value="">Pick a category</option>
                {categories.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <label htmlFor="wish-item" className="sr-only">
                  Category item
                </label>
                <select
                  id="wish-item"
                  value={wishItem}
                  onChange={(e) => setWishItem(e.target.value)}
                  disabled={wishCategory === ""}
                  className="flex-1 min-w-0 h-10 px-2 rounded-xl bg-SECONDARY text-NAVY text-[17px] disabled:opacity-50"
                >
                  <option value="">Pick an item</option>
                  {categoryItems.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={wishItem === ""}
                  className="h-10 px-5 rounded-xl bg-SECONDARY text-NAVY text-[17px] font-semibold whitespace-nowrap hover:brightness-95 disabled:opacity-50"
                >
                  Add
                </button>
              </div>
            </form>
          </section>

          {/* Inventory panel */}
          <section className="flex-1 min-w-0 flex flex-col gap-2.5 rounded-[32px] border-2 border-TERTIARY overflow-hidden">
            <div className="px-5 py-2.5 grid grid-cols-2 gap-5 bg-TERTIARY text-NAVY font-semibold">
              <h2 className="h-10 flex items-end text-[32px] leading-tight">Inventory</h2>
              <div className="grid grid-cols-2 gap-5 text-xl leading-tight text-center whitespace-nowrap">
                <p className="h-10 flex items-end justify-center">Total Items: {data.totalItems.toLocaleString()}</p>
                <p className="h-10 flex items-end justify-center">Total Value: {money(data.totalValue)}</p>
              </div>
            </div>
            {/* Items fill a column top to bottom, then wrap into the next column */}
            <ul className="flex-1 min-h-0 flex flex-col flex-wrap content-start gap-[5px] overflow-x-auto">
              {inventoryLoading && (
                <li className="w-[332px] h-10 px-5 flex items-end text-2xl italic">
                  Loading...
                </li>
              )}
              {!inventoryLoading && inventoryError && (
                <li className="w-[332px] h-10 px-5 flex items-end text-2xl text-red-600">
                  {inventoryError}
                </li>
              )}
              {!inventoryLoading && !inventoryError && inventory.length === 0 && (
                <li className="w-[332px] h-10 px-5 flex items-end text-2xl italic">
                  No items yet
                </li>
              )}
              {/* key={item.id}: the same item name can appear twice (different
                  donor prices), but each row's id is unique. */}
              {!inventoryLoading &&
                !inventoryError &&
                inventory.map((item) => (
                  <li
                    key={item.id}
                    title={`${item.category}: ${item.quantity} x ${money(item.price)}`}
                    className="w-[332px] h-10 px-5 flex items-end justify-between gap-2 rounded-[20px] text-2xl leading-tight font-semibold"
                  >
                    <span className="truncate">
                      {item.name} <span className="font-normal">x{item.quantity}</span>
                    </span>
                    <span className="text-lg font-normal">{money(item.price)}</span>
                  </li>
                ))}
            </ul>
            <div className="h-[92px] p-6 flex items-center justify-between gap-3 bg-TERTIARY">
              {/* Pagination: Previous / Next page for the center's inventory. */}
              <div className="flex items-center gap-3 text-NAVY text-[17px] font-semibold">
                <button
                  type="button"
                  disabled={inventoryLoading || page <= 1}
                  onClick={() => loadInventory(page - 1)}
                  className="h-11 px-4 rounded-xl bg-SECONDARY text-NAVY whitespace-nowrap hover:brightness-95 disabled:opacity-40 transition"
                >
                  ‹ Previous
                </button>
                <span className="whitespace-nowrap">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={inventoryLoading || page >= totalPages}
                  onClick={() => loadInventory(page + 1)}
                  className="h-11 px-4 rounded-xl bg-SECONDARY text-NAVY whitespace-nowrap hover:brightness-95 disabled:opacity-40 transition"
                >
                  Next ›
                </button>
              </div>
              {/* Items only get into inventory when a donor completes a box
                  donation, so there are no add/remove buttons here. */}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
