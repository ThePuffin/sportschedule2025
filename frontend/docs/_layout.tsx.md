# File: `frontend/app/(tabs)/_layout.tsx`

## Purpose

The **TabLayout** component provides authentication and the main tab navigator. It hosts app-wide
device calendar synchronization for bookmarked games.

## Key Features

- **Authentication context** — wraps the tab navigator in `AuthProvider` and listens for Firestore
  updates to user state.
- **Calendar synchronization** — wraps the tabs in `NativeCalendarSyncProvider`, which listens for
  bookmark changes and app foreground transitions.
- **Tab navigation** — exposes Games of the Day, Schedule, Agenda, and Connection tabs.
- **Theme-aware tab bar** — adapts active/inactive colors and iOS tab-bar positioning.

## Key Functions

### `TabLayoutContent()`

Loads user authentication state, coordinates Firestore synchronization, and renders the tab routes.
When Firestore updates the local bookmark cache, it notifies the native calendar sync service.

### `TabLayout()`

Wraps `TabLayoutContent` in `AuthProvider`.

## Data Flow

1. The tab layout restores user state and waits for Firestore synchronization where applicable.
2. The calendar provider restores the device-local sync preference and reconciles the bookmark cache.
3. Bookmark changes are broadcast across native platforms; foreground reconciliation is throttled to
   once every five minutes.
4. Tabs render under the shared auth and calendar-sync providers.
