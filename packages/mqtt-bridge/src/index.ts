import { inspect } from 'node:util'

import mqtt from 'mqtt'

import { describeProbe, handleAdapterCommand, handleProbeCommand } from './adapter-commands.js'
import { createAdapterProbe } from './adapter-probe.js'
import { createAdapterSelection } from './adapter-selection.js'
import { createAutoProbe } from './auto-probe.js'
import { createAdapterSelections } from './bridge-state.js'
import { createDeviceAdapters } from './device-adapters.js'
import { DeviceManager, type DeviceStatusUpdate } from './device-manager.js'
import { createDeviceReconnect } from './device-reconnect.js'
import { createStatsTimer, DeviceStats } from './device-stats.js'
import { parseWriteValues, WriteError } from './device-writes.js'
import { DriverLoader } from './driver-loader.js'
import { closeMqttClient } from './mqtt-close.js'
import { DEFAULT_MAX_RETRIES, PollingScheduler } from './polling-scheduler.js'
import { PublishFilter } from './publish-filter.js'
import { toError } from './to-error.js'
import type {
  MqttBridgeConfig,
  MqttBridge,
  PublishOptions,
  SubscribeOptions,
  MessageHandler,
  MqttMessage,
  DeviceConfig,
  DeviceConnection,
  AdapterSelector,
  DataInfo,
} from './types.js'
import { createKnownPorts, usbPortOf } from './usb-ports.js'
import { validateDeviceConfig } from './utils/device-validation.js'

interface InternalStatus {
  state: 'starting' | 'running' | 'stopping' | 'stopped' | 'error'
  timestamp: number
  errors?: string[]
}

export type {
  AdapterProbeResult,
  AdapterSelector,
  MqttBridgeConfig,
  BridgeStatus,
  MqttBridge,
  PublishOptions,
  SubscribeOptions,
  MessageHandler,
  MqttMessage,
  DeviceConfig,
  DeviceStatus,
  DeviceConnection,
  ProbedAdapter,
  PublishConfig,
  RTUConnection,
  TCPConnection,
  UsbPortConfig,
  Logger,
} from './types.js'
export { loadConfig } from './utils/config.js'

/**
 * Parts that `createBridge()` uses instead of making its own. Each one left out is made by the
 * bridge. Tests pass fakes here; most callers leave it out. The `logger` of the config is not used
 * by a part that is passed in.
 */
export interface BridgeDependencies {
  driverLoader?: DriverLoader
  deviceManager?: DeviceManager
  pollingScheduler?: PollingScheduler
}

export function createBridge(
  config: MqttBridgeConfig,
  dependencies?: BridgeDependencies
): MqttBridge {
  const logger = config.logger ?? console
  let status: InternalStatus = {
    state: 'stopped',
    timestamp: Date.now(),
  }

  let client: mqtt.MqttClient | null = null
  // From the call of stop() until the next start()
  let stopping = false
  // The stop that runs now. Another call of stop() waits for it too.
  let runningStop: Promise<void> | undefined
  // Rejects a start() that still waits for its first connect
  let cancelStart: (() => void) | undefined
  const topicPrefix = config.topicPrefix ?? 'modbus'
  // Retained 'online' or 'offline'. QoS 0 like the other messages: a QoS 1 message that is not
  // acknowledged yet makes the stop wait.
  const bridgeStatusTopic = `${topicPrefix}/bridge/status`
  const publishBridgeStatus = (value: 'online' | 'offline'): void => {
    client?.publish(bridgeStatusTopic, value, { qos: 0, retain: true }, (error) => {
      if (error) logger.error(`Failed to publish ${bridgeStatusTopic}:`, error)
    })
  }
  // Subscriptions map needed because mqtt client doesn't expose handler lookup
  const subscriptions = new Map<string, MessageHandler>()
  // The last message on the bridge status topic, for a handler that subscribes after it came
  let lastBridgeStatus: MqttMessage | undefined
  // Set until the broker answers the subscribe of the bridge on its status topic. Gives the error.
  let pendingBridgeStatus: Promise<Error | undefined> | undefined

  const handleMessage = (handler: MessageHandler, message: MqttMessage): void => {
    try {
      handler(message)
    } catch (error) {
      // Prevent handler errors from crashing the bridge
      logger.error(`Error in message handler for topic ${message.topic}:`, error)
      status = {
        ...status,
        errors: [
          ...(status.errors ?? []),
          `Handler error for ${message.topic}: ${error instanceof Error ? error.message : String(error)}`,
        ],
      }
    }
  }

  // Use injected dependencies or create new instances
  const driverLoader = dependencies?.driverLoader ?? new DriverLoader(undefined, undefined, logger)
  const deviceManager = dependencies?.deviceManager ?? new DeviceManager(driverLoader)

  // Bridge reference to be set after bridge object is created
  // This ensures publishDeviceMessage is always defined before PollingScheduler starts
  let bridgeRef: MqttBridge | null = null

  // Publish function that will be called from polling
  const publishDeviceMessage = (
    deviceId: string,
    topic: 'data' | 'status' | 'adapter' | 'set/result' | 'adapter/result' | 'stats',
    fields: Record<string, unknown>
  ): void => {
    if (!bridgeRef) {
      // Bridge not fully initialized yet - skip publishing
      return
    }

    const payload = JSON.stringify({
      deviceId,
      timestamp: Date.now(),
      ...fields,
    })

    // Publish to device-specific topic. The status and the adapter are retained, so a new
    // subscriber gets them.
    const retain = topic === 'status' || topic === 'adapter'
    const options: PublishOptions = { qos: 0, ...(retain && { retain }) }
    void bridgeRef.publish(`${deviceId}/${topic}`, payload, options).catch((error: Error) => {
      logger.error(`Failed to publish ${topic} for device ${deviceId}:`, error)
    })
  }

  // Update device status and publish the state (with the errors that caused it, or the data
  // points that failed) when the state or the failed data points change
  const updateDeviceStatus = (deviceId: string, updates: DeviceStatusUpdate): void => {
    const previous = deviceManager.getDevice(deviceId)
    deviceManager.updateDeviceState(deviceId, updates)

    const { state, failedDataPoints } = updates
    const failedChanged =
      failedDataPoints !== undefined &&
      JSON.stringify(failedDataPoints) !== JSON.stringify(previous?.failedDataPoints ?? [])
    if (state !== undefined && (state !== previous?.state || failedChanged)) {
      publishDeviceStatus(deviceId)
    }
  }

  // Publish the current state of the device, with the errors that caused an error state
  const publishDeviceStatus = (deviceId: string): void => {
    const device = deviceManager.getDevice(deviceId)
    if (!device) return
    const { state, errors, failedDataPoints } = device
    publishDeviceMessage(deviceId, 'status', {
      state,
      ...(state === 'error' && errors && { errors }),
      ...(failedDataPoints?.length && { failedDataPoints }),
    })
  }

  // A device without a USB port in its config has no adapter topic
  const hasUsbPort = (deviceId: string): boolean => {
    const connection = deviceManager.getDeviceConfig(deviceId)?.connection
    return connection !== undefined && usbPortOf(connection) !== undefined
  }
  const deviceAdapters = createDeviceAdapters({
    getAdapter: (deviceId) =>
      hasUsbPort(deviceId) ? driverLoader.getAdapter(deviceId) : undefined,
    publish: (deviceId, fields) => publishDeviceMessage(deviceId, 'adapter', fields),
    onUpdate: (deviceId, resolution) => autoProbe.update(deviceId, resolution),
    logger,
  })
  const adapterSelection = createAdapterSelection({
    selections: createAdapterSelections(config.stateDir, logger),
    listPorts: () => driverLoader.listPorts(),
    getDevice: (deviceId) => deviceReconnect.getDevice(deviceId),
    connect: async (device, connection, save) => {
      const { deviceId } = device.config
      const result = await deviceReconnect
        .move(device, connection, () => {
          // An adapter that does not open now must not replace one that works. The connection of
          // the config is what the caller wants back, also when it does not open now.
          const connectionError = driverLoader.getConnectionError(deviceId)
          if (connectionError && connection !== device.config.connection) throw connectionError
          save()
        })
        .then(() => undefined)
        .catch(toError)
      // Also when it failed: the device may be back on its old adapter. Not for a removed device.
      if (deviceReconnect.getDevice(deviceId) === device) {
        publishFilter.forget(deviceId)
        reportConnection(deviceId)
        deviceAdapters.update(deviceId)
        if (result && !driverLoader.getDriver(deviceId)) {
          updateDeviceStatus(deviceId, { state: 'error', errors: [result.message] })
        }
      }
      if (result) throw result
    },
    logger,
  })
  // Before the first device opens its port
  const knownPorts = createKnownPorts(
    () =>
      (config.devices ?? []).map((device) => ({
        ...device,
        connection: adapterSelection.connectionOf(device),
      })),
    (ports) => driverLoader.setKnownPorts(ports)
  )

  const probeAdapter = createAdapterProbe({
    change: adapterSelection.run,
    isChanging: adapterSelection.isChanging,
    getDevice: (deviceId) => deviceReconnect.getDevice(deviceId),
    listPorts: () => driverLoader.listPorts(),
    getOtherPorts: (deviceId) =>
      knownPorts.others(deviceId).flatMap(([id, port]) => {
        const configured = (
          deviceManager.getDeviceConfig(id) ??
          config.devices?.find((other) => other.deviceId === id)
        )?.connection
        const usbPort = configured && usbPortOf(configured)
        // A device with a selected adapter goes back to the location in its config with a reset
        return usbPort?.usb.location === undefined || usbPort === port
          ? [[id, port]]
          : [
              [id, port],
              [id, usbPort],
            ]
      }),
    getAdapter: (deviceId) => driverLoader.getAdapter(deviceId),
    getConnectionError: (deviceId) => driverLoader.getConnectionError(deviceId),
    hold: knownPorts.hold,
    withoutWrites: (task) => pollingScheduler.withoutWrites(task),
    readOnce: (device, connection, read) => driverLoader.readOnce(device, connection, read),
    logger,
  })

  const autoProbe = createAutoProbe({
    getDevice: (deviceId) => deviceReconnect.getDevice(deviceId),
    isChanging: adapterSelection.isChanging,
    probe: probeAdapter,
    onResult: (deviceId, result) => {
      const fields = result instanceof Error ? { error: result.message } : describeProbe(result)
      const { error } = fields
      if (error !== undefined) logger.warn(`No adapter selected for device ${deviceId}: ${error}`)
      publishDeviceMessage(deviceId, 'adapter/result', {
        ok: error === undefined,
        automatic: true,
        ...fields,
      })
    },
    logger,
  })

  // Remembers the last published data of devices in publish mode on-change
  const publishFilter = new PublishFilter()

  // Handle data from polling
  const handlePollingData = (
    deviceId: string,
    data: Record<string, unknown>,
    info: DataInfo
  ): void => {
    deviceAdapters.update(deviceId)

    // Read before the reset below. A device whose port could not be opened is in error state
    // without failed polls.
    const previous = deviceManager.getDevice(deviceId)
    const failedPolls = previous?.consecutiveFailures ?? 0
    const recovered = failedPolls > 0 || previous?.state === 'error'

    // The first read after a recovery and the read after a write are always published
    const publishConfig = deviceManager.getDeviceConfig(deviceId)?.publish
    if (
      publishFilter.shouldPublish(deviceId, data, publishConfig, recovered || !!info.afterWrite)
    ) {
      publishDeviceMessage(deviceId, 'data', { readMs: info.readMs, data })
    }

    if (recovered) {
      logger.info(
        `Device ${deviceId} recovered` +
          (failedPolls > 0
            ? ` after ${failedPolls} failed ${failedPolls === 1 ? 'poll' : 'polls'}`
            : '')
      )
    }

    // A successful read resets the failure count and recovers a device in error state
    updateDeviceStatus(deviceId, {
      state: 'connected',
      lastPoll: Date.now(),
      lastUpdate: Date.now(),
      consecutiveFailures: 0,
      failedDataPoints: info.failedDataPoints ?? [],
    })
  }

  // Handle polling errors
  const handlePollingError = (deviceId: string, error: Error, failureCount: number): void => {
    // One line per failed poll; stack and cause only on request, so a device that stays down
    // does not fill the log with the same trace
    logger.error(`Polling error for device ${deviceId} (failure ${failureCount}): ${error.message}`)
    if (process.env['YA_MODBUS_DEBUG'] === '1') {
      // The console shows the error in colors on a terminal; another logger gets it as text
      if (logger === console) console.error(error)
      else logger.error(inspect(error))
    }

    deviceAdapters.update(deviceId)

    // Same limit after which the polling scheduler switches to retryBackoff
    const maxRetries =
      deviceManager.getDeviceConfig(deviceId)?.polling?.maxRetries ?? DEFAULT_MAX_RETRIES

    // The failure that starts slow mode. maxRetries 0 works like 1.
    if (failureCount === Math.max(maxRetries, 1)) {
      logger.warn(
        `Device ${deviceId} failed ${failureCount} ${failureCount === 1 ? 'poll' : 'polls'} in a row ` +
          'and is now polled less often: the wait starts at polling.retryBackoff and doubles ' +
          'up to polling.maxRetryBackoff'
      )
    }

    updateDeviceStatus(deviceId, {
      consecutiveFailures: failureCount,
      errors: [error.message],
      ...(failureCount >= maxRetries && { state: 'error' }),
    })
  }

  const deviceStats = new DeviceStats()
  const pollingScheduler =
    dependencies?.pollingScheduler ??
    new PollingScheduler(
      handlePollingData,
      handlePollingError,
      (deviceId, ms, ok) => deviceStats.record(deviceId, ms, ok),
      logger
    )

  const statsTimer = createStatsTimer(deviceStats, {
    interval: config.statsInterval,
    log: config.statsLog,
    logger,
    isConnected: () => client?.connected ?? false,
    publish: (deviceId, stats) => publishDeviceMessage(deviceId, 'stats', { ...stats }),
  })

  // A command that ends after a stop and a new start belongs to a device of the first run
  const createResultPublisher = (
    deviceId: string,
    topic: 'set/result' | 'adapter/result'
  ): ((result: Record<string, unknown>) => void) => {
    const session = client
    return (result) => {
      if (client === session) publishDeviceMessage(deviceId, topic, result)
    }
  }

  // Write the values of a message on {topicPrefix}/{deviceId}/set, and publish the result
  const handleWriteMessage = async (deviceId: string, message: MqttMessage): Promise<void> => {
    // The broker sends a retained message again at every subscribe, so it would be written again
    // at every start of the bridge and after every reconnect
    if (message.retain) {
      logger.warn(`Ignored a retained write message for device ${deviceId}`)
      return
    }

    const publishResult = createResultPublisher(deviceId, 'set/result')
    let values: Record<string, unknown> | undefined
    try {
      values = parseWriteValues(message.payload)
      // The caller can mean the device on the new adapter, and the write would go to the old one
      if (adapterSelection.isChanging(deviceId)) {
        throw new Error(`The adapter of device ${deviceId} is changing`)
      }
      await pollingScheduler.writeDevice(deviceId, values)
      publishResult({ ok: true, values })
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      logger.warn(`Write to device ${deviceId} failed: ${reason}`)
      const written = error instanceof WriteError ? error.written : []
      publishResult({ ok: false, error: reason, written, values })
    }
  }

  // Not with bridge.subscribe(), which fails while the client is offline. mqtt.js sends a
  // subscription made offline when it connects, and subscribes again after every reconnect.
  const subscribeOnClient = (topic: string): Promise<Error | undefined> =>
    new Promise((resolve) => {
      client?.subscribe(topic, { qos: 0 }, (error) => {
        if (error) logger.error(`Failed to subscribe to ${topic}:`, error)
        resolve(error ?? undefined)
      })
    })

  const subscribeToCommands = (
    deviceId: string,
    command: string,
    handle: (deviceId: string, message: MqttMessage) => Promise<void>
  ): Promise<unknown> => {
    const topic = `${topicPrefix}/${deviceId}/${command}`
    subscriptions.set(topic, (message) => {
      void handle(deviceId, message)
    })
    return subscribeOnClient(topic)
  }

  const deviceReconnect = createDeviceReconnect({
    driverLoader,
    pollingScheduler,
    knownPorts,
    logger,
  })

  // After the driver of a device is loaded. A port that cannot be opened (USB adapter not plugged
  // in) does not stop the bridge: the device is in error state until a poll opens the port and
  // reads it. Returns true for such a port.
  const reportConnection = (deviceId: string): boolean => {
    const connectionError = driverLoader.getConnectionError(deviceId)
    if (connectionError) {
      logger.warn(
        `Device ${deviceId} is not connected, the bridge keeps trying to open ` +
          `its port: ${connectionError.message}`
      )
      updateDeviceStatus(deviceId, { state: 'error', errors: [connectionError.message] })
    }
    return connectionError !== undefined
  }

  const scheduleDevice = async (
    deviceConfig: DeviceConfig,
    connection: DeviceConnection
  ): Promise<void> => {
    const driver = driverLoader.getDriver(deviceConfig.deviceId)
    if (!driver) {
      throw new Error(
        `Driver for ${deviceConfig.deviceId} not found after loading. ` +
          `This may indicate the device was removed during initialization.`
      )
    }

    try {
      pollingScheduler.scheduleDevice(deviceConfig.deviceId, deviceConfig, driver, { connection })
    } catch (error) {
      // A device that is not polled is not added, so it can be added again with a fixed config
      await deviceManager.removeDevice(deviceConfig.deviceId)
      throw error
    }
  }

  const stopBridge = async (): Promise<void> => {
    stopping = true
    cancelStart?.()
    status = {
      state: 'stopping',
      timestamp: Date.now(),
    }

    deviceReconnect.remove()
    // Stop polling first
    pollingScheduler.stop()
    statsTimer.stop()

    try {
      // Cleanup device manager (unloads drivers). The next start() must not poll these devices.
      try {
        await deviceManager.clear()
      } finally {
        pollingScheduler.clear()
        deviceStats.clear()
        deviceAdapters.forget()
        knownPorts.reset()
      }

      // Close all transports managed by the transport manager
      await driverLoader.closeAllTransports()
    } finally {
      // Also after a failed start, which leaves no client
      subscriptions.clear()

      // Also when a driver fails to unload, or the client connects again and again
      if (client) {
        // A clean stop sends no last-will. The broker gets this message before the disconnect.
        if (client.connected) publishBridgeStatus('offline')
        await closeMqttClient(client)
        client = null
      }
      status = {
        state: 'stopped',
        timestamp: Date.now(),
      }
    }
  }

  const bridge: MqttBridge = {
    start() {
      // A stop that still runs would close the new client instead of its own
      if (runningStop) {
        return Promise.reject(new Error('The bridge is still stopping, wait for stop() first'))
      }

      return new Promise<void>((resolve, reject) => {
        stopping = false
        lastBridgeStatus = undefined
        status = {
          state: 'starting',
          timestamp: Date.now(),
        }

        const mqttOptions: mqtt.IClientOptions = {
          clean: true,
          reconnectPeriod: config.mqtt.reconnectPeriod ?? 5000,
          reconnectOnConnackError: true,
          resubscribe: true, // Automatic resubscription on reconnect (default: true)
          // The broker publishes it when the connection is lost without a clean stop
          will: { topic: bridgeStatusTopic, payload: Buffer.from('offline'), qos: 1, retain: true },
        }

        if (config.mqtt.clientId) {
          mqttOptions.clientId = config.mqtt.clientId
        }
        if (config.mqtt.username) {
          mqttOptions.username = config.mqtt.username
        }
        if (config.mqtt.password) {
          mqttOptions.password = config.mqtt.password
        }

        const mqttClient = mqtt.connect(config.mqtt.url, mqttOptions)
        client = mqttClient
        // The client can still connect or fail while the bridge stops, and after that
        const isActive = (): boolean => client === mqttClient && !stopping

        // Command topics of the devices that were added before the start
        for (const topic of subscriptions.keys()) void subscribeOnClient(topic)

        let isInitialConnection = true
        cancelStart = () => {
          if (isInitialConnection) reject(new Error('The bridge was stopped before it connected'))
        }

        client.on('connect', () => {
          if (!isActive()) return

          status = {
            state: 'running',
            timestamp: Date.now(),
          }

          // Automatic resubscription is handled by mqtt.js (resubscribe: true)

          // After every connect: the broker may have published the last-will while it was away
          publishBridgeStatus('online')
          // To see an 'offline' that is not true (see the message listener). mqtt.js subscribes
          // again after a reconnect.
          if (isInitialConnection) {
            pendingBridgeStatus = subscribeOnClient(bridgeStatusTopic).finally(() => {
              pendingBridgeStatus = undefined
            })
          }

          // Data may be lost while the broker was away: the next read of every device is published
          publishFilter.forget()
          // So may a change of state, and the retained status would stay old
          // Not a device whose driver still loads: addDevice() publishes its first state
          for (const { deviceId, state } of deviceManager.listDevices()) {
            if (state === 'connecting') continue
            publishDeviceStatus(deviceId)
            deviceAdapters.update(deviceId, true)
          }

          // Start polling scheduler
          pollingScheduler.start()
          statsTimer.start()

          if (isInitialConnection) {
            isInitialConnection = false
            resolve()
          }
        })

        client.on('error', (error) => {
          if (!isActive()) return

          // Node gives no message when a host name has several addresses and all of them fail
          error.message ||= 'code' in error ? String(error.code) : error.name
          const previousError = status.errors?.[0]
          status = {
            state: 'error',
            timestamp: Date.now(),
            errors: [error.message],
          }
          if (isInitialConnection) {
            client?.end(true)
            client = null
            reject(error)
          } else if (error.message !== previousError) {
            logger.error(`MQTT connection error: ${error.message}`)
          }
        })

        // No need to track disconnect/offline - client.connected property handles this

        client.on('reconnect', () => {
          // Note: reconnect event fires when attempting to reconnect
          // mqttConnected status is updated by 'connect' event
        })

        client.on('message', (topic, payload, packet) => {
          if (!isActive()) return

          // The last-will of an old session of this bridge, which the broker kept after a power
          // loss until its keepalive ran out
          if (topic === bridgeStatusTopic && payload.toString() === 'offline') {
            publishBridgeStatus('online')
          }

          const message: MqttMessage = {
            topic,
            payload,
            qos: packet.qos,
            retain: packet.retain,
          }
          if (topic === bridgeStatusTopic) {
            lastBridgeStatus = { ...message, payload: Buffer.from(payload) }
          }

          const handler = subscriptions.get(topic)
          if (handler) handleMessage(handler, message)
        })
      })
    },

    stop() {
      runningStop ??= stopBridge().finally(() => {
        runningStop = undefined
      })
      return runningStop
    },

    getStatus() {
      return {
        ...status,
        deviceCount: deviceManager.getDeviceCount(),
        // Use client.connected property directly
        mqttConnected: client?.connected ?? false,
      }
    },

    publish(topic: string, payload: string | Buffer, options?: PublishOptions) {
      return new Promise<void>((resolve, reject) => {
        if (!client) {
          reject(new Error('MQTT client not initialized'))
          return
        }

        if (!client.connected) {
          reject(new Error('MQTT client not connected'))
          return
        }

        const fullTopic = `${topicPrefix}/${topic}`

        const publishOptions: mqtt.IClientPublishOptions = {}
        if (options?.qos !== undefined) {
          publishOptions.qos = options.qos
        }
        if (options?.retain !== undefined) {
          publishOptions.retain = options.retain
        }

        client.publish(fullTopic, payload, publishOptions, (error) => {
          if (error) {
            reject(error)
          } else {
            resolve()
          }
        })
      })
    },

    subscribe(topic: string, handler: MessageHandler, options?: SubscribeOptions) {
      return new Promise<void>((resolve, reject) => {
        if (!client) {
          reject(new Error('MQTT client not initialized'))
          return
        }

        if (!client.connected) {
          reject(new Error('MQTT client not connected'))
          return
        }

        const fullTopic = `${topicPrefix}/${topic}`

        const subscribeOptions: mqtt.IClientSubscribeOptions = {
          qos: options?.qos ?? 0,
        }

        // Before the answer of the broker, which may send a retained message first
        const previous = subscriptions.get(fullTopic)
        subscriptions.set(fullTopic, handler)

        const finish = (error?: Error | null): void => {
          if (!error) {
            resolve()
            return
          }
          // Not after a stop, which forgot the subscriptions
          if (subscriptions.get(fullTopic) === handler) {
            if (previous) subscriptions.set(fullTopic, previous)
            else subscriptions.delete(fullTopic)
          }
          reject(error)
        }

        // The bridge has a subscription of its own on its status topic. mqtt.js then sends no
        // second one (nothing granted), and the broker does not send the retained status.
        const useBridgeSubscription = async (): Promise<void> => {
          const known = lastBridgeStatus
          const error = await pendingBridgeStatus
          // Not when a newer message came while it waited: the handler has that one
          if (
            !error &&
            known?.payload.length &&
            known === lastBridgeStatus &&
            subscriptions.get(fullTopic) === handler
          ) {
            handleMessage(handler, { ...known, payload: Buffer.from(known.payload), retain: true })
          }
          finish(error)
        }

        client.subscribe(fullTopic, subscribeOptions, (error, granted) => {
          if (!error && fullTopic === bridgeStatusTopic && granted?.length === 0) {
            void useBridgeSubscription()
          } else {
            finish(error)
          }
        })
      })
    },

    unsubscribe(topic: string) {
      return new Promise<void>((resolve, reject) => {
        if (!client) {
          reject(new Error('MQTT client not initialized'))
          return
        }

        if (!client.connected) {
          reject(new Error('MQTT client not connected'))
          return
        }

        const fullTopic = `${topicPrefix}/${topic}`

        // The bridge itself needs the messages of this topic
        if (fullTopic === bridgeStatusTopic) {
          subscriptions.delete(fullTopic)
          resolve()
          return
        }

        // Before the answer of the broker, so a subscribe() that comes before it keeps its handler
        const handler = subscriptions.get(fullTopic)
        subscriptions.delete(fullTopic)

        client.unsubscribe(fullTopic, (error) => {
          if (error) {
            // Still subscribed. Not after a stop, which forgot the subscriptions.
            if (handler && !stopping && !subscriptions.has(fullTopic)) {
              subscriptions.set(fullTopic, handler)
            }
            reject(error)
          } else {
            resolve()
          }
        })
      })
    },

    async addDevice(deviceConfig: DeviceConfig) {
      if (deviceConfig.deviceId === 'bridge') {
        logger.warn(
          `Device ID "bridge" clashes with the bridge status topic ${bridgeStatusTopic}: ` +
            'the device status and the bridge online/offline status overwrite each other. ' +
            'Rename the device.'
        )
      }

      let forgetPort: (() => void) | undefined
      let { connection } = deviceConfig
      if (!deviceManager.getDevice(deviceConfig.deviceId)) {
        validateDeviceConfig(deviceConfig)
        // The adapter of this device must not be open for another one
        adapterSelection.dropOutdated(deviceConfig)
        connection = adapterSelection.connectionOf(deviceConfig)
        forgetPort = knownPorts.set(deviceConfig.deviceId, connection)
      }
      try {
        await deviceManager.addDevice(deviceConfig, connection)

        // Schedule device for polling if enabled
        if (deviceConfig.enabled !== false) await scheduleDevice(deviceConfig, connection)
      } catch (error) {
        forgetPort?.()
        throw error
      }

      deviceReconnect.add(deviceConfig, connection)

      if (deviceConfig.enabled !== false) {
        deviceStats.add(deviceConfig.deviceId)

        // The first state; later only changes are published
        if (!reportConnection(deviceConfig.deviceId)) publishDeviceStatus(deviceConfig.deviceId)

        const subscribed = [subscribeToCommands(deviceConfig.deviceId, 'set', handleWriteMessage)]
        if (hasUsbPort(deviceConfig.deviceId)) {
          subscribed.push(
            subscribeToCommands(deviceConfig.deviceId, 'adapter/set', (deviceId, message) =>
              handleAdapterCommand(deviceId, message, {
                select: (id, adapter) => adapterSelection.select(id, adapter),
                publishResult: createResultPublisher(deviceId, 'adapter/result'),
                logger,
              })
            ),
            subscribeToCommands(deviceConfig.deviceId, 'adapter/probe', (deviceId, message) =>
              handleProbeCommand(deviceId, message, {
                probe: autoProbe.probe,
                publishResult: createResultPublisher(deviceId, 'adapter/result'),
                logger,
              })
            )
          )
        }
        // An answer to the candidates can come at once. While the client is offline, the adapter
        // is published at the connect.
        void Promise.all(subscribed).then(() => deviceAdapters.update(deviceConfig.deviceId))
      } else {
        publishDeviceStatus(deviceConfig.deviceId)
      }
    },

    async removeDevice(deviceId: string) {
      // Before the driver is unloaded: a change of the adapter must not load it again
      deviceReconnect.remove(deviceId)
      // Unschedule polling first
      pollingScheduler.unscheduleDevice(deviceId)
      deviceStats.remove(deviceId)

      const hasAdapter = hasUsbPort(deviceId)
      const takesAdapter = hasAdapter && deviceManager.getDeviceConfig(deviceId)?.enabled !== false
      for (const command of takesAdapter ? ['set', 'adapter/set', 'adapter/probe'] : ['set']) {
        const topic = `${topicPrefix}/${deviceId}/${command}`
        // A failed unsubscribe is harmless: no handler takes the messages any more. The callback
        // keeps mqtt.js from emitting it as an 'error' event.
        if (subscriptions.delete(topic)) client?.unsubscribe(topic, () => undefined)
      }

      const retainedTopics = hasAdapter ? ['status', 'adapter'] : ['status']

      // Remove device (unloads driver)
      await deviceManager.removeDevice(deviceId)
      publishFilter.forget(deviceId)
      deviceAdapters.forget(deviceId)
      knownPorts.remove(deviceId)
      // An empty retained message deletes the retained message of the device on the broker. Not
      // with bridge.publish(), which fails while the client is offline: mqtt.js keeps this
      // message and sends it at the connect.
      for (const topic of retainedTopics) {
        client?.publish(
          `${topicPrefix}/${deviceId}/${topic}`,
          '',
          { qos: 0, retain: true },
          () => undefined
        )
      }
    },

    getDevice(deviceId: string) {
      return deviceManager.getDevice(deviceId)
    },

    listDevices() {
      return deviceManager.listDevices()
    },

    getDeviceConfig(deviceId: string) {
      return deviceManager.getDeviceConfig(deviceId)
    },

    setDeviceAdapter(deviceId: string, adapter: AdapterSelector | null) {
      return adapterSelection.select(deviceId, adapter)
    },

    probeDeviceAdapter: autoProbe.probe,
  }

  // Set bridge reference now that bridge is defined
  bridgeRef = bridge

  return bridge
}
