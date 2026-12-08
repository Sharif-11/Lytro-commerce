package app.lytro.share

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Parcelable
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * SELLER-APP-DESIGN §7e (Share to Lytro, approved 2026-12-07): what another app shared with Lytro -- a message's text, or
 * photos -- and the app's own links (the icon's shortcuts). The intent that opened the app is read once and then
 * cleared, so it is never handled twice; a later share reaches the app as an event. The clipboard is never read here.
 */
class LytroShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LytroShare")
    Events("onShare")

    /** The share or link that opened the app, once. */
    Function("takeLaunchShare") {
      val activity = appContext.currentActivity ?: return@Function null
      val payload = payloadOf(activity.intent) ?: return@Function null
      activity.intent = Intent(Intent.ACTION_MAIN)
      payload
    }

    OnNewIntent { intent ->
      payloadOf(intent)?.let { sendEvent("onShare", it) }
    }

    /** SH-01: the Direct Share targets near the top of the share sheet, "Lytro · নতুন অর্ডার" and "নতুন প্রোডাক্ট". */
    Function("publishShareTargets") { orderLabel: String, productLabel: String ->
      val context = appContext.reactContext ?: return@Function false
      val icon = IconCompat.createWithResource(context, context.applicationInfo.icon)
      fun target(id: String, label: String, category: String, link: String) =
        ShortcutInfoCompat.Builder(context, id)
          .setShortLabel(label)
          .setLongLived(true)
          .setIcon(icon)
          .setCategories(setOf(category))
          .setIntent(Intent(Intent.ACTION_VIEW, Uri.parse(link)).setPackage(context.packageName))
          .build()
      ShortcutManagerCompat.pushDynamicShortcut(
        context,
        target("share_new_order", orderLabel, "app.lytro.seller.category.NEW_ORDER", "lytro://new-order"),
      )
      ShortcutManagerCompat.pushDynamicShortcut(
        context,
        target("share_new_product", productLabel, "app.lytro.seller.category.NEW_PRODUCT", "lytro://new-product"),
      )
      true
    }
  }

  private fun payloadOf(intent: Intent?): Map<String, Any>? {
    if (intent == null) return null
    return when (intent.action) {
      Intent.ACTION_SEND -> {
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)
        val stream = streamOf(intent)
        when {
          stream != null -> mapOf("kind" to "images", "uris" to listOf(stream.toString()), "mime" to (intent.type ?: ""))
          text != null -> mapOf("kind" to "text", "text" to text)
          else -> null
        }
      }
      Intent.ACTION_SEND_MULTIPLE -> {
        val uris = streamsOf(intent).map { it.toString() }
        if (uris.isEmpty()) null else mapOf("kind" to "images", "uris" to uris, "mime" to (intent.type ?: ""))
      }
      Intent.ACTION_VIEW -> intent.data?.takeIf { it.scheme == "lytro" }?.let { mapOf("kind" to "link", "link" to it.toString()) }
      else -> null
    }
  }

  @Suppress("DEPRECATION")
  private fun streamOf(intent: Intent): Uri? =
    if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    else intent.getParcelableExtra<Parcelable>(Intent.EXTRA_STREAM) as? Uri

  @Suppress("DEPRECATION")
  private fun streamsOf(intent: Intent): List<Uri> =
    if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java) ?: emptyList()
    else intent.getParcelableArrayListExtra<Parcelable>(Intent.EXTRA_STREAM)?.mapNotNull { it as? Uri } ?: emptyList()
}
