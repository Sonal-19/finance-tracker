package lol.u4.ft.ftnative.upload

import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.DataOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import lol.u4.ft.ftnative.receipts.ReceiptFiles

/**
 * multipart/form-data POST of one file plus plain fields, straight from disk
 * (React Native's fetch can't send `{ uri }` file parts). JS: `FtUpload`
 * (src/upload.ts), same as Upload in FtUploadModule.swift: resolves with the
 * status and body; a thrown error means no answer (offline).
 */
class FtUploadModule : Module() {
  private val ctx get() = requireNotNull(appContext.reactContext) { "No React context" }

  override fun definition() = ModuleDefinition {
    Name("FtUpload")

    AsyncFunction("uploadFile") {
      url: String, headers: Map<String, String>, fields: Map<String, String>,
      fileUri: String, fileName: String, mimeType: String ->
      val file = ReceiptFiles.resolve(ctx, fileUri) ?: File(Uri.parse(fileUri).path ?: "")
      // Gone (cleared by the system): a refusal, not "offline", so it isn't retried forever.
      if (!file.isFile) {
        return@AsyncFunction mapOf(
          "status" to 410,
          "body" to "{\"message\":\"The file is no longer on this phone\"}",
        )
      }
      send(url, headers, fields, file, fileName, mimeType)
    }
  }

  private fun send(
    url: String,
    headers: Map<String, String>,
    fields: Map<String, String>,
    file: File,
    fileName: String,
    mimeType: String,
  ): Map<String, Any> {
    val boundary = "ft-${UUID.randomUUID()}"
    val safeName = fileName.replace("\"", "")
    val conn = URL(url).openConnection() as HttpURLConnection
    try {
      conn.requestMethod = "POST"
      conn.doOutput = true
      conn.connectTimeout = 15_000
      conn.readTimeout = 60_000
      conn.setChunkedStreamingMode(64 * 1024)
      headers.forEach { (k, v) -> conn.setRequestProperty(k, v) }
      conn.setRequestProperty("content-type", "multipart/form-data; boundary=$boundary")
      DataOutputStream(conn.outputStream).use { out ->
        for ((k, v) in fields) {
          out.write("--$boundary\r\nContent-Disposition: form-data; name=\"$k\"\r\n\r\n$v\r\n".toByteArray())
        }
        out.write(
          ("--$boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"$safeName\"\r\n" +
            "Content-Type: $mimeType\r\n\r\n").toByteArray())
        file.inputStream().use { it.copyTo(out) }
        out.write("\r\n--$boundary--\r\n".toByteArray())
      }
      val status = conn.responseCode
      val stream = if (status >= 400) conn.errorStream else conn.inputStream
      val body = stream?.bufferedReader()?.use { it.readText() } ?: ""
      return mapOf("status" to status, "body" to body)
    } finally {
      conn.disconnect()
    }
  }
}
