import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { buildLevel } from '../src/game/levels';
import { playMindlessly, playCarefully } from '../src/game/solver';
it('x', () => {
  const out: string[] = [];
  const t0 = Date.now();
  const row: string[] = [];
  let lost8 = 0;
  for (let i = 0; i < 38; i++) {
    const l = buildLevel(i);
    const m = playMindlessly(l).status;
    if (i >= 7 && m === 'lost') lost8++;
    row.push(`${i+1}:${m === 'lost' ? 'L' : 'w'} cap${l.capacity} cr${l.trays.filter(t=>t.cover).length}`);
  }
  out.push(`build ${Date.now()-t0}ms; mindless lost ${lost8}/31 of levels 8+`);
  out.push(row.join('  '));
  for (const te of [3, 6]) { let c = 0; for (let i = 0; i < 38; i++) if (playCarefully(buildLevel(i), te).status !== 'won') c++; out.push(`careful tapEvery=${te} lost ${c}/38`); }
  writeFileSync('/tmp/claude-0/-home-user/b7fd2aa7-25f0-5936-adda-bf0fd2356b4e/scratchpad/te.txt', out.join('\n'));
});
