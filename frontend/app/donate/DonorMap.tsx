"use client";
// The map on the donor page (Map DonationCenters use case).
// Uses Leaflet (https://leafletjs.com), a free open-source map library, with
// map pictures from OpenStreetMap. It shows a pin for every donation center
// and moves to the zip code the donor enters.

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.css";
import "leaflet-defaulticon-compatibility";

export type CenterMap = {
  name: string;
  latitude: string | number | null;
  longitude: string | number | null;
};

type ValidCenter = {
  name: string;
  lat: number;
  lng: number;
};

// Default center (Worcester, MA) used before centers load or if none have coordinates.
const DEFAULT_CENTER: [number, number] = [42.2746, -71.8063];
const DEFAULT_ZOOM = 11;

// Map DonationCenters use case: when the donor enters a zip code, the donor
// page passes that zip code's location here as `focus`, and this moves the
// map so it's centered on it.
function CenterOnZip({ focus }: { focus: [number, number] | null }) {
  const map = useMap();

  useEffect(() => {
    if (focus) {
      map.setView(focus, 12); // 12 = about one town across
    }
  }, [focus, map]);

  return null;
}

function FitBounds({ centers }: { centers: ValidCenter[] }) {
  const map = useMap();

  useEffect(() => {
    if (centers.length === 0) return;

    if (centers.length === 1) {
      map.setView([centers[0].lat, centers[0].lng], 13);
      return;
    }

    const bounds = L.latLngBounds(centers.map((c) => [c.lat, c.lng]));
    map.fitBounds(bounds, { padding: [24, 24], maxZoom: 14 });
  }, [centers, map]);

  return null;
}

// Shows a marker for every donation center that has a GPS location.
// `focus` is the zip code location to center on (null = no zip entered yet).
export default function DonorMap({
  centers,
  focus,
}: {
  centers: CenterMap[];
  focus: [number, number] | null;
}) {
  const validCenters = useMemo<ValidCenter[]>(() => {
    return centers.flatMap((center) => {
      if (center.latitude == null || center.longitude == null) return [];
      const lat = Number(center.latitude);
      const lng = Number(center.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
      return [{ name: center.name, lat, lng }];
    });
  }, [centers]);

  return (
    <div className="mt-[13px] h-[312px] w-[365px] rounded-[15px] overflow-hidden">
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={DEFAULT_ZOOM}
        className="h-full w-full"
        scrollWheelZoom={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds centers={validCenters} />
        <CenterOnZip focus={focus} />
        {validCenters.map((center) => (
          <Marker
            key={`${center.name}-${center.lat}-${center.lng}`}
            position={[center.lat, center.lng]}
          >
            <Popup>{center.name}</Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
