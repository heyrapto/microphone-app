package expo.modules.micpassthrough

import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import androidx.core.os.bundleOf

data class OutputDeviceDescriptor(
  val id: String,
  val name: String,
  val type: String,
  val isBluetooth: Boolean,
  val isActive: Boolean
) {
  fun toBundle(): Bundle = bundleOf(
    "id" to id,
    "name" to name,
    "type" to type,
    "isBluetooth" to isBluetooth,
    "isActive" to isActive
  )

  fun toMap(): Map<String, Any> = mapOf(
    "id" to id,
    "name" to name,
    "type" to type,
    "isBluetooth" to isBluetooth,
    "isActive" to isActive
  )
}

object AudioDevices {

  fun isSupportedOutputType(type: Int): Boolean {
    if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
      type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
      type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
      type == AudioDeviceInfo.TYPE_USB_HEADSET ||
      type == AudioDeviceInfo.TYPE_USB_DEVICE ||
      type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
    ) {
      return true
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
      type == AudioDeviceInfo.TYPE_HEARING_AID
    ) {
      return true
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      type == AudioDeviceInfo.TYPE_BLE_HEADSET
    ) {
      return true
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      (type == AudioDeviceInfo.TYPE_BLE_SPEAKER || type == AudioDeviceInfo.TYPE_BLE_BROADCAST)
    ) {
      return true
    }
    return false
  }

  fun isBluetoothOutputType(type: Int): Boolean {
    if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) return true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
      type == AudioDeviceInfo.TYPE_HEARING_AID
    ) return true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      type == AudioDeviceInfo.TYPE_BLE_HEADSET
    ) return true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      (type == AudioDeviceInfo.TYPE_BLE_SPEAKER || type == AudioDeviceInfo.TYPE_BLE_BROADCAST)
    ) return true
    return false
  }

  fun typeLabel(type: Int): String {
    if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) return "bluetooth_a2dp"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      type == AudioDeviceInfo.TYPE_BLE_HEADSET
    ) return "ble_headset"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      type == AudioDeviceInfo.TYPE_BLE_SPEAKER
    ) return "ble_speaker"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      type == AudioDeviceInfo.TYPE_BLE_BROADCAST
    ) return "ble_broadcast"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
      type == AudioDeviceInfo.TYPE_HEARING_AID
    ) return "hearing_aid"
    return when (type) {
      AudioDeviceInfo.TYPE_WIRED_HEADSET,
      AudioDeviceInfo.TYPE_WIRED_HEADPHONES -> "wired"
      AudioDeviceInfo.TYPE_USB_HEADSET,
      AudioDeviceInfo.TYPE_USB_DEVICE -> "usb"
      AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "speaker"
      else -> "other"
    }
  }

  fun displayName(info: AudioDeviceInfo): String {
    val raw = info.productName?.toString()?.trim().orEmpty()
    val fallback = when (info.type) {
      AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "Phone Speaker"
      AudioDeviceInfo.TYPE_WIRED_HEADSET,
      AudioDeviceInfo.TYPE_WIRED_HEADPHONES -> "Wired Headphones"
      AudioDeviceInfo.TYPE_USB_HEADSET,
      AudioDeviceInfo.TYPE_USB_DEVICE -> "USB Audio"
      AudioDeviceInfo.TYPE_BLUETOOTH_A2DP -> "Bluetooth Speaker"
      else -> if (isBluetoothOutputType(info.type)) "Bluetooth LE Audio" else "Audio Output"
    }
    return if (raw.isNotEmpty() && info.type != AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
      raw
    } else {
      fallback
    }
  }

  fun findBuiltInMic(audioManager: AudioManager): AudioDeviceInfo? {
    val inputs = audioManager.getDevices(AudioManager.GET_DEVICES_INPUTS)
    return inputs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_MIC }
  }

  fun listOutputDevices(
    audioManager: AudioManager,
    activeDeviceId: Int?
  ): List<OutputDeviceDescriptor> {
    val devices = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
      .filter { isSupportedOutputType(it.type) }

    // Sort Bluetooth devices first, then wired/USB, then built-in speaker.
    val sorted = devices.sortedWith(
      compareBy<AudioDeviceInfo>(
        { !isBluetoothOutputType(it.type) },
        { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER },
        { displayName(it).lowercase() }
      )
    )

    val resolvedActiveId = activeDeviceId ?: pickDefaultDevice(audioManager)?.id

    return sorted.map { info ->
      OutputDeviceDescriptor(
        id = info.id.toString(),
        name = displayName(info),
        type = typeLabel(info.type),
        isBluetooth = isBluetoothOutputType(info.type),
        isActive = info.id == resolvedActiveId
      )
    }
  }

  fun pickDefaultDevice(audioManager: AudioManager): AudioDeviceInfo? {
    val outputs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
      .filter { isSupportedOutputType(it.type) }

    return outputs.firstOrNull { isBluetoothOutputType(it.type) }
      ?: outputs.firstOrNull {
        it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
          it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
          it.type == AudioDeviceInfo.TYPE_USB_HEADSET ||
          it.type == AudioDeviceInfo.TYPE_USB_DEVICE
      }
      ?: outputs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
  }

  fun resolveDevice(audioManager: AudioManager, requestedId: String?): AudioDeviceInfo? {
    if (requestedId.isNullOrBlank() || requestedId == "auto") {
      return pickDefaultDevice(audioManager)
    }
    val numericId = requestedId.toIntOrNull() ?: return pickDefaultDevice(audioManager)
    return audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
      .firstOrNull { it.id == numericId && isSupportedOutputType(it.type) }
      ?: pickDefaultDevice(audioManager)
  }
}
