package expo.modules.micpassthrough

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

class PassthroughService : Service() {

  companion object {
    const val CHANNEL_ID = "mic_passthrough_channel"
    const val NOTIFICATION_ID = 4102
    const val ACTION_START = "expo.modules.micpassthrough.ACTION_START"
    const val ACTION_STOP = "expo.modules.micpassthrough.ACTION_STOP"

    const val EXTRA_OUTPUT_DEVICE_ID = "outputDeviceId"
    const val EXTRA_GAIN = "gain"
    const val EXTRA_NOISE_SUPPRESSION = "noiseSuppression"
    const val EXTRA_ECHO_CANCELLATION = "echoCancellation"
    const val EXTRA_HIGH_PASS = "highPassEnabled"
    const val EXTRA_BUFFER_PRESET = "bufferPreset"
  }

  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      PassthroughController.peekEngine()?.stop()
      stopForegroundCompat()
      stopSelf()
      return START_NOT_STICKY
    }

    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ServiceCompat.startForeground(
        this,
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    acquireWakeLock()

    val options = PassthroughOptions(
      outputDeviceId = intent?.getStringExtra(EXTRA_OUTPUT_DEVICE_ID),
      gain = intent?.getFloatExtra(EXTRA_GAIN, 1.0f) ?: 1.0f,
      noiseSuppression = intent?.getBooleanExtra(EXTRA_NOISE_SUPPRESSION, true) ?: true,
      echoCancellation = intent?.getBooleanExtra(EXTRA_ECHO_CANCELLATION, false) ?: false,
      highPassEnabled = intent?.getBooleanExtra(EXTRA_HIGH_PASS, true) ?: true,
      bufferPreset = intent?.getStringExtra(EXTRA_BUFFER_PRESET) ?: "lowLatency"
    )

    try {
      val engine = PassthroughController.getEngine(applicationContext)
      engine.start(options)
    } catch (_: Exception) {
      stopForegroundCompat()
      stopSelf()
    }

    return START_NOT_STICKY
  }

  override fun onDestroy() {
    PassthroughController.peekEngine()?.stop()
    releaseWakeLock()
    super.onDestroy()
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MicPassthrough::AudioWakeLock").apply {
      setReferenceCounted(false)
      acquire(4 * 60 * 60 * 1000L)
    }
  }

  private fun releaseWakeLock() {
    try {
      if (wakeLock?.isHeld == true) {
        wakeLock?.release()
      }
    } catch (_: Exception) {
    }
    wakeLock = null
  }

  private fun stopForegroundCompat() {
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Live Microphone",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Keeps the microphone streaming to your Bluetooth speaker in the background"
        setShowBadge(false)
      }
      val nm = getSystemService(NotificationManager::class.java)
      nm.createNotificationChannel(channel)
    }
  }

  private fun buildNotification(): Notification {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val contentIntent = PendingIntent.getActivity(
      this,
      0,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val stopIntent = Intent(this, PassthroughService::class.java).apply {
      action = ACTION_STOP
    }
    val stopPendingIntent = PendingIntent.getService(
      this,
      1,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle("Live Microphone Active")
      .setContentText("Streaming phone mic to speaker")
      .setSmallIcon(android.R.drawable.ic_btn_speak_now)
      .setOngoing(true)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setContentIntent(contentIntent)
      .addAction(android.R.drawable.ic_media_pause, "Stop", stopPendingIntent)
      .build()
  }
}
