import {
  Building2,
  ChevronDown,
  MapPin,
  ShieldCheck,
  Truck as TruckIcon,
  Zap,
  ScanBarcode,
  Cog,
} from "lucide-react";
import Image from "next/image";
import type { DemoFleet, Part, Selection, Truck } from "@/mock/schema";
import { truckDetails } from "@/mock/selection";
import { dollars } from "@/mock/worklist";

export function Wordmark() {
  return (
    <span className="wordmark">
      <svg width="0" height="0" aria-hidden="true" className="product-filters">
        <defs>
          <filter id="dark-product" colorInterpolationFilters="sRGB">
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -0.55 -1.45 -3 0 3.88"
              result="matte"
            />
            <feComposite operator="in" in="SourceGraphic" in2="matte" />
          </filter>
          <filter id="light-product" colorInterpolationFilters="sRGB">
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -3 -5 -4 0 11.65"
              result="matte"
            />
            <feComposite operator="in" in="SourceGraphic" in2="matte" />
          </filter>
        </defs>
      </svg>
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
  wipers: 8,
  dryer: 9,
  def: 10,
  tire: 11,
};

export function PartPhoto({ part }: { part: Part }) {
  const cell = photoCells[part.category];
  return (
    <span className="part-photo" data-part={part.category} aria-hidden="true">
      <Image
        src={
          cell >= 8
            ? "/garage/parts.webp"
            : cell >= 4
              ? "/service-parts.png"
              : [
                    "LF14000NN",
                    "23658092",
                    "RS4642",
                    "20411815",
                    "P559000",
                    "LF3970",
                    "P550428",
                    "B76",
                    "RS4634XP",
                    "21715813",
                    "P181186",
                  ].includes(part.sku)
                ? "/common-parts.png"
                : "/fleet-parts.png"
        }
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

export function Roadside({
  active,
  busy,
  onChange,
}: {
  active: boolean;
  busy: boolean;
  onChange: () => void;
}) {
  return (
    <button
      className="roadside"
      type="button"
      role="switch"
      aria-label="Roadside emergency courier"
      aria-checked={active}
      disabled={busy}
      onClick={onChange}
      title="Switch to simulated emergency courier delivery"
    >
      <Zap size={15} fill={active ? "currentColor" : "none"} /> Roadside{" "}
      <span className="switch-track" aria-hidden="true" />
    </button>
  );
}

export function TruckImage({ truck, eager = false }: { truck: Truck; eager?: boolean }) {
  const index = truck.photo;
  return (
    <span className="truck-sprite" aria-hidden="true">
      <Image
        src={`/garage/rigs${Math.floor(index / 4) + 1}.webp`}
        alt=""
        width={1536}
        height={1024}
        unoptimized
        loading={eager ? "eager" : "lazy"}
        style={{ top: index % 4 > 1 ? "-100%" : 0, left: index % 2 ? "-100%" : 0 }}
      />
    </span>
  );
}

export function TruckBanner({
  fleet,
  selection,
  onEdit,
  onHub,
  busy,
  onPriority,
}: {
  fleet: DemoFleet;
  selection: Selection;
  onEdit: () => void;
  onHub: () => void;
  busy: boolean;
  onPriority: () => void;
}) {
  const { truck, hub } = truckDetails(fleet, selection);
  return (
    <section className="truck-banner" aria-label="Current truck and fleet">
      <div className="truck-photo">
        {truck.photo < 8 ? (
          <div className="new-hero-rig">
            <TruckImage truck={truck} eager />
          </div>
        ) : truck.make !== "Freightliner" ? (
          <div className="fleet-vehicle" data-make={truck.make}>
            <Image
              src="/fleet-highway.png"
              alt=""
              fill
              quality={85}
              sizes="(max-width: 1060px) 100vw, 986px"
              loading="eager"
            />
          </div>
        ) : (
          <Image
            src="/highway.png"
            alt=""
            fill
            quality={85}
            sizes="(max-width: 1240px) 100vw, 1152px"
            preload
          />
        )}
      </div>
      <div className="truck-details">
        <span className="truck-eyebrow">
          <TruckIcon size={18} /> Active truck
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={onEdit}
          aria-haspopup="dialog"
          className="truck-title"
        >
          {truck.year} {truck.make}{" "}
          <span className="truck-model">
            {truck.model}
            <span className="edit-truck">
              <ChevronDown size={19} strokeWidth={2.4} />
            </span>
          </span>
          <span className="sr-only">Change truck, fleet or pickup hub</span>
        </button>
        <span className="truck-meta">
          <span>Unit #{truck.unit_number}</span>
          <span>
            <Building2 size={16} /> {fleet.name}
          </span>
          <span>
            <button
              type="button"
              className="banner-hub"
              aria-haspopup="dialog"
              aria-label={`Hub details for ${hub.name}`}
              title={hub.address}
              disabled={busy}
              onClick={onHub}
            >
              <MapPin size={16} /> {hub.name}
            </button>
          </span>
        </span>
        <span className="truck-specs">
          <span>
            <Cog size={14} />
            {truck.engine}
          </span>
          <span>
            <ScanBarcode size={14} />
            VIN ···{truck.vin_tail}
          </span>
          <span className="limit" title="Maximum fleet share per eligible part. Review rules still apply.">
            <ShieldCheck size={14} />
            {truck.preapproval_cents
              ? `Pre-approved up to ${dollars(truck.preapproval_cents)}`
              : "Manager approval required"}
          </span>
        </span>
      </div>
      <Roadside active={!!selection.priority} busy={busy} onChange={onPriority} />
    </section>
  );
}
