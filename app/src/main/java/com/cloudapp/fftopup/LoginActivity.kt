package com.cloudapp.fftopup

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.google.firebase.auth.FirebaseAuth

class LoginActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_login)
        val status = findViewById<TextView>(R.id.tvStatus)
        val progress = findViewById<ProgressBar>(R.id.progress)
        if (!Fb.configured(this)) {
            status.text = getString(R.string.firebase_missing)
            return
        }
        val auth = FirebaseAuth.getInstance()
        if (auth.currentUser != null) {
            goMain(); return
        }
        val email = findViewById<EditText>(R.id.etEmail)
        val pass = findViewById<EditText>(R.id.etPassword)

        fun read(): Pair<String, String>? {
            val e = email.text.toString().trim()
            val p = pass.text.toString()
            if (e.isEmpty() || p.length < 6) {
                status.text = "Enter a valid email and a password of at least 6 characters."
                return null
            }
            status.text = ""
            progress.visibility = View.VISIBLE
            return e to p
        }

        findViewById<Button>(R.id.btnLogin).setOnClickListener {
            val (e, p) = read() ?: return@setOnClickListener
            auth.signInWithEmailAndPassword(e, p)
                .addOnSuccessListener { goMain() }
                .addOnFailureListener {
                    progress.visibility = View.GONE
                    status.text = it.message
                }
        }
        findViewById<Button>(R.id.btnSignup).setOnClickListener {
            val (e, p) = read() ?: return@setOnClickListener
            auth.createUserWithEmailAndPassword(e, p)
                .addOnSuccessListener { r ->
                    val uid = r.user?.uid ?: return@addOnSuccessListener
                    Fb.ref("users/$uid").setValue(mapOf("email" to e, "role" to "user"))
                        .addOnCompleteListener { goMain() }
                }
                .addOnFailureListener {
                    progress.visibility = View.GONE
                    status.text = it.message
                }
        }
    }

    private fun goMain() {
        startActivity(Intent(this, MainActivity::class.java))
        finish()
    }
}
