package expo.modules.micpassthrough

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Process
import androidx.core.content.ContextCompat
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.sqrt
import kotlin.math.tanh

data class PassthroughOptions(
  val outputDeviceId: String? = null,
  val gain: Float = 1.0f,
  val noiseSuppression: Boolean = true,
  val echoCancellation: Boolean = false,
  val highPassEnabled: Boolean = true,
  val bufferPreset: String = "lowLatency"
)

interface PassthroughListener {
  fun onStateChange(status: String, reason: String?)
  fun onLevel(level: Float, peakDb: Float, clipping: Boolean, feedbackWarning: Boolean)
  fun onDevicesChanged(devices: List<OutputDeviceDescriptor>, activeDevice: OutputDeviceDescriptor?)
  fun onError(code: String, message: String)
}

class MicPassthroughEngine(private val context: Context) {

  private val audioManager =
    context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private val mainHandler = Handler(Looper.getMainLooper())

  private var record: AudioRecord? = null
  private var track: AudioTrack? = null
  private var noiseSuppressor: NoiseSuppressor? = null
  private var echoCanceler: AcousticEchoCanceler? = null
  private var worker: Thread? = null
  private var focusRequest: AudioFocusRequest? = null

  @Volatile private var running = false
  @Volatile private var status: String = "idle"
  @Volatile private var targetGain: Float = 1.0f
  @Volatile private var noiseSuppressionEnabled: Boolean = true
  @Volatile private var echoCancellationEnabled: Boolean = false
  @Volatile private var highPassEnabled: Boolean = true
  @Volatile private var activeOutputDeviceId: Int? = null
  @Volatile private var activeOutputIsBluetooth: Boolean = false
  @Volatile private var requestedOutputId: String? = "auto"
  @Volatile private var currentSampleRate: Int = 48000
  @Volatile private var currentFramesPerChunk: Int = 240
  @Volatile private var lastLevel: Float = 0f
  @Volatile private var lastClipping: Boolean = false
  @Volatile private var lastErrorMessage: String? = null

  @Volatile var listener: PassthroughListener? = null

  private val deviceCallback = object : AudioDeviceCallback() {
    override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>) {
      val supportedAdded = addedDevices.any { AudioDevices.isSupportedOutputType(it.type) }
      if (!supportedAdded) return

      // If streaming in auto mode and a Bluetooth speaker just connected, route to it.
      if (running && (requestedOutputId == null || requestedOutputId == "auto")) {
        val bt = addedDevices.firstOrNull { AudioDevices.isBluetoothOutputType(it.type) }
        if (bt != null) {
          applyOutputDevice(bt)
        }
      }
      notifyDevicesChanged()
    }

    override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>) {
      val supportedRemoved = removedDevices.any { AudioDevices.isSupportedOutputType(it.type) }
      if (!supportedRemoved) return

      val removedIds = removedDevices.map { it.id }.toSet()
      val activeId = activeOutputDeviceId

      if (running && activeId != null && removedIds.contains(activeId) && activeOutputIsBluetooth) {
        // Stop safely instead of falling back to the phone speaker and causing feedback squeal.
        stopInternal(newStatus = "disconnected", reason = "Bluetooth speaker disconnected")
      }
      notifyDevicesChanged()
    }
  }

  private val focusChangeListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
    if (!running) return@OnAudioFocusChangeListener
    when (focusChange) {
      AudioManager.AUDIOFOCUS_LOSS,
      AudioManager.AUDIOFOCUS_LOSS_TRANSIENT,
      AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
        stopInternal(newStatus = "disconnected", reason = "Paused by phone call or other audio")
      }
    }
  }

  init {
    audioManager.registerAudioDeviceCallback(deviceCallback, mainHandler)
  }

  fun dispose() {
    stop()
    try {
      audioManager.unregisterAudioDeviceCallback(deviceCallback)
    } catch (_: Exception) {
    }
  }

  @Synchronized
  fun start(options: PassthroughOptions) {
    if (running) {
      stopInternal(newStatus = "idle", reason = null)
    }

    val hasMicPerm = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED
    if (!hasMicPerm) {
      val msg = "Microphone permission is required to start passthrough."
      lastErrorMessage = msg
      emitError("PERMISSION_DENIED", msg)
      emitState("error", msg)
      throw IllegalStateException(msg)
    }

    emitState("connecting", null)
    lastErrorMessage = null

    targetGain = options.gain.coerceIn(0.0f, 4.0f)
    noiseSuppressionEnabled = options.noiseSuppression
    echoCancellationEnabled = options.echoCancellation
    highPassEnabled = options.highPassEnabled
    requestedOutputId = options.outputDeviceId ?: "auto"

    val sampleRate = chooseSampleRate()
    currentSampleRate = sampleRate
    val framesPerChunk = if (options.bufferPreset == "stable") {
      sampleRate / 100 // 10 ms
    } else {
      sampleRate / 200 // 5 ms
    }
    currentFramesPerChunk = framesPerChunk

    val minInBytes = AudioRecord.getMinBufferSize(
      sampleRate,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT
    )
    val minOutBytes = AudioTrack.getMinBufferSize(
      sampleRate,
      AudioFormat.CHANNEL_OUT_MONO,
      AudioFormat.ENCODING_PCM_16BIT
    )

    if (minInBytes <= 0 || minOutBytes <= 0) {
      val msg = "Audio hardware returned invalid buffer sizes."
      lastErrorMessage = msg
      emitError("AUDIO_INIT_FAILED", msg)
      emitState("error", msg)
      throw IllegalStateException(msg)
    }

    val bytesPerChunk = framesPerChunk * 2
    val recordBufferBytes = maxOf(minInBytes * 2, bytesPerChunk * 6)
    val trackBufferBytes = if (options.bufferPreset == "stable") {
      maxOf(minOutBytes * 2, bytesPerChunk * 8)
    } else {
      maxOf(minOutBytes, bytesPerChunk * 4)
    }

    val audioRecord = AudioRecord.Builder()
      .setAudioSource(MediaRecorder.AudioSource.MIC)
      .setAudioFormat(
        AudioFormat.Builder()
          .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
          .setSampleRate(sampleRate)
          .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
          .build()
      )
      .setBufferSizeInBytes(recordBufferBytes)
      .build()

    if (audioRecord.state != AudioRecord.STATE_INITIALIZED) {
      audioRecord.release()
      val msg = "Failed to initialize microphone AudioRecord."
      lastErrorMessage = msg
      emitError("AUDIO_RECORD_FAILED", msg)
      emitState("error", msg)
      throw IllegalStateException(msg)
    }

    // Force built-in phone mic so Bluetooth stays in high-quality A2DP mode.
    AudioDevices.findBuiltInMic(audioManager)?.let { mic ->
      audioRecord.preferredDevice = mic
    }

    val trackBuilder = AudioTrack.Builder()
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build()
      )
      .setAudioFormat(
        AudioFormat.Builder()
          .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
          .setSampleRate(sampleRate)
          .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
          .build()
      )
      .setTransferMode(AudioTrack.MODE_STREAM)
      .setBufferSizeInBytes(trackBufferBytes)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      trackBuilder.setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY)
    }

    val audioTrack = trackBuilder.build()
    if (audioTrack.state != AudioTrack.STATE_INITIALIZED) {
      audioRecord.release()
      audioTrack.release()
      val msg = "Failed to initialize speaker AudioTrack."
      lastErrorMessage = msg
      emitError("AUDIO_TRACK_FAILED", msg)
      emitState("error", msg)
      throw IllegalStateException(msg)
    }

    val resolvedOutput = AudioDevices.resolveDevice(audioManager, requestedOutputId)
    if (resolvedOutput != null) {
      audioTrack.preferredDevice = resolvedOutput
      activeOutputDeviceId = resolvedOutput.id
      activeOutputIsBluetooth = AudioDevices.isBluetoothOutputType(resolvedOutput.type)
    } else {
      activeOutputDeviceId = null
      activeOutputIsBluetooth = false
    }

    // Attach optional hardware audio effects safely.
    try {
      if (NoiseSuppressor.isAvailable()) {
        noiseSuppressor = NoiseSuppressor.create(audioRecord.audioSessionId)?.apply {
          enabled = noiseSuppressionEnabled
        }
      }
    } catch (_: Exception) {
      noiseSuppressor = null
    }

    try {
      if (AcousticEchoCanceler.isAvailable()) {
        echoCanceler = AcousticEchoCanceler.create(audioRecord.audioSessionId)?.apply {
          enabled = echoCancellationEnabled
        }
      }
    } catch (_: Exception) {
      echoCanceler = null
    }

    requestAudioFocus()

    record = audioRecord
    track = audioTrack
    running = true

    try {
      audioRecord.startRecording()
      audioTrack.play()
    } catch (e: Exception) {
      stopInternal(newStatus = "error", reason = e.message ?: "Failed to start audio stream")
      throw e
    }

    emitState("live", null)
    notifyDevicesChanged()

    worker = Thread({ runAudioLoop(framesPerChunk, sampleRate) }, "mic-passthrough").apply {
      priority = Thread.MAX_PRIORITY
      start()
    }
  }

  fun stop() {
    stopInternal(newStatus = "idle", reason = null)
  }

  @Synchronized
  private fun stopInternal(newStatus: String, reason: String?) {
    val wasRunning = running
    running = false

    val currentRecord = record
    val currentTrack = track
    val currentWorker = worker

    try {
      currentRecord?.stop()
    } catch (_: Exception) {
    }

    if (currentWorker != null && Thread.currentThread() !== currentWorker) {
      try {
        currentWorker.join(500)
      } catch (_: InterruptedException) {
      }
    }
    worker = null

    try {
      noiseSuppressor?.release()
    } catch (_: Exception) {
    }
    noiseSuppressor = null

    try {
      echoCanceler?.release()
    } catch (_: Exception) {
    }
    echoCanceler = null

    try {
      currentRecord?.release()
    } catch (_: Exception) {
    }
    record = null

    try {
      currentTrack?.pause()
      currentTrack?.flush()
      currentTrack?.stop()
    } catch (_: Exception) {
    }
    try {
      currentTrack?.release()
    } catch (_: Exception) {
    }
    track = null

    abandonAudioFocus()
    lastLevel = 0f
    lastClipping = false

    if (wasRunning || status != newStatus) {
      emitState(newStatus, reason)
      emitLevel(0f, -96f, false, false)
    }
  }

  fun setGain(value: Float) {
    targetGain = value.coerceIn(0.0f, 4.0f)
  }

  fun setNoiseSuppression(enabled: Boolean) {
    noiseSuppressionEnabled = enabled
    try {
      noiseSuppressor?.enabled = enabled
    } catch (_: Exception) {
    }
  }

  fun setEchoCancellation(enabled: Boolean) {
    echoCancellationEnabled = enabled
    try {
      echoCanceler?.enabled = enabled
    } catch (_: Exception) {
    }
  }

  fun setHighPassEnabled(enabled: Boolean) {
    highPassEnabled = enabled
  }

  fun setOutputDevice(deviceId: String): OutputDeviceDescriptor? {
    requestedOutputId = deviceId
    val resolved = AudioDevices.resolveDevice(audioManager, deviceId)
    if (resolved != null) {
      applyOutputDevice(resolved)
    }
    notifyDevicesChanged()
    return getActiveOutputDescriptor()
  }

  fun listOutputDevices(): List<OutputDeviceDescriptor> {
    return AudioDevices.listOutputDevices(audioManager, activeOutputDeviceId)
  }

  fun getActiveOutputDescriptor(): OutputDeviceDescriptor? {
    val devices = listOutputDevices()
    return devices.firstOrNull { it.isActive } ?: devices.firstOrNull()
  }

  fun getCapabilities(): Map<String, Any> {
    val framesPerBuffer = audioManager.getProperty(AudioManager.PROPERTY_OUTPUT_FRAMES_PER_BUFFER)
      ?.toIntOrNull() ?: 240
    val outputSampleRate = audioManager.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE)
      ?.toIntOrNull() ?: 48000
    val hasLowLatency = context.packageManager.hasSystemFeature(PackageManager.FEATURE_AUDIO_LOW_LATENCY)

    return mapOf(
      "supportsNoiseSuppression" to NoiseSuppressor.isAvailable(),
      "supportsEchoCancellation" to AcousticEchoCanceler.isAvailable(),
      "supportsDeviceSelection" to true,
      "supportsNativeRoutePicker" to false,
      "sampleRate" to outputSampleRate,
      "outputFramesPerBuffer" to framesPerBuffer,
      "hasLowLatencyFeature" to hasLowLatency
    )
  }

  fun getStatus(): Map<String, Any?> {
    val active = getActiveOutputDescriptor()
    val appLatencyMs = if (currentSampleRate > 0) {
      ((currentFramesPerChunk.toFloat() * 3f) / currentSampleRate.toFloat()) * 1000f
    } else {
      null
    }
    return mapOf(
      "status" to status,
      "activeDevice" to active?.toMap(),
      "gain" to targetGain.toDouble(),
      "inputLevel" to lastLevel.toDouble(),
      "clipping" to lastClipping,
      "latencyEstimateMs" to appLatencyMs?.toDouble(),
      "errorMessage" to lastErrorMessage
    )
  }

  fun isRunning(): Boolean = running

  private fun applyOutputDevice(device: AudioDeviceInfo) {
    activeOutputDeviceId = device.id
    activeOutputIsBluetooth = AudioDevices.isBluetoothOutputType(device.type)
    track?.preferredDevice = device
  }

  private fun chooseSampleRate(): Int {
    val preferred = audioManager.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE)?.toIntOrNull()
    val candidates = listOfNotNull(
      preferred?.takeIf { it == 48000 || it == 44100 },
      48000,
      44100
    ).distinct()
    for (rate in candidates) {
      val minIn = AudioRecord.getMinBufferSize(
        rate,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT
      )
      val minOut = AudioTrack.getMinBufferSize(
        rate,
        AudioFormat.CHANNEL_OUT_MONO,
        AudioFormat.ENCODING_PCM_16BIT
      )
      if (minIn > 0 && minOut > 0) {
        return rate
      }
    }
    return 48000
  }

  private fun runAudioLoop(frames: Int, sampleRate: Int) {
    try {
      Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
    } catch (_: Exception) {
    }

    val buffer = ShortArray(frames)
    // 90 Hz first-order high-pass filter coefficients
    val rc = 1.0f / (2.0f * PI.toFloat() * 90.0f)
    val dt = 1.0f / sampleRate.toFloat()
    val hpAlpha = rc / (rc + dt)
    var hpPrevX = 0f
    var hpPrevY = 0f

    var currentGain = targetGain
    var lastEmitTimeNs = System.nanoTime()
    var feedbackStartNs = 0L

    while (running) {
      val rec = record ?: break
      val trk = track ?: break

      val readCount = rec.read(buffer, 0, frames)
      if (readCount < 0) {
        if (running) {
          val msg = "Microphone read error ($readCount)"
          lastErrorMessage = msg
          emitError("AUDIO_READ_ERROR", msg)
          stopInternal("error", msg)
        }
        break
      }
      if (readCount == 0) continue

      val useHighPass = highPassEnabled
      val desiredGain = targetGain
      var sumSq = 0f
      var peak = 0f
      var clipped = false
      var preLimiterPeak = 0f

      for (i in 0 until readCount) {
        var sample = buffer[i] / 32768.0f

        if (useHighPass) {
          val y = hpAlpha * (hpPrevY + sample - hpPrevX)
          hpPrevX = sample
          hpPrevY = y
          sample = y
        } else {
          hpPrevX = sample
          hpPrevY = sample
        }

        // Slew gain to prevent zipper clicks while dragging slider
        currentGain += 0.005f * (desiredGain - currentGain)
        val amplified = sample * currentGain
        val absPre = abs(amplified)
        if (absPre > preLimiterPeak) preLimiterPeak = absPre
        if (absPre > 0.98f) clipped = true

        val limited = tanh(amplified.toDouble()).toFloat()
        val absOut = abs(limited)
        if (absOut > peak) peak = absOut
        sumSq += limited * limited

        val pcm = (limited * 32767.0f).toInt().coerceIn(-32768, 32767)
        buffer[i] = pcm.toShort()
      }

      val written = trk.write(buffer, 0, readCount, AudioTrack.WRITE_BLOCKING)
      if (written < 0 && running) {
        val msg = "Speaker write error ($written)"
        lastErrorMessage = msg
        emitError("AUDIO_WRITE_ERROR", msg)
        stopInternal("error", msg)
        break
      }

      val nowNs = System.nanoTime()
      if (preLimiterPeak > 0.92f) {
        if (feedbackStartNs == 0L) feedbackStartNs = nowNs
      } else {
        feedbackStartNs = 0L
      }
      val feedbackWarning = feedbackStartNs != 0L && (nowNs - feedbackStartNs) >= 800_000_000L

      if (nowNs - lastEmitTimeNs >= 65_000_000L) {
        lastEmitTimeNs = nowNs
        val rms = sqrt(sumSq / readCount.toFloat())
        val meterLevel = maxOf(rms * 1.4f, peak * 0.7f).coerceIn(0f, 1f)
        val peakDb = if (peak > 1e-5f) (20.0f * log10(peak)) else -96.0f
        lastLevel = meterLevel
        lastClipping = clipped
        emitLevel(meterLevel, peakDb, clipped, feedbackWarning)
      }
    }
  }

  private fun requestAudioFocus() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
      val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
        .setAudioAttributes(attrs)
        .setOnAudioFocusChangeListener(focusChangeListener, mainHandler)
        .build()
      focusRequest = req
      audioManager.requestAudioFocus(req)
    } else {
      @Suppress("DEPRECATION")
      audioManager.requestAudioFocus(
        focusChangeListener,
        AudioManager.STREAM_MUSIC,
        AudioManager.AUDIOFOCUS_GAIN
      )
    }
  }

  private fun abandonAudioFocus() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      focusRequest?.let { audioManager.abandonAudioFocusRequest(it) }
      focusRequest = null
    } else {
      @Suppress("DEPRECATION")
      audioManager.abandonAudioFocus(focusChangeListener)
    }
  }

  private fun emitState(newStatus: String, reason: String?) {
    status = newStatus
    mainHandler.post {
      listener?.onStateChange(newStatus, reason)
    }
  }

  private fun emitLevel(level: Float, peakDb: Float, clipping: Boolean, feedbackWarning: Boolean) {
    mainHandler.post {
      listener?.onLevel(level, peakDb, clipping, feedbackWarning)
    }
  }

  private fun emitError(code: String, message: String) {
    mainHandler.post {
      listener?.onError(code, message)
    }
  }

  private fun notifyDevicesChanged() {
    val devices = listOutputDevices()
    val active = devices.firstOrNull { it.isActive } ?: devices.firstOrNull()
    mainHandler.post {
      listener?.onDevicesChanged(devices, active)
    }
  }
}
