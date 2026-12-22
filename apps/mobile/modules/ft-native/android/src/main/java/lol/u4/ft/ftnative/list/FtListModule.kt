package lol.u4.ft.ftnative.list

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Material 3 list rows drawn by Compose (ListHostView.kt, RowItem.kt).
 * JS: `FtList` (src/list.ts), used by components/native/rows.android.tsx. */
class FtListModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FtList")

    View(ListHostView::class) {
      Prop("palette") { view: ListHostView, palette: ListPalette ->
        view.palette.value = palette
      }
    }

    View(RowView::class) {
      Events("onRowPress", "onRowLongPress", "onRowToggle", "onRowAction")
      Prop("spec") { view: RowView, spec: RowSpec -> view.spec.value = spec }
    }
  }
}
