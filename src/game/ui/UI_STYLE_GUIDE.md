# REbuilt — Mobile Strategy UI Style Guide & Asset Spec

## 1. Visual Tokens

| Token | Hex / Value | Usage |
| --- | --- | --- |
| `--ui-outline` | `#2E1B11` | Heavy outer cartoon ink outline on all panels, buttons, pills, ribbons (`3px–4px`) |
| `--ui-text-outline` | `#24130A` | Bold multi-offset text outline + `0 3px 0 #1A0D06` drop shadow |
| `--ui-wood-frame` | `#6E4227` → `#4E2D1A` | Carved wooden panel outer frame & bevel |
| `--ui-wood-fill` | `#875435` | Warm wood interior fill |
| `--ui-parchment` | `#F4E4C3` | High-readability inner card/slot fill (`#D9C093` inner border) |
| `--ui-stone-dark` | `#3B312B` → `#27201C` | Dark carved stone HUD trays & inspector cards |
| `--ui-pill-bg` | `#1F1612` | Resource counter & XP bar recessed dark pill |
| `--ui-green` | `#74E648` → `#32A61E` | Confirm / Build / Upgrade / `+` button (`gloss: #BEFFA0`, `lip: #1F6E11`) |
| `--ui-red` | `#FF675E` → `#D12621` | Cancel / Close (`X`) / Danger / Notification Badge (`gloss: #FFB2AD`, `lip: #8D1410`) |
| `--ui-blue` | `#52C8FF` → `#1E7AE0` | Neutral / Info / Settings / Speed (`gloss: #B6E7FF`, `lip: #124C99`) |
| `--ui-gold` | `#FFE259` → `#E39414` | Shop / Premium / Broadcast CTA / Level Star (`gloss: #FFF6BA`, `lip: #9E5E05`) |
| `--ui-xp-cyan` | `#5AE3FF` → `#189AE0` | XP progress bar & telemetry highlight |
| `--ui-badge-red` | `#FF3636` | Notification circle with `#FFFFFF` count and `#3A0B0B` ring |

### Typography & Geometry
- **Font Family:** `'Lilita One', 'Fredoka', 'Arial Rounded MT Bold', system-ui, sans-serif`
- **Font Sizes:**
  - Popup Title Ribbon: `clamp(18px, 3vw, 24px)`
  - Button Label: `clamp(13px, 1.8vw, 16px)`
  - Resource Pill Counter: `clamp(13px, 1.8vw, 16px)`
  - Player Name / Level: `15px` / `18px`
  - Body / Card Descriptions: `12px–13.5px`
- **Corner Radii:** Panels `20px`, Buttons `14px`, Pills `999px`, Inner Cards `12px`
- **Outline Thickness:** Panels `4px`, Buttons `3px`, Resource Pills `3px`, Text Outline `2px`
- **9-Slice Scaling:** Every `Panel` and `Button` uses CSS `border-image-slice: 24 fill; border-image-width: 18px;` backed by crisp 9-slice SVG data URIs (and easily swappable via `--ui-slice-*` custom properties to sliced PNG sprites).

---

## 2. Sprite Assets Folder & Recommended Packs

Put custom or sliced PNG sprite assets under:
```text
public/ui/
├── rebuilt-ui-sheet.png      # Generated master UI sheet (reference / slice source)
└── sprites/                  # Individual 9-slice & icon PNGs (drop-in replacements)
    ├── panel-wood-9slice.png
    ├── panel-stone-9slice.png
    ├── btn-green-9slice.png
    ├── btn-red-9slice.png
    ├── btn-blue-9slice.png
    ├── btn-gold-9slice.png
    ├── ribbon-title-9slice.png
    ├── btn-close-x.png
    ├── pill-resource-9slice.png
    ├── badge-notification.png
    ├── icon-scrap.png
    ├── icon-timber.png
    ├── icon-electronics.png
    ├── icon-power.png
    ├── icon-water.png
    ├── icon-shop.png
    ├── icon-settings.png
    ├── icon-upgrade.png
    └── icon-info.png
```

### Suggested Free / CC0 Packs (for extra icons or textures)
- **Kenney.nl — UI Pack** (`https://kenney.nl/assets/ui-pack`): CC0 beveled buttons, panels, sliders, close icons, badges.
- **Kenney.nl — UI Pack (RPG Expansion)** (`https://kenney.nl/assets/ui-pack-rpg-expansion`): CC0 wooden/stone borders, parchment panels, title ribbons.
- **Kenney.nl — Game Icons** (`https://kenney.nl/assets/game-icons`): CC0 clean gear, wrench, lightning, droplet, gear-cog, and home icons.
