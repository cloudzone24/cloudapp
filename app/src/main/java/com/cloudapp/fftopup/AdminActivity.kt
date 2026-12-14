package com.cloudapp.fftopup

import android.content.Intent
import android.os.Bundle
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.google.android.material.button.MaterialButton
import com.google.firebase.auth.FirebaseAuth

class AdminActivity : BaseActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(16))
        }
        setContentView(ScrollView(this).apply { addView(root) })

        val stats = TextView(this).apply { textSize = 16f }
        root.addView(stats)

        fun btn(label: String, target: Class<*>) {
            val b = MaterialButton(this)
            b.text = label
            b.setOnClickListener { startActivity(Intent(this, target)) }
            root.addView(b, LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(12) })
        }
        btn("Orders", AdminOrdersActivity::class.java)
        btn("Diamond Packages & Offers", AdminPackagesActivity::class.java)
        btn("Payment numbers, Banners, Notice, Maintenance", AdminSettingsActivity::class.java)

        val uid = FirebaseAuth.getInstance().currentUser?.uid ?: run { finish(); return }
        listen(Fb.ref("users/$uid/role")) { snap ->
            if (snap.getValue(String::class.java) != "admin") {
                toast("Admin access only")
                finish()
            }
        }
        listen(Fb.ref("orders").orderByChild("status").equalTo("pending")) { snap ->
            stats.text = "Pending orders: ${snap.childrenCount}"
        }
    }

    override fun onSupportNavigateUp(): Boolean { finish(); return true }
}
