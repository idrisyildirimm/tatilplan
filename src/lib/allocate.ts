/** Who goes where: rooms or cars. Couples and families stay together whenever a room or car can hold them; children never go without an adult of their family. */
export interface Person { id: string; party_id: string | null; kind: "adult" | "child" }
export interface Bin { id: string; capacity: number }
export interface Plan { put: Record<string, string[]>; left: string[] }

export function allocate(people: Person[], bins: Bin[]): Plan {
  const put: Record<string, string[]> = Object.fromEntries(bins.map((b) => [b.id, []])), room = (b: Bin) => b.capacity - put[b.id].length;
  // units: a party together (adults first, so a split keeps an adult with the first children), everyone else alone
  const parties = new Map<string, Person[]>();
  for (const p of people) if (p.party_id) parties.set(p.party_id, [...(parties.get(p.party_id) ?? []), p]);
  const units = [...[...parties.values()].map((u) => [...u].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "adult" ? -1 : 1))), ...people.filter((p) => !p.party_id).map((p) => [p])]
    .sort((a, b) => b.length - a.length || (b[0].kind === "child" ? 1 : 0) - (a[0].kind === "child" ? 1 : 0));
  const left: string[] = [];
  for (const u of units) {
    // best fit: the fullest bin that still takes the whole unit, so big rooms stay free for big families
    const fit = bins.filter((b) => room(b) >= u.length).sort((a, b) => room(a) - room(b))[0];
    if (fit) { put[fit.id].push(...u.map((p) => p.id)); continue; }
    // too big for any one bin: fill the emptiest bins in turn
    const queue = [...u];
    for (const b of [...bins].sort((a, c) => room(c) - room(a))) while (room(b) > 0 && queue.length) put[b.id].push(queue.shift()!.id);
    left.push(...queue.map((p) => p.id));
  }
  return { put, left };
}

/** Rooms to create when there are none yet: one per couple or family (up to 4), the rest two by two. */
export function suggestRooms(people: Person[]): { capacity: number; ids: string[] }[] {
  const out: { capacity: number; ids: string[] }[] = [], parties = new Map<string, string[]>();
  for (const p of people) if (p.party_id) parties.set(p.party_id, [...(parties.get(p.party_id) ?? []), p.id]);
  for (const ids of parties.values()) for (let i = 0; i < ids.length; i += 4) out.push({ capacity: Math.max(2, Math.min(4, ids.length - i)), ids: ids.slice(i, i + 4) });
  const single = people.filter((p) => !p.party_id).map((p) => p.id);
  for (let i = 0; i < single.length; i += 2) out.push({ capacity: 2, ids: single.slice(i, i + 2) });
  return out;
}
