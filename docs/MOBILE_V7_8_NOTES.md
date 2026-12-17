# V7.8 — Typography, accents and audio

Based on V7.7. No change to market geometry, stake limits, RTP, chart data or outcome logic.

- Reference-inspired condensed typography: Bebas Neue logo, Oswald display text and Roboto Condensed UI. Exact source font is unidentified. Fonts are requested through Google Fonts with local fallback; no font files are bundled.
- Static, restrained mint/coral button glows; no flashing or animated glow. Gold (#F3B84B) balance and selected Live Bets/Leaderboard/Total tabs across all five skins. Gold shares the existing accent allocation, not a new dominant color.
- Original synthesized eight-second ambient loop; low volume, steady pace, independent of game state. No Aviator audio copied. No external audio asset or dependency. Existing speaker and settings control music and tap feedback together. Starts after interaction if sound is enabled, stops when muted or page hidden. Stake +/- and shortcut buttons use ascending/descending tones; a quiet limit tone indicates unchanged stake. Bet, cash-out and crash effects remain disabled as before.

Validation: 73 TS/TSX syntax parses; standalone strict TypeScript check of audio module; CSS top-level parse; mocked Web Audio lifecycle, sample bounds, mute and directional pitch tests. Engine and live-chart modules are byte-identical to V7.7. Full dependency-backed browser build, actual listening, font loading and device testing not performed.
