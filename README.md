# Securefield VPN · design review

A static review copy of the Securefield VPN design, with a Figma-like viewer.

- **Page:** https://mithatcolakel.github.io/securefield-design/
- **Source:** branch `design-system` of the SecureField repository: the screen canvas (`design-canvas/project/`), the paywall canvas (`design-paywalls/project/`, images in `design-paywalls/assets/`) and the Design System page (`design-system/project/`). The commit is shown at the top of the page.
- **Content:** this app only. Prices in the frames are samples; the App Store sets the real price in each country.

## Review

- **Screens** and **Paywalls**, each with an **iPhone**, **iPad** and **Mac** page: every frame at its place on the canvas. Scroll or drag to move, Ctrl/⌘ + scroll or pinch to zoom, double-click a frame to open it at full size.
- **Design system:** tokens, components and states, each with its notes, plus the guide.
- **Fonts:** the frames use the app's own fonts from `design-system/project/fonts/` (NAMU-1850 for titles, Red Hat Display and Amiko for text; the board allowed the title font on this public page, 2026-11-16). Arabic text uses SF Arabic, as on the phone. The canvas images are rendered on Linux without SF Arabic, so Arabic lines there can break in other places. Open a frame to see it in your browser's fonts.
- **Comments:** press `C` and click a spot on a frame. Comments stay in your browser. *Comments › Copy all* gives a text with the frame names and spots to paste into the task.
- **Links:** `#f=<frame>` selects a frame, `#open=<frame>` opens it, `#p=<page>` opens a page, `#ds=<card>` opens a Design System card.
  - A frame id is `<canvas>/<file name without .dc.html>`: `screens/…` for the screen canvas, `paywalls/…` for the paywall canvas. Example: `#open=paywalls/Main`.
  - Page ids: `screens-iphone`, `screens-ipad`, `screens-mac`, `paywalls-iphone`, `paywalls-ipad`, `paywalls-mac`.

## Update to a new commit

The update runs in steps, so that no step is longer than one agent run. Run each picture part in its own run.

```sh
tools/update.sh <SecureField checkout> <commit>   # 1. prepare: copy the published folders, check them, build viewer/data.json
tools/update.sh --status                          # 2. the parts and the pictures each still needs
tools/update.sh --part <name>                     # 3. shoot one part: ds, screens-iphone, screens-ipad, screens-mac,
                                                  #    paywalls-iphone, paywalls-ipad, paywalls-mac
python3 -m http.server                           #    check the page locally
tools/update.sh --publish "Update to <commit>"    # 4. only when every part is done: check, commit and push main
```

- A part saves each picture when it is complete and skips pictures that exist. If a part stops (run time ended), run the same `--part` command again: it continues from the last saved picture. A done part is not shot again.
- A part stops by itself after `SHOOT_MAX_MINUTES` (default 20) and says how many pictures are left.
- `--publish` refuses while any part has pictures left, so the page is never published half-made.

GitHub Pages publishes the `main` branch in one to two minutes. Then check the live page.

**Public page.** The board decided that this page is public (2026-11-15). It shows this app only. `tools/check_public.py` (run by `tools/update.sh`) stops the update if any file of the site names another app or a person, holds a secret, a key, a token, the Apple team id, an e-mail address other than the app's support address or a real IP address, or loads from an Apple host. It keeps the names only as hashes, so it names nobody itself. Fix the source on `design-system`, then run the update again. The renderer loads only local files and lists any other request.

## Files

- `index.html`, `viewer/`: the viewer (no build step, no dependencies). `viewer/fonts/`: the Inter UI font (SIL Open Font License).
- `viewer/data.json`: pages, frames, sections and notes from both `canvas.json` files, cards from the `@dsCard` markers.
- `shots/`: JPEG renders of each frame (0.15×, 0.5×, 1×) and each card.
- `tools/`: `update.sh`, `check_public.py`, `build_data.py`, `shoot.cjs` (Playwright).
