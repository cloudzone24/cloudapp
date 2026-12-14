package com.cloudapp.fftopup

data class Pkg(
    var id: String = "",
    var name: String = "",
    var diamonds: Int = 0,
    var price: Double = 0.0,
    var oldPrice: Double = 0.0,
    var badge: String = "",
    var hot: Boolean = false,
    var inStock: Boolean = true,
    var sort: Int = 0
)

data class Order(
    var id: String = "",
    var userId: String = "",
    var userEmail: String = "",
    var ffUid: String = "",
    var packageId: String = "",
    var packageName: String = "",
    var price: Double = 0.0,
    var method: String = "",
    var senderNumber: String = "",
    var trxId: String = "",
    var status: String = "pending",
    var createdAt: Long = 0L
)
