import { Building2, ChevronDown, MapPin, Truck as TruckIcon } from "lucide-react";
import Image from "next/image";
import type { DemoFleet, Part, Selection } from "@/mock/schema";
import { truckDetails } from "@/mock/selection";

export function Wordmark() {
  return (
    <span className="wordmark">
      <svg aria-hidden="true" viewBox="0 0 48 40" width="48" height="40" fill="currentColor">
        <circle cx="24" cy="20" r="12.5" fill="none" stroke="currentColor" strokeWidth="7.5" />
        <path
          d="M10.5 24C3 31 5.4 33.6 18.2 28.8c12.7-4.7 23-13.2 24.3-17.9.5-1.8-1.3-2-4.1-1.3C42.9 6.9 47 7 46.7 10c-.4 6.8-13.4 17.4-26.8 23C6 38.6-.5 36.7 1.5 31.8c1-2.6 4.7-5.4 9-7.8Z"
          stroke="var(--paper)"
          strokeWidth="2.5"
          paintOrder="stroke"
        />
        <circle cx="40.5" cy="10.3" r="3.4" stroke="var(--paper)" strokeWidth="1.3" />
      </svg>
      <span>
        Orbit<span>Trucks</span>
      </span>
    </span>
  );
}

export function AssistantIcon() {
  return (
    <span className="bot-icon" aria-hidden="true">
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" width="37" height="37">
        <path d="M20 11V7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="20" cy="6.3" r="2.6" fill="currentColor" />
        <path
          d="M6 19a8 8 0 0 1 8-8h12a8 8 0 0 1 8 8v5a8 8 0 0 1-8 8H16l-6.5 4v-5A8 8 0 0 1 6 24z"
          fill="currentColor"
        />
        <path d="M3 19v5m34-5v5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
        <rect x="10" y="16" width="20" height="10.8" rx="5.4" fill="var(--accent)" />
        <path
          d="M16.2 20.3v2.2m7.6-2.2v2.2"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

const photoCells = {
  oil_filter: 0,
  brakes: 1,
  air_filter: 2,
  lighting: 3,
  belt: 4,
  battery: 5,
  fuel_filter: 6,
  alternator: 7,
};

export function PartPhoto({ part }: { part: Part }) {
  const cell = photoCells[part.category];
  return (
    <span className="part-photo" aria-hidden="true">
      <Image
        src={cell < 4 ? "/common-parts.png" : "/service-parts.png"}
        alt=""
        width={360}
        height={360}
        sizes="260px"
        quality={85}
        style={{ left: cell % 2 ? "-100%" : 0, top: cell % 4 > 1 ? "-100%" : 0 }}
      />
    </span>
  );
}

export function TruckBanner({
  fleet,
  selection,
  onEdit,
}: {
  fleet: DemoFleet;
  selection: Selection;
  onEdit: () => void;
}) {
  const { truck, hub } = truckDetails(fleet, selection);
  return (
    <section className="truck-banner" aria-label="Current truck and fleet">
      <div className="truck-photo">
        <Image
          src="/highway.png"
          alt=""
          fill
          quality={85}
          sizes="(max-width: 1080px) 100vw, 1000px"
          preload
        />
      </div>
      <button type="button" onClick={onEdit} aria-haspopup="dialog" className="truck-details">
        <span className="truck-eyebrow">
          <TruckIcon size={18} /> Active truck
        </span>
        <span className="truck-title">
          {truck.year} {truck.make}{" "}
          <span className="truck-model">
            {truck.model}
            <span className="edit-truck">
              <ChevronDown size={19} strokeWidth={2.4} />
            </span>
          </span>
        </span>
        <span className="truck-meta">
          <span>Unit #{truck.unit_number}</span>
          <span>
            <Building2 size={16} /> {fleet.name}
          </span>
          <span>
            <MapPin size={16} /> {hub.name}
          </span>
        </span>
        <span className="sr-only">Change truck, fleet or pickup hub</span>
      </button>
    </section>
  );
}
