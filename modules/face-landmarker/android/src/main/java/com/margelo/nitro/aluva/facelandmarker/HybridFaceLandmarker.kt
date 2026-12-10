package com.margelo.nitro.aluva.facelandmarker

import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.os.SystemClock
import android.util.Log
import androidx.camera.core.ImageProxy
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.ImageProcessingOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.margelo.nitro.NitroModules
import com.margelo.nitro.camera.HybridFrameSpec
import com.margelo.nitro.camera.public.NativeFrame
import java.nio.ByteBuffer
import java.nio.ByteOrder
import com.google.mediapipe.tasks.vision.facelandmarker.FaceLandmarker as MPFaceLandmarker

class HybridFaceLandmarker(private val options: FaceLandmarkerOptions) : HybridFaceLandmarkerSpec() {
  private val ids: IntArray = options.landmarkIds.map { it.toInt() }.toIntArray()
  private val matrixOffset = 3 + ids.size * 3
  private val payloadSize = matrixOffset + 16
  private val landmarker: MPFaceLandmarker
  private val activeDelegate: FaceLandmarkerDelegate
  private var reusableBitmap: Bitmap? = null
  private var lastTimestampMs = 0L
  private val lock = Any()
  private var closed = false

  override val delegate: FaceLandmarkerDelegate
    get() = activeDelegate

  init {
    val model = loadModel()
    var created: MPFaceLandmarker? = null
    var used = FaceLandmarkerDelegate.CPU
    if (options.delegate == FaceLandmarkerDelegate.GPU) {
      try {
        created = build(model, Delegate.GPU)
        used = FaceLandmarkerDelegate.GPU
      } catch (e: Throwable) {
        Log.w(TAG, "GPU delegate unavailable, falling back to CPU", e)
      }
    }
    landmarker = created ?: build(model, Delegate.CPU)
    activeDelegate = used
  }

  private fun build(model: ByteBuffer, delegate: Delegate): MPFaceLandmarker {
    val context = NitroModules.applicationContext
      ?: throw Error("FaceLandmarker: React application context is not ready")
    val base = BaseOptions.builder()
      .setModelAssetBuffer(model)
      .setDelegate(delegate)
      .build()
    val mpOptions = MPFaceLandmarker.FaceLandmarkerOptions.builder()
      .setBaseOptions(base)
      .setRunningMode(RunningMode.VIDEO)
      .setNumFaces(1)
      .setMinFaceDetectionConfidence(options.minFaceDetectionConfidence.toFloat())
      .setMinFacePresenceConfidence(options.minFacePresenceConfidence.toFloat())
      .setMinTrackingConfidence(options.minTrackingConfidence.toFloat())
      .setOutputFaceBlendshapes(false)
      .setOutputFacialTransformationMatrixes(true)
      .build()
    return MPFaceLandmarker.createFromOptions(context, mpOptions)
  }

  // The camera thread may still be inside detect() when JS disposes the instance.
  override fun detect(frame: HybridFrameSpec): DoubleArray = synchronized(lock) {
    val out = DoubleArray(payloadSize)
    if (closed) return out
    val nativeFrame = frame as? NativeFrame ?: return out
    val image = nativeFrame.image
    val rotation = image.imageInfo.rotationDegrees
    val bitmap = toBitmap(image)

    val started = SystemClock.elapsedRealtimeNanos()
    var timestamp = SystemClock.uptimeMillis()
    if (timestamp <= lastTimestampMs) timestamp = lastTimestampMs + 1
    lastTimestampMs = timestamp

    val processing = ImageProcessingOptions.builder().setRotationDegrees(rotation).build()
    val result = landmarker.detectForVideo(BitmapImageBuilder(bitmap).build(), processing, timestamp)

    out[1] = (SystemClock.elapsedRealtimeNanos() - started) / 1_000_000.0
    val upright = rotation % 180 == 0
    out[2] = if (upright) bitmap.width.toDouble() / bitmap.height else bitmap.height.toDouble() / bitmap.width

    val faces = result.faceLandmarks()
    if (faces.isEmpty()) return out
    val landmarks = faces[0]
    if (landmarks.size <= ids.maxOrNull() ?: 0) return out

    out[0] = 1.0
    ids.forEachIndexed { i, id ->
      val p = landmarks[id]
      out[3 + i * 3] = p.x().toDouble()
      out[3 + i * 3 + 1] = p.y().toDouble()
      out[3 + i * 3 + 2] = p.z().toDouble()
    }
    result.facialTransformationMatrixes().ifPresent { matrices ->
      val m = matrices.firstOrNull() ?: return@ifPresent
      for (k in 0 until minOf(16, m.size)) out[matrixOffset + k] = m[k].toDouble()
    }
    return out
  }

  /** Copies RGBA frames into one reused Bitmap so steady-state inference allocates nothing. */
  private fun toBitmap(image: ImageProxy): Bitmap {
    if (image.format != PixelFormat.RGBA_8888) return image.toBitmap()
    val plane = image.planes[0]
    val widthPx = plane.rowStride / plane.pixelStride
    var bitmap = reusableBitmap
    if (bitmap == null || bitmap.width != widthPx || bitmap.height != image.height) {
      bitmap?.recycle()
      bitmap = Bitmap.createBitmap(widthPx, image.height, Bitmap.Config.ARGB_8888)
      reusableBitmap = bitmap
    }
    val buffer = plane.buffer
    buffer.rewind()
    if (buffer.remaining() < bitmap.byteCount) return image.toBitmap()
    bitmap.copyPixelsFromBuffer(buffer)
    return bitmap
  }

  override fun dispose() {
    super.dispose()
    synchronized(lock) {
      if (closed) return
      closed = true
      landmarker.close()
      reusableBitmap?.recycle()
      reusableBitmap = null
    }
  }

  companion object {
    private const val TAG = "AluvaFaceLandmarker"
    private const val MODEL_ASSET = "face_landmarker.task"

    @Volatile
    private var cachedModel: ByteBuffer? = null

    /** Reads the bundled model once into a direct buffer (works even if AAPT compressed it). */
    private fun loadModel(): ByteBuffer {
      cachedModel?.let { return it.duplicate().apply { rewind() } }
      val context = NitroModules.applicationContext
        ?: throw Error("FaceLandmarker: React application context is not ready")
      val bytes = context.assets.open(MODEL_ASSET).use { it.readBytes() }
      val buffer = ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.nativeOrder())
      buffer.put(bytes)
      buffer.rewind()
      cachedModel = buffer
      return buffer.duplicate()
    }
  }
}
