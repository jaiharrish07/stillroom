# Stillroom: visual design system

A stillroom was the quiet room of a house where herbs were dried and things were put up in jars.
The interface borrows that mood: **a birch desk under a window**, with paper on it. Nothing floats in
abstract space. Every surface is a thing you could find in the room.

## The room

| Surface | What it is |
|---|---|
| Header | A window. The sky follows your local time: dawn, day, dusk, night. |
| To Do | A ruled notepad with punched holes |
| Pending | A kraft folder; cards are held by paper clips |
| Completed | A sage linen tray; cards carry a pressed-leaf stamp |
| Sticky notes | Taped to the desk either side of the board |
| Focus | The lights go down and one card is left under the lamp |

## Colour

| Token | Daylight | Lamplight | Use |
|---|---|---|---|
| `wall` | `#E3DFE6` misty lilac | `#221F2E` | page background |
| `desk` | `#D8BFA6` birch | `#322A35` | workspace |
| `paper` | `#FFFCF6` | `#3B3546` | cards, dialogs |
| `ink` | `#3D3548` aubergine | `#F1E8DF` | text |
| `ink-soft` | `#665C72` | `#BDB1BF` | secondary text |
| `plum` | `#74506F` | `#DDB4CF` | actions, today, focus ring |
| `sage` | `#C3CFB6` | `#3A463B` | completed |
| `kraft` | `#CDAE88` | `#4A3D35` | pending |

Priority is always shown as **colour plus a word or shape**, never colour alone:
urgent `#C0626A`, high `#D98A4E`, medium `#DDB95A`, low `#8FA782`.

Text colours meet WCAG AA (4.5:1) on the surface they sit on, in both themes. This is tested.

## Type

- **Gowun Batang**: headings. A soft, bookish serif with a slight brush feel.
- **Karla**: interface and body text.
- **Gaegu**: handwriting, for sticky notes, dates and small asides only. Never for controls.

## Shape and motion

- Card corners are slightly unequal, and each card has a tiny tilt derived from its id, so it is always the same card.
- Shadows are warm and low, as if lit from the window.
- Movement is 150–350 ms and settles without bouncing. Completing a task draws the tick, stamps a leaf and lets the card slide away.
- `prefers-reduced-motion` turns off movement and ambience.

## Layout

| Width | Behaviour |
|---|---|
| ≥ 1180 px | Board in the centre, sticky notes in the two side margins |
| 768–1179 px | Three columns, notes in a drawer |
| < 768 px | One section at a time with swipe, bottom navigation, bottom sheets, notes in a drawer |
