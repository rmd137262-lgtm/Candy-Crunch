# Archived unused files

Files were moved, not deleted. Code remains under `code/` and assets under `assets/`, preserving their original directory structure where applicable.

The active Expo Router app uses `frontend/app/index.tsx` and imports `frontend/src/hooks/use-icon-fonts.ts` from its layout. The code below belongs to an unreferenced legacy `frontend/src` implementation; reference checks found no imports from active routes or app configuration. Its internal legacy modules were archived together.

## Code

| Original path | Why unused |
|---|---|
| `frontend/src/ads/ads.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/ads/ads.web.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/billing/revenuecat.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/billing/revenuecat.web.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/billing/shopCatalog.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/components/GameBanner.tsx` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/components/GameBanner.web.tsx` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/components/GameBoard.tsx` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/components/HomeScreen.tsx` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/components/game/GameEffects.tsx` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/components/game/GoalBox.tsx` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/components/game/LevelModal.tsx` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/components/game/LevelStartModal.tsx` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/components/game/ShopModal.tsx` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/components/game/VectorBird.tsx` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/constants/assets.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/engine/GameDirector.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/game/engine.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/game/gameState.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/game/levels.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/game/soundManager.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/utils/sfx.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/utils/storage/index.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/utils/storage/index.web.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |
| `frontend/src/utils/storage/storage-base.ts` | Only belongs to the unreferenced legacy source tree; no active route imports it. |

## Unreferenced frontend images

These image paths had no tracked source or app-configuration references. Active board, target, booster, HUD, splash, and app-icon images remain in `frontend/assets/images/`.

| Original path | Why unused |
|---|---|
| `frontend/assets/images/candy_green.png` | No tracked source or app-configuration reference. |
| `frontend/assets/images/candy_orange.png` | No tracked source or app-configuration reference. |
| `frontend/assets/images/candy_purple.png` | No tracked source or app-configuration reference; the active board uses `candy_purple_gold.png` instead. |
| `frontend/assets/images/candy_star_swirl.png` | No tracked source or app-configuration reference. |
| `frontend/assets/images/map_bg_2.png` | No tracked source or app-configuration reference. |
| `frontend/assets/images/map_bg_4.png` | No tracked source or app-configuration reference. |
| `frontend/assets/images/popup_victory_card.png` | No tracked source or app-configuration reference. |
| `frontend/assets/images/star_empty.png` | No tracked source or app-configuration reference. |
| `frontend/assets/images/star_gold.png` | No tracked source or app-configuration reference. |

## Existing unused asset backup

These files were already isolated in `unused_assets_backup/`; repository-wide reference checks found no active source or app-configuration use of these backup paths.

| Original path | Why unused |
|---|---|
| `unused_assets_backup/adaptive-icon.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/candy-crunch-logo.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/bird_01.gif` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/bird_02.gif` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/bird_03.gif` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/bird_04.gif` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/bird_05.gif` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/board_frame.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/board_header.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/cage_bars_gold.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/cage_bars_iron.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/cage_dome.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/dragon.01.gif` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/food_bowl.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/goals/nest_eggs.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/icon.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/partial-react-logo.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/power_galaxy.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/react-logo.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/react-logo@2x.png` | Existing backup asset; no active source or app-configuration reference. |
| `unused_assets_backup/react-logo@3x.png` | Existing backup asset; no active source or app-configuration reference. |
