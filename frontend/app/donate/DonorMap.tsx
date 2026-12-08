"use client";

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
const DEFAULT_CENTER: [number, number] = [18.302693, -64.824335];
const DEFAULT_ZOOM = 21;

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

export default function DonorMap({ centers }: { centers: CenterMap[] }) {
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
