package com.cloudapp.fftopup

import android.content.Intent
import android.os.Bundle
import android.widget.Button
import android.widget.EditText
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.TextView
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.database.DataSnapshot
import com.google.firebase.database.ServerValue

class CheckoutActivity : BaseActivity() {
    private var payment: DataSnapshot? = null
    private var method: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_checkout)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)

        val pkgId = intent.getStringExtra("pkgId") ?: ""
        val pkgName = intent.getStringExtra("pkgName") ?: ""
        val price = intent.getDoubleExtra("price", 0.0)
        val ffUid = intent.getStringExtra("ffUid") ?: ""

        findViewById<TextView>(R.id.tvSummary).text =
            "Package: $pkgName\nPrice: ${money(price)}\nFree Fire UID: $ffUid"

        val rg = findViewById<RadioGroup>(R.id.rgMethod)
        val buttons = mapOf(
            "bkash" to findViewById<RadioButton>(R.id.rbBkash),
            "nagad" to findViewById<RadioButton>(R.id.rbNagad),
            "rocket" to findViewById<RadioButton>(R.id.rbRocket)
        )
        val tvNumber = findViewById<TextView>(R.id.tvPayNumber)
        val tvInst = findViewById<TextView>(R.id.tvInstructions)

        fun refresh() {
            val m = method
            val node = if (m != null) payment?.child(m) else null
            if (node == null) {
                tvNumber.text = "Select a method"
                tvInst.text = ""
                return
            }
            tvNumber.text = node.child("number").getValue(String::class.java) ?: "-"
            tvInst.text = (node.child("instructions").getValue(String::class.java) ?: "") +
                "\n\nSend exactly ${money(price)} (Send Money) and enter your number and TrxID below."
        }

        rg.setOnCheckedChangeListener { _, id ->
            method = buttons.entries.firstOrNull { it.value.id == id }?.key
            refresh()
        }

        listen(Fb.ref("settings/payment")) { snap ->
            payment = snap
            buttons.forEach { (key, rb) ->
                val enabled = snap.child(key).child("enabled").getValue(Boolean::class.java) != false &&
                    !snap.child(key).child("number").getValue(String::class.java).isNullOrBlank()
                rb.isEnabled = enabled
                if (!enabled && rb.isChecked) rg.clearCheck()
            }
            refresh()
        }

        findViewById<Button>(R.id.btnCopyNumber).setOnClickListener {
            val n = tvNumber.text.toString()
            if (method != null && n.isNotBlank() && n != "-") copyText(n)
        }

        val etSender = findViewById<EditText>(R.id.etSender)
        val etTrx = findViewById<EditText>(R.id.etTrx)
        val btn = findViewById<Button>(R.id.btnSubmit)
        btn.setOnClickListener {
            val m = method ?: run { toast("Select a payment method"); return@setOnClickListener }
            val sender = etSender.text.toString().trim()
            val trx = etTrx.text.toString().trim().uppercase()
            if (sender.length < 11) { etSender.error = "Enter your 11-digit number"; return@setOnClickListener }
            if (trx.length < 6) { etTrx.error = "Enter a valid TrxID"; return@setOnClickListener }
            val user = FirebaseAuth.getInstance().currentUser ?: return@setOnClickListener
            btn.isEnabled = false
            val ref = Fb.ref("orders").push()
            val order = mapOf(
                "userId" to user.uid,
                "userEmail" to (user.email ?: ""),
                "ffUid" to ffUid,
                "packageId" to pkgId,
                "packageName" to pkgName,
                "price" to price,
                "method" to m,
                "senderNumber" to sender,
                "trxId" to trx,
                "status" to "pending",
                "createdAt" to ServerValue.TIMESTAMP
            )
            ref.setValue(order)
                .addOnSuccessListener {
                    toast("Order submitted! We will process it soon.")
                    startActivity(Intent(this, OrdersActivity::class.java))
                    finish()
                }
                .addOnFailureListener {
                    btn.isEnabled = true
                    toast(it.message ?: "Failed to submit order")
                }
        }
    }

    override fun onSupportNavigateUp(): Boolean { finish(); return true }
}
