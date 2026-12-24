/**
 * Spread on every SwiftUI `Host` that sits inside a screen's content. iOS
 * insets a hosted view to keep it clear of the bars, so a control scrolling
 * under the nav bar was pushed down inside its own frame: buttons stuck below
 * the bar and the rows after them slid over the top.
 */
export const IN_SCROLL = { ignoreSafeArea: "all" } as const;
