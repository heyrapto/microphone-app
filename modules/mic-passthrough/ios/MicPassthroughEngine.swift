import AVFoundation
import Foundation

struct IOSOutputDevice {
  let id: String
  let name: String
  let type: String
  let isBluetooth: Bool
  let isActive: Bool

  func toDictionary() -> [String: Any] {
    return [
      "id": id,
      "name": name,
      "type": type,
      "isBluetooth": isBluetooth,
      "isActive": isActive
    ]
  }
}

struct IOSPassthroughOptions {
  var outputDeviceId: String = "auto"
  var gain: Float = 1.0
  var noiseSuppression: Bool = true
  var echoCancellation: Bool = false
  var highPassEnabled: Bool = true
  var bufferPreset: String = "lowLatency"
}

protocol IOSPassthroughListener: AnyObject {
  func onStateChange(status: String, reason: String?)
  func onLevel(level: Float, peakDb: Float, clipping: Boolean, feedbackWarning: Boolean)
  func onDevicesChanged(devices: [[String: Any]], activeDevice: [String: Any]?)
  func onError(code: String, message: String)
}

typealias Boolean = Bool

final class MicPassthroughEngine {
  weak var listener: IOSPassthroughListener?

  private let controlQueue = DispatchQueue(label: "expo.modules.micpassthrough.control")
  private let ringBuffer = LockFreeRingBuffer(capacityPowerOfTwo: 16384)

  private var audioEngine: AVAudioEngine?
  private var sinkNode: AVAudioSinkNode?
  private var sourceNode: AVAudioSourceNode?

  private var isRunning = false
  private var isReconfiguring = false
  private var status: String = "idle"
  private var lastErrorMessage: String?

  // Real-time DSP parameters (mutated from control/JS thread, read on audio thread)
  private var targetGain: Float = 1.0
  private var currentGain: Float = 1.0
  private var noiseSuppressionEnabled: Bool = true
  private var highPassEnabled: Bool = true
  private var bufferPreset: String = "lowLatency"
  private var requestedOutputId: String = "auto"

  // Track whether we started while connected to an external Bluetooth/wired output
  private var wasUsingExternalOutput: Bool = false

  // DSP state (accessed only on audio render thread when running)
  private var hpPrevX: Float = 0
  private var hpPrevY: Float = 0
  private var noiseEnv: Float = 0
  private var gateGain: Float = 1.0
  private var lastLevelEmitTime: CFAbsoluteTime = 0
  private var feedbackStartTime: CFAbsoluteTime = 0
  private var lastLevel: Float = 0
  private var lastClipping: Bool = false
  private var currentSampleRate: Double = 48000

  private var observers: [NSObjectProtocol] = []

  init() {
    registerNotifications()
  }

  deinit {
    unregisterNotifications()
    stop()
  }

  func start(options: IOSPassthroughOptions) throws {
    var thrownError: Error?
    controlQueue.sync {
      do {
        try self.startInternal(options: options)
      } catch {
        thrownError = error
      }
    }
    if let err = thrownError {
      throw err
    }
  }

  func stop() {
    controlQueue.sync {
      self.stopInternal(newStatus: "idle", reason: nil, deactivateSession: true)
    }
  }

  func setGain(_ value: Float) {
    targetGain = min(max(value, 0.0), 4.0)
  }

  func setNoiseSuppression(_ enabled: Bool) {
    noiseSuppressionEnabled = enabled
  }

  func setEchoCancellation(_ enabled: Bool) {
    // Kept as a safe no-op on iOS: enabling VoiceProcessingIO forces Bluetooth HFP (telephone audio).
    _ = enabled
  }

  func setHighPassEnabled(_ enabled: Bool) {
    highPassEnabled = enabled
  }

  func setOutputDevice(_ deviceId: String) -> [String: Any]? {
    var result: [String: Any]?
    controlQueue.sync {
      self.requestedOutputId = deviceId
      let session = AVAudioSession.sharedInstance()
      do {
        if deviceId == "speaker" {
          try session.overrideOutputAudioPort(.speaker)
        } else {
          try session.overrideOutputAudioPort(.none)
        }
      } catch {
        self.emitError(code: "ROUTE_ERROR", message: error.localizedDescription)
      }
      self.notifyDevicesChanged()
      result = self.getActiveOutputDictionary()
    }
    return result
  }

  func listOutputDevices() -> [[String: Any]] {
    return buildDeviceList().map { $0.toDictionary() }
  }

  func getCapabilities() -> [String: Any] {
    let session = AVAudioSession.sharedInstance()
    let sampleRate = session.sampleRate > 0 ? Int(session.sampleRate) : 48000
    let framesPerBuffer = Int(round((session.ioBufferDuration > 0 ? session.ioBufferDuration : 0.005) * Double(sampleRate)))

    return [
      "supportsNoiseSuppression": true,
      "supportsEchoCancellation": false,
      "supportsDeviceSelection": true,
      "supportsNativeRoutePicker": true,
      "sampleRate": sampleRate,
      "outputFramesPerBuffer": framesPerBuffer,
      "hasLowLatencyFeature": true
    ]
  }

  func getStatus() -> [String: Any] {
    let session = AVAudioSession.sharedInstance()
    let latencyMs: Double? = session.sampleRate > 0
      ? (session.inputLatency + session.outputLatency + session.ioBufferDuration) * 1000.0
      : nil

    var dict: [String: Any] = [
      "status": status,
      "gain": Double(targetGain),
      "inputLevel": Double(lastLevel),
      "clipping": lastClipping
    ]
    if let active = getActiveOutputDictionary() {
      dict["activeDevice"] = active
    } else {
      dict["activeDevice"] = NSNull()
    }
    if let latencyMs {
      dict["latencyEstimateMs"] = latencyMs
    } else {
      dict["latencyEstimateMs"] = NSNull()
    }
    if let lastErrorMessage {
      dict["errorMessage"] = lastErrorMessage
    } else {
      dict["errorMessage"] = NSNull()
    }
    return dict
  }

  // MARK: - Internal Engine Control

  private func startInternal(options: IOSPassthroughOptions) throws {
    if isRunning {
      stopInternal(newStatus: "idle", reason: nil, deactivateSession: false)
    }

    guard hasMicrophonePermission() else {
      let msg = "Microphone permission is required to start passthrough."
      lastErrorMessage = msg
      emitError(code: "PERMISSION_DENIED", message: msg)
      emitState(status: "error", reason: msg)
      throw NSError(domain: "MicPassthrough", code: 1, userInfo: [NSLocalizedDescriptionKey: msg])
    }

    emitState(status: "connecting", reason: nil)
    lastErrorMessage = nil

    targetGain = min(max(options.gain, 0.0), 4.0)
    currentGain = targetGain
    noiseSuppressionEnabled = options.noiseSuppression
    highPassEnabled = options.highPassEnabled
    bufferPreset = options.bufferPreset
    requestedOutputId = options.outputDeviceId

    let session = AVAudioSession.sharedInstance()
    do {
      // Never include .allowBluetooth (HFP) so Bluetooth speakers always stay in A2DP high-quality mode.
      try session.setCategory(
        .playAndRecord,
        mode: .measurement,
        options: [.allowBluetoothA2DP]
      )
      try session.setPreferredSampleRate(48000)
      let duration = (bufferPreset == "stable") ? 0.015 : 0.005
      try session.setPreferredIOBufferDuration(duration)
      try session.setActive(true, options: [])

      // Force built-in phone mic when available.
      if let builtInMic = session.availableInputs?.first(where: { $0.portType == .builtInMic }) {
        try session.setPreferredInput(builtInMic)
      }

      if requestedOutputId == "speaker" {
        try session.overrideOutputAudioPort(.speaker)
      } else {
        try session.overrideOutputAudioPort(.none)
      }
    } catch {
      let msg = "Failed to configure audio session: \(error.localizedDescription)"
      lastErrorMessage = msg
      emitError(code: "AUDIO_SESSION_FAILED", message: msg)
      emitState(status: "error", reason: msg)
      throw error
    }

    try buildAndStartGraph(session: session)
  }

  private func buildAndStartGraph(session: AVAudioSession) throws {
    let engine = AVAudioEngine()
    let inputNode = engine.inputNode
    let inputFormat = inputNode.outputFormat(forBus: 0)

    guard inputFormat.sampleRate > 0, inputFormat.channelCount > 0 else {
      let msg = "No valid microphone input format available on this device."
      lastErrorMessage = msg
      emitError(code: "INVALID_INPUT_FORMAT", message: msg)
      emitState(status: "error", reason: msg)
      throw NSError(domain: "MicPassthrough", code: 2, userInfo: [NSLocalizedDescriptionKey: msg])
    }

    guard let monoFormat = AVAudioFormat(
      commonFormat: .pcmFormatFloat32,
      sampleRate: inputFormat.sampleRate,
      channels: 1,
      interleaved: false
    ) else {
      let msg = "Failed to construct mono float audio format."
      lastErrorMessage = msg
      emitError(code: "FORMAT_ERROR", message: msg)
      emitState(status: "error", reason: msg)
      throw NSError(domain: "MicPassthrough", code: 3, userInfo: [NSLocalizedDescriptionKey: msg])
    }

    currentSampleRate = inputFormat.sampleRate
    ringBuffer.reset()
    hpPrevX = 0
    hpPrevY = 0
    noiseEnv = 0
    gateGain = 1.0
    feedbackStartTime = 0
    lastLevelEmitTime = CFAbsoluteTimeGetCurrent()

    let ioDuration = session.ioBufferDuration > 0 ? session.ioBufferDuration : 0.005
    let maxLatencySamples = max(512, Int(inputFormat.sampleRate * max(ioDuration * 4.0, 0.025)))
    let ring = self.ringBuffer

    let sink = AVAudioSinkNode { [weak self] _, frameCount, inputData -> OSStatus in
      guard let self = self, self.isRunning else { return noErr }
      let bufferList = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: inputData))
      guard let firstBuffer = bufferList.first, let mData = firstBuffer.mData else {
        return noErr
      }

      let frames = Int(frameCount)
      let channelCount = bufferList.count

      if channelCount == 1 {
        let ptr = mData.assumingMemoryBound(to: Float.self)
        ring.write(from: ptr, count: frames, maxLatencySamples: maxLatencySamples)
      } else {
        // Downmix multi-channel non-interleaved buffers to mono
        let invChannels = 1.0 / Float(channelCount)
        ring.writeMono(
          sampleAt: { i in
            var sum: Float = 0
            for ch in 0..<channelCount {
              if let chData = bufferList[ch].mData {
                sum += chData.assumingMemoryBound(to: Float.self)[i]
              }
            }
            return sum * invChannels
          },
          count: frames,
          maxLatencySamples: maxLatencySamples
        )
      }
      return noErr
    }

    let sampleRateFloat = Float(inputFormat.sampleRate)
    let rc = 1.0 / (2.0 * Float.pi * 90.0)
    let dt = 1.0 / sampleRateFloat
    let hpAlpha = rc / (rc + dt)

    let source = AVAudioSourceNode(format: monoFormat) { [weak self] _, _, frameCount, outputData -> OSStatus in
      let outList = UnsafeMutableAudioBufferListPointer(outputData)
      guard let outBuf = outList.first, let mData = outBuf.mData else {
        return noErr
      }
      let outPtr = mData.assumingMemoryBound(to: Float.self)
      let frames = Int(frameCount)

      guard let self = self, self.isRunning else {
        outPtr.initialize(repeating: 0, count: frames)
        return noErr
      }

      let readCount = ring.read(into: outPtr, count: frames)
      if readCount == 0 {
        return noErr
      }

      let useHighPass = self.highPassEnabled
      let useNoiseGate = self.noiseSuppressionEnabled
      let desiredGain = self.targetGain
      var curGain = self.currentGain
      var prevX = self.hpPrevX
      var prevY = self.hpPrevY
      var env = self.noiseEnv
      var gate = self.gateGain

      var sumSq: Float = 0
      var peak: Float = 0
      var preLimiterPeak: Float = 0
      var clipped = false

      let gateThreshold: Float = 0.008
      let envAttack: Float = 0.015
      let envRelease: Float = 0.0008
      let gateOpenRate: Float = 0.02
      let gateCloseRate: Float = 0.001

      for i in 0..<readCount {
        var sample = outPtr[i]

        if useHighPass {
          let y = hpAlpha * (prevY + sample - prevX)
          prevX = sample
          prevY = y
          sample = y
        } else {
          prevX = sample
          prevY = sample
        }

        if useNoiseGate {
          let absS = abs(sample)
          env += (absS > env ? envAttack : envRelease) * (absS - env)
          let targetGate: Float = env >= gateThreshold ? 1.0 : 0.15
          gate += (targetGate > gate ? gateOpenRate : gateCloseRate) * (targetGate - gate)
          sample *= gate
        }

        curGain += 0.005 * (desiredGain - curGain)
        let amplified = sample * curGain
        let absPre = abs(amplified)
        if absPre > preLimiterPeak { preLimiterPeak = absPre }
        if absPre > 0.98 { clipped = true }

        let limited = tanhf(amplified)
        let absOut = abs(limited)
        if absOut > peak { peak = absOut }
        sumSq += limited * limited
        outPtr[i] = limited
      }

      self.currentGain = curGain
      self.hpPrevX = prevX
      self.hpPrevY = prevY
      self.noiseEnv = env
      self.gateGain = gate

      let now = CFAbsoluteTimeGetCurrent()
      if preLimiterPeak > 0.92 {
        if self.feedbackStartTime == 0 {
          self.feedbackStartTime = now
        }
      } else {
        self.feedbackStartTime = 0
      }
      let feedbackWarning = self.feedbackStartTime != 0 && (now - self.feedbackStartTime) >= 0.8

      if now - self.lastLevelEmitTime >= 0.065 {
        self.lastLevelEmitTime = now
        let rms = sqrtf(sumSq / Float(max(readCount, 1)))
        let meterLevel = min(max(max(rms * 1.4, peak * 0.7), 0.0), 1.0)
        let peakDb: Float = peak > 1e-5 ? (20.0 * log10f(peak)) : -96.0
        self.lastLevel = meterLevel
        self.lastClipping = clipped
        self.emitLevel(level: meterLevel, peakDb: peakDb, clipping: clipped, feedbackWarning: feedbackWarning)
      }

      return noErr
    }

    engine.attach(sink)
    engine.attach(source)

    // Connect inputNode -> sink using exact inputFormat (requirement of AVAudioSinkNode)
    engine.connect(inputNode, to: sink, format: inputFormat)
    // Connect source -> mainMixerNode using monoFormat; mainMixerNode handles sample rate conversion to output hardware
    engine.connect(source, to: engine.mainMixerNode, format: monoFormat)

    audioEngine = engine
    sinkNode = sink
    sourceNode = source
    isRunning = true

    do {
      engine.prepare()
      try engine.start()
    } catch {
      stopInternal(newStatus: "error", reason: error.localizedDescription, deactivateSession: true)
      throw error
    }

    wasUsingExternalOutput = isCurrentRouteExternal()
    emitState(status: "live", reason: nil)
    notifyDevicesChanged()
  }

  private func stopInternal(newStatus: String, reason: String?, deactivateSession: Bool) {
    let wasActive = isRunning || audioEngine != nil
    isRunning = false

    if let engine = audioEngine {
      engine.stop()
      engine.reset()
    }
    audioEngine = nil
    sinkNode = nil
    sourceNode = nil
    ringBuffer.reset()

    if deactivateSession {
      do {
        try AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
      } catch {
      }
    }

    lastLevel = 0
    lastClipping = false
    wasUsingExternalOutput = false

    if wasActive || status != newStatus {
      emitState(status: newStatus, reason: reason)
      emitLevel(level: 0, peakDb: -96, clipping: false, feedbackWarning: false)
    }
  }

  // MARK: - Notifications & Route Handling

  private func registerNotifications() {
    let nc = NotificationCenter.default
    let session = AVAudioSession.sharedInstance()

    observers.append(
      nc.addObserver(
        forName: AVAudioSession.routeChangeNotification,
        object: session,
        queue: nil
      ) { [weak self] notification in
        self?.handleRouteChange(notification)
      }
    )

    observers.append(
      nc.addObserver(
        forName: AVAudioSession.interruptionNotification,
        object: session,
        queue: nil
      ) { [weak self] notification in
        self?.handleInterruption(notification)
      }
    )

    observers.append(
      nc.addObserver(
        forName: .AVAudioEngineConfigurationChange,
        object: nil,
        queue: nil
      ) { [weak self] notification in
        self?.handleConfigurationChange(notification)
      }
    )
  }

  private func unregisterNotifications() {
    let nc = NotificationCenter.default
    for obs in observers {
      nc.removeObserver(obs)
    }
    observers.removeAll()
  }

  private func handleRouteChange(_ notification: Notification) {
    let rawReason = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
    let reason = rawReason.flatMap(AVAudioSession.RouteChangeReason.init(rawValue:))

    controlQueue.async {
      if self.isRunning {
        if reason == .oldDeviceUnavailable && self.wasUsingExternalOutput && !self.isCurrentRouteExternal() {
          // Stop safely if the Bluetooth speaker turned off / disconnected so we don't squeal on the phone speaker.
          self.stopInternal(
            newStatus: "disconnected",
            reason: "Bluetooth speaker disconnected",
            deactivateSession: true
          )
        } else if reason == .newDeviceAvailable && self.requestedOutputId == "auto" {
          try? AVAudioSession.sharedInstance().overrideOutputAudioPort(.none)
          self.wasUsingExternalOutput = self.isCurrentRouteExternal()
        } else {
          self.wasUsingExternalOutput = self.isCurrentRouteExternal()
        }
      }
      self.notifyDevicesChanged()
    }
  }

  private func handleInterruption(_ notification: Notification) {
    let rawType = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
    let type = rawType.flatMap(AVAudioSession.InterruptionType.init(rawValue:))
    if type == .began {
      controlQueue.async {
        if self.isRunning {
          self.stopInternal(
            newStatus: "disconnected",
            reason: "Paused by phone call or system audio",
            deactivateSession: false
          )
        }
      }
    }
  }

  private func handleConfigurationChange(_ notification: Notification) {
    controlQueue.async {
      guard self.isRunning, !self.isReconfiguring else { return }
      guard let engine = self.audioEngine, notification.object as AnyObject? === engine else { return }

      self.isReconfiguring = true
      defer { self.isReconfiguring = false }

      engine.stop()
      engine.reset()
      self.audioEngine = nil
      self.sinkNode = nil
      self.sourceNode = nil

      do {
        let session = AVAudioSession.sharedInstance()
        if let builtInMic = session.availableInputs?.first(where: { $0.portType == .builtInMic }) {
          try? session.setPreferredInput(builtInMic)
        }
        try self.buildAndStartGraph(session: session)
      } catch {
        self.stopInternal(
          newStatus: "error",
          reason: "Audio route change failed: \(error.localizedDescription)",
          deactivateSession: true
        )
      }
    }
  }

  // MARK: - Device Enumeration & Permissions

  private func isCurrentRouteExternal() -> Bool {
    let outputs = AVAudioSession.sharedInstance().currentRoute.outputs
    return outputs.contains { port in
      port.portType != .builtInSpeaker && port.portType != .builtInReceiver
    }
  }

  private func buildDeviceList() -> [IOSOutputDevice] {
    let outputs = AVAudioSession.sharedInstance().currentRoute.outputs
    var list: [IOSOutputDevice] = []

    var hasSpeakerActive = false
    for port in outputs {
      if port.portType == .builtInSpeaker {
        hasSpeakerActive = true
      }
      let isBluetooth = (
        port.portType == .bluetoothA2DP ||
        port.portType == .bluetoothLE ||
        port.portType == .bluetoothHFP
      )
      let typeLabel: String
      switch port.portType {
      case .bluetoothA2DP: typeLabel = "bluetooth_a2dp"
      case .bluetoothLE: typeLabel = "ble_speaker"
      case .airPlay: typeLabel = "airplay"
      case .headphones, .lineOut: typeLabel = "wired"
      case .usbAudio: typeLabel = "usb"
      case .builtInSpeaker: typeLabel = "speaker"
      case .builtInReceiver: typeLabel = "earpiece"
      default: typeLabel = "other"
      }

      let deviceId: String
      if port.portType == .builtInSpeaker {
        deviceId = "speaker"
      } else if port.portType == .builtInReceiver {
        deviceId = "auto"
      } else {
        deviceId = port.uid
      }

      list.append(
        IOSOutputDevice(
          id: deviceId,
          name: port.portName,
          type: typeLabel,
          isBluetooth: isBluetooth,
          isActive: true
        )
      )
    }

    if !hasSpeakerActive {
      list.append(
        IOSOutputDevice(
          id: "speaker",
          name: "Phone Speaker",
          type: "speaker",
          isBluetooth: false,
          isActive: false
        )
      )
    }

    return list
  }

  private func getActiveOutputDictionary() -> [String: Any]? {
    let devices = buildDeviceList()
    return (devices.first(where: { $0.isActive }) ?? devices.first)?.toDictionary()
  }

  func hasMicrophonePermission() -> Bool {
    if #available(iOS 17.0, *) {
      return AVAudioApplication.shared.recordPermission == .granted
    } else {
      return AVAudioSession.sharedInstance().recordPermission == .granted
    }
  }

  func microphonePermissionStatusString() -> String {
    if #available(iOS 17.0, *) {
      switch AVAudioApplication.shared.recordPermission {
      case .granted: return "granted"
      case .denied: return "denied"
      case .undetermined: return "undetermined"
      @unknown default: return "undetermined"
      }
    } else {
      switch AVAudioSession.sharedInstance().recordPermission {
      case .granted: return "granted"
      case .denied: return "denied"
      case .undetermined: return "undetermined"
      @unknown default: return "undetermined"
      }
    }
  }

  func requestMicrophonePermission(completion: @escaping (Bool) -> Void) {
    if #available(iOS 17.0, *) {
      AVAudioApplication.requestRecordPermission { granted in
        completion(granted)
      }
    } else {
      AVAudioSession.sharedInstance().requestRecordPermission { granted in
        completion(granted)
      }
    }
  }

  // MARK: - Event Helpers

  private func emitState(status: String, reason: String?) {
    self.status = status
    DispatchQueue.main.async { [weak self] in
      self?.listener?.onStateChange(status: status, reason: reason)
    }
  }

  private func emitLevel(level: Float, peakDb: Float, clipping: Bool, feedbackWarning: Bool) {
    DispatchQueue.main.async { [weak self] in
      self?.listener?.onLevel(
        level: level,
        peakDb: peakDb,
        clipping: clipping,
        feedbackWarning: feedbackWarning
      )
    }
  }

  private func emitError(code: String, message: String) {
    DispatchQueue.main.async { [weak self] in
      self?.listener?.onError(code: code, message: message)
    }
  }

  private func notifyDevicesChanged() {
    let devices = buildDeviceList().map { $0.toDictionary() }
    let active = devices.first(where: { ($0["isActive"] as? Bool) == true }) ?? devices.first
    DispatchQueue.main.async { [weak self] in
      self?.listener?.onDevicesChanged(devices: devices, activeDevice: active)
    }
  }
}
