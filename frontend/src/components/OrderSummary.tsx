import type { Unit } from "../types/Army";
import { describeTally, emptyMemberStats, emptyTally } from "../play/orders";
import { isDown } from "../play/states";
import { describeAros, emptyAroTally } from "../play/aros";
import type { AroTally } from "../play/aros";
import type { OrderStats } from "../play/orders";
import { fireteamLabel } from "./FireteamPanel";
import type { NumberedFireteam } from "./FireteamPanel";
import "./Play.css";

interface Props {
    units: Unit[];
    fireteams: NumberedFireteam[];
    turnStats: OrderStats;
    gameStats: OrderStats;
    aroTurn: Record<string, AroTally>;
    aroGame: Record<string, AroTally>;
}

/** Tables of orders spent per fireteam and per model, this turn and over the whole game. */
export function OrderSummary({ units, fireteams, turnStats, gameStats, aroTurn, aroGame }: Props) {
    const name = (id: string) => units.find(u => u.id === id)?.name ?? id;
    // Every fireteam that has had an order, plus any still on the table.
    const teamIds = [...new Set([...fireteams.map(ft => ft.id), ...Object.keys(gameStats.fireteams)])];
    // Peripherals are listed too (under their model), since they can ARO.
    const models = units;

    return (
        <details className="order-log order-summary">
            <summary>Order summary</summary>

            <h4>Fireteams</h4>
            {teamIds.length === 0 ? <p>No fireteams.</p> : (
                <table>
                    <thead>
                        <tr><th>Fireteam</th><th>Members</th><th>This turn</th><th>Game</th></tr>
                    </thead>
                    <tbody>
                        {teamIds.map(id => {
                            const ft = fireteams.find(f => f.id === id);
                            const turn = turnStats.fireteams[id] ?? emptyTally();
                            const game = gameStats.fireteams[id] ?? emptyTally();
                            return (
                                <tr key={id}>
                                    <td>{ft ? fireteamLabel(ft) : "Disbanded fireteam"}</td>
                                    <td>{ft ? ft.memberIds.map(name).join(", ") : "disbanded"}</td>
                                    <td title={describeTally(turn)}>{turn.total}</td>
                                    <td title={describeTally(game)}>{game.total}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}

            <h4>Models</h4>
            <table>
                <thead>
                    <tr>
                        <th>Model</th>
                        <th>Group</th>
                        <th title="Orders that activated it on its own">Alone</th>
                        <th title="Fireteam orders that activated it">In fireteam</th>
                        <th title="Fireteam orders it led">Led</th>
                        <th>This turn</th>
                        <th>Game</th>
                        <th title="AROs declared this turn">AROs</th>
                        <th title="AROs declared this game">AROs game</th>
                    </tr>
                </thead>
                <tbody>
                    {models.map(u => {
                        const aT = aroTurn[u.id] ?? emptyAroTally();
                        const aG = aroGame[u.id] ?? emptyAroTally();
                        const turn = turnStats.members[u.id] ?? emptyMemberStats();
                        const game = gameStats.members[u.id] ?? emptyMemberStats();
                        return (
                            <tr key={u.id} className={isDown(u) ? "is-down" : undefined}>
                                <td>{u.included ? `↳ ${u.name}` : u.name}</td>
                                <td>{u.reinforcement ? `R${u.combatGroup}` : u.combatGroup}</td>
                                <td title={describeTally(turn.alone)}>{turn.alone.total}</td>
                                <td title={describeTally(turn.inFireteam)}>{turn.inFireteam.total}</td>
                                <td>{turn.led}</td>
                                <td>{turn.alone.total + turn.inFireteam.total}</td>
                                <td title={`Alone: ${describeTally(game.alone)}. In fireteam: ${describeTally(game.inFireteam)}. Led ${game.led}.`}>
                                    {game.alone.total + game.inFireteam.total}
                                </td>
                                <td title={describeAros(aT)}>{aT.total}</td>
                                <td title={describeAros(aG)}>{aG.total}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            <p className="order-summary__note">Alone, In fireteam, Led and AROs are for this turn. Hover a number to see the kinds of order.</p>
        </details>
    );
}
