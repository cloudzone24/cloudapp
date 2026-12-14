package com.cloudapp.fftopup

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Typeface
import android.text.InputType
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import com.google.android.material.switchmaterial.SwitchMaterial
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import com.google.firebase.FirebaseApp
import com.google.firebase.database.DatabaseReference
import com.google.firebase.database.FirebaseDatabase
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object Fb {
    fun configured(ctx: Context): Boolean = FirebaseApp.getApps(ctx).isNotEmpty()
    fun ref(path: String): DatabaseReference = FirebaseDatabase.getInstance().getReference(path)
}

fun money(d: Double): String =
    if (d % 1.0 == 0.0) "৳" + d.toLong().toString() else "৳" + String.format(Locale.US, "%.2f", d)

fun formatDate(ms: Long): String =
    if (ms <= 0) "" else SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.getDefault()).format(Date(ms))

fun Context.toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()

fun Context.copyText(text: String) {
    val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    cm.setPrimaryClip(ClipData.newPlainText("text", text))
    toast("Copied: $text")
}

fun Context.dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

private fun Context.lp(): LinearLayout.LayoutParams =
    LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        .apply { topMargin = dp(8) }

fun Context.addField(parent: LinearLayout, hint: String, kind: String = "text"): TextInputEditText {
    val til = TextInputLayout(this)
    til.hint = hint
    val et = TextInputEditText(til.context)
    et.inputType = when (kind) {
        "number" -> InputType.TYPE_CLASS_NUMBER
        "decimal" -> InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL
        "multi" -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
        "phone" -> InputType.TYPE_CLASS_PHONE
        else -> InputType.TYPE_CLASS_TEXT
    }
    if (kind == "multi") et.minLines = 2
    til.addView(et)
    parent.addView(til, lp())
    return et
}

fun Context.addSwitch(parent: LinearLayout, label: String): SwitchMaterial {
    val s = SwitchMaterial(this)
    s.text = label
    parent.addView(s, lp())
    return s
}

fun Context.addCheck(parent: LinearLayout, label: String): CheckBox {
    val c = CheckBox(this)
    c.text = label
    parent.addView(c, lp())
    return c
}

fun Context.addHeader(parent: LinearLayout, text: String) {
    val t = TextView(this)
    t.text = text
    t.textSize = 18f
    t.setTypeface(t.typeface, Typeface.BOLD)
    parent.addView(t, lp().apply { topMargin = dp(20) })
}

/**
 * Placeholder for a Free Fire UID name-check API.
 * Replace the body with a real HTTP call when you have an API, and call onResult(playerName).
 */
object UidChecker {
    fun check(uid: String, onResult: (String?) -> Unit) {
        onResult(null)
    }
}
