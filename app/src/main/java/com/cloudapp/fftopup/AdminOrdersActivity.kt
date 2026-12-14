package com.cloudapp.fftopup

import android.os.Bundle
import android.view.View
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView

class AdminOrdersActivity : BaseActivity() {
    private val orders = mutableListOf<Order>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_list)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        val rv = findViewById<RecyclerView>(R.id.rv)
        val empty = findViewById<TextView>(R.id.tvEmpty)
        empty.text = "No orders yet"
        val adapter = OrderAdapter(orders, admin = true) { changeStatus(it) }
        rv.layoutManager = LinearLayoutManager(this)
        rv.adapter = adapter

        listen(Fb.ref("orders").orderByChild("createdAt").limitToLast(300)) { snap ->
            val list = snap.children.mapNotNull { c ->
                c.getValue(Order::class.java)?.also { it.id = c.key ?: "" }
            }.sortedWith(compareBy<Order> { it.status != "pending" }.thenByDescending { it.createdAt })
            orders.clear()
            orders.addAll(list)
            adapter.notifyDataSetChanged()
            empty.visibility = if (list.isEmpty()) View.VISIBLE else View.GONE
        }
    }

    private fun changeStatus(o: Order) {
        val labels = arrayOf("Pending", "Completed", "Cancelled")
        AlertDialog.Builder(this)
            .setTitle("UID ${o.ffUid} • ${o.packageName}")
            .setItems(labels) { _, which ->
                Fb.ref("orders/${o.id}/status").setValue(labels[which].lowercase())
                    .addOnSuccessListener { toast("Status updated") }
                    .addOnFailureListener { toast(it.message ?: "Failed") }
            }
            .setNegativeButton("Close", null)
            .show()
    }

    override fun onSupportNavigateUp(): Boolean { finish(); return true }
}
