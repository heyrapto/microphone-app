package expo.modules.micpassthrough

import android.content.Context

object PassthroughController {
  @Volatile
  private var engineInstance: MicPassthroughEngine? = null

  @Synchronized
  fun getEngine(context: Context): MicPassthroughEngine {
    val existing = engineInstance
    if (existing != null) return existing
    val created = MicPassthroughEngine(context.applicationContext)
    engineInstance = created
    return created
  }

  fun peekEngine(): MicPassthroughEngine? = engineInstance
}
