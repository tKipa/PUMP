# PUMP Mobile V7 — Cloud Gray Compact

## Source changes
- `src/styles.css`: compact directional bet cards and buttons, darker green/red with white action labels, market-local translucent chat, full-game menu backdrop, chip-anchored trajectory styling.
- `src/components/game/HistoryBar.tsx`: floating historical trajectory positioned directly below the selected history chip, following horizontal scrolling; 20-round history retained.
- `src/components/game/GameStage.tsx`: whole live trajectory follows the current directional state (PUMP green, DUMP red); visible Music ON/OFF control next to round sound.
- `src/components/game/ChatPanel.tsx`: absolute-positioned transparent chat/poll window within market frame; drag coordinates restricted to market area; original poll logic retained; message scrolling is local.
- `src/routes/index.tsx`: compose overlays in the correct parent; mutually exclusive market windows, full-game menu backdrop and focus handling; original music asset and switch shared with the market button.

## Validation and limitations
- 72 TypeScript/TSX files parsed without syntax errors using the TypeScript compiler parser. This is not a full typecheck, build, or browser/device test.
- Game engine, gameplay hook, simulation, bet-panel behavior, and payoff components unchanged byte-for-byte from V6.
- Original play-money demo and one-side-per-round restriction retained.
- Audio requires the existing Lovable-hosted music asset. Availability/playback not verified. No new track included.
- Full build, physical mobile testing and server-authoritative migration remain outstanding. Leaderboard period filters continue to use session data only.

Apply the changed-files archive to V6 (preserving paths), or use the full source archive for a complete project copy. Do not upload the ZIP as a repository file. Build and test on a separate branch before publishing.
