"use client";
// Donor dashboard (Figma: Domizon file, frame "Donor DashBoard").
// No login needed. A donor types a wish list category (e.g. "Toys") and sees
// every donation center that has that category on its wish list.
// (The tab title / metadata lives in ./layout.tsx, since Next.js doesn't allow
// metadata in "use client" files.)

import { useState } from "react";
import Image from "next/image";
import { apiGet } from "@/lib/api";

// What GET /donor/searchDonationCenterByWishListCategory sends back. Must match
// the ok({...}) in backend/lambda/donor/searchDonationCenterByWishListCategory/index.ts.
// latitude/longitude come back as strings (Postgres numeric) or null.
type Center = {
  center_name: string;
  street_address: string;
  latitude: string | number | null;
  longitude: string | number | null;
};
type SearchResult = { donationCenters: Center[] };

// Grey rounded button used on each center card.
const pillButton =
  "h-[55px] rounded-[15px] bg-[#c4c4c4] text-2xl text-black whitespace-nowrap flex items-center justify-center hover:brightness-95 transition";

// Link that opens the center on Google Maps (by coordinates, or by address
// if the center has no coordinates yet).
function mapLink(center: Center) {
  const where =
    center.latitude != null && center.longitude != null
      ? `${center.latitude},${center.longitude}`
      : center.street_address;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`;
}

export default function Donate() {
  // The category typed in the "Wish List Item" box.
  const [category, setCategory] = useState("");
  // Results of the last search (null = nothing searched yet).
  const [centers, setCenters] = useState<Center[] | null>(null);
  // The category the current results are for, shown in the heading.
  const [searchedFor, setSearchedFor] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // The center the donor pressed "Donate Here" on.
  const [chosen, setChosen] = useState<Center | null>(null);

  // Search Donation Centers by Wish List category:
  // GET /donor/searchDonationCenterByWishListCategory?category=...
  async function handleSearch(e: React.SyntheticEvent) {
    e.preventDefault(); // stop the form from reloading the page
    setLoading(true);
    setError("");
    try {
      const res = await apiGet<SearchResult>("donor/searchDonationCenterByWishListCategory", {
        category,
      });
      setCenters(res.donationCenters);
      setSearchedFor(category.trim());
    } catch (err) {
      // e.g. "Missing category name"
      setError((err as Error).message);
      setCenters(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-NAVY p-10 font-sf text-black">
      {/* Big light grey card holding everything */}
      <main className="w-[1359px] min-h-[910px] rounded-[51px] bg-[#e3e3e3] px-[87px] pt-[18px] pb-[55px] flex flex-col">
        <h1 className="text-center text-4xl">Donor DashBoard</h1>

        <div className="mt-[100px] flex gap-[111px]">
          {/* Left column: search + map */}
          <section className="w-[365px] shrink-0 flex flex-col">
            <h2 className="text-4xl">Find A Donation Center</h2>

            <form onSubmit={handleSearch} className="mt-[22px] flex gap-[20px]">
              {/* BUTTON (Zip Code): search by zip code. In the Figma design,
                  but there is no backend for it yet. */}
              <button type="button" disabled className="h-[55px] w-[118px] rounded-[15px] bg-[#c4c4c4] text-xl">
                Zip Code
              </button>
              {/* Wish List Item: type a category and press Enter to search. */}
              <label htmlFor="wish-list-category" className="sr-only">
                Wish list category
              </label>
              <input
                id="wish-list-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Wish List Item"
                className="h-[55px] w-[227px] rounded-[15px] bg-[#c4c4c4] px-4 text-center text-xl placeholder:text-black"
              />
            </form>

            {/* Map picture from the Figma design (not a live map yet). */}
            <Image
              src="/donate/map.png"
              alt="Map of donation centers"
              width={365}
              height={312}
              unoptimized
              className="mt-[13px] h-[312px] w-[365px] rounded-[15px] object-cover"
            />
          </section>

          {/* Right column: list of matching centers */}
          <section className="w-[687px] flex flex-col">
            <h2 className="text-4xl">
              {searchedFor ? `Donation Centers wanting ${searchedFor}` : "All Donation Centers"}
            </h2>

            <ul className="mt-[22px] max-h-[378px] overflow-y-auto flex flex-col gap-[22px]">
              {loading && <li className="text-2xl text-[#7a7a7a]">Searching...</li>}
              {!loading && error && <li className="text-2xl text-red-600">{error}</li>}
              {!loading && !error && centers === null && (
                <li className="text-2xl text-[#7a7a7a]">
                  Type a wish list item and press Enter to find centers.
                </li>
              )}
              {!loading && !error && centers?.length === 0 && (
                <li className="text-2xl text-[#7a7a7a]">No donation centers want {searchedFor} right now.</li>
              )}
              {!loading &&
                centers?.map((center) => (
                  <li
                    key={center.center_name}
                    className="h-[111px] shrink-0 rounded-[15px] border-2 border-black bg-[#d9d9d9] pl-[15px] pr-[15px] flex items-center gap-[18px]"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-[32px] truncate">{center.center_name}</p>
                      <p className="text-2xl text-[#7a7a7a] truncate">{center.street_address}</p>
                    </div>
                    <a href={mapLink(center)} target="_blank" rel="noreferrer" className={`${pillButton} w-[184px]`}>
                      View On Map
                    </a>
                    <button type="button" onClick={() => setChosen(center)} className={`${pillButton} w-[216px]`}>
                      Donate Here
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        </div>

        {/* Your Donation Box */}
        <section className="mt-auto pt-[29px]">
          <h2 className="text-4xl">Your Donation Box</h2>
          <div className="mt-[25px] h-[165px] rounded-[15px] border-[3px] border-black bg-[#d9d9d9] px-[22px] py-[20px]">
            {/* Building the box (Prepare Box / Add Item to Box) is its own
                use case and not built yet. For now this shows the chosen center. */}
            {chosen ? (
              <p className="text-[32px]">
                Donating to <span className="font-semibold">{chosen.center_name}</span>
                <span className="block text-2xl text-[#7a7a7a]">{chosen.street_address}</span>
              </p>
            ) : (
              <p className="text-[32px] text-[#8b8b8b]">
                Choose a center from the list or map, then press “Donate here” to start a box.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
