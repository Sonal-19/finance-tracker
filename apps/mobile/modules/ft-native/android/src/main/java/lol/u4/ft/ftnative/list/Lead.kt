package lol.u4.ft.ftnative.list

import android.graphics.drawable.Drawable
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.dp
import com.bumptech.glide.Glide
import com.bumptech.glide.load.model.GlideUrl
import com.bumptech.glide.load.model.LazyHeaders
import com.bumptech.glide.request.target.CustomTarget
import com.bumptech.glide.request.transition.Transition

/** The app's own subset of Material Symbols (scripts/make-symbols.ts). */
private var fonts: Pair<FontFamily, FontFamily>? = null

@Composable
private fun symbolFont(filled: Boolean): FontFamily {
  val assets = LocalContext.current.assets
  val pair = fonts ?: (
    FontFamily(Font("fonts/FtSymbols.ttf", assets)) to
      FontFamily(Font("fonts/FtSymbolsFilled.ttf", assets))
    ).also { fonts = it }
  return if (filled) pair.second else pair.first
}

/** A Material Symbol by its character, `size` dp whatever the font scale. */
@Composable
internal fun Glyph(char: String, size: Float, color: Color, filled: Boolean = true) {
  val em = with(LocalDensity.current) { size.dp.toSp() }
  Text(
    char,
    color = color,
    maxLines = 1,
    softWrap = false,
    style = TextStyle(
      fontFamily = symbolFont(filled),
      fontSize = em,
      lineHeight = em,
      platformStyle = PlatformTextStyle(includeFontPadding = false),
      lineHeightStyle = LineHeightStyle(
        LineHeightStyle.Alignment.Center,
        LineHeightStyle.Trim.None
      )
    ),
    // Decoration: TalkBack would read the private-use character.
    modifier = Modifier.clearAndSetSemantics {}
  )
}

@Composable
internal fun Lead(lead: LeadSpec) {
  val scheme = MaterialTheme.colorScheme
  Box(Modifier.size(lead.size.dp)) {
    val photo = lead.photo?.let { rememberPhoto(it, lead.photoHeaders, lead.size) }
    Box(
      contentAlignment = Alignment.Center,
      modifier = Modifier
        .fillMaxSize()
        .clip(CircleShape)
        .background(lead.background.orElse(scheme.secondaryContainer))
    ) {
      val tint = lead.tint.orElse(scheme.onSecondaryContainer)
      when {
        photo != null -> Image(
          photo,
          contentDescription = null,
          contentScale = ContentScale.Crop,
          modifier = Modifier.fillMaxSize()
        )
        lead.glyph != null -> Glyph(lead.glyph, lead.size * 0.55f, tint, lead.filled)
        lead.text != null -> {
          val em = with(LocalDensity.current) { (lead.size * lead.textScale).dp.toSp() }
          Text(
            lead.text,
            color = tint,
            fontSize = em,
            lineHeight = em,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            modifier = Modifier.clearAndSetSemantics {}
          )
        }
      }
    }
    if (lead.mark != null)
      Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
          .align(Alignment.BottomEnd)
          .offset(3.dp, 3.dp)
          .size(18.dp)
          .clip(CircleShape)
          .background(scheme.surface)
      ) { Glyph(lead.mark, 12f, scheme.primary) }
    if (lead.dot != null)
      Box(
        Modifier
          .align(Alignment.BottomEnd)
          .size(14.dp)
          .clip(CircleShape)
          .background(lead.dot.orElse(scheme.primary))
          .border(2.dp, scheme.surface, CircleShape)
      )
  }
}

/** A photo through Glide, whose disk and memory cache expo-image fills too. */
@Composable
private fun rememberPhoto(uri: String, headers: Map<String, String>, size: Float): ImageBitmap? {
  val context = LocalContext.current.applicationContext
  val px = with(LocalDensity.current) { size.dp.roundToPx() }
  var image by remember(uri) { mutableStateOf<ImageBitmap?>(null) }
  DisposableEffect(uri, px) {
    val target = object : CustomTarget<android.graphics.Bitmap>(px, px) {
      override fun onResourceReady(
        resource: android.graphics.Bitmap,
        transition: Transition<in android.graphics.Bitmap>?
      ) {
        image = resource.asImageBitmap()
      }

      override fun onLoadCleared(placeholder: Drawable?) {
        image = null
      }
    }
    val model: Any = if (uri.startsWith("http")) {
      GlideUrl(uri, LazyHeaders.Builder().apply { headers.forEach { (k, v) -> addHeader(k, v) } }.build())
    } else {
      uri
    }
    Glide.with(context).asBitmap().load(model).centerCrop().into(target)
    onDispose { Glide.with(context).clear(target) }
  }
  return image
}
