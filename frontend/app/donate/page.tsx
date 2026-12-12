"use client";
// Donor dashboard (Figma: Domizon file, frame "Donor DashBoard").
// No login needed. Use cases on this page:
//   - List DonationCenters: the list shows every center, a page at a time.
//   - Search DonationCenters by WishList: pick a category, then a wish list
//     item (e.g. CS3733Swag / X7), and the list only shows centers wanting it.
//   - Map DonationCenters: the map on the left.
//   - Prepare Box, Add Item, Remove Item, Complete Box Donation: the box at the bottom.
// (The tab title / metadata lives in ./layout.tsx, since Next.js doesn't allow
// metadata in "use client" files.)
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { apiGet, apiPost } from "@/lib/api";
import type { CenterMap } from "./DonorMap";
import { jsPDF } from "jspdf";

const DonorMap = dynamic(() => import("./DonorMap"), {
  ssr: false,
  loading: () => (
    <div className="mt-[13px] h-[312px] w-[365px] rounded-[15px] bg-[#c4c4c4] flex items-center justify-center text-xl text-[#7a7a7a]">
      Loading map...
    </div>
  ),
});

// One donation center, as sent back by BOTH donor/listDonationCenters and
// donor/searchDonationCenterByWishListCategory (they use the same names).
// latitude/longitude come back as strings (Postgres numeric) or null.
type Center = {
  name: string;
  address: string;
  latitude: string | number | null;
  longitude: string | number | null;
};
type SearchResult = {
  donationCenters: Center[];
  page: number;
  pageSize: number;
  total: number; // how many centers match, across all pages
};

type CategoryItem = {
    item_name: string;
    low_price: string | number;
    high_price: string | number;
};

type BoxItem = {
    itemID: string;
    categoryName: string;
    itemName: string;
    price: number;
    quantity: number;
};

// How many centers to show per page. 3 fits the list box in the design.
const PAGE_SIZE = 3;

// What the wish list dropdowns show when nothing is picked.
const NO_CATEGORY_LABEL = "Wish List Category";
const NO_ITEM_LABEL = "Please select a Wish List Item";

// Font size (px) that makes `text` fit on one line in the dropdown.
// The box is 227px wide; minus padding and the arrow leaves about 175px.
// A character is roughly 0.55 × the font size wide, so long names get a
// smaller font. Capped at 20px (normal size) and at least 10px (readable).
function fitFontSize(text: string) {
  const size = 175 / (text.length * 0.45);
  return Math.max(10, Math.min(20, size));
}

// Grey rounded button used on each center card.
const pillButton =
  "h-[55px] rounded-[15px] bg-[#c4c4c4] text-2xl text-black whitespace-nowrap flex items-center justify-center hover:brightness-95 transition";

// Link that opens the center on Google Maps (by coordinates, or by address
// if the center has no coordinates yet).
function mapLink(center: Center) {
  const where =
    center.latitude != null && center.longitude != null
      ? `${center.latitude},${center.longitude}`
      : center.address;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`;
}

export default function Donate() {
  // Every category, for the wish list category dropdown.
  const [categories, setCategories] = useState<string[]>([]);
  // The wish list filter: the category picked, the items in that category
  // (for the second dropdown), and the item picked ("" = no filter, show all).
  const [category, setCategory] = useState("");
  const [filterItems, setFilterItems] = useState<string[]>([]);
  const [wishItem, setWishItem] = useState("");
  // Which page of results we're on (starts at 1).
  const [page, setPage] = useState(1);
  // The current page of centers, and how many match across all pages.
  const [centers, setCenters] = useState<Center[]>([]);
  const [centerMap, setCenterMap] = useState<CenterMap[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  // The center the donor pressed "Donate Here" on.
  const [chosen, setChosen] = useState<Center | null>(null);
  //Stores the info given from the box Lambda function
  const [boxID, setBoxID] = useState<string | null>(null);
  const [preparingBox, setPreparingBox] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedItem, setSelectedItem] = useState("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [addingItem, setAddingItem] = useState(false);
  const [categoryItems, setCategoryItems] = useState<CategoryItem[]>([]);
  const [boxItems, setBoxItems] = useState<BoxItem[]>([]);

  // Map DonationCenters: the zip code typed in, where it is on the map
  // (null until one is found), and an error if it can't be found.
  const [zip, setZip] = useState("");
  const [zipLocation, setZipLocation] = useState<[number, number] | null>(null);
  const [zipError, setZipError] = useState("");

  // Go pressed: look up the zip code's location with the free Zippopotam
  // API (no account needed, https://zippopotam.us), then the map moves there.
  async function showZipOnMap(e: React.SyntheticEvent) {
    e.preventDefault(); // stop the form from reloading the page
    setZipError("");
    try {
      const response = await fetch(`https://api.zippopotam.us/us/${zip.trim()}`);
      // Unknown zip codes come back as 404 (not found).
      if (!response.ok) {
        setZipError(`Couldn't find zip code ${zip}`);
        return;
      }
      const data = await response.json();
      // The answer lists the places in that zip code, each with a latitude
      // and longitude (as text). Use the first one.
      const place = data.places[0];
      setZipLocation([Number(place.latitude), Number(place.longitude)]);
    } catch {
      setZipError("Couldn't look up that zip code. Try again.");
    }
  }

  // How many pages there are, e.g. 7 centers at 3 per page = 3 pages.
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  //Track whether a donation is currently being completed
  const [completingDonation, setCompletingDonation] = useState(false);

  // Ask the backend for one page of centers, then show it.
  //   No wish list item picked:  GET /donor/listDonationCenters?page=...
  //   An item picked:            GET /donor/searchDonationCenterByWishListCategory?category=...&item=...&page=...
  function fetchCenters(forCategory: string, forItem: string, forPage: number) {
    let request;
    if (forItem === "") {
      request = apiGet<SearchResult>("donor/listDonationCenters", {
        page: String(forPage),
        pageSize: String(PAGE_SIZE),
      });
    } else {
      request = apiGet<SearchResult>("donor/searchDonationCenterByWishListCategory", {
        category: forCategory,
        item: forItem,
        page: String(forPage),
        pageSize: String(PAGE_SIZE),
      });
    }
    return request
      .then((res) => {
        setCenters(res.donationCenters);
        setTotal(res.total);
      })
      .catch((err: Error) => {
        setError(err.message);
        setCenters([]);
        setTotal(0);
      })
      .finally(() => setLoading(false));
  }

  // Used by the wish list item dropdown and the Previous / Next buttons.
  function loadCenters(newItem: string, newPage: number) {
    setWishItem(newItem);
    setPage(newPage);
    setLoading(true);
    setError("");
    fetchCenters(category, newItem, newPage);
  }

  // Wish list category dropdown changed: load that category's items into the
  // second dropdown, and go back to showing all centers until an item is picked.
  async function pickFilterCategory(newCategory: string) {
    setCategory(newCategory);
    setFilterItems([]);
    loadCenters("", 1);
    if (newCategory === "") return;
    try {
      const res = await apiGet<{ items: CategoryItem[] }>("donor/listCategoryItems", {
        categoryName: newCategory,
      });
      setFilterItems(res.items.map((item) => item.item_name));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  // When the page first opens: fill the dropdown and show page 1 of all
  // centers. The state already starts as "all centers, page 1, loading",
  // so we only need to fetch. The empty [] at the end means "run once".
  useEffect(() => {
    apiGet<{ categories: string[] }>("donor/listCategories")
      .then((res) => setCategories(res.categories))
      .catch((e: Error) => setError(e.message));
    fetchCenters("", "", 1);

    apiGet<{ donationCenters: CenterMap[] }>("donor/donationCenterMap")
      .then((res) => {
        setCenterMap(res.donationCenters);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  //Does the creation of box API stuff
  async function prepareBox(center: Center) {
    try{
      const response = await apiPost<{ boxID: string }>(
      "donor/prepareBox",
      { donationCenterName: center.name }
      );

      setBoxID(response.boxID);
      setChosen(center);
    }
    catch (err) {
        setError((err as Error).message);
    }
    finally {
        setPreparingBox(false);
    }
  }

  async function addItemToBox() {
      if (!boxID || addingItem) {
          return;
      }

      setAddingItem(true);
      setError("");

      try {
          const response = await apiPost<{ itemID: string }>(
              "donor/addItemToBox",
              {
                  boxID: boxID,
                  categoryName: selectedCategory,
                  itemName: selectedItem,
                  price: Number(price),
                  quantity: quantity
              }
          );
          //Add the successfully donated item to the displayed box
          setBoxItems(previous => [
              ...previous,
              {
                  itemID: response.itemID,
                  categoryName: selectedCategory,
                  itemName: selectedItem,
                  price: Number(price),
                  quantity: quantity
              }
          ]);

          //Reset the inputs after successfully adding the item
          setSelectedItem("");
          setPrice("");
          setQuantity(1);
      }
      catch (error) {
          setError((error as Error).message);
      }
      finally {
          setAddingItem(false);
      }
  }

  async function removeItemFromBox(itemID: string) {

    //Make sure a box has been created
    if (!boxID) {
        return;
    }

    //Clear any previous errors
    setError("");

    try {
        //Send a request to remove the item from the database
        await apiPost<{ success: boolean }>(
            "donor/removeItemFromBox",
            {
                boxID: boxID,
                itemID: itemID
            }
        );

        //Remove the item from the frontend by filtering out its ID
        setBoxItems(previous =>
            previous.filter(item => item.itemID !== itemID)
        );
    }
    catch (error) {
        //Display an error if the item could not be removed
        setError(error instanceof Error ? error.message : "Failed to remove item");
    }
  }

  //Generate a PDF receipt using jsPDF
  //Documentation: https://github.com/parallax/jsPDF
  //API Reference: https://parallax.github.io/jsPDF/docs/jsPDF.html
  function generateReceipt() {

      //Make sure a donation center has been selected
      if (!chosen) {
          return;
      }

      //Create a new PDF document
      const doc = new jsPDF();

      //Add the donation center information
      doc.text("Donazion Donation Receipt", 10, 10);
      doc.text(`Donation Center: ${chosen.name}`, 10, 20);
      doc.text(`Address: ${chosen.address}`, 10, 30);

      //Initialize the total and vertical position
      let total = 0;
      let y = 50;

      //Add each donated item to the document
      for (const item of boxItems) {

          const itemTotal = item.price * item.quantity;
          total += itemTotal;

          //Create a new page if the current page is full
          if (y > 270) {
              doc.addPage();
              y = 10;
          }

          doc.text(`${item.itemName} x${item.quantity}`, 10, y);
          doc.text(`Value: $${item.price.toFixed(2)} each`, 10, y + 5);
          doc.text(`Subtotal: $${itemTotal.toFixed(2)}`, 10, y + 10);

          y += 20;
      }

      //Display the total donation value
      if (y > 270) {
          doc.addPage();
          y = 10;
      }

      doc.text(`Total Donation Value: $${total.toFixed(2)}`, 10, y);

      //Download the PDF document
      doc.save("Donation-Receipt.pdf");
  }



  async function completeBoxDonation() {

    //Make sure the box exists and contains at least one item
    if (!boxID || boxItems.length === 0 || completingDonation || addingItem) {
        return;
    }

    //Prevent duplicate requests and clear previous errors
    setCompletingDonation(true);
    setError("");

    try {
        //Send the request to complete the donation
        const response = await apiPost<{ success: boolean }>(
            "donor/completeBoxDonation",
            {
                boxID: boxID
            }
        );

        //Make sure the donation was successful
        if (!response.success) {
            throw new Error("Failed to complete donation");
        }

        //Generate and download the donation receipt
        try {
            generateReceipt();
        }
        catch (error) {
            //Notify the donor if the receipt could not be generated
            console.error(error);
            alert("Donation completed, but the receipt could not be generated.");
        }

        //Reset the current donation box
        setBoxID(null);
        setBoxItems([]);
        setChosen(null);

        //Reset the item selection fields
        setSelectedCategory("");
        setSelectedItem("");
        setCategoryItems([]);
        setPrice("");
        setQuantity(1);

        //Notify the donor that the donation was successful
        alert("Donation completed successfully!");
    }
    catch (error) {
        //Display an error if the donation could not be completed
        setError(error instanceof Error ? error.message : "Failed to complete donation");
    }
    finally {
        //Allow future donations to be completed
        setCompletingDonation(false);
    }
}

  async function loadCategoryItems(categoryName: string) {

    //Update the selected category and reset the item inputs
    setSelectedCategory(categoryName);
    setSelectedItem("");
    setPrice("");
    setCategoryItems([]);
    setError("");

    //Check if a category has been selected
    if (!categoryName) {
        return;
    }

    try {
        //Retrieve the items and their price ranges for the selected category
        const response = await apiGet<{ items: CategoryItem[] }>(
            "donor/listCategoryItems",
            { categoryName }
        );

        //Update the available items in the dropdown
        setCategoryItems(response.items);
    }
    catch (error) {
        //Display any errors returned by the API
        setError((error as Error).message);
    }
  }

  //Retrieve the price range for the selected item
  const selectedItemInfo = categoryItems.find(
      (item) => item.item_name === selectedItem
  );

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-NAVY p-10 font-sf text-black">
      {/* Big light grey card holding everything */}
      <main className="w-[1359px] min-h-[910px] rounded-[51px] bg-[#e3e3e3] px-[87px] pt-[18px] pb-[55px] flex flex-col">
        <h1 className="text-center text-4xl">Donor DashBoard</h1>

        <div className="mt-[100px] flex gap-[111px]">
          {/* Left column: search + map */}
          <section className="w-[365px] shrink-0 flex flex-col">
            <h2 className="text-4xl">Find A Donation Center</h2>

            <div className="mt-[22px] flex gap-[20px]">
              {/* Map DonationCenters: type a zip code and press Go (or Enter)
                  to center the map on it. */}
              <form onSubmit={showZipOnMap} className="h-[55px] w-[118px] flex gap-1">
                <label htmlFor="zip-code" className="sr-only">
                  Zip code
                </label>
                <input
                  id="zip-code"
                  value={zip}
                  onChange={(e) => setZip(e.target.value)}
                  placeholder="Zip"
                  inputMode="numeric"
                  maxLength={5}
                  className="w-[74px] rounded-[15px] bg-[#c4c4c4] px-2 text-center text-lg placeholder:text-[#7a7a7a]"
                />
                <button
                  type="submit"
                  className="w-[40px] rounded-[15px] bg-[#c4c4c4] text-lg hover:brightness-95"
                >
                  Go
                </button>
              </form>

              {/* Wish list filter, step 1: pick a category. This fills the
                  item dropdown below. */}
              <label htmlFor="wish-list-category" className="sr-only">
                Wish list category
              </label>
              <select
                id="wish-list-category"
                value={category}
                onChange={(e) => pickFilterCategory(e.target.value)}
                // Grey text when nothing is picked, so it's obvious there's no filter.
                className={`h-[55px] w-[227px] rounded-[15px] bg-[#c4c4c4] px-4 text-center cursor-pointer ${
                  category ? "text-black" : "text-[#7a7a7a]"
                }`}
                style={{ fontSize: fitFontSize(category || NO_CATEGORY_LABEL) }}
              >
                {/* text-black on the options so the open list isn't all grey. */}
                <option value="" className="text-[#7a7a7a]">
                  {NO_CATEGORY_LABEL}
                </option>
                {categories.map((name) => (
                  <option key={name} value={name} className="text-black">
                    {name}
                  </option>
                ))}
              </select>
            </div>

            {/* Wish list filter, step 2: pick an item. Picking one searches for
                centers that want it (page 1). Picking the blank option shows
                every center again. */}
            <label htmlFor="wish-list-item" className="sr-only">
              Wish list item
            </label>
            <select
              id="wish-list-item"
              value={wishItem}
              onChange={(e) => loadCenters(e.target.value, 1)}
              disabled={category === ""}
              className={`mt-[13px] h-[55px] w-[365px] rounded-[15px] bg-[#c4c4c4] px-4 text-center text-xl cursor-pointer disabled:cursor-not-allowed ${
                wishItem ? "text-black" : "text-[#7a7a7a]"
              }`}
            >
              <option value="" className="text-[#7a7a7a]">
                {NO_ITEM_LABEL}
              </option>
              {filterItems.map((name) => (
                <option key={name} value={name} className="text-black">
                  {name}
                </option>
              ))}
            </select>

            {/* e.g. "Couldn't find zip code 00000" */}
            {zipError && <p className="mt-2 text-lg text-red-600">{zipError}</p>}

            {/* Live map of all donation centers, centered on the zip code if one was entered */}
            <DonorMap centers={centerMap} focus={zipLocation} />
          </section>

          {/* Right column: list of matching centers */}
          <section className="w-[687px] flex flex-col">
            <h2 className="text-4xl">
              {wishItem
                ? `Donation Centers wanting ${wishItem}`
                : "All Donation Centers"}
            </h2>

            {/* Fixed height: room for exactly PAGE_SIZE (3) cards, like the design. */}
            <ul className="mt-[22px] h-[377px] flex flex-col gap-[22px]">
              {loading && (
                <li className="text-2xl text-[#7a7a7a]">Loading...</li>
              )}
              {!loading && error && (
                <li className="text-2xl text-red-600">{error}</li>
              )}
              {!loading && !error && centers.length === 0 && (
                <li className="text-2xl text-[#7a7a7a]">
                  {wishItem
                    ? `No donation centers want ${wishItem} right now.`
                    : "No donation centers yet."}
                </li>
              )}
              {!loading &&
                centers.map((center) => (
                  <li
                    key={center.name}
                    className="h-[111px] shrink-0 rounded-[15px] border-2 border-black bg-[#d9d9d9] pl-[15px] pr-[15px] flex items-center gap-[18px]"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-[32px] truncate">
                        {center.name}
                      </p>
                      <p className="text-2xl text-[#7a7a7a] truncate">
                        {center.address}
                      </p>
                    </div>
                    <a
                      href={mapLink(center)}
                      target="_blank"
                      rel="noreferrer"
                      className={`${pillButton} w-[184px]`}
                    >
                      View On Map
                    </a>
                    <button
                      type="button"
                      onClick={() => prepareBox(center)}
                      disabled={preparingBox || boxID !== null}
                      className={`${pillButton} w-[216px]`}
                    >
                      Donate Here
                    </button>
                  </li>
                ))}
            </ul>

            {/* Pagination: Previous / Next page. Not in the Figma frame, added
                so donors can see more than one page of centers. */}
            <div className="mt-[12px] flex items-center justify-center gap-6 text-xl">
              <button
                type="button"
                disabled={loading || page <= 1}
                onClick={() => loadCenters(wishItem, page - 1)}
                className="h-[40px] px-5 rounded-[15px] bg-[#c4c4c4] hover:brightness-95 disabled:opacity-40"
              >
                ‹ Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={loading || page >= totalPages}
                onClick={() => loadCenters(wishItem, page + 1)}
                className="h-[40px] px-5 rounded-[15px] bg-[#c4c4c4] hover:brightness-95 disabled:opacity-40"
              >
                Next ›
              </button>
            </div>
          </section>
        </div>

        {/* Your Donation Box */}
        <section className="mt-auto pt-[29px]">
          <h2 className="text-4xl">Your Donation Box</h2>
          <div className="mt-[25px] min-h-[165px] rounded-[15px] border-[3px] border-black bg-[#d9d9d9] px-[22px] py-[20px]">
            {chosen ? (
              <>
                {/* Display the selected donation center */}
                <p className="text-[32px]">
                  Donating to{" "}
                  <span className="font-semibold">{chosen.name}</span>
                  <span className="block text-2xl text-[#7a7a7a]">
                    {chosen.address}
                  </span>
                </p>

                {/* Select the item category */}
                <select
                  value={selectedCategory}
                  onChange={(e) => loadCategoryItems(e.target.value)}
                >
                  <option value="">Select Category</option>

                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>

                {/* Select the item within the category */}
                <select
                  value={selectedItem}
                  onChange={(e) => setSelectedItem(e.target.value)}
                  disabled={!selectedCategory}
                >
                  <option value="">Select Item</option>

                  {categoryItems.map((item) => (
                    <option key={item.item_name} value={item.item_name}>
                      {item.item_name}
                    </option>
                  ))}
                </select>

                {/* Enter the price of the item */}
                <input
                  type="number"
                  placeholder="Price"
                  value={price}
                  min={Number(selectedItemInfo?.low_price ?? 0)}
                  max={Number(selectedItemInfo?.high_price ?? 0)}
                  step={0.01}
                  disabled={!selectedItem}
                  onChange={(e) => setPrice(e.target.value)}
                />

                {/* Display the allowed price range */}
                {selectedItemInfo && (
                  <p className="text-lg text-[#7a7a7a]">
                    Allowed Price Range: $
                    {Number(selectedItemInfo.low_price).toFixed(2)}
                    {" - $"}
                    {Number(selectedItemInfo.high_price).toFixed(2)}
                  </p>
                )}               

                {/* Enter the quantity of the item */}
                <input
                  type="number"
                  value={quantity}
                  min={1}
                  step={1}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                />

                {/* Add the item to the box. A big navy button so donors see
                    they have to click it. It's faded out (disabled) until an
                    item, price and quantity are filled in. */}
                <button
                  type="button"
                  onClick={addItemToBox}
                  disabled={
                    addingItem ||
                    !boxID ||
                    !selectedCategory ||
                    !selectedItem ||
                    !price.trim() ||
                    !Number.isInteger(quantity) ||
                    quantity < 1
                  }
                  className="ml-2 h-[45px] px-6 rounded-[12px] bg-NAVY text-white text-xl font-semibold shadow-md cursor-pointer hover:brightness-150 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {addingItem ? "Adding..." : "+ Add Item to Box"}
                </button>

                {/* Display the items added to the box */}
                {boxItems.length > 0 && (
                  <table className="w-full mt-6 text-xl text-left">
                    <thead>
                      <tr className="border-b-2 border-black">
                        <th>Category</th>
                        <th>Item</th>
                        <th>Price</th>
                        <th>Quantity</th>
                        <th>Total</th>
                        <th>Remove</th>
                      </tr>
                    </thead>

                    <tbody>
                      {boxItems.map((item) => (
                        <tr key={item.itemID} className="border-b border-gray-400">
                          <td>{item.categoryName}</td>
                          <td>{item.itemName}</td>
                          <td>${item.price.toFixed(2)}</td>
                          <td>{item.quantity}</td>
                          <td>${(item.price * item.quantity).toFixed(2)}</td>
                          <td>
                            <button
                                onClick={() => removeItemFromBox(item.itemID)}
                                className="rounded bg-red-600 px-3 py-1 text-white hover:bg-red-700"
                            >
                                Remove
                            </button>
                        </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {/* Calculate and display the total value of the box */}
                <p className="mt-4 text-2xl font-semibold">
                  Total Box Value: $
                  {boxItems.reduce(
                    (total, item) => total + item.price * item.quantity,
                    0
                  ).toFixed(2)}
                </p>

                {/* Complete the current box donation */}
                <button
                    type="button"
                    onClick={completeBoxDonation}
                    disabled={
                        !boxID ||
                        boxItems.length === 0 ||
                        completingDonation ||
                        addingItem
                    }
                    className="mt-4 rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:bg-gray-400"
                >
                    {completingDonation ? "Completing..." : "Complete Donation"}
                </button>
              </>
            ) : (
              <p className="text-[32px] text-[#8b8b8b] font-italic">
                Choose a center from the list or map, then press “Donate here”
                to start a box.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}