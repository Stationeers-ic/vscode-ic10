import { useEffect, useRef } from "react";

import type { DeviceType } from "../hooks/useDeviceData";
import "./DeviceCatalog.css";

interface DeviceCatalogProps {
  allDevices: DeviceType[];
  filterTag: string;
  onFilterTagChange: (tag: string) => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onAddDevice: (item: DeviceType) => void;
}

export function DeviceCatalog({
  allDevices,
  filterTag,
  onFilterTagChange,
  searchQuery,
  onSearchQueryChange,
  onAddDevice,
}: DeviceCatalogProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  const allTags = (() => {
    const tags = new Set<string>();
    for (const d of allDevices) {
      for (const t of d.tags) {
        tags.add(t);
      }
    }
    return Array.from(tags).sort();
  })();

  const filtered = (() => {
    let result = allDevices;
    if (filterTag) {
      result = result.filter((d) => d.tags.includes(filterTag));
    }
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (d) => d.Title.toLowerCase().includes(query) || d.PrefabName.toLowerCase().includes(query),
      );
    }
    return result;
  })();

  return (
    <div className="device-catalog">
      <input
        ref={searchInputRef}
        type="text"
        autoFocus
        aria-label="Search devices"
        value={searchQuery}
        onChange={(e) => onSearchQueryChange(e.target.value)}
        placeholder="Search devices..."
        className="text-input"
        style={{ marginBottom: "8px" }}
      />

      <div className="device-catalog__tags">
        <button
          type="button"
          onClick={() => onFilterTagChange("")}
          className={`device-catalog__tag-btn${!filterTag ? " device-catalog__tag-btn--active" : ""}`}
        >
          All
        </button>
        {allTags.slice(0, 10).map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => onFilterTagChange(tag === filterTag ? "" : tag)}
            className={`device-catalog__tag-btn${tag === filterTag ? " device-catalog__tag-btn--active" : ""}`}
          >
            {tag}
          </button>
        ))}
      </div>

      <div className="device-catalog__list">
        {filtered.length === 0 ? (
          <div className="device-catalog__empty">No devices found</div>
        ) : (
          filtered.slice(0, 100).map((item) => (
            <button
              key={item.PrefabName}
              type="button"
              onClick={() => onAddDevice(item)}
              className="device-catalog__item"
            >
              {item.image && (
                <img
                  src={item.image}
                  alt={item.Title}
                  className="device-catalog__item-img"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
              )}
              <div className="device-catalog__item-info">
                <div className="device-catalog__item-title">{item.Title}</div>
                <div className="device-catalog__item-prefab">{item.PrefabName}</div>
              </div>
              {item.hasChip && <span className="badge device-catalog__chip-badge">CHIP</span>}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
