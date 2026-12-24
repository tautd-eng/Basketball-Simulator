// @ts-nocheck
// The option on the last year of a contract offer: none, a team option (you decide on that year – he wants a little
// more for it) or a player option (he decides – he takes a little less for it).
import { optAllowed, OPT_PRICE, rules } from '../league/contracts';

export function OptPick({ N, years, value, onChange }: any) {
  if (!rules(N).vetOptions) return null;
  const ok = optAllowed(N, years);
  const pct = (m: number) => `${m > 1 ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)}%`;
  const b = (k: any, label: string, title: string) => (
    <button key={label} className={`small ${(value ?? null) === k ? 'primary' : ''}`} disabled={!ok && k !== null} title={title} onClick={() => onChange(k)}>{label}</button>
  );
  return (
    <div className="opt-pick" role="group" aria-label="Option on the last year">
      <span className="dim small-t">Last year:</span>
      {b(null, 'No option', 'A plain contract: every year guaranteed.')}
      {b('team', `Team option (${pct(OPT_PRICE.team)})`, 'You decide before the last season whether to keep him for it – he wants a little more money for that uncertainty.')}
      {b('player', `Player option (${pct(OPT_PRICE.player)})`, 'He decides before the last season whether to stay for it or test free agency – he takes a little less for that freedom.')}
      {!ok && <span className="dim small-t">options go on deals of 2+ years</span>}
    </div>
  );
}
