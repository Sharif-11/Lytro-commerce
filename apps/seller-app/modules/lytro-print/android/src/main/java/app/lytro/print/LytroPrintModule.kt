package app.lytro.print

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Base64
import android.view.View
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean

/**
 * SELLER-APP-PLAN SA-12, SA-13, SA-21 (SELLER-APP-DESIGN §7a, C-23…C-57): Lytro's own small printing module. It finds
 * the printers near the phone (paired first, then a scan), pairs one, sends a label's bytes over Bluetooth Classic's
 * serial port (SPP, RFCOMM), and draws the label on screen as a picture: thermal printers have no Bangla font, so the
 * label goes as one. The same drawing makes Share as PDF, for a seller with no printer or one the app can't drive.
 * Android 12+'s "Nearby devices" is asked for only when the seller taps to find a printer.
 */
class LytroPrintModule : Module() {
  /** The scan's receiver while Android looks for nearby devices. */
  private var scanning: BroadcastReceiver? = null

  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("ERR_NO_CONTEXT", "The app isn't running", null)

  private fun adapter(): BluetoothAdapter? =
    (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

  private fun granted(name: String): Boolean =
    ContextCompat.checkSelfPermission(context, name) == PackageManager.PERMISSION_GRANTED

  /** Talking to a paired device: Android 12+'s BLUETOOTH_CONNECT; earlier, Bluetooth itself (granted at install). */
  private fun mayConnect(): Boolean = Build.VERSION.SDK_INT < 31 || granted(Manifest.permission.BLUETOOTH_CONNECT)

  /** Finding nearby devices: Android 12+'s BLUETOOTH_SCAN; earlier, the location Android asks for first. */
  private fun mayScan(): Boolean =
    if (Build.VERSION.SDK_INT >= 31) granted(Manifest.permission.BLUETOOTH_SCAN)
    else granted(Manifest.permission.ACCESS_FINE_LOCATION)

  override fun definition() = ModuleDefinition {
    Name("LytroPrint")
    Events("onFound", "onScanDone")

    /** Whether the phone has Bluetooth, whether it is on, and whether the app may use it. */
    Function("state") {
      val adapter = adapter()
      mapOf(
        "bluetooth" to (adapter != null),
        "on" to (adapter?.isEnabled == true),
        "mayConnect" to mayConnect(),
        "mayScan" to mayScan(),
        "sdk" to Build.VERSION.SDK_INT,
      )
    }

    /** "Nearby devices" (Android 12+) or the location (earlier), asked on the seller's tap. Android asks once. */
    AsyncFunction("ask") { promise: Promise ->
      val names =
        if (Build.VERSION.SDK_INT >= 31) arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
        else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
      Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, *names)
    }

    /** The app's page in Android's settings, for a permission refused for good. */
    Function("openSettings") {
      val activity = appContext.currentActivity ?: return@Function false
      activity.startActivity(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${activity.packageName}")),
      )
      true
    }

    /** Android's own "turn on Bluetooth?" question. */
    Function("turnOn") {
      val activity = appContext.currentActivity ?: return@Function false
      if (!mayConnect()) return@Function false
      try {
        activity.startActivity(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE))
        true
      } catch (error: SecurityException) {
        false
      }
    }

    /** The devices paired with this phone; the app leaves out what isn't a printer. */
    Function("paired") {
      val adapter = adapter()
      if (adapter == null || !mayConnect()) return@Function emptyList<Map<String, Any?>>()
      try {
        @SuppressLint("MissingPermission")
        val bonded = adapter.bondedDevices ?: emptySet()
        bonded.map { deviceOf(it, null, null) }
      } catch (error: SecurityException) {
        emptyList<Map<String, Any?>>()
      }
    }

    /** Starts Android's scan for nearby devices: each found arrives as onFound, the end as onScanDone. */
    Function("scan") { startScan() }

    Function("stopScan") { stopScan() }

    /** Pairs a nearby printer (Android shows its own pairing question); true once it is paired. */
    AsyncFunction("pair") { address: String, promise: Promise -> pair(address, promise) }

    /** A label's bytes (base64) sent to the printer over SPP; the number of bytes sent. */
    AsyncFunction("send") { address: String, data: String -> send(address, Base64.decode(data, Base64.DEFAULT)) }

    /**
     * The label on screen (its view's tag) drawn as a picture `width` dots wide (and `height` high, or as its shape
     * gives), one bit a dot: 1 is black, rows packed from the high bit and padded to whole bytes. `pngName` keeps the
     * picture as a PNG beside the fake printer's bytes (preview and development builds only).
     */
    AsyncFunction("raster") { tag: Int, width: Int, height: Int, pngName: String ->
      raster(tag, width, height, pngName)
    }.runOnQueue(Queues.MAIN)

    /** The labels on screen as one PDF, a page each at the paper's size in points; the file's path. */
    AsyncFunction("pdf") { tags: List<Int>, widthPt: Double, heightPt: Double, name: String ->
      pdf(tags, widthPt, heightPt, name)
    }.runOnQueue(Queues.MAIN)

    /** Android's share sheet for a PDF made by `pdf`. */
    AsyncFunction("share") { path: String, title: String ->
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.lytroprint", File(path))
      val send =
        Intent(Intent.ACTION_SEND).apply {
          type = "application/pdf"
          putExtra(Intent.EXTRA_STREAM, uri)
          clipData = ClipData.newRawUri("", uri)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
      activity.startActivity(Intent.createChooser(send, title))
      true
    }.runOnQueue(Queues.MAIN)

    /**
     * The fake printer (LYTRO_PREVIEW and development builds only; the emulator has no Bluetooth): a job's bytes kept in
     * the app's own files, Android/data/<app>/files/fake-printer, so the flow can be driven and its bytes compared.
     */
    AsyncFunction("saveBytes") { name: String, data: String ->
      val file = File(fakeDir(), safeName(name))
      FileOutputStream(file).use { it.write(Base64.decode(data, Base64.DEFAULT)) }
      file.absolutePath
    }

    OnDestroy { stopScan() }
  }

  @SuppressLint("MissingPermission")
  private fun deviceOf(device: BluetoothDevice, found: BluetoothClass?, foundName: String?): Map<String, Any?> {
    val name = try { foundName ?: device.name } catch (error: SecurityException) { foundName }
    val major =
      (found ?: try { device.bluetoothClass } catch (error: SecurityException) { null })?.majorDeviceClass
        ?: BluetoothClass.Device.Major.UNCATEGORIZED
    val bonded = try { device.bondState == BluetoothDevice.BOND_BONDED } catch (error: SecurityException) { false }
    return mapOf("address" to device.address, "name" to name, "major" to major, "bonded" to bonded)
  }

  @Suppress("DEPRECATION")
  private fun deviceIn(intent: Intent): BluetoothDevice? =
    if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
    else intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)

  @Suppress("DEPRECATION")
  private fun classIn(intent: Intent): BluetoothClass? =
    if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(BluetoothDevice.EXTRA_CLASS, BluetoothClass::class.java)
    else intent.getParcelableExtra(BluetoothDevice.EXTRA_CLASS)

  @SuppressLint("MissingPermission")
  private fun startScan(): Boolean {
    val adapter = adapter() ?: return false
    if (!mayScan() || !adapter.isEnabled) return false
    stopScan()
    val receiver =
      object : BroadcastReceiver() {
        override fun onReceive(c: Context, intent: Intent) {
          when (intent.action) {
            BluetoothDevice.ACTION_FOUND -> {
              val device = deviceIn(intent) ?: return
              sendEvent("onFound", deviceOf(device, classIn(intent), intent.getStringExtra(BluetoothDevice.EXTRA_NAME)))
            }
            BluetoothAdapter.ACTION_DISCOVERY_FINISHED -> sendEvent("onScanDone", mapOf<String, Any>())
          }
        }
      }
    val filter =
      IntentFilter().apply {
        addAction(BluetoothDevice.ACTION_FOUND)
        addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED)
      }
    ContextCompat.registerReceiver(context, receiver, filter, ContextCompat.RECEIVER_EXPORTED)
    scanning = receiver
    return try {
      if (adapter.isDiscovering) adapter.cancelDiscovery()
      adapter.startDiscovery()
    } catch (error: SecurityException) {
      false
    }
  }

  @SuppressLint("MissingPermission")
  private fun stopScan(): Boolean {
    val receiver = scanning ?: return false
    scanning = null
    try {
      appContext.reactContext?.unregisterReceiver(receiver)
    } catch (error: IllegalArgumentException) {
      // Already gone with the app's context.
    }
    try {
      if (mayScan()) adapter()?.cancelDiscovery()
    } catch (error: SecurityException) {
      // Nothing to stop.
    }
    return true
  }

  @SuppressLint("MissingPermission")
  private fun pair(address: String, promise: Promise) {
    val adapter = adapter()
    if (adapter == null || !mayConnect()) {
      promise.resolve(false)
      return
    }
    val device = adapter.getRemoteDevice(address)
    if (device.bondState == BluetoothDevice.BOND_BONDED) {
      promise.resolve(true)
      return
    }
    try {
      if (mayScan()) adapter.cancelDiscovery()
    } catch (error: SecurityException) {
      // Pairing works while a scan runs, only slower.
    }
    val done = AtomicBoolean(false)
    val main = Handler(Looper.getMainLooper())
    lateinit var receiver: BroadcastReceiver
    fun finish(paired: Boolean) {
      if (!done.compareAndSet(false, true)) return
      try {
        context.unregisterReceiver(receiver)
      } catch (error: IllegalArgumentException) {
        // Already unregistered.
      }
      promise.resolve(paired)
    }
    receiver =
      object : BroadcastReceiver() {
        override fun onReceive(c: Context, intent: Intent) {
          if (deviceIn(intent)?.address != address) return
          when (intent.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, BluetoothDevice.ERROR)) {
            BluetoothDevice.BOND_BONDED -> finish(true)
            BluetoothDevice.BOND_NONE -> finish(false)
          }
        }
      }
    ContextCompat.registerReceiver(
      context,
      receiver,
      IntentFilter(BluetoothDevice.ACTION_BOND_STATE_CHANGED),
      ContextCompat.RECEIVER_EXPORTED,
    )
    // A seller who walks away from Android's pairing question: no answer after 90 seconds is no.
    main.postDelayed({ finish(false) }, PAIR_WAIT_MS)
    if (!device.createBond()) finish(false)
  }

  @SuppressLint("MissingPermission")
  private fun send(address: String, bytes: ByteArray): Int {
    val adapter = adapter() ?: throw CodedException("ERR_NO_BLUETOOTH", "This phone has no Bluetooth", null)
    if (!adapter.isEnabled) throw CodedException("ERR_BLUETOOTH_OFF", "Bluetooth is off", null)
    if (!mayConnect()) throw CodedException("ERR_NOT_ALLOWED", "Nearby devices isn't allowed", null)
    try {
      if (mayScan()) adapter.cancelDiscovery()
    } catch (error: SecurityException) {
      // A scan only slows the connection down.
    }
    val socket = open(adapter.getRemoteDevice(address))
    try {
      val out = socket.outputStream
      var at = 0
      while (at < bytes.size) {
        val count = minOf(CHUNK_BYTES, bytes.size - at)
        out.write(bytes, at, count)
        out.flush()
        at += count
        // A cheap printer's small buffer: a breath between chunks, so none is dropped.
        Thread.sleep(CHUNK_PAUSE_MS)
      }
      // The last bytes reach the printer before the link closes.
      Thread.sleep(SETTLE_MS)
      return bytes.size
    } catch (error: IOException) {
      throw CodedException("ERR_SEND", "The printer stopped taking the label", error)
    } finally {
      try {
        socket.close()
      } catch (error: IOException) {
        // Closed already.
      }
    }
  }

  /** SPP's socket, the secure way first, then the insecure, then channel 1 (some cheap printers list no SPP record). */
  @SuppressLint("MissingPermission", "DiscouragedPrivateApi")
  private fun open(device: BluetoothDevice): BluetoothSocket {
    val ways =
      listOf<() -> BluetoothSocket>(
        { device.createRfcommSocketToServiceRecord(SPP) },
        { device.createInsecureRfcommSocketToServiceRecord(SPP) },
        {
          device.javaClass.getMethod("createRfcommSocket", Int::class.javaPrimitiveType).invoke(device, 1)
            as BluetoothSocket
        },
      )
    var last: Exception? = null
    for (way in ways) {
      val socket =
        try {
          way()
        } catch (error: Exception) {
          last = error
          continue
        }
      try {
        socket.connect()
        return socket
      } catch (error: IOException) {
        last = error
        try {
          socket.close()
        } catch (closing: IOException) {
          // Never opened.
        }
      }
    }
    throw CodedException("ERR_CONNECT", "The printer didn't answer", last)
  }

  private fun raster(tag: Int, width: Int, height: Int, pngName: String): Map<String, Any> {
    val view: View =
      appContext.findView(tag) ?: throw CodedException("ERR_NO_LABEL", "The label isn't on the screen", null)
    if (view.width <= 0 || view.height <= 0 || width <= 0)
      throw CodedException("ERR_NO_LABEL", "The label hasn't been laid out", null)
    val high = if (height > 0) height else maxOf(1, Math.round(view.height.toFloat() * width / view.width))
    val bitmap = Bitmap.createBitmap(width, high, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    canvas.drawColor(Color.WHITE)
    canvas.scale(width.toFloat() / view.width, high.toFloat() / view.height)
    view.draw(canvas)
    val pixels = IntArray(width * high)
    bitmap.getPixels(pixels, 0, width, 0, 0, width, high)
    val row = (width + 7) / 8
    val bits = ByteArray(row * high)
    for (y in 0 until high) {
      for (x in 0 until width) {
        val pixel = pixels[y * width + x]
        val r = (pixel shr 16) and 0xff
        val g = (pixel shr 8) and 0xff
        val b = pixel and 0xff
        // Letters are drawn smooth: a dot a little darker than mid-grey is inked, so thin strokes keep their weight.
        val black = (r * 299 + g * 587 + b * 114) / 1000 < INK_BELOW
        if (black) {
          val at = y * row + (x shr 3)
          bits[at] = (bits[at].toInt() or (0x80 ushr (x and 7))).toByte()
        }
        if (pngName.isNotEmpty()) pixels[y * width + x] = if (black) Color.BLACK else Color.WHITE
      }
    }
    if (pngName.isNotEmpty()) {
      bitmap.setPixels(pixels, 0, width, 0, 0, width, high)
      FileOutputStream(File(fakeDir(), safeName("$pngName.png"))).use {
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)
      }
    }
    bitmap.recycle()
    return mapOf("width" to width, "height" to high, "bits" to Base64.encodeToString(bits, Base64.NO_WRAP))
  }

  private fun pdf(tags: List<Int>, widthPt: Double, heightPt: Double, name: String): String {
    val document = PdfDocument()
    try {
      tags.forEachIndexed { index, tag ->
        val view: View =
          appContext.findView(tag) ?: throw CodedException("ERR_NO_LABEL", "The label isn't on the screen", null)
        if (view.width <= 0 || view.height <= 0) throw CodedException("ERR_NO_LABEL", "The label hasn't been laid out", null)
        val wide = maxOf(1, Math.round(widthPt).toInt())
        val high = if (heightPt > 0) Math.round(heightPt).toInt() else maxOf(1, Math.round(view.height.toFloat() * wide / view.width))
        val page = document.startPage(PdfDocument.PageInfo.Builder(wide, high, index + 1).create())
        page.canvas.drawColor(Color.WHITE)
        page.canvas.scale(wide.toFloat() / view.width, high.toFloat() / view.height)
        view.draw(page.canvas)
        document.finishPage(page)
      }
      val folder = File(context.cacheDir, "labels").apply { mkdirs() }
      // Only the latest PDF is kept.
      folder.listFiles()?.forEach { it.delete() }
      val file = File(folder, safeName("$name.pdf"))
      FileOutputStream(file).use { document.writeTo(it) }
      return file.absolutePath
    } finally {
      document.close()
    }
  }

  private fun fakeDir(): File =
    File(context.getExternalFilesDir(null) ?: context.filesDir, "fake-printer").apply { mkdirs() }

  private fun safeName(name: String): String = name.replace(Regex("[^A-Za-z0-9._-]"), "_").take(80)

  private companion object {
    /** The Serial Port Profile's own UUID, which every SPP printer answers to. */
    val SPP: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    const val CHUNK_BYTES = 1024
    const val CHUNK_PAUSE_MS = 15L
    const val SETTLE_MS = 1200L
    const val PAIR_WAIT_MS = 90_000L
    const val INK_BELOW = 160
  }
}
