# Banana OS – Stage 2 status

This page is the honest record of what Stage 2 delivers. Each item is one of:
**Implemented** (code exists), **Tested** (verified by an automated or browser test),
**Partial** (works, with a stated gap), **Not implemented**.
A button alone does not count as implemented.

## Running the project

```bash
cd banana-os
npm test          # 68 unit tests (node --test)
npm start         # http://localhost:8080  (HOST=0.0.0.0, PORT=8080 by default)
```

Requirements: Node 18.15 or newer. No npm dependencies.

## Feature status

| Area | Item | Status | Notes |
|---|---|---|---|
| Chess | vs computer, 2 players | Implemented, Tested | Engine perft tests; browser move flow checked |
| Chess | Keyboard and gamepad input | Partial | Keyboard checked in browser; gamepad code path not browser-tested |
| Connect Four | 2 players, vs computer | Implemented, Tested | Engine tests; 2-player win checked in browser |
| Solitaire | Klondike, draw, undo | Implemented, Tested | Engine tests; draw and undo checked in browser |
| Minesweeper | Full version | Not implemented | Only the existing basic version |
| Terminal | Built-in commands | Implemented, Tested | Fixed command table, not a system shell |
| Media Player | Playback with Range streaming | Implemented, Tested | Browser decode checked; backend Range tests |
| Screenshot / Recorder | Capture | Partial | Needs a secure context and screen-share permission; shows honest status when unavailable |
| Chrome Launcher | Start installed browser | Partial | Honest "not installed" status checked; launch of a real browser not tested here |
| File Manager | Sorting, grid/list, favourites, recent, quick access | Implemented, Tested | Browser-checked in Stage 2 |
| File Manager | Search in folder | Implemented, Tested | Browser-checked |
| File Manager | Properties dialog | Implemented, Tested | Data from `/api/fs/stat`; unit tests added; folder item counts not provided by the backend, so they are not shown |
| File Manager | Preview | Implemented | Text, image and media preview; not separately browser-tested in Stage 2.5 |
| File Manager | Create folder, rename, delete | Implemented, Tested | Backend unit tests; create checked in browser |
| File Manager | Drag & drop | Partial | Code path exists; not verified by an automated drag test |
| File Manager | Archive extraction | Not implemented | Planned for Stage 3 |
| Rename/Delete overlap | Fix | Partial | CSS fixed; a ghost label remained in headless Chromium with GPU compositing on. With GPU compositing disabled the ghost is gone. Real GPU browser not available in this environment |
| Game Center | Favourites | Implemented, Tested | Browser-checked |
| Game Center | Game details, per-game settings, shortcuts, hardware info, recently played | Not implemented | Planned |
| Performance Center | CPU, RAM, disk, network, FPS, GPU, temperatures | Partial | Real data from `/proc`, `/sys`, `nvidia-smi`; unavailable values shown as N/A; FPS updates in place |
| Boot animation | Logo, progress, login | Partial | Existing boot sequence; Reduce Motion and full polish not verified in Stage 2.5 |
| Control Center | Light/dark, power modes | Implemented, Tested | Browser-checked |
| Dock | Left/right position | Implemented, Tested | Bug fixed in Stage 2.5 (position fell back to bottom) |
| Settings | Persistence across restart | Implemented, Tested | Light mode and dock position checked after reload |
| Responsive layout | 1280×720 to 2560×1440 | Not verified | Only 820×600 and 390×780 screenshots were taken in Stage 2 |

## Known limits

- Backend file operations are sandboxed to the roots in `$BANANA_FS_ROOTS` or the home folder, `/media`, `/run/media`, `/mnt`.
- Battery, Bluetooth, brightness and some temperatures depend on the hardware and browser. The UI shows N/A or the stated limit.
- Headless Chromium with GPU compositing can paint stale text. The File Manager ghost label is one example; see the status table.

## Testing

- `npm test` covers the file service, system sampler, games, calculator, chess, solitaire, connect four, backend apps and file stat.
- Browser checks were run with a headless Chromium outside the repository; they are not part of `npm test`.
