export interface MetadataEntry {
    id: number;
    name: string;
}

export function getNameById(
    entries: MetadataEntry[],
    id: number
): string {

    const match = entries.find(
        entry => entry.id === id
    );

    if (match) {
        return match.name;
    }

    return `Unknown (${id})`;
}
export interface Skill {
    id: number;
    name: string;
}

export interface Weapon {
    id: number;
    name: string;
}

export function getSkillName(
    skills: Skill[],
    id: number
): string {

    const skill = skills.find(
        skill => skill.id === id
    );

    return skill?.name ?? `Unknown Skill (${id})`;
}

export function getWeaponName(
    weapons: Weapon[],
    id: number
): string {

    const weapon = weapons.find(
        weapon => weapon.id === id
    );

    return weapon?.name ?? `Unknown Weapon (${id})`;
}
export function testMetadata() {

    const skills = [
        {
            id: 213,
            name: "Tactical Awareness"
        }
    ];

    console.log(
        getSkillName(skills, 213)
    );
}