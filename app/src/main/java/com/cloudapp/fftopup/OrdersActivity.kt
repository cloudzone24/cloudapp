package com.cloudapp.fftopup

import android.os.Bundle
import android.view.View
import android.widget.TextView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.firebase.auth.FirebaseAuth

class OrdersActivity : BaseActivity() {
    private val orders = mutableListOf<Order>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_list)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        val uid = FirebaseAuth.getInstance().currentUser?.uid ?: run { finish(); return }
        val rv = findViewById<RecyclerView>(R.id.rv)
        val empty = findViewById<TextView>(R.id.tvEmpty)
        empty.text = "You have no orders yet"
        val adapter = OrderAdapter(orders, admin = false)
        rv.layoutManager = LinearLayoutManager(this)
        rv.adapter = adapter

        listen(Fb.ref("orders").orderByChild("userId").equalTo(uid)) { snap ->
            val list = snap.children.mapNotNull { c ->
                c.getValue(Order::class.java)?.also { it.id = c.key ?: "" }
            }.sortedByDescending { it.createdAt }
            orders.clear()
            orders.addAll(list)
            adapter.notifyDataSetChanged()
            empty.visibility = if (list.isEmpty()) View.VISIBLE else View.GONE
        }
    }

    override fun onSupportNavigateUp(): Boolean { finish(); return true }
}
