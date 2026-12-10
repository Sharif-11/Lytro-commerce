package app.lytro.share

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Parcelable
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.HttpURLConnection
import java.net.URL

/**
 * SELLER-APP-DESIGN §7e (Share to Lytro, approved 2026-12-07): what another app shared with Lytro -- a message's text, or
 * photos -- and the app's own links (the icon's shortcuts). The intent that opened the app is read once and then
 * cleared, so it is never handled twice; a later share reaches the app as an event. The clipboard is read only when the
 * seller taps "মেসেজ পেস্ট করুন" (rule 2: never on open), and written only when they tap কপি.
 */
class LytroShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LytroShare")
    Events("onShare")

    /** C-31 (LC-8): one picked photo sent to its signed link as it is, the link's headers with it; the HTTP status back. */
    AsyncFunction("putFile") { uri: String, url: String, headers: Map<String, String>, bytes: Double ->
      val resolver = appContext.reactContext?.contentResolver ?: return@AsyncFunction 0
      val connection = URL(url).openConnection() as HttpURLConnection
      try {
        connection.requestMethod = "PUT"
        connection.doOutput = true
        connection.connectTimeout = 15000
        connection.readTimeout = 60000
        if (bytes > 0) connection.setFixedLengthStreamingMode(bytes.toLong())
        headers.forEach { (name, value) ->
          if (!name.equals("content-length", ignoreCase = true) && !name.equals("host", ignoreCase = true))
            connection.setRequestProperty(name, value)
        }
        val input = resolver.openInputStream(Uri.parse(uri)) ?: return@AsyncFunction 0
        input.use { source -> connection.outputStream.use { source.copyTo(it) } }
        connection.responseCode
      } finally {
        connection.disconnect()
      }
    }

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

    /** SH-09, SH-10: the copied text, read on the paste button's tap only; Android 12+ shows its own toast. */
    Function("readClipboardText") {
      val context = appContext.reactContext ?: return@Function null
      val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return@Function null
      val clip = clipboard.primaryClip ?: return@Function null
      if (clip.itemCount == 0) return@Function null
      clip.getItemAt(0).coerceToText(context)?.toString()
    }

    /** C-99, C-101: a consignment, an error ID or a link copied on the seller's tap. */
    Function("copyText") { text: String ->
      val context = appContext.reactContext ?: return@Function false
      val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return@Function false
      clipboard.setPrimaryClip(ClipData.newPlainText("Lytro", text))
      true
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
          stream != null -> mapOf("kind" to "images", "uris" to listOf(stream.toString()), "mime" to (intent.type ?: ""), "mimes" to mimesOf(listOf(stream)), "target" to targetOf(intent))
          text != null -> mapOf("kind" to "text", "text" to text)
          else -> null
        }
      }
      Intent.ACTION_SEND_MULTIPLE -> {
        val streams = streamsOf(intent)
        val uris = streams.map { it.toString() }
        if (uris.isEmpty()) null else mapOf("kind" to "images", "uris" to uris, "mime" to (intent.type ?: ""), "mimes" to mimesOf(streams), "target" to targetOf(intent))
      }
      Intent.ACTION_VIEW -> intent.data?.takeIf { it.scheme == "lytro" }?.let { mapOf("kind" to "link", "link" to it.toString()) }
      else -> null
    }
  }

  /** SH-16 (PR C): each shared file's own type, so a video among photos goes to the video slot; "" when unknown. */
  private fun mimesOf(uris: List<Uri>): List<String> {
    val resolver = appContext.reactContext?.contentResolver
    return uris.map { uri -> runCatching { resolver?.getType(uri) }.getOrNull() ?: "" }
  }

  /** SH-14: the Direct Share target the photos were sent to ("share_new_order" for a chat screenshot), or "". */
  private fun targetOf(intent: Intent): String = intent.getStringExtra(Intent.EXTRA_SHORTCUT_ID) ?: ""

  @Suppress("DEPRECATION")
  private fun streamOf(intent: Intent): Uri? =
    if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    else intent.getParcelableExtra<Parcelable>(Intent.EXTRA_STREAM) as? Uri

  @Suppress("DEPRECATION")
  private fun streamsOf(intent: Intent): List<Uri> =
    if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java) ?: emptyList()
    else intent.getParcelableArrayListExtra<Parcelable>(Intent.EXTRA_STREAM)?.mapNotNull { it as? Uri } ?: emptyList()
}
