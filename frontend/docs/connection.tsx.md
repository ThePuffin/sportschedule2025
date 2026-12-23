# File: `frontend/app/(tabs)/connection.tsx`

## Purpose

The **Connection** tab (also called "Connexion" / "Mon Profil") handles user authentication. It supports email/password login, registration, Google OAuth login, password reset, sign out, and account deletion.

## Key Features

- **Email/Password authentication** — login and registration
- **Google OAuth** — sign in with Google popup
- **Password reset** — sends reset email
- **Sign out** — logs out the current user
- **Account deletion** — permanently deletes user data from Firestore and Firebase Auth
- **Preferences modal** — opens `FavModal` to manage favorite teams
- **Native calendar sync controls** — enables or disables synchronization of bookmarked matches
  with a dedicated `Skedall games` device calendar; available on iOS and Android. When logged in,
  this is exposed as a dedicated button (label toggles between "Enable calendar sync" and
  "Disable calendar sync") alongside the ICS export button in the profile section; a read-only
  status line is shown for all users. This setting shares its state with the Add to my calendar
  modal on the Calendar tab and the preferences modal.
- **Favorite-match ICS export** — logged-in users can export all selected matches from this page;
  the button is disabled when no matches are selected.
- **Local data sync** — on registration, syncs local cache data to the new Firestore account

## State Variables

| Variable          | Type           | Description                                |
| ----------------- | -------------- | ------------------------------------------ |
| `email`           | `string`       | Email input value                          |
| `password`        | `string`       | Password input value                       |
| `confirmPassword` | `string`       | Confirm password input (registration only) |
| `errorMessage`    | `string`       | Error message to display                   |
| `successMessage`  | `string`       | Success message to display                 |
| `isRegistering`   | `boolean`      | Whether in registration mode               |
| `user`            | `User \| null` | Current Firebase auth user                 |
| `isFavModalOpen`  | `boolean`      | Favorite teams modal visibility            |
| `favoriteTeams`   | `string[]`     | Favorite team IDs                          |
| `selectedMatchesCount` | `number`   | Selected matches; refreshes on bookmark changes |

Calendar sync state (`isSyncEnabled`, `isSyncing`, `isReady`, and any permission/sync error) is provided by
`useNativeCalendarSyncSettings()` and rendered independently of account authentication.

## Key Functions

### `handleEmailAuth()`

Unified login/registration function:

- **Login**: calls `signInWithEmailAndPassword`, updates `lastLogin` in Firestore
- **Registration**: validates passwords match, calls `createUserWithEmailAndPassword`, then syncs local cache data (favoriteTeams, leaguesSelected, showScores, gameSelected, teamsSelected, etc.) to the new Firestore user document

### `handleForgotPassword()`

Sends a password reset email via `sendPasswordResetEmail`.

### `handleGoogleLogin()`

Signs in with Google via `signInWithPopup`, stores user profile (name, email, photoURL) in Firestore.

### `handleGoogleLogout()`

Signs out via `signOut(auth)`.

### `handleDeleteAccount()`

Deletes the user account:

1. Deletes the user document from Firestore (`deleteDoc`)
2. Deletes the user from Firebase Auth (`deleteUser`)
3. Handles `auth/requires-recent-login` error

### `toggleAuthMode()`

Switches between login and registration modes, clears confirm password.

### `handleOpenFavModal()`

Opens the favorite teams preferences modal.

### `handleDownloadAllFavorites()`

Exports all current bookmarked matches as one `.ics` file. The action is disabled when the live
selected-match count is zero and reports export errors to the user.

### Native calendar sync

The Connection tab calls `toggleCalendarSync()` from `useNativeCalendarSyncSettings()`. Enabling
requests full calendar access and syncs the current `gameSelected` bookmarks; disabling removes
tracked events. Calendar sync is local to the device and does not depend on signing in. When logged
in, two distinct buttons are shown in the profile section: one to export all bookmarks to `.ics`
(disabled when no matches are selected) and another to enable/disable automatic device-calendar
sync (disabled while syncing or when native calendar is unavailable). The ICS export and sync
button also appear in the preferences modal (`FavModal`).

## Data Flow

1. On mount, subscribes to `onAuthStateChanged` to track user state
2. If not logged in: shows login/registration form
3. Shows a device calendar sync status line on iOS/Android; if logged in, also shows profile info,
   preferences, the two distinct calendar buttons (ICS export and enable/disable sync), sign out,
   and delete account buttons
4. All auth operations sync relevant data to Firestore
