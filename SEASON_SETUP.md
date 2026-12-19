# Season customization (v0.53)

New Season opens the setup editor. Continue to choose spectator or interactive mode. Reset to default restores the original 48-player format.

## Format
- 6–60 color contestants; 1–6 starting tribes, with at least 2 contestants in each starting tribe. The balanced option distributes any remainder among the first tribes. Edit the individual sizes for unequal starts. The total must equal the cast size.
- One starting tribe starts merged. Otherwise, the merge must occur after the beginning of the season, before the finale, and at a point that leaves at least one pre-merge tribe eligible to vote. A singleton tribe is exempt from pre-merge Tribal Council until the next reshuffle/merge.
- Final 2 through Final 6 (subject to cast size).
- Jury size and jury starting point are linked: the last configured number of eliminated players becomes the jury. The jury may begin before or after the merge. At least one juror is required.
- Final Tribal Council is resolved by plurality. In a tie, the most recently eliminated juror casts the deciding vote between the tied leaders. An AI juror retains their prior preference if available, otherwise picks among the tied leaders; an interactive deciding juror chooses after the original jury ballots are revealed. Non-winning finalists with equal votes share their placement.

## Swaps
- Add, remove, edit, or clear swaps at any distinct player count strictly between the cast size and merge.
- Each swap has a selectable number of tribes (2–6, subject to the cast and merge constraints).
- Randomize schedule selects distinct pre-merge swap thresholds and either a fixed or random viable tribe count. A fixed count is used exactly; only thresholds that can accommodate it are offered, and the number of swaps is limited to those compatible rounds. The schedule is displayed before starting.
- All swaps are complete random reshuffles into balanced tribes. No manual assignments or swap protection.

## Advantages
- Each of the seven existing types has a per-tribe quantity from 0 to 20; zero disables that type.
- The merge distribution is 1×, 2×, or 3× the configured per-tribe pool. A one-tribe start has no separate merge distribution.
- The editor calculates the exact planned distribution total, excluding items whose effective last use has passed. The original expiration dates are retained as limits; a custom finale can make the final playable council earlier. AI urgency and inventory labels use that actual deadline. Bank Your Vote may only be used if another ordinary council remains. Existing saves retain previously recorded finds and council choices; corrections begin at the next uncommitted distribution or council, respectively. Other discovery and voting rules are unchanged.

- AI spending adapts to custom advantage abundance, current personal stack size, expected future finds and likely Tribal Council attendance. Large Extra Vote stacks can be spent in batches, and AIs focus their extra ballots rather than canceling their own voting power through random splits. Vote Steal/Block still remove only one original vote per eligible target. Coins may be retried and idols used on vulnerable allies when stock pressure is high; redundant protection is not consumed. The standard distribution schedule retains its original strategy unless a contestant accumulates an unusually large stack. Existing saves use adaptive spending from the next uncommitted council.

## Social dynamics
- AI and interactive player alliance inclusion, abandonment, and expansion each have independent 0–100% controls. The interactive player remains exempt from randomly abandoning alliances.
- Defaults: 40%, 42%, 10%, 10%.

Configuration is stored with the season, never retroactively modifies a saved season, and is validated against the historical swap and advantage distributions. The original default format produces the same outcome history with the same random seed as a non-customized v0.50 season.
