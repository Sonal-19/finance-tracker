@file:OptIn(ExperimentalMaterial3ExpressiveApi::class)

package lol.u4.ft.ftnative.list

import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Badge
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.launch

/** One row: Material's segmented list item, with the app's swipes and its
 * touch-and-hold menu around it. */
@Composable
internal fun RowItem(row: RowView, index: Int, count: Int) {
  val spec = row.spec.value ?: return
  var menuOpen by remember { mutableStateOf(false) }
  val haptics = LocalHapticFeedback.current
  val hold: (() -> Unit)? = when {
    spec.menu.isNotEmpty() -> {
      { haptics.performHapticFeedback(HapticFeedbackType.LongPress); menuOpen = true }
    }
    spec.holdable -> {
      { haptics.performHapticFeedback(HapticFeedbackType.LongPress); row.onRowLongPress(Unit) }
    }
    else -> null
  }
  // Swipes and holds can't be found with TalkBack: offer the same as actions.
  val actions = (spec.menu + listOfNotNull(spec.swipeStart, spec.swipeEnd))
    .distinctBy { it.label }
    .map { a -> CustomAccessibilityAction(a.label) { row.act(a); true } }

  Box(Modifier.semantics { if (actions.isNotEmpty()) customActions = actions }) {
    SwipeRow(row, spec) {
      Item(row, spec, index, count, hold)
    }
    Box(Modifier.align(Alignment.BottomEnd).padding(end = 16.dp)) {
      RowMenu(row, spec, menuOpen) { menuOpen = false }
    }
  }
}

private fun RowView.act(a: ActionSpec) = onRowAction(mapOf("key" to a.key))

@Composable
private fun Item(
  row: RowView,
  spec: RowSpec,
  index: Int,
  count: Int,
  hold: (() -> Unit)?
) {
  val scheme = MaterialTheme.colorScheme
  val shapes = ListItemDefaults.segmentedShapes(index, count)
  val colors = ListItemDefaults.segmentedColors(
    containerColor = scheme.surface,
    selectedContainerColor = scheme.surface,
    selectedContentColor = scheme.onSurface,
    selectedSupportingContentColor = scheme.onSurfaceVariant
  )
  val modifier = Modifier.fillMaxWidth()
  val lead: (@Composable () -> Unit)? = spec.lead?.let { { Lead(it) } }
  val fade = if (spec.dim) Modifier.alpha(0.55f) else Modifier
  val trail: (@Composable () -> Unit)? = when {
    spec.toggle != null -> {
      { Switch(checked = spec.toggle.on, onCheckedChange = null, enabled = spec.toggle.enabled) }
    }
    spec.value != null -> {
      { Value(spec.value, fade) }
    }
    else -> null
  }
  val under: (@Composable () -> Unit)? =
    if (spec.subtitle.isNullOrEmpty() && spec.meter == null) null else {
      { Supporting(spec) }
    }
  val title: @Composable () -> Unit = {
    Text(
      spec.title,
      modifier = fade,
      color = spec.titleColor.orElse(scheme.onSurface),
      fontWeight = if (spec.bold) FontWeight.SemiBold else FontWeight.Medium,
      maxLines = if (spec.toggle == null) 1 else 2,
      overflow = TextOverflow.Ellipsis
    )
  }
  val toggle = spec.toggle
  when {
    toggle != null -> SegmentedListItem(
      checked = toggle.on,
      onCheckedChange = { row.onRowToggle(mapOf("value" to it)) },
      enabled = toggle.enabled,
      shapes = shapes,
      colors = colors,
      modifier = modifier,
      verticalAlignment = Alignment.CenterVertically,
      leadingContent = lead,
      supportingContent = under,
      trailingContent = trail,
      content = title
    )
    spec.pressable || hold != null -> SegmentedListItem(
      onClick = { row.onRowPress(Unit) },
      onLongClick = hold,
      shapes = shapes,
      colors = colors,
      modifier = modifier,
      verticalAlignment = Alignment.CenterVertically,
      leadingContent = lead,
      supportingContent = under,
      trailingContent = trail,
      content = title
    )
    else -> SegmentedListItem(
      shapes = shapes,
      colors = colors,
      modifier = modifier,
      verticalAlignment = Alignment.CenterVertically,
      leadingContent = lead,
      supportingContent = under,
      trailingContent = trail,
      content = title
    )
  }
}

@Composable
private fun Supporting(spec: RowSpec) {
  val scheme = MaterialTheme.colorScheme
  Column(
    verticalArrangement = Arrangement.spacedBy(6.dp),
    modifier = if (spec.dim) Modifier.alpha(0.55f) else Modifier
  ) {
    spec.meter?.let { m ->
      LinearProgressIndicator(
        progress = { m.progress.coerceIn(0f, 1f) },
        color = m.color.orElse(scheme.primary),
        trackColor = scheme.surfaceContainerHighest,
        modifier = Modifier.fillMaxWidth().padding(top = 6.dp)
      )
    }
    if (!spec.subtitle.isNullOrEmpty())
      Text(
        spec.subtitle,
        color = spec.subtitleColor.orElse(scheme.onSurfaceVariant),
        maxLines = spec.subtitleLines,
        overflow = TextOverflow.Ellipsis
      )
  }
}

@Composable
private fun Value(v: ValueSpec, modifier: Modifier) {
  val scheme = MaterialTheme.colorScheme
  Column(
    modifier = modifier,
    horizontalAlignment = Alignment.End,
    verticalArrangement = Arrangement.spacedBy(4.dp)
  ) {
    if (!v.text.isNullOrEmpty())
      Text(
        v.text,
        color = v.color.orElse(scheme.onSurfaceVariant),
        style = if (v.strong) {
          MaterialTheme.typography.titleMedium.copy(
            fontWeight = FontWeight.SemiBold,
            fontFeatureSettings = "tnum"
          )
        } else {
          MaterialTheme.typography.labelMedium
        },
        maxLines = 1
      )
    if (!v.count.isNullOrEmpty())
      Badge(containerColor = scheme.primary, contentColor = scheme.onPrimary) {
        Text(v.count)
      }
    if (!v.glyphs.isNullOrEmpty())
      Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        v.glyphs.forEach { Glyph(it.toString(), 14f, scheme.onSurfaceVariant) }
      }
  }
}

@Composable
private fun RowMenu(row: RowView, spec: RowSpec, open: Boolean, close: () -> Unit) {
  if (spec.menu.isEmpty()) return
  val scheme = MaterialTheme.colorScheme
  // Destructive actions sit in a group of their own, as in Material's menus.
  val groups = spec.menu.partition { !it.destructive }.toList().filter { it.isNotEmpty() }
  DropdownMenuPopup(expanded = open, onDismissRequest = close) {
    groups.forEachIndexed { g, items ->
      DropdownMenuGroup(
        shapes = MenuDefaults.groupShape(g, groups.size),
        containerColor = scheme.surfaceContainerHigh
      ) {
        items.forEachIndexed { i, a ->
          val tint = if (a.destructive) scheme.error else scheme.onSurface
          DropdownMenuItem(
            onClick = { close(); row.act(a) },
            text = { Text(a.label, color = tint) },
            shape = MenuDefaults.itemShape(i, items.size).shape,
            leadingIcon = a.glyph?.let {
              { Glyph(it, 20f, if (a.destructive) tint else scheme.onSurfaceVariant) }
            }
          )
        }
      }
    }
  }
}

/** How far a row must slide before letting go acts. */
private val SWIPE_AT = 88.dp

/**
 * Android's list swipe (Gmail, Messages): slide the row past a point, feel
 * the tick, let go and it acts; let go sooner and nothing happens. The row
 * always springs back, since Delete still asks first
 * (`SwipeToDismissBox` leaves it gone until the list changes).
 */
@Composable
private fun SwipeRow(row: RowView, spec: RowSpec, content: @Composable () -> Unit) {
  if (spec.swipeStart == null && spec.swipeEnd == null) return content()
  val start by rememberUpdatedState(spec.swipeStart)
  val end by rememberUpdatedState(spec.swipeEnd)
  val scope = rememberCoroutineScope()
  val haptics = LocalHapticFeedback.current
  val at = with(LocalDensity.current) { SWIPE_AT.toPx() }
  val x = remember { Animatable(0f) }
  var width by remember { mutableStateOf(1f) }
  var armed by remember { mutableStateOf(false) }
  val settle = MaterialTheme.motionScheme.defaultSpatialSpec<Float>()

  Box(Modifier.onSizeChanged { width = it.width.toFloat() }) {
    val shown = if (x.value > 0) start else if (x.value < 0) end else null
    if (shown != null) {
      val open = with(LocalDensity.current) { (abs(x.value) - 4.dp.toPx()).coerceAtLeast(0f).toDp() }
      Box(
        contentAlignment = if (x.value > 0) Alignment.CenterStart else Alignment.CenterEnd,
        modifier = Modifier.matchParentSize()
      ) {
        Box(
          contentAlignment = Alignment.Center,
          modifier = Modifier
            .fillMaxHeight()
            .width(open)
            .clip(CircleShape)
            .background(shown.background.orElse(MaterialTheme.colorScheme.primary))
        ) {
          if (abs(x.value) > at / 3)
            Glyph(
              shown.glyph.orEmpty(),
              if (armed) 28f else 22f,
              shown.tint.orElse(MaterialTheme.colorScheme.onPrimary)
            )
        }
      }
    }
    Box(
      Modifier
        .offset { IntOffset(x.value.roundToInt(), 0) }
        .draggable(
          orientation = Orientation.Horizontal,
          state = rememberDraggableState { d ->
            val min = if (end == null) 0f else -width
            val max = if (start == null) 0f else width
            // Past the point the row resists, so it never leaves the finger's reach.
            val step = if (abs(x.value) > at) d * 0.45f else d
            val next = (x.value + step).coerceIn(min, max)
            val now = abs(next) > at
            if (now != armed) {
              armed = now
              haptics.performHapticFeedback(HapticFeedbackType.GestureThresholdActivate)
            }
            scope.launch { x.snapTo(next) }
          },
          onDragStopped = {
            val act = if (!armed) null else if (x.value > 0) start else end
            armed = false
            act?.let(row::act)
            x.animateTo(0f, settle)
          }
        )
    ) { content() }
  }
}
