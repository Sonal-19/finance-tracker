package lol.u4.ft.ftnative.list

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color as AndroidColor
import android.view.MotionEvent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.ComposeView
import com.facebook.react.uimanager.events.NativeGestureUtil
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ComposableScope
import expo.modules.kotlin.views.ComposeProps
import expo.modules.kotlin.views.ExpoComposeView

internal class NoProps : ComposeProps

internal fun AndroidColor?.orElse(fallback: Color): Color =
  this?.let { Color(it.toArgb()) } ?: fallback

/**
 * A group of Material 3 rows as one Compose view: its React children are
 * `RowView`s that only carry data, so a row costs one empty Android view
 * instead of a tree of them. It doesn't scroll; the screen's list does. The
 * height is Compose's own, reported to Yoga (`setStyleSize`).
 */
@SuppressLint("ViewConstructor")
internal class ListHostView(context: Context, appContext: AppContext) :
  ExpoComposeView<NoProps>(context, appContext, withHostingView = true) {
  val palette = mutableStateOf(ListPalette())
  private val childrenVersion = mutableIntStateOf(0)
  private var reported = 0

  init {
    // As tall as its rows, not as the height Yoga last gave this view.
    (0 until childCount).firstNotNullOfOrNull { getChildAt(it) as? ComposeView }
      ?.layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT)
  }

  override fun onComposableChildrenChanged() {
    // Runs from the superclass's constructor too, before the field exists.
    @Suppress("SENSELESS_COMPARISON")
    if (childrenVersion != null) childrenVersion.intValue++
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    super.onMeasure(
      widthMeasureSpec,
      MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
    )
  }

  /** Tells React Native a row took the touch, so no JS responder around the
   * list (a sheet, a swipe-back) acts on it as well. */
  override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
    val handled = super.dispatchTouchEvent(ev)
    if (handled && ev.actionMasked == MotionEvent.ACTION_DOWN)
      NativeGestureUtil.notifyNativeGestureStarted(this, ev)
    if (ev.actionMasked == MotionEvent.ACTION_UP)
      NativeGestureUtil.notifyNativeGestureEnded(this, ev)
    return handled
  }

  @OptIn(ExperimentalMaterial3ExpressiveApi::class)
  @Composable
  override fun ComposableScope.Content() {
    val p = palette.value
    val scheme = remember(p) {
      val base = if (p.dark) darkColorScheme() else lightColorScheme()
      base.copy(
        primary = p.primary.orElse(base.primary),
        onPrimary = p.onPrimary.orElse(base.onPrimary),
        secondaryContainer = p.accent.orElse(base.secondaryContainer),
        onSecondaryContainer = p.accentText.orElse(base.onSecondaryContainer),
        surface = p.card.orElse(base.surface),
        surfaceContainer = p.card.orElse(base.surfaceContainer),
        surfaceContainerLow = p.surface.orElse(base.surfaceContainerLow),
        surfaceContainerHigh = p.surface.orElse(base.surfaceContainerHigh),
        surfaceContainerHighest = p.surface.orElse(base.surfaceContainerHighest),
        onSurface = p.foreground.orElse(base.onSurface),
        onSurfaceVariant = p.muted.orElse(base.onSurfaceVariant),
        outline = p.muted.orElse(base.outline),
        error = p.destructive.orElse(base.error)
      )
    }
    val rows = childrenVersion.intValue.let {
      (0 until childCount).mapNotNull { i -> getChildAt(i) as? RowView }
    }
    val density = resources.displayMetrics.density
    MaterialExpressiveTheme(colorScheme = scheme) {
      Column(
        verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
        modifier = Modifier.fillMaxWidth().onSizeChanged {
          // Before its rows arrive it's empty: keep the height JS guessed.
          if (it.height > 0 && it.width > 0 && it.height != reported) {
            reported = it.height
            shadowNodeProxy.setStyleSize(null, (it.height / density).toDouble())
          }
        }
      ) {
        rows.forEachIndexed { i, row -> key(row) { RowItem(row, i, rows.size) } }
      }
    }
  }
}

/** One row's data; `ListHostView` draws it. */
@SuppressLint("ViewConstructor")
internal class RowView(context: Context, appContext: AppContext) :
  ExpoComposeView<NoProps>(context, appContext) {
  val spec = mutableStateOf<RowSpec?>(null)
  val onRowPress by EventDispatcher<Unit>()
  val onRowLongPress by EventDispatcher<Unit>()
  val onRowToggle by EventDispatcher<Map<String, Any>>()
  val onRowAction by EventDispatcher<Map<String, Any>>()

  @Composable
  override fun ComposableScope.Content() = Unit
}
