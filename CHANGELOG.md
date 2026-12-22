# Changelog

<!--
  Release process: before tagging v<x.y.z>, rename the "Unreleased" heading
  below to "## [<x.y.z>] - <YYYY-MM-DD>". The release workflow extracts the
  section whose heading matches the pushed tag and uses it as the GitHub
  release body. If no matching section exists, the release fails.
-->

## [Unreleased]

### Changed
- Requires Foundry VTT 14 and Pathfinder 1e 12.0 or later.
- Order within one turn change: turn end, then round start, then turn start.

### Fixed
- Triggers now run only on the primary (active) GM, preventing duplicate execution when more than one GM is connected.
- `onRoundStart` no longer fires when combat is stepped backward to a previous round.
- Triggers work again on PF1 versions that store boolean flags as a set; flags are read through `hasItemBooleanFlag`.
- Round start triggers now run when a player ends the last turn of a round. Before, they ran only when the active GM pressed the button.
- Stepping combat backward no longer runs turn start or turn end triggers.
- `on`, `off` and `toggle` now work on features, equipment and implants, not only on buffs.
- One failing item no longer stops the triggers of every later item and actor; the failure is logged with the item's name.
- A `use` trigger on an item without an action is skipped with a console error instead of failing.
- Combat end triggers no longer run when an encounter that never started is deleted.

## [1.0.0] - 2026-06-28

### Added
- Initial release.
