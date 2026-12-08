"use client";
// Airport field: nothing is suggested until you type; then matching cities and codes.
import { useEffect, useId, useState } from "react";

const LIST = "MAA Chennai|BOM Mumbai|DEL Delhi|BLR Bengaluru|HYD Hyderabad|CCU Kolkata|COK Kochi|TRV Thiruvananthapuram|CJB Coimbatore|IXM Madurai|TRZ Tiruchirappalli|AMD Ahmedabad|PNQ Pune|GOI Goa|CMB Colombo|MLE Male|KTM Kathmandu|DAC Dhaka|KHI Karachi|LHE Lahore|ISB Islamabad|DXB Dubai|AUH Abu Dhabi|SHJ Sharjah|DOH Doha|MCT Muscat|KWI Kuwait|BAH Bahrain|RUH Riyadh|JED Jeddah|TLV Tel Aviv|AMM Amman|SIN Singapore|KUL Kuala Lumpur|PEN Penang|BKK Bangkok|HKT Phuket|SGN Ho Chi Minh City|HAN Hanoi|MNL Manila|CEB Cebu|CGK Jakarta|DPS Bali|HKG Hong Kong|TPE Taipei|PVG Shanghai|PEK Beijing|CAN Guangzhou|ICN Seoul|NRT Tokyo Narita|HND Tokyo Haneda|KIX Osaka|SYD Sydney|MEL Melbourne|BNE Brisbane|PER Perth|AKL Auckland|ZRH Zurich|GVA Geneva|LHR London Heathrow|LGW London Gatwick|MAN Manchester|DUB Dublin|CDG Paris|AMS Amsterdam|BRU Brussels|FRA Frankfurt|MUC Munich|BER Berlin|VIE Vienna|PRG Prague|WAW Warsaw|BUD Budapest|CPH Copenhagen|ARN Stockholm|OSL Oslo|HEL Helsinki|KEF Reykjavik Iceland|MAD Madrid|BCN Barcelona|LIS Lisbon|FCO Rome|MXP Milan|VCE Venice|ATH Athens|IST Istanbul|SVO Moscow|LED Saint Petersburg|CAI Cairo|NBO Nairobi|ADD Addis Ababa|LOS Lagos|ACC Accra|JNB Johannesburg|CPT Cape Town|CMN Casablanca|MRU Mauritius|JFK New York|EWR Newark|BOS Boston|IAD Washington|ORD Chicago|ATL Atlanta|MIA Miami|DFW Dallas|IAH Houston|SFO San Francisco|LAX Los Angeles|SEA Seattle|YYZ Toronto|YVR Vancouver|YUL Montreal|MEX Mexico City|CUN Cancun|BOG Bogota|LIM Lima|SCL Santiago|EZE Buenos Aires|GRU Sao Paulo|GIG Rio de Janeiro"
  .split("|").map((s) => ({ code: s.slice(0, 3), city: s.slice(4) }));

const nameOf = (code: string) => { const a = LIST.find((x) => x.code === code); return a ? `${a.city} (${a.code})` : code; };

/** The airport code the typed text stands for, or "" while it is still ambiguous. */
function codeOf(text: string): string {
  const t = text.trim().toLowerCase();
  const picked = /\(([a-z]{3})\)$/.exec(t);
  if (picked) return picked[1].toUpperCase();
  const city = LIST.find((a) => a.city.toLowerCase() === t);
  if (city) return city.code;
  return /^[a-z]{3}$/.test(t) ? t.toUpperCase() : "";
}

function matches(text: string) {
  const t = text.trim().toLowerCase();
  if (!t || /\)$/.test(t)) return [];
  // code first, then cities starting with the text, then cities containing it
  const rank = (a: { code: string; city: string }) => (a.code.toLowerCase().startsWith(t) ? 0 : a.city.toLowerCase().startsWith(t) ? 1 : a.city.toLowerCase().includes(t) ? 2 : 9);
  return LIST.filter((a) => rank(a) < 9).sort((a, b) => rank(a) - rank(b)).slice(0, 6);
}

export function AirportInput({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (code: string) => void; placeholder: string }) {
  const id = useId();
  const [text, setText] = useState(value ? nameOf(value) : "");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const found = open ? matches(text) : [];

  // follow changes made from outside, such as a route button
  useEffect(() => { if (value && codeOf(text) !== value) setText(nameOf(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (code: string) => { setText(nameOf(code)); onChange(code); setOpen(false); };

  return (
    <div className="relative">
      <label htmlFor={id} className="label">{label}</label>
      <input
        id={id} className="input mt-1" required autoComplete="off" placeholder={placeholder} value={text}
        role="combobox" aria-expanded={found.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={found[at] ? `${id}-${found[at].code}` : undefined}
        ref={(el) => el?.setCustomValidity(!text || codeOf(text) ? "" : "Pick an airport from the list, or type its 3-letter code.")}
        onChange={(e) => { setText(e.target.value); onChange(codeOf(e.target.value)); setOpen(true); setAt(0); }}
        // leaving the field with a part-typed name takes the top suggestion, so "che" means Chennai, not a code
        onBlur={() => {
          setOpen(false);
          const known = LIST.some((a) => a.code === codeOf(text));
          const c = known ? codeOf(text) : (open && matches(text)[0]?.code) || codeOf(text);
          if (c) { setText(nameOf(c)); onChange(c); }
        }}
        onKeyDown={(e) => {
          if (!found.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => (i + 1) % found.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => (i - 1 + found.length) % found.length); }
          else if (e.key === "Enter") { e.preventDefault(); pick(found[at].code); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {found.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-ink/10 bg-surface shadow-2xl">
          {found.map((a, i) => (
            <li key={a.code} id={`${id}-${a.code}`} role="option" aria-selected={i === at}
              onMouseDown={(e) => { e.preventDefault(); pick(a.code); }} onMouseEnter={() => setAt(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-sm ${i === at ? "bg-paper" : ""}`}>
              <span>{a.city}</span><span className="mono font-bold text-muted">{a.code}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
