import ExpoModulesCore
import UIKit

struct StartOptionsRecord: Record {
  @Field var outputDeviceId: String?
  @Field var gain: Double = 1.0
  @Field var noiseSuppression: Bool = true
  @Field var echoCancellation: Bool = false
  @Field var highPassEnabled: Bool = true
  @Field var bufferPreset: String = "lowLatency"

  init() {}
}

public final class MicPassthroughModule: Module, IOSPassthroughListener {
  private lazy var engine = MicPassthroughEngine()

  public func definition() -> ModuleDefinition {
    Name("MicPassthrough")

    Events("onStateChange", "onLevel", "onDevicesChanged", "onError")

    OnCreate {
      self.engine.listener = self
    }

    OnDestroy {
      self.engine.stop()
      self.engine.listener = nil
    }

    AsyncFunction("start") { (options: StartOptionsRecord) in
      let opts = IOSPassthroughOptions(
        outputDeviceId: options.outputDeviceId ?? "auto",
        gain: Float(options.gain),
        noiseSuppression: options.noiseSuppression,
        echoCancellation: options.echoCancellation,
        highPassEnabled: options.highPassEnabled,
        bufferPreset: options.bufferPreset
      )
      try self.engine.start(options: opts)
      return true
    }

    AsyncFunction("stop") {
      self.engine.stop()
      return true
    }

    Function("setGain") { (gain: Double) in
      self.engine.setGain(Float(gain))
    }

    Function("setNoiseSuppression") { (enabled: Bool) in
      self.engine.setNoiseSuppression(enabled)
    }

    Function("setEchoCancellation") { (enabled: Bool) in
      self.engine.setEchoCancellation(enabled)
    }

    Function("setHighPassEnabled") { (enabled: Bool) in
      self.engine.setHighPassEnabled(enabled)
    }

    AsyncFunction("setOutputDevice") { (deviceId: String) -> [String: Any]? in
      return self.engine.setOutputDevice(deviceId)
    }

    AsyncFunction("listOutputDevices") { () -> [[String: Any]] in
      return self.engine.listOutputDevices()
    }

    AsyncFunction("getCapabilities") { () -> [String: Any] in
      return self.engine.getCapabilities()
    }

    AsyncFunction("getStatus") { () -> [String: Any] in
      return self.engine.getStatus()
    }

    AsyncFunction("getPermissionsStatus") { () -> [String: String] in
      return [
        "microphone": self.engine.microphonePermissionStatusString(),
        "bluetooth": "granted",
        "notifications": "granted"
      ]
    }

    AsyncFunction("requestPermissions") { (promise: Promise) in
      self.engine.requestMicrophonePermission { granted in
        promise.resolve([
          "microphone": granted ? "granted" : "denied",
          "bluetooth": "granted",
          "notifications": "granted"
        ])
      }
    }

    AsyncFunction("openAppSettings") { (promise: Promise) in
      DispatchQueue.main.async {
        guard let url = URL(string: UIApplication.openSettingsURLString) else {
          promise.resolve(false)
          return
        }
        UIApplication.shared.open(url, options: [:]) { success in
          promise.resolve(success)
        }
      }
    }

    AsyncFunction("openBluetoothSettings") { () -> Bool in
      return false
    }

    View(RoutePickerView.self) {
      Prop("tintColor") { (view: RoutePickerView, color: UIColor?) in
        view.setTintColor(color)
      }

      Prop("activeTintColor") { (view: RoutePickerView, color: UIColor?) in
        view.setActiveTintColor(color)
      }
    }
  }

  // MARK: - IOSPassthroughListener

  func onStateChange(status: String, reason: String?) {
    sendEvent("onStateChange", [
      "status": status,
      "reason": reason ?? NSNull()
    ])
  }

  func onLevel(level: Float, peakDb: Float, clipping: Bool, feedbackWarning: Bool) {
    sendEvent("onLevel", [
      "level": Double(level),
      "peakDb": Double(peakDb),
      "clipping": clipping,
      "feedbackWarning": feedbackWarning
    ])
  }

  func onDevicesChanged(devices: [[String: Any]], activeDevice: [String: Any]?) {
    sendEvent("onDevicesChanged", [
      "devices": devices,
      "activeDevice": activeDevice ?? NSNull()
    ])
  }

  func onError(code: String, message: String) {
    sendEvent("onError", [
      "code": code,
      "message": message
    ])
  }
}
