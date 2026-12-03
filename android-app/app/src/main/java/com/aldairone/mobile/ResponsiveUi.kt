package com.aldairone.mobile

import android.content.Context
import android.content.res.Configuration
import android.util.TypedValue
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * Utilitários de interface responsiva da ALDAIR ONE.
 *
 * Centraliza dimensões, espaçamentos e largura de conteúdo
 * para telemóveis e tablets.
 */
object ResponsiveUi {

    fun dp(context: Context, value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            context.resources.displayMetrics
        ).toInt()
    }

    fun sp(context: Context, value: Float): Float {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_SP,
            value,
            context.resources.displayMetrics
        ) / context.resources.displayMetrics.scaledDensity
    }

    fun screenWidthDp(context: Context): Int {
        return context.resources.configuration.screenWidthDp
    }

    fun isTablet(context: Context): Boolean {
        return screenWidthDp(context) >= 600
    }

    fun isLandscape(context: Context): Boolean {
        return context.resources.configuration.orientation ==
            Configuration.ORIENTATION_LANDSCAPE
    }

    fun horizontalPadding(context: Context): Int {
        val width = screenWidthDp(context)

        return when {
            width < 360 -> dp(context, 16)
            width < 600 -> dp(context, 20)
            else -> dp(context, 28)
        }
    }

    fun contentMaxWidth(context: Context): Int {
        return dp(context, 720)
    }

    fun createScrollContainer(
        context: Context,
        content: View
    ): ScrollView {

        val scrollView = ScrollView(context).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )

            isFillViewport = true
            clipToPadding = false
            isVerticalScrollBarEnabled = false
            overScrollMode = View.OVER_SCROLL_NEVER
        }

        val frame = FrameLayout(context)

        val contentWidth =
            if (screenWidthDp(context) >= 760) {
                contentMaxWidth(context)
            } else {
                ViewGroup.LayoutParams.MATCH_PARENT
            }

        val contentParams = FrameLayout.LayoutParams(
            contentWidth,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply {
            gravity = android.view.Gravity.TOP or
                android.view.Gravity.CENTER_HORIZONTAL
        }

        frame.addView(content, contentParams)
        scrollView.addView(frame)

        return scrollView
    }

    fun applyContentSpacing(
        context: Context,
        layout: LinearLayout
    ) {
        val horizontal = horizontalPadding(context)

        layout.setPadding(
            horizontal,
            dp(context, 20),
            horizontal,
            dp(context, 28)
        )
    }

    fun applyCardSpacing(
        context: Context,
        layout: LinearLayout
    ) {
        layout.setPadding(
            dp(context, 18),
            dp(context, 16),
            dp(context, 18),
            dp(context, 16)
        )
    }

    fun applyButtonSize(
        context: Context,
        button: TextView
    ) {
        button.minHeight = dp(context, 52)
        button.minimumHeight = dp(context, 52)
        button.minWidth = 0

        button.setPadding(
            dp(context, 16),
            dp(context, 10),
            dp(context, 16),
            dp(context, 10)
        )

        button.gravity = android.view.Gravity.CENTER
    }
}
