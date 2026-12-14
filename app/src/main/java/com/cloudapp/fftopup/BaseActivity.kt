package com.cloudapp.fftopup

import androidx.appcompat.app.AppCompatActivity
import com.google.firebase.database.DataSnapshot
import com.google.firebase.database.DatabaseError
import com.google.firebase.database.Query
import com.google.firebase.database.ValueEventListener

open class BaseActivity : AppCompatActivity() {
    private val subs = mutableListOf<Pair<Query, ValueEventListener>>()

    fun listen(q: Query, onData: (DataSnapshot) -> Unit) {
        val l = object : ValueEventListener {
            override fun onDataChange(snapshot: DataSnapshot) {
                onData(snapshot)
            }
            override fun onCancelled(error: DatabaseError) {
                toast(error.message)
            }
        }
        q.addValueEventListener(l)
        subs.add(q to l)
    }

    override fun onDestroy() {
        subs.forEach { (q, l) -> q.removeEventListener(l) }
        subs.clear()
        super.onDestroy()
    }
}
