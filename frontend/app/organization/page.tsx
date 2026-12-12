"use client";
// Organization dashboard (Figma: "Main Admin Panel").
// Runs in the browser, so it can fetch data after the page loads.
// (The tab title / metadata lives in ./layout.tsx, since Next.js doesn't allow
// metadata in "use client" files.)

import { useEffect, useState } from "react";
import Image from "next/image";
import { apiGet, apiPost } from "@/lib/api";
import { parseCategoryItemsCsv, type CsvCategoryItem } from "@/lib/csv";
import ManageCenter from "./ManageCenter";

// What GET /organization/showDashboard sends back. Must match the ok({...})
// in backend/lambda/organization/showDashboard/index.ts.
type Center = {
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  totalItems: number;
  totalValue: number;
};
type Category = {
  name: string;
  itemCount: number; // how many category items (e.g. Clothing: Shoes, Jacket = 2)
  items: CategoryItem[];
};
// One category item, e.g. Shoes, allowed to be priced from $10 to $30.
type CategoryItem = {
  name: string;
  lowPrice: number;
  highPrice: number;
};
type OrgDashboard = {
  centers: Center[];
  categories: Category[];
};

// Formats a number as dollars, e.g. 176 -> "$176.00", 1234.5 -> "$1,234.50".
function money(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

// Navy background with the faint box pattern from Figma, repeated across the
// whole screen (all the tiles in the design are the same box graphic).
const tiledBackground = {
  backgroundImage: "url(/organization/box-tile.svg)",
  backgroundSize: "379px 245px", // 369x235 tile + 10px gap, like the Figma grid
};

// Full-screen message, used while loading and if loading fails.
function StatusScreen({ message }: Readonly<{ message: string }>) {
  return (
    <div
      className="h-screen w-full flex items-center justify-center bg-NAVY font-sf text-SECONDARY text-3xl font-semibold"
      style={tiledBackground}
    >
      {message}
    </div>
  );
}

// What GET /organization/listDonationCenters sends back: one page of centers.
type CenterPage = {
  centers: Center[];
  page: number;
  pageSize: number;
  total: number; // how many centers there are, across all pages
};

// How many donation centers to show per page.
const PAGE_SIZE = 5;

export default function Organization() {
  // The dashboard from the backend (null until it arrives), and an error
  // message if the request failed.
  const [data, setData] = useState<OrgDashboard | null>(null);
  const [error, setError] = useState("");

  // Add/remove category: the name typed in the box, a success/error message
  // to show under it, and `busy` to disable the buttons while a request runs.
  const [newCategory, setNewCategory] = useState("");
  const [categoryMessage, setCategoryMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Names of the categories whose items are showing (opened with the chevron).
  // Any number can be open at once.
  const [openCategories, setOpenCategories] = useState<string[]>([]);

  // Open a category if it's closed, close it if it's open.
  function toggleCategory(name: string) {
    setOpenCategories((open) =>
      open.includes(name) ? open.filter((n) => n !== name) : [...open, name]
    );
  }

  // Add Category Item: which category's form is open (null = none, only one
  // at a time), what's typed in it, and a success/error message for it.
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [newItemName, setNewItemName] = useState("");
  const [newItemLow, setNewItemLow] = useState("");
  const [newItemHigh, setNewItemHigh] = useState("");
  const [itemMessage, setItemMessage] = useState<{ category: string; ok: boolean; text: string } | null>(null);

  // Show the Add Category Item form under a category, with empty boxes.
  function openAddItem(category: string) {
    setAddingTo(category);
    setNewItemName("");
    setNewItemLow("");
    setNewItemHigh("");
    setItemMessage(null);
  }

  // Edit Category Item: which item is being edited (null = none, only one at
  // a time) and what's typed in its price boxes. Messages reuse itemMessage.
  // Only prices can be edited: item names are permanent (see db/schema.sql).
  const [editing, setEditing] = useState<{ category: string; name: string } | null>(null);
  const [editLow, setEditLow] = useState("");
  const [editHigh, setEditHigh] = useState("");

  // Pencil clicked: turn that item's prices into boxes filled with its
  // current low and high price.
  function openEditItem(category: string, item: CategoryItem) {
    setEditing({ category, name: item.name });
    setEditLow(String(item.lowPrice));
    setEditHigh(String(item.highPrice));
    setItemMessage(null);
  }

  // List DonationCenters: which page we're on (starts at 1), that page's
  // centers (with their totals), and how many centers there are in total.
  const [centerPage, setCenterPage] = useState(1);
  const [centers, setCenters] = useState<Center[]>([]);
  const [centerTotal, setCenterTotal] = useState(0);
  const [centersError, setCentersError] = useState("");

  // The center whose "Manage" pop-up is open (null = none). See ManageCenter.tsx.
  const [managing, setManaging] = useState<string | null>(null);

  // How many pages there are, e.g. 12 centers at 5 per page = 3 pages.
  const totalCenterPages = Math.max(1, Math.ceil(centerTotal / PAGE_SIZE));

  // Load one page of donation centers:
  // GET /organization/listDonationCenters?page=...&pageSize=...
  function loadCenters(page: number) {
    setCenterPage(page);
    setCentersError("");
    apiGet<CenterPage>("organization/listDonationCenters", {
      page: String(page),
      pageSize: String(PAGE_SIZE),
    })
      .then((res) => {
        // If this page is now empty (e.g. its last center was removed), go
        // back one page instead of showing an empty list.
        if (res.centers.length === 0 && page > 1) {
          loadCenters(page - 1);
          return;
        }
        setCenters(res.centers);
        setCenterTotal(res.total);
      })
      .catch((e: Error) => setCentersError(e.message));
  }

  // Fetch the dashboard (categories) and page 1 of the donation centers once
  // when the page first loads. The empty [] at the end means "run once".
  useEffect(() => {
    apiGet<OrgDashboard>("organization/showDashboard")
      .then(setData)
      .catch((e: Error) => setError(e.message));
    apiGet<CenterPage>("organization/listDonationCenters", { page: "1", pageSize: String(PAGE_SIZE) })
      .then((res) => {
        setCenters(res.centers);
        setCenterTotal(res.total);
      })
      .catch((e: Error) => setCentersError(e.message));
  }, []);

  // Re-fetch the dashboard after a change, so the lists and counts update.
  async function reload() {
    setData(await apiGet<OrgDashboard>("organization/showDashboard"));
  }

  // Add Category: POST /organization/addCategory { name }
  async function handleAddCategory(e: React.SyntheticEvent) {
    e.preventDefault(); // stop the form from reloading the page
    setBusy(true);
    try {
      const res = await apiPost<{ message: string }>("organization/addCategory", { name: newCategory });
      setCategoryMessage({ ok: true, text: res.message });
      setNewCategory("");
      await reload();
    } catch (err) {
      // e.g. "Category already exists" or "Category name can't be an empty string"
      setCategoryMessage({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  // Add Category Item: POST /organization/addCategoryItem
  //   { category, name, lowPrice, highPrice }
  async function handleAddCategoryItem(e: React.SyntheticEvent, category: string) {
    e.preventDefault(); // stop the form from reloading the page
    setBusy(true);
    try {
      // The boxes hold text, so turn the prices into numbers. An empty box
      // is sent as null so the backend says "Prices must be numbers".
      const res = await apiPost<{ message: string }>("organization/uploadCategoryItems", {
        category,
        items: [{
          name: newItemName,
          lowPrice: newItemLow.trim() === "" ? null : Number(newItemLow),
          highPrice: newItemHigh.trim() === "" ? null : Number(newItemHigh),
        }],
      });
      setItemMessage({ category, ok: true, text: res.message });
      setAddingTo(null); // close the form
      await reload(); // so the new item and the count show up
    } catch (err) {
      // e.g. "Low price cannot exceed high price" or "Category item already exists"
      setItemMessage({ category, ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  // Upload Category Items: read a CSV file and add every item in it to the
  // category with POST /organization/uploadCategoryItems { category, items }
  // The file reading rules (one "name, low price, high price" per line) are
  // in lib/csv.ts.
  async function handleUploadCsv(e: React.ChangeEvent<HTMLInputElement>, category: string) {
    const file = e.target.files?.[0];
    // Clear the picker so picking the same file again still works.
    e.target.value = "";
    if (!file) return;

    // 1. Read the file and turn its lines into items. If the file has a
    //    mistake, show the message and stop.
    let items: CsvCategoryItem[];
    try {
      items = parseCategoryItemsCsv(await file.text());
    } catch (err) {
      setItemMessage({ category, ok: false, text: (err as Error).message });
      return;
    }

    // 2. Send them all at once. The backend checks the names and prices.
    setBusy(true);
    try {
      await apiPost<{ message: string }>("organization/uploadCategoryItems", { category, items });
      setItemMessage({ category, ok: true, text: `Uploaded ${items.length} item(s) from ${file.name}` });
    } catch (err) {
      // e.g. "Category item already exists: X1" or "Low price cannot exceed high price"
      setItemMessage({ category, ok: false, text: (err as Error).message });
    } finally {
      await reload(); // so the new items and the count show up
      setBusy(false);
    }
  }

  // Edit Category Item: POST /organization/editCategoryItem
  //   { category, name, lowPrice, highPrice }
  async function handleEditCategoryItem(e: React.SyntheticEvent) {
    e.preventDefault(); // stop the form from reloading the page
    if (!editing) return;
    const { category, name } = editing;
    setBusy(true);
    try {
      // Same as Add: turn the price boxes into numbers, empty = null.
      const res = await apiPost<{ message: string }>("organization/editCategoryItem", {
        category,
        name,
        lowPrice: editLow.trim() === "" ? null : Number(editLow),
        highPrice: editHigh.trim() === "" ? null : Number(editHigh),
      });
      setItemMessage({ category, ok: true, text: res.message });
      setEditing(null); // back to the normal row
      await reload(); // so the new prices show up
    } catch (err) {
      // e.g. "Low price cannot exceed high price"
      setItemMessage({ category, ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  // Remove Category Item: POST /organization/removeCategoryItem
  //   { category, name }
  async function handleRemoveCategoryItem(category: string, name: string) {
    if (!confirm(`Remove the "${name}" item from "${category}"?`)) return;
    setBusy(true);
    try {
      const res = await apiPost<{ message: string }>("organization/removeCategoryItem", {
        category,
        name,
      });
      setItemMessage({ category, ok: true, text: res.message });
      if (editing?.category === category && editing.name === name) setEditing(null);
    } catch (err) {
      setItemMessage({ category, ok: false, text: (err as Error).message });
    } finally {
      await reload();
      setBusy(false);
    }
  }

  // Remove Category: POST /organization/removeCategory { name }
  async function handleRemoveCategory(name: string) {
    if (!confirm(`Remove the "${name}" category and all of its items?`)) return;
    setBusy(true);
    try {
      const res = await apiPost<{ message: string }>("organization/removeCategory", { name });
      setCategoryMessage({ ok: true, text: res.message });
    } catch (err) {
      // e.g. "Category is still in a donation center's inventory. Remove those items first."
      setCategoryMessage({ ok: false, text: (err as Error).message });
    } finally {
      await reload(); // refresh either way, in case the list changed
      setBusy(false);
    }
  }

  // e.g. "Unauthorized" if nobody is logged in.
  if (error) return <StatusScreen message={error} />;
  if (!data) return <StatusScreen message="Loading..." />;

  return (
    <div
      className="h-screen min-h-[600px] w-full p-[50px] flex bg-NAVY font-sans text-black"
      style={tiledBackground}
    >
      {/* Outer see-through box holding everything */}
      <div className="flex-1 min-h-0 p-[26px] flex gap-[26px] rounded-[41px] bg-gradient-to-b from-[rgba(193,205,236,0.4)] to-[rgba(153,160,179,0.4)]">
        {/* Left column: title card + categories */}
        <div className="w-[466px] shrink-0 flex flex-col gap-[23px]">
          {/* Title card */}
          <div className="h-[146px] shrink-0 px-[14px] flex flex-col justify-center rounded-[14px] bg-SECONDARY shadow-[0px_0px_8px_0px_rgba(0,0,0,0.6)] font-sf">
            <p className="text-[96px] leading-none font-black italic whitespace-nowrap">Donazion</p>
            <p className="text-[30px] font-light tracking-[10.2px] [font-stretch:132%] whitespace-nowrap">
              one box at a time
            </p>
          </div>

          {/* Categories panel */}
          <section className="flex-1 min-h-0 px-[14px] pt-[10px] pb-[14px] flex flex-col gap-[10px] rounded-[14px] bg-SECONDARY/75 shadow-[0px_0px_8px_0px_rgba(0,0,0,0.5)]">
            <h2 className="px-[5px] text-xl font-semibold">Categories</h2>
            <ul className="flex-1 min-h-0 flex flex-col gap-[27px] overflow-y-auto">
              {data.categories.length === 0 && (
                <li className="px-[5px] text-xl italic">No categories yet</li>
              )}
              {data.categories.map((category) => {
                const isOpen = openCategories.includes(category.name);
                return (
                  <li key={category.name} className="shrink-0 bg-NAVY text-white">
                    {/* Top part of the card: same 78px tall layout as the design. */}
                    <div className="relative h-[78px] px-4 py-4">
                      <p className="text-2xl font-semibold">{category.name}</p>
                      {/* BUTTON (chevron + count): show / hide this category's items.
                          The chevron points right when closed and down when open. */}
                      <button
                        type="button"
                        onClick={() => toggleCategory(category.name)}
                        aria-expanded={isOpen}
                        className="absolute left-[162px] bottom-[10px] flex items-center text-xl font-semibold hover:text-SECONDARY"
                      >
                        <Image
                          src="/organization/chevron-right.svg"
                          alt=""
                          width={22}
                          height={22}
                          unoptimized
                          className={`transition-transform ${isOpen ? "rotate-90" : ""}`}
                        />
                        {category.itemCount} {category.itemCount === 1 ? "Item" : "Items"}
                      </button>
                      {/* BUTTON (Remove): Remove Category use case.
                          Not in the Figma frame, added so the use case can be done. */}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRemoveCategory(category.name)}
                        className="absolute right-3 bottom-2 text-sm text-SECONDARY hover:text-white hover:underline disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>

                    {/* The category's items, shown when the chevron is open:
                        each item's name and its allowed price range. */}
                    {isOpen && (
                      <ul className="px-4 pb-4 flex flex-col gap-2 border-t border-SECONDARY/30 pt-3">
                        {category.items.length === 0 && (
                          <li className="text-lg italic text-SECONDARY">No items in this category yet</li>
                        )}
                        {category.items.map((item) =>
                          editing?.category === category.name && editing.name === item.name ? (
                            // Edit Category Item: the prices turn into boxes
                            // (the name stays as text). Save or ✕ to cancel.
                            <li key={item.name}>
                              <form onSubmit={handleEditCategoryItem} className="flex items-center gap-2">
                                <span className="flex-1 min-w-0 truncate text-lg">{item.name}</span>
                                <label className="sr-only" htmlFor="edit-item-low">
                                  Low price
                                </label>
                                <input
                                  id="edit-item-low"
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={editLow}
                                  onChange={(e) => setEditLow(e.target.value)}
                                  autoFocus
                                  className="w-[72px] h-[36px] px-2 rounded-[7px] bg-white text-black text-base"
                                />
                                <label className="sr-only" htmlFor="edit-item-high">
                                  High price
                                </label>
                                <input
                                  id="edit-item-high"
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={editHigh}
                                  onChange={(e) => setEditHigh(e.target.value)}
                                  className="w-[72px] h-[36px] px-2 rounded-[7px] bg-white text-black text-base"
                                />
                                <button
                                  type="submit"
                                  disabled={busy}
                                  className="h-[36px] px-3 rounded-[7px] bg-TERTIARY text-white text-base font-semibold hover:brightness-110 disabled:opacity-50"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditing(null)}
                                  aria-label="Cancel"
                                  className="h-[36px] px-1 text-SECONDARY hover:text-white"
                                >
                                  ✕
                                </button>
                              </form>
                            </li>
                          ) : (
                            <li key={item.name} className="flex items-center gap-4 text-lg">
                              <span className="flex-1 min-w-0 truncate">{item.name}</span>
                              <span className="whitespace-nowrap text-SECONDARY">
                                {money(item.lowPrice)} – {money(item.highPrice)}
                              </span>
                              {/* BUTTON (pencil): edit this item's low and high price. */}
                              <button
                                type="button"
                                onClick={() => openEditItem(category.name, item)}
                                aria-label={`Edit ${item.name}`}
                                className="shrink-0 hover:opacity-75"
                              >
                                <Image src="/organization/pencil-25.svg" alt="" width={20} height={20} unoptimized />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRemoveCategoryItem(category.name, item.name)}
                                aria-label={`Remove ${item.name}`}
                                className="shrink-0 text-sm text-SECONDARY hover:text-white hover:underline disabled:opacity-50"
                              >
                                Remove
                              </button>
                            </li>
                          )
                        )}

                        {/* Add Category Item use case. Not in the Figma frame:
                            a button that opens a small form (name, low, high). */}
                        <li className="pt-2">
                          {addingTo === category.name ? (
                            <form
                              onSubmit={(e) => handleAddCategoryItem(e, category.name)}
                              className="flex gap-2"
                            >
                              <label className="sr-only" htmlFor={`item-name-${category.name}`}>
                                Item name
                              </label>
                              <input
                                id={`item-name-${category.name}`}
                                value={newItemName}
                                onChange={(e) => setNewItemName(e.target.value)}
                                placeholder="Item name"
                                autoFocus
                                className="flex-1 min-w-0 h-[36px] px-2 rounded-[7px] bg-white text-black text-base"
                              />
                              <label className="sr-only" htmlFor={`item-low-${category.name}`}>
                                Low price
                              </label>
                              <input
                                id={`item-low-${category.name}`}
                                type="number"
                                min="0"
                                step="0.01"
                                value={newItemLow}
                                onChange={(e) => setNewItemLow(e.target.value)}
                                placeholder="Low $"
                                className="w-[72px] h-[36px] px-2 rounded-[7px] bg-white text-black text-base"
                              />
                              <label className="sr-only" htmlFor={`item-high-${category.name}`}>
                                High price
                              </label>
                              <input
                                id={`item-high-${category.name}`}
                                type="number"
                                min="0"
                                step="0.01"
                                value={newItemHigh}
                                onChange={(e) => setNewItemHigh(e.target.value)}
                                placeholder="High $"
                                className="w-[72px] h-[36px] px-2 rounded-[7px] bg-white text-black text-base"
                              />
                              <button
                                type="submit"
                                disabled={busy}
                                className="h-[36px] px-3 rounded-[7px] bg-TERTIARY text-white text-base font-semibold hover:brightness-110 disabled:opacity-50"
                              >
                                Add
                              </button>
                              <button
                                type="button"
                                onClick={() => setAddingTo(null)}
                                aria-label="Cancel"
                                className="h-[36px] px-1 text-SECONDARY hover:text-white"
                              >
                                ✕
                              </button>
                            </form>
                          ) : (
                            <div className="flex flex-col gap-1">
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => openAddItem(category.name)}
                                  className="h-[36px] px-3 rounded-[7px] bg-TERTIARY text-white text-base font-semibold hover:brightness-110"
                                >
                                  + Add Category Item
                                </button>
                                {/* Upload Category Items use case. The real file
                                    picker is hidden, and this label acts as its
                                    button (clicking a label clicks its input). */}
                                <label className="h-[36px] px-3 flex items-center rounded-[7px] bg-TERTIARY text-white text-base font-semibold hover:brightness-110 cursor-pointer">
                                  <input
                                    type="file"
                                    accept=".csv,text/csv"
                                    disabled={busy}
                                    onChange={(e) => handleUploadCsv(e, category.name)}
                                    className="hidden"
                                  />
                                  Upload CSV
                                </label>
                              </div>
                              {/* The template is public/category-items-template.csv:
                                  just the column headings, in the order lib/csv.ts
                                  reads them. Fill in one item per row, then upload. */}
                              <a
                                href="/category-items-template.csv"
                                download
                                className="text-sm text-SECONDARY underline hover:text-white w-fit"
                              >
                                Download CSV template
                              </a>
                            </div>
                          )}
                          {itemMessage?.category === category.name && (
                            <p
                              className={`mt-2 text-sm font-semibold ${
                                itemMessage.ok ? "text-green-300" : "text-red-300"
                              }`}
                            >
                              {itemMessage.text}
                            </p>
                          )}
                        </li>
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Add Category use case. Not in the Figma frame, added so the use
                case can be done: type a name, press Add (or Enter). */}
            <form onSubmit={handleAddCategory} className="flex gap-2">
              <label htmlFor="new-category" className="sr-only">
                New category name
              </label>
              <input
                id="new-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="New category name"
                className="flex-1 min-w-0 h-[42px] px-3 rounded-[7px] bg-white text-xl"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-[42px] px-5 rounded-[7px] bg-TERTIARY text-white text-xl font-semibold whitespace-nowrap hover:brightness-110 disabled:opacity-50"
              >
                Add Category
              </button>
            </form>
            {/* Result of the last add/remove: green for success, red for errors */}
            {categoryMessage && (
              <p className={`px-[5px] text-base font-semibold ${categoryMessage.ok ? "text-green-800" : "text-red-700"}`}>
                {categoryMessage.text}
              </p>
            )}
          </section>
        </div>

        {/* Right: donation centers panel (List DonationCenters use case) */}
        <section className="flex-1 min-w-0 min-h-0 px-[30px] pt-[21px] pb-[30px] flex flex-col gap-[10px] rounded-[14px] bg-SECONDARY/75">
          <h2 className="text-2xl font-semibold">Donation Centers</h2>
          <ul className="flex-1 min-h-0 flex flex-col gap-[27px] overflow-y-auto">
            {centersError && <li className="text-2xl text-red-700">{centersError}</li>}
            {!centersError && centers.length === 0 && <li className="text-2xl italic">No donation centers yet</li>}
            {centers.map((center) => (
              <li
                key={center.name}
                className="min-h-[110px] shrink-0 px-[18px] py-3 flex justify-between gap-6 bg-NAVY text-white font-semibold"
              >
                {/* Left side: name, totals and the Manage button */}
                <div className="min-w-0">
                  <p className="text-2xl truncate">{center.name}</p>
                  {/* Totals for this center (SUM over its inventory) */}
                  <p className="text-lg font-normal text-SECONDARY">
                    {center.totalItems.toLocaleString()} items &middot; {money(center.totalValue)}
                  </p>
                  {/* BUTTON: opens the pop-up to add/remove this center's
                      items or remove the center (ManageCenter.tsx) */}
                  <button
                    type="button"
                    onClick={() => setManaging(center.name)}
                    className="mt-2 h-[32px] px-3 rounded-[7px] bg-TERTIARY text-white text-base font-semibold hover:brightness-110 cursor-pointer"
                  >
                    Manage
                  </button>
                </div>

                {/* Right side: address and GPS coordinates */}
                <div className="shrink-0">
                  <p className="text-2xl max-w-[340px]">{center.address}</p>
                  {center.latitude !== null && center.longitude !== null && (
                    <p className="mt-2 text-base">
                      @{center.latitude},{center.longitude}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {/* Pagination: Previous / Page x of y / Next */}
          <div className="flex items-center justify-center gap-6 text-xl font-semibold">
            <button
              type="button"
              disabled={centerPage <= 1}
              onClick={() => loadCenters(centerPage - 1)}
              className="h-[42px] px-5 rounded-[7px] bg-TERTIARY text-white hover:brightness-110 disabled:opacity-40"
            >
              ‹ Previous
            </button>
            <span>
              Page {centerPage} of {totalCenterPages}
            </span>
            <button
              type="button"
              disabled={centerPage >= totalCenterPages}
              onClick={() => loadCenters(centerPage + 1)}
              className="h-[42px] px-5 rounded-[7px] bg-TERTIARY text-white hover:brightness-110 disabled:opacity-40"
            >
              Next ›
            </button>
          </div>
        </section>
      </div>

      {/* Manage pop-up for one center. After a change, reload the dashboard
          and this page of centers so the totals are right. */}
      {managing && (
        <ManageCenter
          center={managing}
          categories={data.categories}
          onClose={() => setManaging(null)}
          onChanged={() => {
            reload();
            loadCenters(centerPage);
          }}
        />
      )}
    </div>
  );
}
