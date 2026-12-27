"use client";

import { przejdzDoRozmowy } from "./przejdz";

export function PrzyciskWizyty({ className = "" }: { className?: string }) {
  return (
    <button type="button" onClick={przejdzDoRozmowy} className={`przycisk ${className}`}>
      Umów wizytę
    </button>
  );
}
