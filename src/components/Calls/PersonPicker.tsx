import { useEffect, useRef, useState } from "react";
import { Button, Input, Select, Spin } from "antd";
import { Car, Phone, UserRound, X } from "lucide-react";
import { callsApi } from "../../api/callsApi";
import { fromLookup, emptyPerson, type LookupPerson, type PickedPerson } from "./callUtils";

interface Props {
  value: PickedPerson;
  onChange: (p: PickedPerson) => void;
  /** Locked when working an existing callback. */
  locked?: boolean;
}

const PersonPicker = ({ value, onChange, locked }: Props) => {
  const [q, setQ] = useState("");
  const [options, setOptions] = useState<LookupPerson[]>([]);
  const [searching, setSearching] = useState(false);
  const [manual, setManual] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setOptions([]);
      return;
    }
    const id = ++seq.current;
    setSearching(true);
    const t = setTimeout(() => {
      callsApi
        .lookup(term)
        .then((r) => id === seq.current && setOptions(r))
        .catch(() => id === seq.current && setOptions([]))
        .finally(() => id === seq.current && setSearching(false));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const picked = value.party_type !== "unknown" || (manual && value.phone_number);

  if (value.party_type !== "unknown") {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 dark:border-gray-700 dark:bg-gray-800/60">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
          {value.party_type === "driver" ? <Car size={16} /> : <UserRound size={16} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-[13px] font-semibold text-gray-900 dark:text-white">{value.name}</p>
          <p className="m-0 truncate text-[12px] text-gray-500 dark:text-gray-400">
            {value.party_type === "driver" ? "Driver" : "Rider"}
            {value.code ? ` · ${value.code}` : ""} · {value.phone_number || "no phone on file"}
          </p>
        </div>
        {!locked && <Button size="small" type="text" aria-label="Change person" icon={<X size={14} />} onClick={() => onChange(emptyPerson)} />}
      </div>
    );
  }

  if (manual) {
    return (
      <div className="space-y-2 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-gray-600 dark:text-gray-300">Not registered with T2Drive</span>
          {!locked && (
            <Button
              size="small"
              type="link"
              className="!px-0"
              onClick={() => {
                setManual(false);
                onChange(emptyPerson);
              }}
            >
              Search instead
            </Button>
          )}
        </div>
        <Input
          prefix={<Phone size={14} className="text-gray-400" />}
          placeholder="Phone number"
          value={value.phone_number}
          disabled={locked}
          maxLength={20}
          onChange={(e) => onChange({ ...value, phone_number: e.target.value })}
        />
        <Input
          placeholder="Their name (optional)"
          value={value.caller_name}
          disabled={locked}
          maxLength={120}
          onChange={(e) => onChange({ ...value, caller_name: e.target.value, name: e.target.value })}
        />
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <Select<string>
        showSearch
        className="w-full"
        size="large"
        placeholder="Search phone, name, T2D ID or rider code"
        filterOption={false}
        searchValue={q}
        onSearch={setQ}
        value={undefined}
        notFoundContent={searching ? <Spin size="small" /> : q.trim().length < 2 ? "Type at least 2 characters" : "No driver or rider found"}
        onChange={(key) => {
          const hit = options.find((o) => `${o.party_type}:${o.id}` === key);
          if (hit) onChange(fromLookup(hit));
        }}
        options={options.map((o) => ({
          value: `${o.party_type}:${o.id}`,
          label: (
            <span className="flex items-center gap-2">
              {o.party_type === "driver" ? <Car size={14} className="shrink-0 text-gray-400" /> : <UserRound size={14} className="shrink-0 text-gray-400" />}
              <span className="truncate">{o.name || "No name"}</span>
              <span className="ml-auto shrink-0 text-[12px] text-gray-400">
                {o.party_type === "driver" ? "Driver" : "Rider"} · {o.phone_number || o.code}
              </span>
            </span>
          ),
        }))}
      />
      {!picked && (
        <Button
          size="small"
          type="link"
          className="!px-0"
          onClick={() => {
            setManual(true);
            // Carry a typed phone number over so it isn't lost.
            const digits = q.replace(/[^\d+]/g, "");
            onChange({ ...emptyPerson, phone_number: digits.length >= 6 ? digits : "" });
          }}
        >
          Caller isn't registered — enter phone instead
        </Button>
      )}
    </div>
  );
};

export default PersonPicker;
