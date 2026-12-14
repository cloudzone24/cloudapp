package com.cloudapp.fftopup

import android.graphics.Paint
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.ImageView
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView
import com.bumptech.glide.Glide

class PackageAdapter(
    private val items: List<Pkg>,
    private val onClick: (Pkg) -> Unit,
    private val onLongClick: ((Pkg) -> Unit)? = null
) : RecyclerView.Adapter<PackageAdapter.VH>() {

    class VH(v: View) : RecyclerView.ViewHolder(v) {
        val badge: TextView = v.findViewById(R.id.tvBadge)
        val diamonds: TextView = v.findViewById(R.id.tvDiamonds)
        val name: TextView = v.findViewById(R.id.tvName)
        val price: TextView = v.findViewById(R.id.tvPrice)
        val oldPrice: TextView = v.findViewById(R.id.tvOldPrice)
        val stock: TextView = v.findViewById(R.id.tvStock)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH =
        VH(LayoutInflater.from(parent.context).inflate(R.layout.item_package, parent, false))

    override fun getItemCount(): Int = items.size

    override fun onBindViewHolder(h: VH, position: Int) {
        val p = items[position]
        h.diamonds.text = if (p.diamonds > 0) "\uD83D\uDC8E ${p.diamonds}" else p.name
        h.name.text = if (p.diamonds > 0) p.name else ""
        h.price.text = money(p.price)
        if (p.oldPrice > p.price) {
            h.oldPrice.visibility = View.VISIBLE
            h.oldPrice.text = money(p.oldPrice)
            h.oldPrice.paintFlags = h.oldPrice.paintFlags or Paint.STRIKE_THRU_TEXT_FLAG
        } else {
            h.oldPrice.visibility = View.GONE
        }
        val badgeText = when {
            p.badge.isNotBlank() -> p.badge
            p.hot -> "\uD83D\uDD25 HOT"
            p.oldPrice > p.price && p.oldPrice > 0 ->
                "-" + (((p.oldPrice - p.price) / p.oldPrice) * 100).toInt() + "%"
            else -> ""
        }
        h.badge.text = badgeText
        h.badge.visibility = if (badgeText.isEmpty()) View.GONE else View.VISIBLE
        h.stock.visibility = if (p.inStock) View.GONE else View.VISIBLE
        h.itemView.alpha = if (p.inStock) 1f else 0.5f
        h.itemView.setOnClickListener { onClick(p) }
        h.itemView.setOnLongClickListener { onLongClick?.invoke(p); onLongClick != null }
    }
}

class BannerAdapter : RecyclerView.Adapter<BannerAdapter.VH>() {
    private var urls: List<String> = emptyList()

    fun submit(list: List<String>) {
        urls = list
        notifyDataSetChanged()
    }

    class VH(val img: ImageView) : RecyclerView.ViewHolder(img)

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val iv = ImageView(parent.context)
        iv.layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        iv.scaleType = ImageView.ScaleType.CENTER_CROP
        return VH(iv)
    }

    override fun getItemCount(): Int = urls.size

    override fun onBindViewHolder(h: VH, position: Int) {
        Glide.with(h.img).load(urls[position]).into(h.img)
    }
}

class OrderAdapter(
    private val items: List<Order>,
    private val admin: Boolean,
    private val onClick: ((Order) -> Unit)? = null
) : RecyclerView.Adapter<OrderAdapter.VH>() {

    class VH(v: View) : RecyclerView.ViewHolder(v) {
        val title: TextView = v.findViewById(R.id.tvTitle)
        val status: TextView = v.findViewById(R.id.tvStatus)
        val uid: TextView = v.findViewById(R.id.tvUid)
        val meta: TextView = v.findViewById(R.id.tvMeta)
        val user: TextView = v.findViewById(R.id.tvUser)
        val copy: Button = v.findViewById(R.id.btnCopy)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH =
        VH(LayoutInflater.from(parent.context).inflate(R.layout.item_order, parent, false))

    override fun getItemCount(): Int = items.size

    override fun onBindViewHolder(h: VH, position: Int) {
        val o = items[position]
        val ctx = h.itemView.context
        h.title.text = "${o.packageName} • ${money(o.price)}"
        h.status.text = o.status.uppercase()
        val color = when (o.status) {
            "completed" -> R.color.completed
            "cancelled" -> R.color.cancelled
            else -> R.color.pending
        }
        h.status.setTextColor(ContextCompat.getColor(ctx, color))
        h.uid.text = "UID: ${o.ffUid}"
        h.meta.text = "${o.method} • ${o.senderNumber} • TrxID: ${o.trxId}\n${formatDate(o.createdAt)}"
        if (admin) {
            h.user.visibility = View.VISIBLE
            h.user.text = o.userEmail
            h.copy.visibility = View.VISIBLE
            h.copy.setOnClickListener { ctx.copyText(o.ffUid) }
        } else {
            h.user.visibility = View.GONE
            h.copy.visibility = View.GONE
        }
        h.itemView.setOnClickListener { onClick?.invoke(o) }
    }
}
