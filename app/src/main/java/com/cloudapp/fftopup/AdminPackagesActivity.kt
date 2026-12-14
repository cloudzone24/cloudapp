package com.cloudapp.fftopup

import android.os.Bundle
import android.view.View
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.floatingactionbutton.FloatingActionButton

class AdminPackagesActivity : BaseActivity() {
    private val packages = mutableListOf<Pkg>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_list)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        val rv = findViewById<RecyclerView>(R.id.rv)
        val empty = findViewById<TextView>(R.id.tvEmpty)
        empty.text = "No packages. Tap + to add one."
        val fab = findViewById<FloatingActionButton>(R.id.fab)
        fab.visibility = View.VISIBLE
        fab.setOnClickListener { edit(null) }

        val adapter = PackageAdapter(packages, { edit(it) }, { confirmDelete(it) })
        rv.layoutManager = GridLayoutManager(this, 2)
        rv.adapter = adapter
        toast("Tap to edit, long-press to delete")

        listen(Fb.ref("packages")) { snap ->
            val list = snap.children.mapNotNull { c ->
                c.getValue(Pkg::class.java)?.also { it.id = c.key ?: "" }
            }.sortedBy { it.sort }
            packages.clear()
            packages.addAll(list)
            adapter.notifyDataSetChanged()
            empty.visibility = if (list.isEmpty()) View.VISIBLE else View.GONE
        }
    }

    private fun edit(p: Pkg?) {
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(8), dp(20), dp(8))
        }
        val name = addField(form, "Name (e.g. 115 Diamonds / Weekly Membership)")
        val diamonds = addField(form, "Diamonds (0 for memberships)", "number")
        val price = addField(form, "Price (৳)", "decimal")
        val oldPrice = addField(form, "Old price for discount (optional)", "decimal")
        val badge = addField(form, "Badge text (e.g. Flash Sale)")
        val sort = addField(form, "Sort order (smaller shows first)", "number")
        val hot = addCheck(form, "Hot offer")
        val stock = addCheck(form, "In stock")
        if (p != null) {
            name.setText(p.name)
            diamonds.setText(p.diamonds.toString())
            price.setText(p.price.toString())
            if (p.oldPrice > 0) oldPrice.setText(p.oldPrice.toString())
            badge.setText(p.badge)
            sort.setText(p.sort.toString())
            hot.isChecked = p.hot
            stock.isChecked = p.inStock
        } else {
            stock.isChecked = true
            sort.setText(packages.size.toString())
        }
        val b = AlertDialog.Builder(this)
            .setTitle(if (p == null) "Add package" else "Edit package")
            .setView(ScrollView(this).apply { addView(form) })
            .setPositiveButton("Save") { _, _ ->
                val n = name.text.toString().trim()
                val pr = price.text.toString().toDoubleOrNull()
                if (n.isEmpty() || pr == null) { toast("Name and price are required"); return@setPositiveButton }
                val data = mapOf(
                    "name" to n,
                    "diamonds" to (diamonds.text.toString().toIntOrNull() ?: 0),
                    "price" to pr,
                    "oldPrice" to (oldPrice.text.toString().toDoubleOrNull() ?: 0.0),
                    "badge" to badge.text.toString().trim(),
                    "hot" to hot.isChecked,
                    "inStock" to stock.isChecked,
                    "sort" to (sort.text.toString().toIntOrNull() ?: 0)
                )
                val ref = if (p == null) Fb.ref("packages").push() else Fb.ref("packages/${p.id}")
                ref.setValue(data)
                    .addOnSuccessListener { toast("Saved") }
                    .addOnFailureListener { toast(it.message ?: "Failed") }
            }
            .setNegativeButton("Cancel", null)
        if (p != null) b.setNeutralButton("Delete") { _, _ -> confirmDelete(p) }
        b.show()
    }

    private fun confirmDelete(p: Pkg) {
        AlertDialog.Builder(this)
            .setTitle("Delete ${p.name}?")
            .setPositiveButton("Delete") { _, _ -> Fb.ref("packages/${p.id}").removeValue() }
            .setNegativeButton("Cancel", null)
            .show()
    }

    override fun onSupportNavigateUp(): Boolean { finish(); return true }
}
