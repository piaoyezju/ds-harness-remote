# Personal fork notes

This is a personal fork of [liguobao/ds-harness-remote](https://github.com/liguobao/ds-harness-remote), which is licensed under the MIT License.

- `origin` points to this fork (`piaoyezju/ds-harness-remote`).
- `upstream` points to the original project (`liguobao/ds-harness-remote`).

## Android notification Exit action

The long-lived custom branch is `custom/android-notification-exit`. It adds a localized **Exit / 退出** action to the ongoing remote-connection notification without disabling any upstream feature.

Tapping the action:

1. sends a native `remoteNotificationExitRequested` event to the running JS application;
2. runs the normal `disconnect()` path once, sharing an in-flight request if the action is tapped repeatedly;
3. clears the active carrier, recovery timers, streams and selected Host, then stops the foreground service, wake locks and Headless JS task;
4. removes the app's tasks from Recents (`finishAndRemoveTask`) and terminates the app process, so no UI, service or background process remains;
5. keeps the account signed in, leaving saved servers, login credentials and trusted Hosts untouched for the next manual launch;
6. finishes the service and exits the app from the native side after three seconds even if JS cannot acknowledge the request.

The action is added to the regular connection notification, the live-task notification and its public lock-screen version. It is not shown in unrelated task/attention alerts.

On Samsung Android 16 (One UI), the upstream `requestPromotedOngoing` Now Bar capsule template suppresses action buttons and custom views. This fork therefore disables promoted ongoing for the remote notification (`setRequestPromotedOngoing(false)` and Samsung ongoing extras disabled) and embeds an **Exit / 退出** button directly in the notification `RemoteViews` layouts:

- `notification_live_task_collapsed.xml` — Exit visible even when the notification is collapsed;
- `notification_live_task.xml` — Exit in the expanded status row;
- `notification_connection.xml` — a dedicated compact custom card with Exit for connecting / reconnecting / idle-connected states.

Card copy is kept human-readable rather than showing the raw single-letter backend badge: the collapsed title is `Host · status` (for example `小新 · 运行中` or `小新 · 待确认`) with the current session title as the second line; the idle/ordinary connection card shows the host name with its connection status underneath. The main custom-view notifications do **not** also register `NotificationCompat` action buttons, so expanding a notification shows **only one Exit button** (inside the custom layout) rather than a second one below it. Only the lock-screen `publicVersion` keeps the standard action.

## Keep screen on while app is open

The fork's MainActivity patch (`onResume`/`onPause` in `plugins/with-remote-foreground-service.js`) adds `WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON` while the activity is resumed and removes it in `onPause`. DSH Remote therefore stays awake while open in the foreground, and normal screen-off timeouts apply immediately after leaving the app or locking the screen.

Implementation entry points:

- `apps/android/plugins/remote-foreground-service/RemoteForegroundService.kt`
- `apps/android/plugins/remote-foreground-service/RemoteForegroundServiceModule.kt`
- `apps/android/plugins/remote-notification-strings.cjs`
- `packages/app-core/src/services/foreground-service.ts`
- `packages/app-core/src/services/foreground-exit.ts`
- `packages/app-core/src/state/store.ts`

## Syncing upstream

Run from a clean working tree:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/fork-sync-upstream.ps1 -NoPush
```

The script fetches `upstream/main`, fast-forwards the fork's local `main`, then merges the updated `main` into the currently checked-out custom branch. Without `-NoPush`, it also pushes the updated branches to `origin`.

If upstream changes the same notification code, Git stops on a merge conflict. Resolve it, run the Android checks and rebuild before committing. After a sync, refresh workspace dependencies with `pnpm install --frozen-lockfile`, rebuild the shared packages, and rebuild the APK as described in [apps/android/README.md](apps/android/README.md).

Keeping `main` as a clean mirror of upstream and putting personal changes on `custom/android-notification-exit` makes future fast-forwards and merges straightforward.
