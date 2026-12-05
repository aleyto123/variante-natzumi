export default function OwnerIcon({ name }: { name: string }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "home" ? <><path d="m2 11 10-9 10 9M5 9v12h5v-7h4v7h5V9" /></> :
      name === "cart" ? <><path d="m2 3 3 1 3 12h11l3-10H6" /><circle cx="9" cy="21" r="1" /><circle cx="18" cy="21" r="1" /></> :
      name === "orders" ? <><path d="M5 4h14v18H5zM9 4V2h6v2m-7 6h8m-8 5h6" /></> :
      name === "users" ? <><circle cx="9" cy="7" r="4" /><path d="M2 22v-5a7 7 0 0 1 14 0v5M16 3a4 4 0 0 1 0 8m3 3c3 1 3 4 3 8" /></> :
      name === "shirt" ? <path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4a4 4 0 0 1-8 0Z" /> :
      name === "fabric" ? <><path d="M6 2h13a3 3 0 0 1 3 3v16H6a4 4 0 0 1 0-8h12M6 2a4 4 0 0 1 0 8 4 4 0 0 1 0-8Zm0 8v7m4-9h5m-5 4h5" /></> :
      name === "truck" ? <><path d="M2 4h12v13H2zM14 9h4l4 5v3h-8" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></> :
      name === "chart" ? <><path d="M3 13h4v9H3zM10 8h4v14h-4zM17 2h4v20h-4z" /></> :
      name === "factory" ? <><path d="M2 22V10l7-5v6l7-6v7h6v10H2ZM17 12V3h4v9M6 16v2m5-2v2m5-2v2" /></> :
      name === "trophy" ? <><path d="M7 2h10v7a5 5 0 0 1-10 0V2Zm5 12v6m-5 2h10M7 4H2v3a5 5 0 0 0 5 5m10-8h5v3a5 5 0 0 1-5 5" /></> :
      name === "bag" ? <><path d="M5 8h14l2 14H3L5 8ZM8 8V6a4 4 0 0 1 8 0v2" /></> :
      name === "search" ? <><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></> :
      name === "bell" ? <><path d="M4 17h16l-2-4V8a6 6 0 0 0-12 0v5l-2 4Zm6 4h4" /></> :
      name === "support" ? <><path d="M3 15v-3a9 9 0 0 1 18 0v5a4 4 0 0 1-4 4h-3" /><rect x="2" y="11" width="4" height="8" rx="2" /><rect x="18" y="11" width="4" height="8" rx="2" /></> :
      name === "layers" ? <path d="m12 2 10 5-10 5L2 7l10-5Zm-10 10 10 5 10-5M2 17l10 5 10-5" /> :
      name === "calendar" ? <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4m8-4v4" /></> :
      name === "copy" ? <><rect x="8" y="3" width="12" height="14" rx="2" /><path d="M16 17v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2" /></> :
      name === "chevron" ? <path d="m6 9 6 6 6-6" /> :
      name === "scissors" ? <><circle cx="5" cy="6" r="3" /><circle cx="5" cy="18" r="3" /><path d="m8 8 14 13M8 16 22 3" /></> :
      name === "scan" ? <><path d="M7 2H2v5m15-5h5v5M2 17v5h5m10 0h5v-5M6 6v12m4-12v12m4-12v12m4-12v12" /></> :
      <><path d="m12 2 10 5v11l-10 4L2 18V7l10-5Zm0 10L2 7m10 5L22 7m-10 5v10M7 4.5l10 5" /></>}
  </svg>;
}
