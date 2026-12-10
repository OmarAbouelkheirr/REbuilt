# Asset Brief: Opening Film City Kit

- **Asset ID:** `pc-city-downtown-kit`
- **Name:** Opening Film City Kit
- **Category:** `hero-building` (kit of 14 named parts)
- **Production Phase:** `cinematic` (opening film only, not a playable area)
- **Target Dimensions (m):** buildings 12.5–20.6 wide, 17–28 tall; street tiles 6×18, 24.7×24.7
- **Triangle Budget:** large building ≈45k, medium ≈26k, small ≈18k (over the 20k hero-building budget; used only in the film, far buildings share instances)
- **Collider Type:** `none`
- **Production Strategy:** `third-party CC0 adapt & combine` (`scripts/build-city-kits.mjs`)
- **Source Pack(s) & License:** Quaternius Downtown City MegaKit (Standard, free), CC0 1.0
- **Visual Style Lock:** `docs/style/VISUAL_STYLE_LOCK.md`

## Purpose

The city that ran on MERIDIAN in the opening film, shots 1–8 ([OPENING_CUTSCENE_PLAN](../../docs/production/OPENING_CUTSCENE_PLAN.md) §6).

## Parts

`city_building_large`, `city_building_medium`, `city_building_small`, `city_street_4lane`, `city_street_2lane`, `city_street_cross`, `city_street_t`, `city_asphalt_9x9`, `city_sidewalk`, `city_sidewalk_corner`, `city_prop_ac`, `city_prop_bollard`, `city_prop_planter`, `city_prop_manhole`.

## Adaptations

- Masonry, trim, glass, floors and asphalt restyled to palette colours (no new colours); photo base-colour maps removed, normal/ORM relief kept.
- Window interiors keep their lit/dark textures; the film switches them per district.
- Textures resized to 512 px.

## Gate 1 Waiver & Gate 2

Third-party pack import: Gate 1 waived. Gate 2 reviews the kit in the film's city shots.
