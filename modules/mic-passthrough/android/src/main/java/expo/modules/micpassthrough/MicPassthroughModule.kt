package expo.modules.micpassthrough

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class StartOptionsRecord : Record {
  @Field var outputDeviceId: String? = null
  @Field var gain: Double = 1.0
  @Field var noiseSuppression: Boolean = true
  @Field var echoCancellation: Boolean = false
  @Field var highPassEnabled: Boolean = true
  @Field var bufferPreset: String = "lowLatency"
}

class MicPassthroughModule : Module(), PassthroughListener {

  private val reactContext: Context
    get() = requireNotNull(appContext.reactContext)

  private val engine: MicPassthroughEngine
    get() = PassthroughController.getEngine(reactContext)

  override fun definition() = ModuleDefinition {
    Name("MicPassthrough")

    Events("onStateChange", "onLevel", "onDevicesChanged", "onError")

    OnCreate {
      engine.listener = this@MicPassthroughModule
    }

    OnDestroy {
      if (engine.listener === this@MicPassthroughModule) {
        engine.listener = null
      }
    }

    AsyncFunction("start") { options: StartOptionsRecord ->
      val hasMic = ContextCompat.checkSelfPermission(
        reactContext,
        Manifest.permission.RECORD_AUDIO
      ) == PackageManager.PERMISSION_GRANTED
      if (!hasMic) {
        throw IllegalStateException("Microphone permission is not granted.")
      }

      val intent = Intent(reactContext, PassthroughService::class.java).apply {
        action = PassthroughService.ACTION_START
        putExtra(PassthroughService.EXTRA_OUTPUT_DEVICE_ID, options.outputDeviceId ?: "auto")
        putExtra(PassthroughService.EXTRA_GAIN, options.gain.toFloat())
        putExtra(PassthroughService.EXTRA_NOISE_SUPPRESSION, options.noiseSuppression)
        putExtra(PassthroughService.EXTRA_ECHO_CANCELLATION, options.echoCancellation)
        putExtra(PassthroughService.EXTRA_HIGH_PASS, options.highPassEnabled)
        putExtra(PassthroughService.EXTRA_BUFFER_PRESET, options.bufferPreset)
      }
      ContextCompat.startForegroundService(reactContext, intent)
      return@AsyncFunction true
    }

    AsyncFunction("stop") {
      engine.stop()
      reactContext.stopService(Intent(reactContext, PassthroughService::class.java))
      return@AsyncFunction true
    }

    Function("setGain") { gain: Double ->
      engine.setGain(gain.toFloat())
    }

    Function("setNoiseSuppression") { enabled: Boolean ->
      engine.setNoiseSuppression(enabled)
    }

    Function("setEchoCancellation") { enabled: Boolean ->
      engine.setEchoCancellation(enabled)
    }

    Function("setHighPassEnabled") { enabled: Boolean ->
      engine.setHighPassEnabled(enabled)
    }

    AsyncFunction("setOutputDevice") { deviceId: String ->
      val selected = engine.setOutputDevice(deviceId)
      return@AsyncFunction selected?.toMap()
    }

    AsyncFunction("listOutputDevices") {
      return@AsyncFunction engine.listOutputDevices().map { it.toMap() }
    }

    AsyncFunction("getCapabilities") {
      return@AsyncFunction engine.getCapabilities()
    }

    AsyncFunction("getStatus") {
      return@AsyncFunction engine.getStatus()
    }

    AsyncFunction("getPermissionsStatus") {
      val mic = ContextCompat.checkSelfPermission(
        reactContext,
        Manifest.permission.RECORD_AUDIO
      ) == PackageManager.PERMISSION_GRANTED

      val bluetooth = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        ContextCompat.checkSelfPermission(
          reactContext,
          Manifest.permission.BLUETOOTH_CONNECT
        ) == PackageManager.PERMISSION_GRANTED
      } else {
        true
      }

      val notifications = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        ContextCompat.checkSelfPermission(
          reactContext,
          Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
      } else {
        true
      }

      return@AsyncFunction mapOf(
        "microphone" to if (mic) "granted" else "undetermined",
        "bluetooth" to if (bluetooth) "granted" else "undetermined",
        "notifications" to if (notifications) "granted" else "undetermined"
      )
    }

    AsyncFunction("openAppSettings") {
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
        data = Uri.fromParts("package", reactContext.packageName, null)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      return@AsyncFunction true
    }

    AsyncFunction("openBluetoothSettings") {
      val intent = Intent(Settings.ACTION_BLUETOOTH_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      return@AsyncFunction true
    }

    View(RoutePickerStubView::class) {
      Prop("tintColor") { _: RoutePickerStubView, _: Int? -> }
      Prop("activeTintColor") { _: RoutePickerStubView, _: Int? -> }
    }
  }

  private fun safeSendEvent(name: String, body: Map<String, Any?>) {
    try {
      if (appContext.hasActiveReactInstance) {
        sendEvent(name, body)
      }
    } catch (_: Exception) {
    }
  }

  override fun onStateChange(status: String, reason: String?) {
    if (status == "disconnected" || status == "error") {
      try {
        reactContext.stopService(Intent(reactContext, PassthroughService::class.java))
      } catch (_: Exception) {
      }
    }
    safeSendEvent(
      "onStateChange",
      mapOf(
        "status" to status,
        "reason" to reason
      )
    )
  }

  override fun onLevel(level: Float, peakDb: Float, clipping: Boolean, feedbackWarning: Boolean) {
    safeSendEvent(
      "onLevel",
      mapOf(
        "level" to level.toDouble(),
        "peakDb" to peakDb.toDouble(),
        "clipping" to clipping,
        "feedbackWarning" to feedbackWarning
      )
    )
  }

  override fun onDevicesChanged(
    devices: List<OutputDeviceDescriptor>,
    activeDevice: OutputDeviceDescriptor?
  ) {
    safeSendEvent(
      "onDevicesChanged",
      mapOf(
        "devices" to devices.map { it.toMap() },
        "activeDevice" to activeDevice?.toMap()
      )
    )
  }

  override fun onError(code: String, message: String) {
    safeSendEvent(
      "onError",
      mapOf(
        "code" to code,
        "message" to message
      )
    )
  }
}
