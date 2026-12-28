export const NOTIFICATION_EXIT_EVENT = 'remoteNotificationExitRequested'

export interface ExitRequestEventEmitter {
  addListener(eventName: string, listener: (event?: unknown) => void): { remove(): void }
}

/**
 * Fan one native notification event out to store-level consumers. The emitter
 * is created lazily only when the first listener subscribes on Android.
 */
export function createExitRequestBridge(createEmitter: () => ExitRequestEventEmitter) {
  const listeners = new Set<() => void>()
  let subscription: { remove(): void } | undefined
  return {
    onRequested(listener: () => void): () => void {
      if (subscription === undefined) {
        subscription = createEmitter().addListener(NOTIFICATION_EXIT_EVENT, () => {
          for (const current of [...listeners]) {
            try {
              current()
            } catch {
              // One consumer must not prevent other exit listeners from running.
            }
          }
        })
      }
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/**
 * Run one orderly disconnect, then stop the native service and exit the whole
 * app for an Exit action tapped on the ongoing Android notification. Repeated
 * taps share the in-flight request; cleanup continues after a failed JS close.
 */
export function createNotificationExitHandler(
  disconnect: () => Promise<void>,
  stopForegroundService: () => Promise<void>,
  exitApplication: () => void,
): () => Promise<void> {
  let inFlight: Promise<void> | undefined
  return () => {
    if (inFlight !== undefined) return inFlight
    const current = (async () => {
      try {
        await disconnect()
      } catch {
        // The native stop below still releases the foreground service and wake lock.
      }
      try {
        await stopForegroundService()
      } catch {
        // A native-side fallback stops the service when the JS bridge cannot.
      }
      try {
        exitApplication()
      } catch {
        // The native Exit fallback still finishes the task and process.
      }
    })()
    inFlight = current
    void current.then(() => {
      if (inFlight === current) inFlight = undefined
    })
    return current
  }
}
