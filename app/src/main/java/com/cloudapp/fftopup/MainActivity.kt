package com.cloudapp.fftopup

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.RecyclerView
import androidx.viewpager2.widget.ViewPager2
import com.google.firebase.auth.FirebaseAuth

class MainActivity : BaseActivity() {
    private var isAdmin = false
    private val packages = mutableListOf<Pkg>()
    private lateinit var adapter: PackageAdapter
    private val bannerAdapter = BannerAdapter()
    private val handler = Handler(Looper.getMainLooper())
    private var lastNotice: String? = null
    private lateinit var etUid: EditText

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val user = FirebaseAuth.getInstance().currentUser
        if (user == null) {
            startActivity(Intent(this, LoginActivity::class.java)); finish(); return
        }
        setContentView(R.layout.activity_main)
        etUid = findViewById(R.id.etUid)
        val pager = findViewById<ViewPager2>(R.id.pager)
        val rv = findViewById<RecyclerView>(R.id.rvPackages)
        val tvEmpty = findViewById<TextView>(R.id.tvEmpty)
        val tvMaint = findViewById<TextView>(R.id.tvMaintenance)
        val tvPlayer = findViewById<TextView>(R.id.tvPlayer)

        adapter = PackageAdapter(packages, { onPackage(it) })
        rv.layoutManager = GridLayoutManager(this, 2)
        rv.adapter = adapter
        pager.adapter = bannerAdapter

        val auto = object : Runnable {
            override fun run() {
                val n = bannerAdapter.itemCount
                if (n > 1) pager.currentItem = (pager.currentItem + 1) % n
                handler.postDelayed(this, 3500)
            }
        }
        handler.postDelayed(auto, 3500)

        findViewById<Button>(R.id.btnCheck).setOnClickListener {
            val uid = etUid.text.toString().trim()
            if (!validUid(uid)) { etUid.error = "Enter a valid UID"; return@setOnClickListener }
            UidChecker.check(uid) { name ->
                tvPlayer.visibility = View.VISIBLE
                tvPlayer.text = if (name != null) "Player: $name" else "Name check is not connected yet. Please double-check your UID."
            }
        }

        listen(Fb.ref("users/${user.uid}/role")) { snap ->
            isAdmin = snap.getValue(String::class.java) == "admin"
            invalidateOptionsMenu()
        }

        listen(Fb.ref("packages")) { snap ->
            val list = snap.children.mapNotNull { c ->
                c.getValue(Pkg::class.java)?.also { it.id = c.key ?: "" }
            }.sortedBy { it.sort }
            packages.clear()
            packages.addAll(list)
            adapter.notifyDataSetChanged()
            tvEmpty.visibility = if (list.isEmpty()) View.VISIBLE else View.GONE
            tvEmpty.text = "No packages available right now."
        }

        listen(Fb.ref("settings")) { snap ->
            val maint = snap.child("maintenance").getValue(Boolean::class.java) == true
            tvMaint.visibility = if (maint) View.VISIBLE else View.GONE
            tvMaint.text = snap.child("maintenanceMessage").getValue(String::class.java)
                ?.takeIf { it.isNotBlank() } ?: "The app is under maintenance. Please try again later."

            val banners = snap.child("banners").children
                .mapNotNull { it.getValue(String::class.java) }
                .filter { it.isNotBlank() }
            bannerAdapter.submit(banners)
            pager.visibility = if (banners.isEmpty()) View.GONE else View.VISIBLE

            val notice = snap.child("notice")
            val enabled = notice.child("enabled").getValue(Boolean::class.java) == true
            val title = notice.child("title").getValue(String::class.java) ?: "Notice"
            val msg = notice.child("message").getValue(String::class.java) ?: ""
            if (enabled && msg.isNotBlank() && msg != lastNotice && !maint) {
                lastNotice = msg
                AlertDialog.Builder(this).setTitle(title).setMessage(msg)
                    .setPositiveButton("OK", null).show()
            }
        }
    }

    private fun validUid(uid: String) = uid.length in 6..15 && uid.all { it.isDigit() }

    private fun onPackage(p: Pkg) {
        val uid = etUid.text.toString().trim()
        if (!validUid(uid)) {
            etUid.error = "Enter your Free Fire UID first"
            etUid.requestFocus()
            return
        }
        if (!p.inStock) { toast("This package is out of stock"); return }
        startActivity(Intent(this, CheckoutActivity::class.java)
            .putExtra("pkgId", p.id)
            .putExtra("pkgName", p.name)
            .putExtra("price", p.price)
            .putExtra("ffUid", uid))
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.main, menu)
        return true
    }

    override fun onPrepareOptionsMenu(menu: Menu): Boolean {
        menu.findItem(R.id.menu_admin)?.isVisible = isAdmin
        return super.onPrepareOptionsMenu(menu)
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        when (item.itemId) {
            R.id.menu_orders -> startActivity(Intent(this, OrdersActivity::class.java))
            R.id.menu_admin -> startActivity(Intent(this, AdminActivity::class.java))
            R.id.menu_logout -> {
                FirebaseAuth.getInstance().signOut()
                startActivity(Intent(this, LoginActivity::class.java))
                finish()
            }
            else -> return super.onOptionsItemSelected(item)
        }
        return true
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        super.onDestroy()
    }
}
