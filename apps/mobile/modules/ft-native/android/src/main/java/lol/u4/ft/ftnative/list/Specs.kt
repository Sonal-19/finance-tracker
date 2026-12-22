package lol.u4.ft.ftnative.list

import android.graphics.Color
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** The app palette (`useColors()`), mapped to Material roles in ListHostView. */
data class ListPalette(
  @Field val dark: Boolean = false,
  @Field val card: Color? = null,
  @Field val surface: Color? = null,
  @Field val foreground: Color? = null,
  @Field val muted: Color? = null,
  @Field val primary: Color? = null,
  @Field val onPrimary: Color? = null,
  @Field val accent: Color? = null,
  @Field val accentText: Color? = null,
  @Field val destructive: Color? = null
) : Record

/** What a row draws. Kept in step with `RowSpec` in src/list.ts. */
data class RowSpec(
  @Field val title: String = "",
  @Field val titleColor: Color? = null,
  @Field val bold: Boolean = false,
  @Field val subtitle: String? = null,
  @Field val subtitleColor: Color? = null,
  @Field val subtitleLines: Int = 2,
  @Field val lead: LeadSpec? = null,
  @Field val value: ValueSpec? = null,
  @Field val toggle: ToggleSpec? = null,
  @Field val meter: MeterSpec? = null,
  @Field val dim: Boolean = false,
  @Field val pressable: Boolean = false,
  @Field val holdable: Boolean = false,
  @Field val menu: List<ActionSpec> = emptyList(),
  @Field val swipeStart: ActionSpec? = null,
  @Field val swipeEnd: ActionSpec? = null
) : Record

/** The circle at the start: a symbol, initials / an emoji, or a photo. */
data class LeadSpec(
  @Field val glyph: String? = null,
  @Field val filled: Boolean = true,
  @Field val text: String? = null,
  @Field val textScale: Float = 0.4f,
  @Field val photo: String? = null,
  @Field val photoHeaders: Map<String, String> = emptyMap(),
  @Field val background: Color? = null,
  @Field val tint: Color? = null,
  @Field val size: Float = 40f,
  /** A small symbol on the circle's corner (shared, paused). */
  @Field val mark: String? = null,
  /** A dot on the corner (online). */
  @Field val dot: Color? = null
) : Record

/** Text at the end, with small symbols, a caption or a count under it. */
data class ValueSpec(
  @Field val text: String? = null,
  @Field val color: Color? = null,
  @Field val strong: Boolean = true,
  @Field val glyphs: String? = null,
  @Field val count: String? = null
) : Record

data class ToggleSpec(
  @Field val on: Boolean = false,
  @Field val enabled: Boolean = true
) : Record

data class MeterSpec(
  @Field val progress: Float = 0f,
  @Field val color: Color? = null
) : Record

/** A menu item or a swipe. `key` comes back in `onRowAction`. */
data class ActionSpec(
  @Field val key: String = "",
  @Field val label: String = "",
  @Field val glyph: String? = null,
  @Field val destructive: Boolean = false,
  @Field val background: Color? = null,
  @Field val tint: Color? = null
) : Record
