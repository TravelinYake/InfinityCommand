import { ArmyData } from "./armyData";
import type { JsonMetadata, JsonUnitFile } from "./armyData";

/** The ARMY JSON files live in public/army-data and are served as static files. */
const DATA_URL = `${import.meta.env.BASE_URL}army-data`;

async function fetchJson<T>(file: string): Promise<T> {
    const res = await fetch(`${DATA_URL}/${file}`);
    // A missing file can come back as the app's index.html with status 200, so check the type too.
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) {
        throw new Error(`Could not load army data file ${file} (HTTP ${res.status})`);
    }
    return res.json() as Promise<T>;
}

/** Load metadata.json. Call once when the app starts. */
export function loadMetadata(): Promise<JsonMetadata> {
    return fetchJson<JsonMetadata>("metadata.json");
}

// Each unit file is fetched at most once per session; reinforcement files are shared between factions.
const unitFiles = new Map<number, Promise<JsonUnitFile>>();

function loadUnitFile(id: number): Promise<JsonUnitFile> {
    let file = unitFiles.get(id);
    if (!file) {
        file = fetchJson<JsonUnitFile>(`${id}.json`);
        // Don't cache a failure, so a later import can retry.
        file.catch(() => unitFiles.delete(id));
        unitFiles.set(id, file);
    }
    return file;
}

/**
 * Build the lookup for one faction: its unit file plus the reinforcement file it names
 * (e.g. 202.json -> 299.json), with names from metadata.
 */
export async function loadFactionData(factionId: number, metadata: JsonMetadata): Promise<ArmyData> {
    const main = await loadUnitFile(factionId);
    const files = [main];
    if (main.reinforcements !== undefined) {
        files.push(await loadUnitFile(main.reinforcements));
    }
    return new ArmyData(files, metadata);
}
