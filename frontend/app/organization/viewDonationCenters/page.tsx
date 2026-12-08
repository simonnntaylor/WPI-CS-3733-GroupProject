"use client";
// List DonationCenters page (Figma: Domizon file, frame "Donation Centers").
// Use case: a Donor asks to see the registered donation centers, and we show
// each one's name and street address, one page at a time.
// No login needed: it calls the public donor/listDonationCenters endpoint.
// (The tab title / metadata lives in ./layout.tsx, since Next.js doesn't allow
// metadata in "use client" files.)

import { useEffect, useState } from "react";
import Image from "next/image";
import { apiGet } from "@/lib/api";

// What GET /donor/listDonationCenters sends back. Must match the ok({...}) in
// backend/lambda/donor/listDonationCenters/index.ts.
// latitude/longitude come back as strings (Postgres numeric) or null.
type Center = {
  name: string;
  address: string;
  latitude: string | number | null;
  longitude: string | number | null;
};
type CenterPage = {
  donationCenters: Center[];
  page: number;
  pageSize: number;
  total: number; // how many centers there are, across all pages
};

// How many centers to show per page. 6 fits the list area in the design.
const PAGE_SIZE = 6;

// Link that opens Google Maps directions to a center (by coordinates, or by
// address if the center has no coordinates yet).
function directionsLink(center: Center) {
  const where =
    center.latitude != null && center.longitude != null
      ? `${center.latitude},${center.longitude}`
      : center.address;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where)}`;
}

// Navy button for Previous / Next.
const pageButton =
  "h-[44px] px-5 rounded-[8px] bg-NAVY text-white text-xl font-semibold hover:brightness-125 disabled:opacity-40 disabled:hover:brightness-100";

export default function ViewDonationCenters() {
  // Which page we're on (starts at 1), that page's centers, and how many
  // centers there are in total.
  const [page, setPage] = useState(1);
  const [centers, setCenters] = useState<Center[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // The center the donor clicked in the list (highlighted navy).
  const [selected, setSelected] = useState<Center | null>(null);

  // How many pages there are, e.g. 13 centers at 6 per page = 3 pages.
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Ask the backend for one page of centers, then show it:
  // GET /donor/listDonationCenters?page=...&pageSize=...
  function fetchPage(forPage: number) {
    return apiGet<CenterPage>("donor/listDonationCenters", {
      page: String(forPage),
      pageSize: String(PAGE_SIZE),
    })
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

  // Used by the Previous / Next buttons.
  function goToPage(newPage: number) {
    setPage(newPage);
    setSelected(null);
    setLoading(true);
    setError("");
    fetchPage(newPage);
  }

  // Load page 1 when the page first opens. The state already starts as
  // "page 1, loading", so we only need to fetch. [] means "run once".
  useEffect(() => {
    fetchPage(1);
  }, []);

  return (
    <div className="relative h-screen min-h-[700px] w-full overflow-hidden p-[50px] flex bg-NAVY font-sf text-black">
      {/* Faint box graphic behind everything, from the Figma design. */}
      <Image
        src="/organization/donation-centers-box.svg"
        alt=""
        width={1576}
        height={1002}
        unoptimized
        className="pointer-events-none absolute left-1/2 top-[-17.5px] -translate-x-1/2 max-w-none"
      />

      {/* Light blue frame holding the whole page */}
      <div className="relative flex-1 min-h-0 flex flex-col items-center gap-[10px] rounded-[32px] bg-SECONDARY">
        {/* Header: logo on the left, Account Settings on the right */}
        <header className="w-full p-[20px] flex items-center justify-between">
          <div className="flex flex-col">
            <p className="text-[55px] leading-[45px] font-black italic whitespace-nowrap">Donazion</p>
            <p className="text-[15px] font-light tracking-[6px] [font-stretch:132%] text-center whitespace-nowrap">
              one box at a time
            </p>
          </div>
          {/* BUTTON (Account Settings): not built yet. */}
          <button type="button" className="px-[20px] text-xl font-semibold leading-[1.25]">
            Account Settings
          </button>
        </header>

        {/* Line under the header */}
        <div className="h-px w-[calc(100%-100px)] shrink-0 bg-black" />

        <main className="w-full flex-1 min-h-0 p-[20px] flex gap-[30px]">
          {/* Left column: list of donation centers */}
          <section className="w-[600px] shrink-0 h-full flex flex-col gap-[10px] overflow-hidden rounded-[32px]">
            <div className="shrink-0 p-[10px] bg-TERTIARY">
              <h1 className="text-5xl font-bold leading-[1.25] whitespace-nowrap">Donation Centers</h1>
            </div>

            <ul className="flex-1 min-h-0 flex flex-col gap-[5px] overflow-y-auto">
              {loading && <li className="p-[10px] text-2xl italic">Loading...</li>}
              {!loading && error && <li className="p-[10px] text-2xl text-red-700">{error}</li>}
              {!loading && !error && centers.length === 0 && (
                <li className="p-[10px] text-2xl italic">No donation centers yet.</li>
              )}
              {!loading &&
                centers.map((center) => {
                  const isSelected = selected?.name === center.name;
                  return (
                    <li key={center.name}>
                      {/* Click a center to highlight it and show it on the right. */}
                      <button
                        type="button"
                        onClick={() => setSelected(center)}
                        className={`w-full p-[10px] rounded-[8px] text-left transition ${
                          isSelected ? "bg-NAVY text-white" : "hover:bg-TERTIARY/40"
                        }`}
                      >
                        <p className="text-[32px] font-semibold leading-[1.25] truncate">{center.name}</p>
                        {/* Street address: required by the use case, not in the Figma frame. */}
                        <p className={`text-xl leading-[1.25] truncate ${isSelected ? "text-SECONDARY" : "text-NAVY/70"}`}>
                          {center.address}
                        </p>
                      </button>
                    </li>
                  );
                })}
            </ul>

            {/* Footer: pagination (Previous / Page x of y / Next). The footer
                bar is in the design; the buttons are added for pagination. */}
            <div className="h-[92px] shrink-0 px-[24px] flex items-center justify-between bg-TERTIARY">
              <button type="button" disabled={loading || page <= 1} onClick={() => goToPage(page - 1)} className={pageButton}>
                ‹ Previous
              </button>
              <span className="text-xl font-semibold">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={loading || page >= totalPages}
                onClick={() => goToPage(page + 1)}
                className={pageButton}
              >
                Next ›
              </button>
            </div>
          </section>

          {/* Right column: the selected center's location */}
          <section className="flex-1 min-w-0 h-full flex flex-col gap-[10px] overflow-hidden rounded-[32px] border-2 border-TERTIARY">
            <div className="shrink-0 px-[20px] py-[10px] grid grid-cols-2 gap-[20px] items-end bg-TERTIARY text-NAVY font-semibold">
              <h2 className="text-[32px] leading-[1.25]">Locations</h2>
              {/* Get Directions: opens Google Maps for the selected center. */}
              {selected ? (
                <a
                  href={directionsLink(selected)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-2xl leading-[1.25] text-right hover:underline"
                >
                  Get Directions
                </a>
              ) : (
                <span className="text-2xl leading-[1.25] text-right opacity-50" title="Pick a center first">
                  Get Directions
                </span>
              )}
            </div>

            {/* TODO: live map. For now, the placeholder from the design, plus
                the selected center's name and address. */}
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-[40px] font-semibold italic leading-[1.25]">Map goes here</p>
              {selected && (
                <p className="text-2xl">
                  <span className="font-semibold">{selected.name}</span>
                  <span className="block text-NAVY/70">{selected.address}</span>
                </p>
              )}
            </div>

            <div className="h-[92px] shrink-0 bg-TERTIARY" />
          </section>
        </main>
      </div>
    </div>
  );
}
