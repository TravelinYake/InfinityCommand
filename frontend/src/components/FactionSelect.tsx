/** Factions grouped under their parent faction, for the dropdown. */
export interface FactionGroup {
    label: string;
    names: string[];
}

interface Props {
    groups: FactionGroup[];
    value?: string;
    onChange: (faction?: string) => void;
    id?: string;
}

/** A dropdown of every faction, grouped by parent faction, with "not set" first. */
export function FactionSelect({ groups, value, onChange, id }: Props) {
    const known = groups.some(g => g.names.includes(value ?? ""));
    return (
        <select id={id} value={value ?? ""} onChange={e => onChange(e.target.value || undefined)}>
            <option value="">— not set —</option>
            {/* A faction typed in before this was a dropdown stays selectable. */}
            {value && !known && <option value={value}>{value}</option>}
            {groups.map(g => (
                <optgroup key={g.label} label={g.label}>
                    {g.names.map(n => <option key={n} value={n}>{n}</option>)}
                </optgroup>
            ))}
        </select>
    );
}
