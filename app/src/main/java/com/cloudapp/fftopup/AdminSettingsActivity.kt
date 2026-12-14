package com.cloudapp.fftopup

import android.os.Bundle
import android.widget.LinearLayout
import android.widget.ScrollView
import com.google.android.material.button.MaterialButton
import com.google.firebase.database.DataSnapshot
import com.google.firebase.database.DatabaseError
import com.google.firebase.database.ValueEventListener

class AdminSettingsActivity : BaseActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(8), dp(16), dp(32))
        }
        setContentView(ScrollView(this).apply { addView(form) })

        addHeader(form, "Maintenance mode")
        val maint = addSwitch(form, "App under maintenance")
        val maintMsg = addField(form, "Maintenance message", "multi")

        addHeader(form, "Notice / Pop-up")
        val noticeOn = addSwitch(form, "Show pop-up notice")
        val noticeTitle = addField(form, "Notice title")
        val noticeMsg = addField(form, "Notice message", "multi")

        addHeader(form, "Banner slider")
        val banners = addField(form, "Banner image URLs (one per line)", "multi")

        val methods = listOf("bkash" to "bKash", "nagad" to "Nagad", "rocket" to "Rocket")
        val payFields = methods.associate { (key, label) ->
            addHeader(form, label)
            key to Triple(
                addSwitch(form, "Enable $label"),
                addField(form, "$label number", "phone"),
                addField(form, "$label instructions", "multi")
            )
        }

        val save = MaterialButton(this).apply { text = "Save & publish to all users" }
        form.addView(save, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(24) })

        Fb.ref("settings").addListenerForSingleValueEvent(object : ValueEventListener {
            override fun onDataChange(s: DataSnapshot) {
                maint.isChecked = s.child("maintenance").getValue(Boolean::class.java) == true
                maintMsg.setText(s.child("maintenanceMessage").getValue(String::class.java) ?: "")
                noticeOn.isChecked = s.child("notice/enabled").getValue(Boolean::class.java) == true
                noticeTitle.setText(s.child("notice/title").getValue(String::class.java) ?: "")
                noticeMsg.setText(s.child("notice/message").getValue(String::class.java) ?: "")
                banners.setText(s.child("banners").children
                    .mapNotNull { it.getValue(String::class.java) }.joinToString("\n"))
                payFields.forEach { (key, f) ->
                    val node = s.child("payment").child(key)
                    f.first.isChecked = node.child("enabled").getValue(Boolean::class.java) != false
                    f.second.setText(node.child("number").getValue(String::class.java) ?: "")
                    f.third.setText(node.child("instructions").getValue(String::class.java) ?: "")
                }
            }
            override fun onCancelled(error: DatabaseError) { toast(error.message) }
        })

        save.setOnClickListener {
            val updates = HashMap<String, Any>()
            updates["maintenance"] = maint.isChecked
            updates["maintenanceMessage"] = maintMsg.text.toString().trim()
            updates["notice/enabled"] = noticeOn.isChecked
            updates["notice/title"] = noticeTitle.text.toString().trim()
            updates["notice/message"] = noticeMsg.text.toString().trim()
            updates["banners"] = banners.text.toString().lines().map { it.trim() }.filter { it.isNotEmpty() }
            payFields.forEach { (key, f) ->
                updates["payment/$key/enabled"] = f.first.isChecked
                updates["payment/$key/number"] = f.second.text.toString().trim()
                updates["payment/$key/instructions"] = f.third.text.toString().trim()
            }
            save.isEnabled = false
            Fb.ref("settings").updateChildren(updates)
                .addOnSuccessListener { toast("Saved. All users see the changes now."); save.isEnabled = true }
                .addOnFailureListener { toast(it.message ?: "Failed"); save.isEnabled = true }
        }
    }

    override fun onSupportNavigateUp(): Boolean { finish(); return true }
}
