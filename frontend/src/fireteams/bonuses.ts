/**
 * N5 Fireteam Bonuses by Fireteam Level (how many members share a Unit, 1-5; "purity" in this app).
 * They're cumulative. Level 1 only lets the team activate with one Regular Order, which the app
 * already does, so it adds nothing to a card.
 * Source: https://infinitythewiki.com/Fireteam_Bonuses
 */
export interface FireteamBonus {
    /** Skills and MODs the member gains, shown with its skills. */
    skills: string[];
    /** +1 to BS when declaring a BS Attack (level 4). */
    bs: number;
}

export function fireteamBonus(level: number): FireteamBonus {
    const skills: string[] = [];
    if (level >= 2) skills.push("BS Attack (+1 SD)");
    if (level >= 3) skills.push("Discover (+3)", "Dodge (+1)");
    if (level >= 5) skills.push("Sixth Sense");
    return { skills, bs: level >= 4 ? 1 : 0 };
}
