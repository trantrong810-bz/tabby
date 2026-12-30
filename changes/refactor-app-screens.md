---
bump: patch
---

## User

## Developer

- Replace the three "which screen is open" states of App.tsx with one `useScreens`
- Dialogs, panels and menus over the page declare it themselves with `useCoversPage`; App.tsx no longer keeps a list of them and the `onPopupChange` props are gone
