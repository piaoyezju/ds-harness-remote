import { describe, expect, it, vi } from 'vitest'

import {
  NOTIFICATION_EXIT_EVENT,
  createExitRequestBridge,
  createNotificationExitHandler,
} from '../src/services/foreground-exit'

describe('foreground notification exit', () => {
  it('forwards the native Exit action to subscribed handlers until they unsubscribe', () => {
    const first = vi.fn()
    const second = vi.fn()
    const nativeListeners = new Map<string, (event?: unknown) => void>()
    const createEmitter = vi.fn(() => ({
      addListener(eventName: string, listener: (event?: unknown) => void) {
        nativeListeners.set(eventName, listener)
        return { remove: () => { nativeListeners.delete(eventName) } }
      },
    }))
    const bridge = createExitRequestBridge(createEmitter)
    const offFirst = bridge.onRequested(first)
    const offSecond = bridge.onRequested(second)
    const notifyNative = nativeListeners.get(NOTIFICATION_EXIT_EVENT)
    expect(notifyNative).toBeTypeOf('function')
    expect(createEmitter).toHaveBeenCalledTimes(1)
    expect(nativeListeners.size).toBe(1)

    notifyNative?.()
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)

    offFirst()
    notifyNative?.()
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(2)

    offSecond()
    notifyNative?.()
    expect(second).toHaveBeenCalledTimes(2)
  })

  it('runs one orderly disconnect for repeated taps, then always stops the native service', async () => {
    let finishDisconnect!: () => void
    const disconnect = vi.fn(() => new Promise<void>(resolve => { finishDisconnect = resolve }))
    const stop = vi.fn(async () => undefined)
    const exitApp = vi.fn()
    const handleExit = createNotificationExitHandler(disconnect, stop, exitApp)

    const first = handleExit()
    const repeated = handleExit()
    expect(repeated).toBe(first)
    expect(disconnect).toHaveBeenCalledTimes(1)
    expect(stop).not.toHaveBeenCalled()
    expect(exitApp).not.toHaveBeenCalled()
    finishDisconnect()
    await first
    expect(stop).toHaveBeenCalledTimes(1)
    expect(exitApp).toHaveBeenCalledTimes(1)
    expect(stop.mock.invocationCallOrder[0]).toBeLessThan(exitApp.mock.invocationCallOrder[0]!)

    const nextExit = handleExit()
    expect(disconnect).toHaveBeenCalledTimes(2)
    expect(stop).toHaveBeenCalledTimes(1)
    expect(exitApp).toHaveBeenCalledTimes(1)
    finishDisconnect()
    await nextExit
    expect(stop).toHaveBeenCalledTimes(2)
    expect(exitApp).toHaveBeenCalledTimes(2)
  })

  it('still releases the foreground service and exits the app when disconnect rejects', async () => {
    const disconnect = vi.fn(async () => { throw new Error('transport already closed') })
    const stop = vi.fn(async () => undefined)
    const exitApp = vi.fn()
    const handleExit = createNotificationExitHandler(disconnect, stop, exitApp)

    await expect(handleExit()).resolves.toBeUndefined()
    expect(disconnect).toHaveBeenCalledTimes(1)
    expect(stop).toHaveBeenCalledTimes(1)
    expect(exitApp).toHaveBeenCalledTimes(1)
  })

  it('still exits the app when stopping the foreground service rejects', async () => {
    const disconnect = vi.fn(async () => undefined)
    const stop = vi.fn(async () => { throw new Error('service already gone') })
    const exitApp = vi.fn()
    const handleExit = createNotificationExitHandler(disconnect, stop, exitApp)

    await expect(handleExit()).resolves.toBeUndefined()
    expect(disconnect).toHaveBeenCalledTimes(1)
    expect(stop).toHaveBeenCalledTimes(1)
    expect(exitApp).toHaveBeenCalledTimes(1)
  })
})
